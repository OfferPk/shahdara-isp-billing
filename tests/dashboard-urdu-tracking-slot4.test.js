// Slot 4 dashboard Urdu tracking: the nav.css eyebrow reset
// (#2680) covered only .eyebrow. The seventeen tracked labels in
// dashboard.css kept their English letter-spacing in Urdu mode,
// and WebKit applies tracking inside cursive Arabic script,
// breaking the letter joins. home-kpi-label carries translated
// Urdu text, and the phone-width worklist eyebrow rule outranks
// the nav reset on ID specificity. One RTL reset at the sheet
// tail now covers every tracked selector; English tracking and
// all other declarations are untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));

const TRACKED = [
  '.closing-badge',
  '.dashboard-charts-header h3',
  '.dashboard-modal-table th',
  '.briefing-brand-name',
  '.briefing-slip-title',
  '.briefing-sec-title',
  '.sim-kpi-label',
  '.ltv-kpi-label',
  '.modal-section-title',
  '.role-badge',
  '.srv6-stat-label',
  '.home-kpi-label',
  '.home-primary-title',
  '.dashboard-secondary-title',
  '.worklists-card-kpi-label',
  '.staff-perf-kpi-label',
  '#workListModal .worklist-modal-header .eyebrow',
];

test('slot4: RTL reset covers every tracked dashboard label', () => {
  const i = css.indexOf('[dir="rtl"] .closing-badge');
  assert.ok(i >= 0, 'rtl reset present');
  const block = css.slice(i, css.indexOf('}', i));
  assert.match(block, /letter-spacing: normal;/);
  for (const sel of TRACKED) assert.ok(block.includes('[dir="rtl"] ' + sel), sel);
});

test('slot4: fence - no tracked selector escapes the reset', () => {
  // Every letter-spacing declaration outside the reset names a
  // selector that the reset list covers, so a new tracked label
  // fails here until it joins the reset.
  const resetAt = css.indexOf('[dir="rtl"] .closing-badge');
  const before = css.slice(0, resetAt);
  const trackedRules = [...before.matchAll(/([^{}]+)\{[^{}]*letter-spacing\s*:[^{}]*\}/g)]
    .map((m) => m[1].trim().split(';').pop().trim());
  assert.equal(trackedRules.length, TRACKED.length);
  for (const sel of trackedRules) assert.ok(TRACKED.includes(sel), sel);
});

test('slot4: English tracking declarations unchanged in count', () => {
  const values = [...css.matchAll(/letter-spacing\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.equal(values.length, 18);
  assert.equal(values.filter((v) => v === 'normal').length, 1);
  assert.equal(values.filter((v) => v.endsWith('em')).length, 13);
});
