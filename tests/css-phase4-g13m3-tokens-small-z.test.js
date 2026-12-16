// CSS Phase 4 G13m3 — tokens small z.
// The small sheets carried 6 z-index literals (2 / 5 / 6 / 9 /
// 20 local stacking steps, plus the profile sticky-save bar
// at 1030 below the bottom nav) with no exact token step —
// the named scale was nav/sticky/modal/toast only. Those exact
// values are now named --z-* on the numeric pattern the radius
// scale uses, defined once and never redefined for dark, and
// every site rides its token at the identical value — visual
// no-op in both themes. The toast stack already rode
// --z-toast. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const sheets = Object.fromEntries(SMALL.map((f) => [f, strip(read(f))]));
const lane = Object.values(sheets).join('\n');
const tokens = strip(read('tokens.css'));

const SCALE = { '--z-2': '2', '--z-5': '5', '--z-6': '6',
  '--z-9': '9', '--z-20': '20', '--z-1030': '1030' };

test('G13m3-1: z scale defined once at exact values, never redefined', () => {
  for (const [name, value] of Object.entries(SCALE)) {
    assert.equal(tokens.split(name + ':').length - 1, 1, name);
    assert.ok(tokens.includes(`${name}: ${value};`), name);
  }
  // The named layer scale is unmoved.
  for (const decl of ['--z-nav: 1050;', '--z-sticky: 200;',
    '--z-modal: 1060;', '--z-toast: 1090;']) {
    assert.ok(tokens.includes(decl), decl);
  }
});

test('G13m3-2: no z literal remains in the small lane', () => {
  assert.equal((lane.match(/z-index:\s*[0-9]/g) || []).length, 0);
  assert.equal((lane.match(/z-index:/g) || []).length, 7);
});

test('G13m3-3: each site rides its exact token', () => {
  assert.ok(sheets['payments-list.css']
    .includes('.tx-filter-help-tip[open] > .transaction-filter-help'));
  assert.ok(sheets['payments-list.css'].includes('z-index: var(--z-6);'));
  assert.ok(sheets['profile-ui.css'].includes('z-index: var(--z-1030);'));
  assert.ok(sheets['profile-ui.css'].includes('z-index: var(--z-5);'));
  assert.ok(sheets['screen-router.css'].includes('z-index: var(--z-20);'));
  assert.ok(sheets['ui-feedback.css'].includes('z-index: var(--z-9);'));
  assert.ok(sheets['ui-feedback.css'].includes('z-index: var(--z-2);'));
  assert.ok(sheets['ui-feedback.css'].includes('z-index: var(--z-toast);'));
});

test('G13m3-4: sticky-save stays below the bottom nav layer', () => {
  const num = (name) => Number(tokens.match(
    new RegExp(name.replace(/-/g, '\\-') + ':\\s*([0-9]+);'))[1]);
  assert.ok(num('--z-1030') < num('--z-nav'));
  assert.ok(num('--z-20') < num('--z-sticky'));
});

test('G13m3-5: no new hex in the edited sheets', () => {
  for (const f of ['payments-list.css', 'profile-ui.css',
    'screen-router.css', 'ui-feedback.css']) {
    assert.equal((sheets[f].match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0, f);
  }
});
