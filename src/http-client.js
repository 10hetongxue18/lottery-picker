'use strict';

const config = require('./config');
const { DataSourceError } = require('./errors');

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

async function request(url, headers, label) {
  let res;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': UA, ...headers },
      signal: AbortSignal.timeout(config.fetchTimeoutMs)
    });
  } catch (err) {
    throw new DataSourceError(`${label}请求失败: ${err.message}`, { url, reason: err.name });
  }
  if (!res.ok) {
    throw new DataSourceError(`${label}返回 HTTP ${res.status}`, { url, status: res.status });
  }
  return res;
}

async function getJson(url, headers, label = '数据源') {
  const res = await request(url, headers, label);
  try {
    return await res.json();
  } catch (err) {
    throw new DataSourceError(`${label}返回内容不是合法 JSON`, { url });
  }
}

async function getJsonp(url, headers, label = '数据源') {
  const res = await request(url, headers, label);
  const text = await res.text();
  const match = text.match(/^[^(]*\(([\s\S]*)\)\s*;?\s*$/);
  if (!match) {
    throw new DataSourceError(`${label}返回内容不是合法 JSONP`, { url });
  }
  try {
    return JSON.parse(match[1]);
  } catch (err) {
    throw new DataSourceError(`${label}的 JSONP 载荷解析失败`, { url });
  }
}

module.exports = { getJson, getJsonp };
