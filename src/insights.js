'use strict';

const SHAPE = {
  ssq: { main: { min: 1, max: 33, count: 6 }, extra: { min: 1, max: 16, count: 1 } },
  dlt: { main: { min: 1, max: 35, count: 5 }, extra: { min: 1, max: 12, count: 2 } }
};

function buildRange(min, max) {
  const range = [];
  for (let i = min; i <= max; i++) range.push(i);
  return range;
}

function frequencyStats(draws, field, min, max) {
  const counts = new Map();
  for (let n = min; n <= max; n++) counts.set(n, 0);
  draws.forEach(draw => draw[field].forEach(n => counts.set(n, (counts.get(n) || 0) + 1)));
  const total = draws.reduce((sum, draw) => sum + draw[field].length, 0);
  return {
    counts: Object.fromEntries(counts),
    top: [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, 10)
      .map(([number, count]) => ({ number, count, rate: total ? Number((count / total).toFixed(4)) : 0 })),
    least: [...counts.entries()]
      .sort((a, b) => a[1] - b[1] || a[0] - b[0])
      .slice(0, 10)
      .map(([number, count]) => ({ number, count }))
  };
}

function omissionStats(draws, field, min, max) {
  const lastSeen = new Map();
  for (let i = 0; i < draws.length; i++) {
    draws[i][field].forEach(n => {
      if (!lastSeen.has(n)) lastSeen.set(n, i);
    });
  }
  const omissions = [];
  for (let n = min; n <= max; n++) {
    const index = lastSeen.has(n) ? lastSeen.get(n) : -1;
    omissions.push({ number: n, omission: index === -1 ? draws.length : index });
  }
  omissions.sort((a, b) => b.omission - a.omission || a.number - b.number);
  return omissions;
}

function parityStats(draws, field) {
  let odd = 0;
  let even = 0;
  let totalBalls = 0;
  draws.forEach(draw => {
    draw[field].forEach(n => {
      if (n % 2 === 1) odd++;
      else even++;
      totalBalls++;
    });
  });
  const perDraw = draws.length ? Number((odd / draws.length).toFixed(2)) : 0;
  return {
    odd,
    even,
    oddRatio: totalBalls ? Number((odd / totalBalls).toFixed(4)) : 0,
    avgOddPerDraw: perDraw,
    description: `平均每期 ${perDraw} 个奇数`
  };
}

function sumStats(draws, field) {
  const sums = draws.map(draw => draw[field].reduce((a, b) => a + b, 0));
  if (!sums.length) return { average: 0, min: 0, max: 0, distribution: [] };
  const average = sums.reduce((a, b) => a + b, 0) / sums.length;
  const buckets = new Map();
  sums.forEach(sum => {
    const bucket = Math.floor(sum / 10) * 10;
    buckets.set(bucket, (buckets.get(bucket) || 0) + 1);
  });
  return {
    average: Number(average.toFixed(2)),
    min: Math.min(...sums),
    max: Math.max(...sums),
    distribution: [...buckets.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([range, count]) => ({ range: `${range}-${range + 9}`, count }))
  };
}

function zoneStats(draws, field, min, max, zoneCount) {
  const width = Math.ceil((max - min + 1) / zoneCount);
  const zones = Array.from({ length: zoneCount }, (_, i) => ({
    zone: i + 1,
    range: `${min + i * width}-${Math.min(max, min + (i + 1) * width - 1)}`,
    count: 0
  }));
  draws.forEach(draw => {
    draw[field].forEach(n => {
      const index = Math.min(zoneCount - 1, Math.floor((n - min) / width));
      zones[index].count++;
    });
  });
  return zones;
}

function consecutiveStats(draws, field) {
  let withConsecutive = 0;
  let totalPairs = 0;
  draws.forEach(draw => {
    const sorted = draw[field].slice().sort((a, b) => a - b);
    let hasPair = false;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] === sorted[i - 1] + 1) {
        totalPairs++;
        hasPair = true;
      }
    }
    if (hasPair) withConsecutive++;
  });
  return {
    drawsWithConsecutive: withConsecutive,
    ratio: draws.length ? Number((withConsecutive / draws.length).toFixed(4)) : 0,
    totalPairs
  };
}

function recentTrend(draws, field, recentCount) {
  const recent = draws.slice(0, Math.min(draws.length, recentCount));
  const older = draws.slice(recent.length);
  if (!recent.length) return { recentCount: 0, rising: [], cooling: [] };
  const recentFreq = frequencyStats(recent, field, 1, 99).counts;
  const olderFreq = frequencyStats(older, field, 1, 99).counts;
  const recentTotal = recent.length || 1;
  const olderTotal = older.length || 1;
  const diff = Object.keys(recentFreq).map(Number).map(n => ({
    number: n,
    recentRate: recentFreq[n] / recentTotal,
    olderRate: (olderFreq[n] || 0) / olderTotal
  }));
  diff.forEach(d => { d.change = Number((d.recentRate - d.olderRate).toFixed(4)); });
  return {
    recentCount: recent.length,
    rising: diff.sort((a, b) => b.change - a.change).slice(0, 5).map(d => ({ number: d.number, change: d.change })),
    cooling: diff.sort((a, b) => a.change - b.change).slice(0, 5).map(d => ({ number: d.number, change: d.change }))
  };
}

function analyze(type, draws, options) {
  const opts = options || {};
  const recentCount = opts.recentCount || 30;
  const shape = SHAPE[type];
  if (!shape) throw new Error(`不支持的彩种: ${type}`);
  if (!draws.length) throw new Error('没有开奖数据可供分析');

  const mainRange = buildRange(shape.main.min, shape.main.max);
  const extraRange = buildRange(shape.extra.min, shape.extra.max);
  const zoneCount = type === 'ssq' ? 3 : 3;

  return {
    type,
    drawCount: draws.length,
    latestIssue: draws[0].issue,
    latestDate: draws[0].date,
    latestNumbers: { main: draws[0].main, extra: draws[0].extra },
    main: {
      shape: shape.main,
      frequency: frequencyStats(draws, 'main', shape.main.min, shape.main.max),
      omission: omissionStats(draws, 'main', shape.main.min, shape.main.max),
      parity: parityStats(draws, 'main'),
      sum: sumStats(draws, 'main'),
      zones: zoneStats(draws, 'main', shape.main.min, shape.main.max, zoneCount),
      consecutive: consecutiveStats(draws, 'main'),
      trend: recentTrend(draws, 'main', recentCount)
    },
    extra: {
      shape: shape.extra,
      frequency: frequencyStats(draws, 'extra', shape.extra.min, shape.extra.max),
      omission: omissionStats(draws, 'extra', shape.extra.min, shape.extra.max),
      parity: parityStats(draws, 'extra')
    },
    ranges: { main: mainRange, extra: extraRange }
  };
}

module.exports = { analyze, SHAPE };
