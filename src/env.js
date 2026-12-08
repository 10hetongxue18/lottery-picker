'use strict';

const fs = require('node:fs');
const path = require('node:path');

function parseLine(line) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  const eq = trimmed.indexOf('=');
  if (eq === -1) return null;
  const key = trimmed.slice(0, eq).trim().replace(/^export\s+/, '');
  if (!key) return null;
  let value = trimmed.slice(eq + 1).trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1);
  }
  return { key, value };
}

function loadEnv(filePath) {
  const target = filePath || path.resolve(__dirname, '..', '.env');
  let content;
  try {
    content = fs.readFileSync(target, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return false;
    return false;
  }
  content.split(/\r?\n/).forEach(line => {
    const parsed = parseLine(line);
    if (!parsed) return;
    if (process.env[parsed.key] === undefined) {
      process.env[parsed.key] = parsed.value;
    }
  });
  return true;
}

module.exports = { loadEnv, parseLine };
