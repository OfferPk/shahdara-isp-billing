// CSS Phase 4 G43k — dashboard dark tail 3.
// Remaining non-flipping accents dark-contrast.css does not cover:
// active worklist badge (dark surface text on accent fill), OTDR
// slider accent, chart-action hover wash, and the collect /
// customer / closing primary-action hover borders. Dark twins ride
// flipping tokens; light rules untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('G43k: active worklist badge fill flips to green in dark', () => {
  assert.ok(css.includes('[data-theme="dark"] .worklist-tab-btn.active .worklist-tab-badge { background: var(--green); }'));
  assert.ok(css.includes('.worklist-tab-btn.active .worklist-tab-badge'));
});

test('G43k: OTDR slider accent flips to green in dark', () => {
  assert.ok(css.includes('[data-theme="dark"] .otdr-range-slider { accent-color: var(--green); }'));
});

test('G43k: chart-action hover wash flips to green in dark', () => {
  assert.ok(css.includes('[data-theme="dark"] .chart-action-link:hover { background: color-mix(in srgb, var(--green) 14%, transparent); }'));
});

test('G43k: primary-action hover borders flip in dark', () => {
  assert.ok(css.includes('[data-theme="dark"] .primary-action-collect:hover { border-color: var(--green); }'));
  assert.ok(css.includes('[data-theme="dark"] .primary-action-customer:hover { border-color: var(--color-info-strong); }'));
  assert.ok(css.includes('[data-theme="dark"] .primary-action-closing:hover { border-color: var(--ds-strip-purple); }'));
});

test('G43k: tokens used stay defined and no new hex enters dashboard.css', () => {
  for (const t of ['--green', '--color-info-strong', '--ds-strip-purple']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
  }
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []); // G13k2: print ink respelled rgb()/black, dashboard hex census zero
});
