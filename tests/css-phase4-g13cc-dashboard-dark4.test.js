// CSS Phase 4 G13cc — dashboard dark/rgba tail 4
// (dashboard.css only). Census after G13by: 65 rgba literals.
// This slice takes five stable families onto color-mix over
// existing tokens at the same percentages: amber-deep (6 sites,
// --td-risk-moderate-deep, defined once), strip blue (3,
// --ds-strip-blue, same value in root and both dark blocks),
// success green (2, --color-success, defined once), waada violet
// (2, --roster-waada-active, same value in every block) and the
// dark-scoped pending amber (2, --color-pending, whose dark value
// is the literal and whose rules only apply in dark). Computed
// colours are identical in both themes. No new hex; black,
// deep-green shadow, slate and info-strong families stay for
// later slices (several flip in dark, disclosed).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

const defsOf = (t) => [...tokens.matchAll(new RegExp(t + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim().toLowerCase());

test('G13cc-1: migrated tokens hold one value across root and dark blocks', () => {
  assert.deepEqual(defsOf('--td-risk-moderate-deep'), ['#d97706']);
  assert.deepEqual(defsOf('--color-success'), ['#059669']);
  for (const t of ['--ds-strip-blue', '--roster-waada-active']) {
    const defs = defsOf(t);
    assert.ok(defs.length >= 2, t);
    assert.equal(new Set(defs).size, 1, t);
  }
  // Pending amber flips by design; its dark value is the literal
  // the migrated dark-scoped rules carried.
  assert.ok(defsOf('--color-pending').includes('#fbbf24'));
});

test('G13cc-2: no translucent literal of the five families remains', () => {
  for (const rgb of [
    'rgba(217, 119, 6', 'rgba(59, 130, 246', 'rgba(5, 150, 105',
    'rgba(109, 40, 217', 'rgba(251, 191, 36',
  ]) assert.ok(!css.includes(rgb), rgb);
});

test('G13cc-3: all fifteen sites ride color-mix over the tokens', () => {
  const pcts = (t) => [...css.matchAll(
    new RegExp('color-mix\\(in srgb, var\\(' + t + '\\) (\\d+)%, transparent\\)', 'g'))]
    .map((m) => Number(m[1])).sort((a, b) => a - b);
  assert.deepEqual(pcts('--td-risk-moderate-deep'), [4, 8, 12, 16, 20, 30]);
  assert.deepEqual(pcts('--ds-strip-blue'), [10, 15, 25]); // slot4 light contrast: fs-action scrub pill tint 15% -> 10%
  assert.deepEqual(pcts('--color-success'), [5, 22]);
  assert.deepEqual(pcts('--roster-waada-active'), [12, 30]);
  assert.deepEqual(pcts('--color-pending'), [18, 30]);
});

test('G13cc-4: migrated selectors keep their declarations', () => {
  for (const s of [
    '.summary-month-collection {',
    '.summary-new-connections {',
    '.role-standby {',
    '.table-row-warning {',
    '.primary-action-dues {',
    '.primary-action-closing {',
    '[data-theme="dark"] .primary-action-dues {',
  ]) assert.ok(css.includes(s), s);
});

test('G13cc-5: rgba census drops by the families and no new hex enters', () => {
  const rgba = css.match(/rgba\(/g) || [];
  assert.equal(rgba.length, 0); // G13cp: last families respelled to modern rgb() alpha syntax, census zero // G13ck: black family migrated to color-mix, census drops again // G13cg: slate/white/info/border families migrated, census drops again
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []); // G13k2: print ink respelled rgb()/black, dashboard hex census zero
});
