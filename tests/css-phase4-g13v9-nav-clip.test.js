// CSS Phase 4 G13v9 — nav clip close audit. The break-word-only
// family was exhausted earlier; this audit walked the remaining
// base container/prose rules that carried no overflow-wrap at
// all and gave twelve of them anywhere so a long unbroken word
// wraps inside its sheet, panel, slide, card or table instead
// of pushing the layout sideways. Buttons, icons, badges,
// inputs and the nowrap/ellipsis lines stay as designed.
// No new hex, CRLF kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('nav.css');
const nav = strip(raw);
const rule = (sel) => {
  const i = nav.indexOf(sel + ' {');
  assert.ok(i >= 0, sel);
  return nav.slice(i, nav.indexOf('}', i));
};

test('G13v9: sheet and palette containers wrap anywhere', () => {
  for (const sel of ['#profileSectionSheet', '.mobile-action-sheet', '.command-palette-results']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13v9: wizard and route containers wrap anywhere', () => {
  for (const sel of ['.wizard-slide', '.wizard-highlight-dues', '.route-visit-history']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13v9: tables and pending header wrap anywhere', () => {
  for (const sel of ['.van-stock-table', '.optical-breakdown-table', '#pendingActionsModal .pending-actions-header']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13v9: media-scoped summary, conflict and brand lines wrap anywhere', () => {
  for (const sel of ['.summary-card', '.conflict-actions-group', '.brand-copy h1']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13v9: census — close audit, lane band', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
  assert.equal(nav.split('!important').length - 1, 11);
  assert.equal(raw.split('\r\n').length - 1, 309);
});
