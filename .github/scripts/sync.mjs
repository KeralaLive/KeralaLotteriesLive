import fs from 'node:fs';
import path from 'node:path';

function listHtml(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name === '.github') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...listHtml(full));
    else if (ent.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const allowedKeys = new Set([
  'status', 'first', 'agent', 'agency', 'place',
  'second', 'third', 'consolation',
  'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'pdf'
]);

const activeRe = /<!--\s*SYNC:ACTIVE\s*-->/i;
const markerRe = /<!--\s*SYNC:([a-zA-Z0-9_-]+)\s*-->([\s\S]*?)<!--\s*\/SYNC:\1\s*-->/g;
const dateModifiedRe = /("dateModified"\s*:\s*")[^"]*(")/g;
const articleModifiedRe = /(property="article:modified_time"\s+content=")[^"]*(")/g;

const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000)
  .toISOString()
  .slice(0, 19) + '+05:30';

const txtPath = path.join('source', 'result.txt');
if (!fs.existsSync(txtPath)) {
  console.log('result.txt not found.');
  process.exit(0);
}

const lines = fs.readFileSync(txtPath, 'utf8').replace(/\r\n/g, '\n').split('\n');
const values = new Map();
let currentKey = null;

for (const line of lines) {
  const match = line.match(/^([a-zA-Z]+)\s*:\s*(.*)$/);
  if (match && allowedKeys.has(match[1].toLowerCase())) {
    currentKey = match[1].toLowerCase();
    values.set(currentKey, match[2].trim());
  } else if (currentKey && line.trim()) {
    const prev = values.get(currentKey) || '';
    values.set(currentKey, prev ? `${prev} ${line.trim()}` : line.trim());
  }
}

for (const [k, v] of [...values.entries()]) {
  if (!v) values.delete(k);
}

console.log('Keys from result.txt:', [...values.keys()].join(', '));
console.log('Timestamp (IST):', istNow);

function applySync(dir) {
  let count = 0;
  for (const file of listHtml(dir)) {
    const html = fs.readFileSync(file, 'utf8');
    if (!activeRe.test(html)) continue;
    let changed = false;
    const next = html.replace(markerRe, (full, key, oldVal) => {
      const k = key.toLowerCase();
      if (!values.has(k)) return full;
      const newVal = values.get(k);
      if (newVal === oldVal) return full;
      changed = true;
      return `<!--SYNC:${key}-->${newVal}<!--/SYNC:${key}-->`;
    });
    if (changed) {
      const stamped = next
        .replace(dateModifiedRe, `$1${istNow}$2`)
        .replace(articleModifiedRe, `$1${istNow}$2`);
      fs.writeFileSync(file, stamped, 'utf8');
      console.log('Updated:', file, '| dateModified:', istNow);
      count++;
    }
  }
  return count;
}

console.log('Done. .in updated:', applySync('source'), '| .vip updated:', applySync('target'));
