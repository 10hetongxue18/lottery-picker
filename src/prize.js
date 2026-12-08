'use strict';

const SSQ_RULES = [
  { level: 1, name: '一等奖', test: (r, b) => r === 6 && b === 1 },
  { level: 2, name: '二等奖', test: (r, b) => r === 6 && b === 0 },
  { level: 3, name: '三等奖', test: (r, b) => r === 5 && b === 1 },
  { level: 4, name: '四等奖', test: (r, b) => (r === 5 && b === 0) || (r === 4 && b === 1) },
  { level: 5, name: '五等奖', test: (r, b) => (r === 4 && b === 0) || (r === 3 && b === 1) },
  { level: 6, name: '六等奖', test: (r, b) => b === 1 && r <= 2 }
];

const DLT_RULES = [
  { level: 1, name: '一等奖', test: (f, b) => f === 5 && b === 2 },
  { level: 2, name: '二等奖', test: (f, b) => f === 5 && b === 1 },
  { level: 3, name: '三等奖', test: (f, b) => f === 5 && b === 0 },
  { level: 4, name: '四等奖', test: (f, b) => f === 4 && b === 2 },
  { level: 5, name: '五等奖', test: (f, b) => f === 4 && b === 1 },
  { level: 6, name: '六等奖', test: (f, b) => f === 3 && b === 2 },
  { level: 7, name: '七等奖', test: (f, b) => f === 4 && b === 0 },
  { level: 8, name: '八等奖', test: (f, b) => (f === 3 && b === 1) || (f === 2 && b === 2) },
  {
    level: 9,
    name: '九等奖',
    test: (f, b) => (f === 3 && b === 0) || (f === 1 && b === 2) || (f === 2 && b === 1) || (f === 0 && b === 2)
  }
];

function countMatch(picked, drawn) {
  const set = new Set(drawn);
  return picked.reduce((sum, n) => sum + (set.has(n) ? 1 : 0), 0);
}

function checkTicket(type, ticket, draw) {
  const mainHit = countMatch(ticket.main, draw.main);
  const extraHit = countMatch(ticket.extra, draw.extra);
  const rules = type === 'ssq' ? SSQ_RULES : DLT_RULES;
  const hit = rules.find(rule => rule.test(mainHit, extraHit));
  return {
    level: hit ? hit.level : 0,
    name: hit ? hit.name : '未中奖',
    matched: { main: mainHit, extra: extraHit },
    numbers: {
      main: ticket.main.slice(),
      extra: ticket.extra.slice()
    },
    draw: {
      issue: draw.issue,
      date: draw.date,
      main: draw.main.slice(),
      extra: draw.extra.slice()
    }
  };
}

module.exports = { checkTicket, countMatch, SSQ_RULES, DLT_RULES };
