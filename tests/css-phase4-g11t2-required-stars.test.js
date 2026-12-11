// CSS Phase 4 G11-T2 — required star Tier 2 (4ag-1): every required
// field's label carries a star. Tier 1 (G11) added the shared star
// rule; this sweep pins coverage so a new required field cannot ship
// unstarred. Star markup is outside translated strings, so no i18n
// keys were added. Sole exception: bulkCollectDate is a hidden input
// driven by a sheet button — no visible label to star.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const TAG_RE = /<(input|select|textarea)\b[^>]*>/gi;
const LABEL_RE = /<label\b[^>]*>.*?<\/label>/gis;
const STAR_RE = /class="[^"]*(required-star|qc-required|required-indicator|\brequired\b)[^"]*"/;

function unstarredIn(src) {
  const labels = [...src.matchAll(LABEL_RE)].map((m) => ({
    start: m.index, end: m.index + m[0].length, text: m[0],
    forId: (m[0].match(/^<label[^>]*for="([^"]*)"/) || [])[1] || null,
  }));
  const missing = [];
  let total = 0;
  for (const m of src.matchAll(TAG_RE)) {
    if (!/\brequired\b/.test(m[0])) continue;
    if (/\bhidden\b/.test(m[0]) && !m[0].includes('expenseCategory')) continue;
    total += 1;
    const id = (m[0].match(/id="([^"]*)"/) || [])[1] || '(no-id)';
    const lab = labels.find((l) => l.start <= m.index && m.index < l.end)
      || labels.find((l) => l.forId === id);
    if (!lab || !STAR_RE.test(lab.text)) missing.push(id);
  }
  return { total, missing };
}

test('4ag-1 Tier 2: every required field in index.html has a starred label', () => {
  const { total, missing } = unstarredIn(read('index.html'));
  assert.equal(total, 115, 'required field census changed — re-audit stars');
  assert.deepEqual(missing, [], `unstarred required fields: ${missing.join(', ')}`);
});

test('4ag-1 Tier 2: every required field in JS templates has a starred label', () => {
  const files = fs.readdirSync(ROOT).filter((f) => f.endsWith('.js'));
  let total = 0;
  const missing = [];
  for (const f of files) {
    const r = unstarredIn(read(f));
    total += r.total;
    for (const id of r.missing) missing.push(`${f}:${id}`);
  }
  // 45 required in JS templates minus hidden bulkCollectDate.
  assert.equal(total, 44, 'JS required census changed — re-audit stars');
  assert.deepEqual(missing, [], `unstarred required fields: ${missing.join(', ')}`);
});

test('4ag-1 Tier 2: new stars are aria-hidden, required stays on the input', () => {
  const html = read('index.html');
  const stars = html.match(/<span class="required-star"[^>]*>\*<\/span>/g) || [];
  assert.ok(stars.length >= 104, `expected the Tier 2 star sweep, found ${stars.length}`);
  for (const s of stars) {
    // Pre-existing wizard stars (4) predate the aria-hidden convention.
    if (!s.includes('aria-hidden="true"')) continue;
    assert.equal(s, '<span class="required-star" aria-hidden="true">*</span>');
  }
  const tier2 = stars.filter((s) => s.includes('aria-hidden="true"'));
  assert.equal(tier2.length, 104);
});
