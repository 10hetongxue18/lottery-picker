'use strict';

const config = require('./config');
const logger = require('./logger');
const repo = require('./repository');
const insights = require('./insights');
const aiClient = require('./ai-client');
const { ValidationError } = require('./errors');

const STRATEGIES = ['balanced', 'hot', 'cold', 'avoid-last'];
const STRATEGY_LABELS = {
  balanced: '冷热均衡',
  hot: '热号优先',
  cold: '冷号补遗',
  'avoid-last': '避开上期'
};

function weightedPick(pool, count) {
  const remaining = pool.slice();
  const picked = [];
  for (let i = 0; i < count && remaining.length; i++) {
    const totalWeight = remaining.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
    let target = Math.random() * (totalWeight || 1);
    let index = remaining.length - 1;
    for (let j = 0; j < remaining.length; j++) {
      target -= Math.max(0, remaining[j].weight);
      if (target <= 0) {
        index = j;
        break;
      }
    }
    picked.push(remaining[index].number);
    remaining.splice(index, 1);
  }
  return picked.sort((a, b) => a - b);
}

function buildPool(analysis, field, strategy) {
  const shape = analysis[field].shape;
  const frequency = analysis[field].frequency.counts;
  const omissions = analysis[field].omission;
  const maxFreq = Math.max(1, ...Object.values(frequency));
  const latest = analysis.latestNumbers[field];
  const pool = [];

  for (let n = shape.min; n <= shape.max; n++) {
    const freq = frequency[n] || 0;
    const omission = (omissions.find(o => o.number === n) || {}).omission || 0;
    let weight;

    switch (strategy) {
      case 'hot':
        weight = 1 + (freq / maxFreq) * 9;
        break;
      case 'cold':
        weight = 1 + (omission / Math.max(1, analysis.drawCount)) * 9;
        break;
      case 'avoid-last':
        weight = latest.includes(n) ? 0.1 : 1 + (freq / maxFreq) * 2;
        break;
      case 'balanced':
      default: {
        const hotScore = freq / maxFreq;
        const coldScore = omission / Math.max(1, analysis.drawCount);
        weight = 1 + hotScore * 3 + coldScore * 3;
        if (latest.includes(n)) weight *= 0.6;
        break;
      }
    }
    pool.push({ number: n, weight });
  }
  return pool;
}

function generateTickets(type, analysis, strategy, count) {
  const result = [];
  const seen = new Set();
  let guard = 0;
  while (result.length < count && guard++ < count * 200) {
    const main = weightedPick(buildPool(analysis, 'main', strategy), analysis.main.shape.count);
    const extra = weightedPick(buildPool(analysis, 'extra', strategy), analysis.extra.shape.count);
    const key = `${main.join(',')}|${extra.join(',')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ main, extra });
  }
  return result;
}

function compactAnalysis(analysis) {
  const fmt = list => list.slice(0, 8).map(x => `${String(x.number).padStart(2, '0')}(${x.count})`).join(' ');
  return [
    `彩种: ${analysis.type === 'ssq' ? '双色球' : '大乐透'}`,
    `样本: 最近 ${analysis.drawCount} 期，最新第 ${analysis.latestIssue} 期`,
    `主区频率TOP: ${fmt(analysis.main.frequency.top)}`,
    `主区最冷: ${analysis.main.frequency.least.slice(0, 6).map(x => String(x.number).padStart(2, '0')).join(' ')}`,
    `主区高遗漏: ${analysis.main.omission.slice(0, 6).map(x => `${String(x.number).padStart(2, '0')}(${x.omission}期)`).join(' ')}`,
    `主区奇偶: 奇${analysis.main.parity.odd} / 偶${analysis.main.parity.even}`,
    `主区和值: 均值${analysis.main.sum.average}，区间${analysis.main.sum.min}-${analysis.main.sum.max}`,
    `主区三区分布: ${analysis.main.zones.map(z => `${z.zone}区${z.count}`).join(' / ')}`,
    `连号出现率: ${(analysis.main.consecutive.ratio * 100).toFixed(1)}%`,
    `副区频率TOP: ${fmt(analysis.extra.frequency.top)}`,
    `副区高遗漏: ${analysis.extra.omission.slice(0, 4).map(x => `${String(x.number).padStart(2, '0')}(${x.omission}期)`).join(' ')}`
  ].join('\n');
}

function buildPrompt(type, analysis, strategy, count) {
  const name = type === 'ssq' ? '双色球' : '大乐透';
  const strategyName = STRATEGY_LABELS[strategy];
  return [
    { role: 'system', content: '你是一位彩票数据分析师。重要：每次开奖都是独立随机事件，历史数据无法预测未来结果。你的职责仅是基于给定统计数据做客观描述，帮助理解历史分布，绝不宣称能预测或提高中奖概率。回答用简体中文，简洁清晰，不超过 400 字。' },
    { role: 'user', content: `以下是${name}最近 ${analysis.drawCount} 期的客观统计数据：\n${compactAnalysis(analysis)}\n\n请用通俗语言解读这些数据反映的历史分布特征（如冷热分布、遗漏情况、奇偶与和值倾向），并说明「${strategyName}」策略（生成 ${count} 注）的思路。最后必须明确提醒：这些号码基于历史统计生成，属于娱乐化选号，不提高中奖概率，每次开奖都是独立随机事件。` }
  ];
}

function localReport(type, analysis, strategy, count) {
  const name = type === 'ssq' ? '双色球' : '大乐透';
  const top = analysis.main.frequency.top.slice(0, 5).map(x => `${String(x.number).padStart(2, '0')}(${x.count}次)`).join('、');
  const cold = analysis.main.frequency.least.slice(0, 5).map(x => String(x.number).padStart(2, '0')).join('、');
  const omit = analysis.main.omission.slice(0, 5).map(x => `${String(x.number).padStart(2, '0')}(${x.omission}期)`).join('、');
  return [
    `【${name}历史数据分析 · 本地统计版】`,
    `基于最近 ${analysis.drawCount} 期数据，最新为第 ${analysis.latestIssue} 期。`,
    ``,
    `主区出现次数最多：${top}。`,
    `出现次数最少：${cold}。`,
    `当前遗漏最久：${omit}。`,
    `奇偶比例约为 ${(analysis.main.parity.oddRatio * 100).toFixed(0)}% 奇数，平均和值 ${analysis.main.sum.average}。`,
    `三区分布：${analysis.main.zones.map(z => `${z.zone}区 ${z.count} 次`).join('，')}；含连号的期数占 ${(analysis.main.consecutive.ratio * 100).toFixed(0)}%。`,
    ``,
    `本次采用「${STRATEGY_LABELS[strategy]}」策略生成 ${count} 注号码。`,
    ``,
    `重要提示：彩票每次开奖都是独立随机事件，历史数据无法预测未来结果。以上号码基于历史统计生成，仅供娱乐参考，不提高中奖概率。`
  ].join('\n');
}

async function analyze(type, strategy, count) {
  if (type !== 'ssq' && type !== 'dlt') throw new ValidationError('彩种参数无效');
  if (!STRATEGIES.includes(strategy)) throw new ValidationError('策略参数无效');
  if (!Number.isInteger(count) || count < 1 || count > 20) throw new ValidationError('注数必须是 1-20 的整数');

  const store = repo.getStore();
  const draws = store[type].draws.slice();
  if (!draws.length) throw new ValidationError('暂无开奖数据，请先同步');

  const analysis = insights.analyze(type, draws);
  const tickets = generateTickets(type, analysis, strategy, count);

  let report;
  let source;
  let degradedReason = null;

  if (config.ai.enabled) {
    try {
      const result = await aiClient.chat(buildPrompt(type, analysis, strategy, count), {
        maxTokens: 800,
        temperature: 0.6
      });
      report = result.content;
      source = 'ai';
    } catch (err) {
      logger.warn('AI 分析失败，降级为本地统计报告', { type, strategy, error: err.message });
      report = localReport(type, analysis, strategy, count);
      source = 'local';
      degradedReason = err.message;
    }
  } else {
    report = localReport(type, analysis, strategy, count);
    source = 'local';
    degradedReason = '未配置 AI_API_KEY';
  }

  return {
    type,
    strategy,
    strategyLabel: STRATEGY_LABELS[strategy],
    count,
    report,
    source,
    degradedReason,
    tickets,
    statsSnapshot: {
      drawCount: analysis.drawCount,
      latestIssue: analysis.latestIssue,
      topMain: analysis.main.frequency.top.slice(0, 5),
      topExtra: analysis.extra.frequency.top.slice(0, 3)
    },
    disclaimer: '彩票每次开奖均为独立随机事件，历史数据无法预测未来结果。本功能仅供娱乐参考，不提高中奖概率。',
    generatedAt: new Date().toISOString()
  };
}

module.exports = { analyze, STRATEGIES, STRATEGY_LABELS, generateTickets, buildPool, weightedPick, compactAnalysis, localReport };
