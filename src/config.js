'use strict';

const path = require('node:path');
require('./env').loadEnv();

function parsePositiveInt(name, raw, fallback, max) {
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > max) {
    throw new Error(`环境变量 ${name} 必须是 1-${max} 的整数，当前值: ${raw}`);
  }
  return n;
}

const ROOT = path.resolve(__dirname, '..');

const config = Object.freeze({
  root: ROOT,
  indexHtml: path.join(ROOT, 'index.html'),
  port: parsePositiveInt('PORT', process.env.PORT, 3000, 65535),
  syncIntervalMinutes: parsePositiveInt('SYNC_INTERVAL_MINUTES', process.env.SYNC_INTERVAL_MINUTES, 60, 1440),
  fetchTimeoutMs: parsePositiveInt('FETCH_TIMEOUT_MS', process.env.FETCH_TIMEOUT_MS, 12000, 60000),
  dataFile: process.env.DATA_FILE
    ? path.resolve(process.env.DATA_FILE)
    : path.join(ROOT, 'data', 'draws.json'),
  logLevel: ['debug', 'info', 'warn', 'error'].includes(process.env.LOG_LEVEL)
    ? process.env.LOG_LEVEL
    : 'info',
  isDev: process.env.NODE_ENV !== 'production',

  ai: Object.freeze({
    provider: process.env.AI_PROVIDER || 'dashscope',
    baseUrl: process.env.AI_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: process.env.AI_MODEL || 'qwen-plus',
    apiKey: process.env.AI_API_KEY || '',
    timeoutMs: parsePositiveInt('AI_TIMEOUT_MS', process.env.AI_TIMEOUT_MS, 30000, 120000),
    temperature: (() => {
      const n = Number(process.env.AI_TEMPERATURE);
      return Number.isFinite(n) && n >= 0 && n <= 2 ? n : 0.7;
    })(),
    enabled: Boolean(process.env.AI_API_KEY && process.env.AI_API_KEY.trim())
  })
});

module.exports = config;
