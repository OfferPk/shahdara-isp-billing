// CSS Phase 4 G13n5 — dashboard z (dashboard.css only).
// Census at base: 2 z-index declarations, both literal — the
// sticky charts tabs at 2 and the modal-table header at 1.
// G13m3 named --z-2 for the small lane at exactly 2, defined
// once and never redefined for dark, so the tabs site rides
// it at the identical value — visual no-op in both themes,
// no new token, no new hex, parity untouched. The header z 1
// has no exact token (no --z-1 exists; the named layer scale
// starts far above) and stays literal until a tokens.css
// slice names it — disclosed, not approximated.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const dash = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const decls = (prop) => [...dash.matchAll(new RegExp(prop + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G13n5-1: --z-2 defined once at exactly 2, --z-1 named', () => {
  const defs = [...tokens.matchAll(/--z-2\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.deepEqual(defs, ['2']);
  // G13r9 named --z-1 at the header's rendered value; the
  // dashboard consumer slice rides it next.
  assert.ok(tokens.includes('--z-1: 1;'));
});

test('G13n5-2: z census — both sites ride tokens', () => {
  // G13s2: the header step rides --z-1 (G13r9 naming).
  assert.deepEqual(decls('z-index').sort(), ['var(--z-1)', 'var(--z-2)']);
});

test('G13n5-3: sticky tabs site rides --z-2, sticky kept', () => {
  assert.ok(dash.includes('.dashboard-charts-tabs {'));
  const block = dash.split('.dashboard-charts-tabs {')[1].split('}')[0];
  assert.ok(block.includes('position: sticky;'));
  assert.ok(block.includes('z-index: var(--z-2);'));
});

test('G13n5-4: header z rides --z-1, sticky kept', () => {
  // G13s2: exact-value token, identical rendered step.
  const block = dash.split('.dashboard-modal-table th {')[1].split('}')[0];
  assert.ok(block.includes('position: sticky;'));
  assert.ok(block.includes('z-index: var(--z-1);'));
});

test('G13n5-5: no hex, important census unmoved', () => {
  const distinct = new Set((dash.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []);
  assert.equal((dash.match(/!important/g) || []).length, 19);
});
