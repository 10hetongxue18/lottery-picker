'use strict';

const fs = require('node:fs/promises');
const config = require('./config');
const logger = require('./logger');
const service = require('./service');
const aiService = require('./ai-service');
const aiClient = require('./ai-client');
const { ValidationError, NotFoundError, toPublicError } = require('./errors');

let requestSeq = 0;
const MAX_BODY = 64 * 1024;

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store'
  });
  res.end(payload);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new ValidationError('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(new ValidationError('请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

async function handle(req, res) {
  const requestId = `${Date.now().toString(36)}-${++requestSeq}`;
  const log = logger.child({ requestId });
  const started = Date.now();
  let pathname = '';
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    pathname = url.pathname;

    if (req.method === 'GET' && pathname === '/api/health') {
      return json(res, 200, {
        status: 'ok',
        uptime: Math.round(process.uptime()),
        ts: new Date().toISOString()
      });
    }

    if (req.method === 'GET' && pathname === '/api/status') {
      return json(res, 200, service.getStatus());
    }

    if (req.method === 'GET' && pathname === '/api/draws') {
      const type = url.searchParams.get('type');
      const rawLimit = url.searchParams.get('limit');
      const limit = rawLimit === null ? 30 : Number(rawLimit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new ValidationError('limit 必须是 1-100 的整数');
      }
      return json(res, 200, service.getDraws(type, limit));
    }

    if (req.method === 'POST' && pathname === '/api/check') {
      const body = await parseBody(req);
      return json(res, 200, service.checkTickets(body.type, body.tickets, body.issue));
    }

    if (req.method === 'POST' && pathname === '/api/sync') {
      return json(res, 200, await service.syncAll());
    }

    if (req.method === 'GET' && pathname === '/api/ai/config') {
      return json(res, 200, aiClient.publicConfig());
    }

    if (req.method === 'POST' && pathname === '/api/ai/analyze') {
      const body = await parseBody(req);
      return json(res, 200, await aiService.analyze(
        body.type || 'ssq',
        body.strategy || 'balanced',
        body.count === undefined ? 5 : body.count
      ));
    }

    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      const html = await fs.readFile(config.indexHtml);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': html.length,
        'Cache-Control': 'no-cache'
      });
      return res.end(html);
    }

    throw new NotFoundError('接口不存在');
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) {
      log.error('请求处理失败', { method: req.method, path: pathname, error: err.message });
    } else {
      log.warn('请求被拒绝', { method: req.method, path: pathname, error: err.message });
    }
    json(res, status, { error: toPublicError(err) });
  } finally {
    log.info('请求完成', {
      method: req.method,
      path: pathname,
      status: res.statusCode,
      durationMs: Date.now() - started
    });
  }
}

module.exports = { handle };
