'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const config = require('./config');
const logger = require('./logger');

const MAX_DRAWS = 3000;
let cache = null;

function emptyStore() {
  return {
    ssq: { draws: [], syncedAt: null, source: null },
    dlt: { draws: [], syncedAt: null, source: null }
  };
}

function normalize(raw) {
  const store = emptyStore();
  for (const type of ['ssq', 'dlt']) {
    const entry = raw && raw[type];
    if (!entry || !Array.isArray(entry.draws)) continue;
    store[type] = {
      draws: entry.draws
        .filter(d => d && /^\d+$/.test(String(d.issue)) && Array.isArray(d.main) && Array.isArray(d.extra))
        .slice(0, MAX_DRAWS),
      syncedAt: entry.syncedAt || null,
      source: entry.source || null
    };
  }
  return store;
}

async function initialize() {
  if (cache) return cache;
  try {
    const raw = await fs.readFile(config.dataFile, 'utf8');
    cache = normalize(JSON.parse(raw));
    logger.info('已加载本地开奖缓存', {
      ssq: cache.ssq.draws.length,
      dlt: cache.dlt.draws.length
    });
  } catch (err) {
    if (err.code !== 'ENOENT') {
      logger.warn('本地缓存读取失败，使用空缓存', { error: err.message });
    }
    cache = emptyStore();
  }
  return cache;
}

function getStore() {
  if (!cache) throw new Error('仓储尚未初始化');
  return cache;
}

async function persist() {
  await fs.mkdir(path.dirname(config.dataFile), { recursive: true });
  const tmp = `${config.dataFile}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(cache, null, 2), 'utf8');
  await fs.rename(tmp, config.dataFile);
}

async function mergeDraws(type, draws, source) {
  const store = getStore();
  const byIssue = new Map();
  store[type].draws.forEach(d => byIssue.set(String(d.issue), d));
  draws.forEach(d => byIssue.set(String(d.issue), { ...d, source }));

  const merged = [...byIssue.values()]
    .sort((a, b) => String(b.issue).localeCompare(String(a.issue)) || String(b.date).localeCompare(String(a.date)))
    .slice(0, MAX_DRAWS);

  store[type] = { draws: merged, syncedAt: new Date().toISOString(), source };
  await persist();
  return store[type];
}

function resetForTest(store) {
  cache = store || emptyStore();
}

module.exports = {
  initialize, getStore, mergeDraws, persist, resetForTest, emptyStore, MAX_DRAWS
};
