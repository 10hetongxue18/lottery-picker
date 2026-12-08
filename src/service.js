'use strict';

const { fetchDraws } = require('./sources');
const repo = require('./repository');
const { checkTicket } = require('./prize');
const { ValidationError, NotFoundError } = require('./errors');
const logger = require('./logger');

const TYPES = ['ssq', 'dlt'];
const FETCH_LIMIT = 100;
const TICKET_SHAPE = {
  ssq: { main: 6, mainMax: 33, extra: 1, extraMax: 16 },
  dlt: { main: 5, mainMax: 35, extra: 2, extraMax: 12 }
};

let syncing = false;

function assertType(type) {
  if (!TYPES.includes(type)) {
    throw new ValidationError('彩种参数无效，仅支持 ssq 或 dlt');
  }
}

function assertTicket(type, ticket) {
  const shape = TICKET_SHAPE[type];
  if (!ticket || !Array.isArray(ticket.main) || !Array.isArray(ticket.extra)) {
    throw new ValidationError('号码格式无效，需要 main 与 extra 数组');
  }
  const valid = (arr, count, max) =>
    arr.length === count &&
    arr.every(n => Number.isInteger(n) && n >= 1 && n <= max) &&
    new Set(arr).size === arr.length;
  if (!valid(ticket.main, shape.main, shape.mainMax) || !valid(ticket.extra, shape.extra, shape.extraMax)) {
    throw new ValidationError(`号码不符合 ${type} 规则`);
  }
}

async function syncType(type) {
  assertType(type);
  const { draws, source } = await fetchDraws(type, FETCH_LIMIT);
  const stored = await repo.mergeDraws(type, draws, source);
  logger.info('开奖数据同步完成', {
    type, source,
    fetched: draws.length,
    total: stored.draws.length,
    latest: stored.draws[0] && stored.draws[0].issue
  });
  return {
    type,
    source,
    fetched: draws.length,
    total: stored.draws.length,
    syncedAt: stored.syncedAt,
    latestIssue: stored.draws[0] ? stored.draws[0].issue : null
  };
}

async function syncAll() {
  if (syncing) {
    logger.debug('已有同步任务在运行，跳过本次触发');
    return { skipped: true, reason: 'sync in progress' };
  }
  syncing = true;
  const results = {};
  try {
    for (const type of TYPES) {
      try {
        results[type] = await syncType(type);
      } catch (err) {
        logger.error('开奖数据同步失败', { type, error: err.message });
        results[type] = { type, error: err.message };
      }
    }
  } finally {
    syncing = false;
  }
  return results;
}

function getDraws(type, limit) {
  assertType(type);
  const store = repo.getStore();
  const entry = store[type];
  return {
    type,
    total: entry.draws.length,
    syncedAt: entry.syncedAt,
    source: entry.source,
    draws: entry.draws.slice(0, limit)
  };
}

function getStatus() {
  const store = repo.getStore();
  const status = {};
  for (const type of TYPES) {
    const entry = store[type];
    status[type] = {
      syncedAt: entry.syncedAt,
      source: entry.source,
      total: entry.draws.length,
      latest: entry.draws[0] || null
    };
  }
  return { status: 'ok', uptime: Math.round(process.uptime()), lotteries: status };
}

function checkTickets(type, tickets, issue) {
  assertType(type);
  if (!Array.isArray(tickets) || !tickets.length) {
    throw new ValidationError('tickets 必须是非空数组');
  }
  if (tickets.length > 100) {
    throw new ValidationError('单次最多校验 100 注');
  }
  const entry = repo.getStore()[type];
  if (!entry.draws.length) {
    throw new ValidationError('暂无开奖数据，请先触发同步');
  }
  const draw = issue == null
    ? entry.draws[0]
    : entry.draws.find(d => String(d.issue) === String(issue));
  if (!draw) {
    throw new NotFoundError(`未找到期号 ${issue} 的开奖数据`);
  }
  return {
    type,
    issue: draw.issue,
    results: tickets.map(ticket => {
      assertTicket(type, ticket);
      return checkTicket(type, ticket, draw);
    })
  };
}

module.exports = { syncAll, syncType, getDraws, getStatus, checkTickets, assertType, assertTicket };
