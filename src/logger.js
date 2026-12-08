'use strict';

const config = require('./config');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function emit(level, msg, fields) {
  if (LEVELS[level] < LEVELS[config.logLevel]) return;
  const record = { ts: new Date().toISOString(), level, msg, ...(fields || {}) };
  const line = JSON.stringify(record);
  if (level === 'error') process.stderr.write(line + '\n');
  else process.stdout.write(line + '\n');
}

function makeLogger(base) {
  return {
    debug: (msg, fields) => emit('debug', msg, { ...base, ...fields }),
    info: (msg, fields) => emit('info', msg, { ...base, ...fields }),
    warn: (msg, fields) => emit('warn', msg, { ...base, ...fields }),
    error: (msg, fields) => emit('error', msg, { ...base, ...fields })
  };
}

module.exports = { ...makeLogger({}), child: makeLogger };
