'use strict';

const http = require('node:http');
const config = require('./src/config');
const logger = require('./src/logger');
const repo = require('./src/repository');
const service = require('./src/service');
const { handle } = require('./src/routes');

let server = null;
let syncTimer = null;
let shuttingDown = false;

function runSync(reason) {
  service.syncAll()
    .then(results => logger.info('定时同步已结束', { reason, results }))
    .catch(err => logger.error('定时同步异常', { reason, error: err.message }));
}

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('正在关闭服务', { signal });
  if (syncTimer) clearInterval(syncTimer);
  if (server) {
    server.close(() => {
      logger.info('服务已关闭');
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

async function bootstrap() {
  await repo.initialize();

  server = http.createServer((req, res) => {
    handle(req, res).catch(err => {
      logger.error('请求处理器异常', { error: err.message });
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: '服务内部错误' } }));
      } else {
        res.end();
      }
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, resolve);
  });

  logger.info('彩票数据服务已启动', {
    port: config.port,
    dataFile: config.dataFile,
    syncIntervalMinutes: config.syncIntervalMinutes
  });

  runSync('startup');
  syncTimer = setInterval(() => runSync('interval'), config.syncIntervalMinutes * 60 * 1000);
  syncTimer.unref();
}

bootstrap().catch(err => {
  logger.error('服务启动失败', { error: err.message });
  process.exit(1);
});
