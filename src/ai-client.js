'use strict';

const config = require('./config');
const logger = require('./logger');
const { AppError } = require('./errors');

class AIServiceError extends AppError {
  constructor(message, details) {
    super('AI_SERVICE_ERROR', message, 502, details);
  }
}

function buildEndpoint(baseUrl) {
  const base = (baseUrl || '').replace(/\/+$/, '');
  if (/\/chat\/completions$/.test(base)) return base;
  return `${base}/chat/completions`;
}

function extractContent(payload) {
  const choices = payload && payload.choices;
  if (!Array.isArray(choices) || !choices.length) {
    throw new AIServiceError('模型响应缺少 choices');
  }
  const message = choices[0] && choices[0].message;
  const content = message && (message.content || message.reasoning_content);
  if (typeof content !== 'string' || !content.trim()) {
    throw new AIServiceError('模型响应内容为空');
  }
  return content.trim();
}

async function chat(messages, options) {
  const opts = options || {};
  if (!config.ai.enabled) {
    throw new AIServiceError('未配置 AI_API_KEY，无法调用模型');
  }
  const endpoint = buildEndpoint(config.ai.baseUrl);
  const body = {
    model: opts.model || config.ai.model,
    messages,
    temperature: opts.temperature === undefined ? config.ai.temperature : opts.temperature,
    stream: false
  };
  if (opts.maxTokens) body.max_tokens = opts.maxTokens;

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.ai.apiKey}`
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs || config.ai.timeoutMs)
    });
  } catch (err) {
    logger.error('AI 请求失败', { reason: err.name, message: err.message, provider: config.ai.provider });
    throw new AIServiceError('AI 服务连接失败或超时');
  }

  let payload;
  try {
    payload = await response.json();
  } catch (err) {
    throw new AIServiceError('AI 服务返回内容无法解析', { status: response.status });
  }

  if (!response.ok) {
    const apiError = payload && payload.error && (payload.error.message || payload.error.code);
    logger.error('AI 服务返回错误', { status: response.status, provider: config.ai.provider });
    throw new AIServiceError(`AI 服务返回错误 (HTTP ${response.status})`, {
      status: response.status,
      detail: typeof apiError === 'string' ? apiError.slice(0, 200) : undefined
    });
  }

  return { content: extractContent(payload), usage: payload.usage || null, model: payload.model || body.model };
}

function publicConfig() {
  return {
    provider: config.ai.provider,
    baseUrl: config.ai.baseUrl,
    model: config.ai.model,
    enabled: config.ai.enabled,
    apiKeyConfigured: Boolean(config.ai.apiKey),
    timeoutMs: config.ai.timeoutMs
  };
}

module.exports = { chat, publicConfig, extractContent, buildEndpoint, AIServiceError };
