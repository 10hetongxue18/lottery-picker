'use strict';

const { getJson, getJsonp } = require('./http-client');
const { DataSourceError } = require('./errors');
const logger = require('./logger');

const CWL_URL = 'https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice';
const SPORTTERY_URL = 'https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry';
const ZHCW_URL = 'https://jc.zhcw.com/port/client_json.php';

const HEADERS = {
  cwl: { Referer: 'https://www.cwl.gov.cn/' },
  sporttery: { Referer: 'https://www.sporttery.cn/' },
  zhcw: { Referer: 'https://www.zhcw.com/' }
};

const SHAPE = {
  ssq: { main: 6, extra: 1, mainMax: 33, extraMax: 16 },
  dlt: { main: 5, extra: 2, mainMax: 35, extraMax: 12 }
};

function cleanDate(value) {
  return String(value == null ? '' : value).replace(/\(.*?\)\s*$/, '').trim();
}

function toNumbers(value) {
  return String(value == null ? '' : value)
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(n => parseInt(n, 10))
    .filter(n => Number.isInteger(n));
}

function isValidDraw(type, draw) {
  const shape = SHAPE[type];
  if (!shape || !/^\d+$/.test(draw.issue)) return false;
  if (draw.main.length !== shape.main || draw.extra.length !== shape.extra) return false;
  if (!draw.main.every(n => n >= 1 && n <= shape.mainMax)) return false;
  if (!draw.extra.every(n => n >= 1 && n <= shape.extraMax)) return false;
  return true;
}

function sanitize(type, rows) {
  const draws = rows.filter(d => isValidDraw(type, d));
  if (!draws.length) {
    throw new DataSourceError(`${type} 上游数据全部未通过校验`, { type });
  }
  return draws;
}

async function fetchCwl(limit) {
  const url = `${CWL_URL}?name=ssq&issueCount=${limit}&pageNo=1&pageSize=${limit}&systemType=PC`;
  const data = await getJson(url, HEADERS.cwl, '福彩官网');
  if (!Array.isArray(data.result) || !data.result.length) {
    throw new DataSourceError('福彩官网未返回开奖数据');
  }
  return sanitize('ssq', data.result.map(row => ({
    issue: String(row.code),
    date: cleanDate(row.date),
    main: toNumbers(row.red),
    extra: toNumbers(row.blue)
  })));
}

async function fetchSporttery(limit) {
  const url = `${SPORTTERY_URL}?gameNo=85&provinceId=0&pageSize=${limit}&isVerify=1&pageNo=1`;
  const data = await getJson(url, HEADERS.sporttery, '体彩官网');
  const rows = data && data.value && data.value.list;
  if (!Array.isArray(rows) || !rows.length) {
    throw new DataSourceError('体彩官网未返回开奖数据');
  }
  return sanitize('dlt', rows.map(row => {
    const all = toNumbers(row.lotteryDrawResult);
    return {
      issue: String(row.lotteryDrawNum),
      date: cleanDate(row.lotteryDrawTime),
      main: all.slice(0, 5),
      extra: all.slice(5, 7)
    };
  }));
}

async function fetchZhcw(type, limit) {
  const lotteryId = type === 'ssq' ? 1 : 281;
  const url = `${ZHCW_URL}?callback=cb&transactionType=10001001&lotteryId=${lotteryId}` +
    `&issueCount=${limit}&startIssue=&endIssue=&startDate=&endDate=&type=0&pageNum=1` +
    `&pageSize=${limit}&tt=0.2&_=${Date.now()}`;
  const data = await getJsonp(url, HEADERS.zhcw, '中彩网');
  if (!Array.isArray(data.data) || !data.data.length) {
    throw new DataSourceError('中彩网未返回开奖数据');
  }
  return sanitize(type, data.data.map(row => ({
    issue: String(row.issue),
    date: cleanDate(row.openTime),
    main: toNumbers(row.frontWinningNum),
    extra: toNumbers(row.backWinningNum)
  })));
}

async function fetchDraws(type, limit) {
  const primary = type === 'ssq'
    ? () => fetchCwl(limit)
    : () => fetchSporttery(limit);
  const primaryName = type === 'ssq' ? 'cwl.gov.cn' : 'sporttery.cn';

  try {
    return { draws: await primary(), source: primaryName };
  } catch (err) {
    logger.warn('主数据源失败，切换备用源', { type, source: primaryName, error: err.message });
    return { draws: await fetchZhcw(type, limit), source: 'zhcw.com' };
  }
}

module.exports = { fetchDraws, fetchCwl, fetchSporttery, fetchZhcw, isValidDraw, cleanDate, toNumbers };
