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

const activeRe = /<!--\s*SYNC:ACTIVE\s*-->/i;
const markerRe = /<!--\s*SYNC:([a-zA-Z0-9_-]+)\s*-->([\s\S]*?)<!--\s*\/SYNC:\1\s*-->/g;

const activeSources = listHtml('source').filter((f) =>
  activeRe.test(fs.readFileSync(f, 'utf8'))
);

if (activeSources.length === 0) {
  console.log('No source HTML has <!--SYNC:ACTIVE-->');
  process.exit(0);
}

const values = new Map();
const srcHtml = fs.readFileSync(activeSources[0], 'utf8');
let m;
while ((m = markerRe.exec(srcHtml)) !== null) {
  values.set(m[1], m[2]);
}
console.log('Source:', activeSources[0], '| Keys:', [...values.keys()].join(', '));

let updatedCount = 0;
for (const tf of listHtml('target')) {
  const html = fs.readFileSync(tf, 'utf8');
  if (!activeRe.test(html)) continue;
  let changed = false;
  const next = html.replace(markerRe, (full, key, oldVal) => {
    if (!values.has(key)) return full;
    const newVal = values.get(key);
    if (newVal === oldVal) return full;
    changed = true;
    return `<!--SYNC:${key}-->${newVal}<!--/SYNC:${key}-->`;
  });
  if (changed) {
    fs.writeFileSync(tf, next, 'utf8');
    console.log('Updated:', tf);
    updatedCount++;
  }
}
console.log('Done. Updated files:', updatedCount);
