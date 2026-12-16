// G13q3: border width spelling rides --border-width (exact 1px).
// CSS Phase 4 G31g — small motion + contrast tail 3. Census at
// base: every transition in the nine small sheets already rides a
// motion token, the only literal durations are progress indicators
// (loading slide), no will-change, and every sheet has forced-colors
// and prefers-contrast tails. The leftover colour-alone families
// were the bulk added badge, the bog chip, the screen-router count,
// today, overdue and note badges, and the toast countdown bar;
// they join the existing tails. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const blocks = (css, re) => [...css.matchAll(re)].map((m) => m[1]).join('\n');
const forced = (f) => blocks(strip(read(f)), /@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g);
const contrast = (f) => blocks(strip(read(f)), /@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}/g);

test('G31g: bulk added badge gains both contrast edges', () => {
  // G13p1: width spelling rides --border-width (exact 1px); intent unchanged.
  assert.match(forced('bulk-collect.css'), /\.bc-badge \{ border: var\(--border-width\) solid CanvasText; \}/);
  assert.match(contrast('bulk-collect.css'), /\.bc-badge \{ border: var\(--border-width\) solid var\(--muted\); \}/);
});

test('G31g: bog chip joins the ci chip in both tails', () => {
  assert.match(forced('customer-import.css'), /\.ci-chip, \.bog-chip,/);
  // G13p4: width spelling rides --border-width (exact 1px).
  assert.match(contrast('customer-import.css'), /\.ci-chip, \.bog-chip \{ border: var\(--border-width\) solid currentColor; \}/);
});

test('G31g: screen-router badges gain a forced-colors edge', () => {
  const tail = forced('screen-router.css');
  for (const cls of ['collapsible-badge', 'home-today-badge', 'overdue-item-badge',
    'pkr-note-chip', 'pkr-note-remainder']) {
    assert.match(tail, new RegExp('\\.' + cls + '(?=[,\\s{])'), cls);
  }
  assert.match(tail, /border: var\(--border-width\) solid CanvasText;/);
});

test('G31g: screen-router badges gain a prefers-contrast edge', () => {
  const tail = contrast('screen-router.css');
  for (const cls of ['collapsible-badge', 'home-today-badge', 'overdue-item-badge',
    'pkr-note-chip', 'pkr-note-remainder']) {
    assert.match(tail, new RegExp('\\.' + cls + '(?=[,\\s{])'), cls);
  }
  assert.match(tail, /border: var\(--border-width\) solid var\(--muted\);/);
});

test('G31g: toast countdown bar edged; motion census unchanged', () => {
  assert.match(forced('ui-feedback.css'), /\.tsx-progress \{ border-top: var\(--border-width-2\) solid CanvasText; \}/ /* G13q8: exact accent token */);
  const lane = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
    'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
    'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
  for (const f of lane) {
    const css = strip(read(f));
    assert.ok(!/transition:[^;]*\d(\.\d+)?(ms|s)\b/.test(css), f);
    assert.ok(!css.includes('will-change'), f);
    assert.ok(css.includes('@media (forced-colors: active)'), f);
    assert.ok(css.includes('@media (prefers-contrast: more)'), f);
  }
});
