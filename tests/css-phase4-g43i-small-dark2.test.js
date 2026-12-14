// CSS Phase 4 G43i — small sheets dark tail 2.
// Remaining census of the nine small sheets after G43h: every other
// non-flipping foreground already carries an in-sheet or
// dark-contrast twin, and the white-on-solid pairs (danger,
// WhatsApp, toast) read correctly in both themes. Four stragglers
// remained, all white text stranded on a fill that flips bright
// in dark: the bulk calendar selected day, the profile edit
// button, and the overdue collect link. (The Quick Collect undo
// red already carries a dark-contrast twin by id.) Dark twins ride flipping
// tokens; light rules untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const bulk = strip(read('bulk-collect.css'));
const feedback = strip(read('ui-feedback.css'));
const router = strip(read('screen-router.css'));
const darkContrast = strip(read('dark-contrast.css'));
const tokens = strip(read('tokens.css'));
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('G43i: quick-collect undo dark twin already lives in dark-contrast', () => {
  assert.ok(bulk.includes('#quickCollectUndoBtn { border-color: var(--color-overdue); color: var(--color-overdue); }'));
  assert.ok(darkContrast.includes('[data-theme="dark"] #quickCollectUndoBtn'));
  assert.ok(!bulk.includes('[data-theme="dark"] #quickCollectUndoBtn'));
});

test('G43i: bulk calendar selected day takes dark ink in dark', () => {
  assert.ok(bulk.includes('[data-theme="dark"] .bc-cal-day.is-selected { color: var(--dk-bg); }'));
  assert.ok(bulk.includes('.bc-cal-day.is-selected { background: var(--qc-mint-strong-text); color: var(--white);'));
});

test('G43i: profile edit button takes dark ink and accent hover in dark', () => {
  assert.ok(feedback.includes('[data-theme="dark"] #editProfileButton.profile-edit-button:not([hidden]) { color: var(--dk-bg); }'));
  assert.ok(feedback.includes('[data-theme="dark"] #editProfileButton.profile-edit-button:hover { background: var(--dk-accent); border-color: var(--dk-accent); }'));
  assert.ok(feedback.includes('background: var(--green); color: var(--white);'));
});

test('G43i: overdue collect link takes dark ink and accent hover in dark', () => {
  assert.ok(router.includes('[data-theme="dark"] .overdue-collect-link {\n  background: var(--ds-brand);\n  color: var(--dk-bg);'));
  assert.ok(router.includes('[data-theme="dark"] .overdue-collect-link:hover {\n    background: var(--dk-accent);'));
  assert.ok(!router.includes('[data-theme="dark"] .overdue-collect-link {\n  background: var(--ds-brand);\n  color: var(--white);'));
});

test('G43i: tokens used stay defined', () => {
  for (const t of ['--ds-danger', '--dk-bg', '--dk-accent', '--ds-brand']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
  }
});
