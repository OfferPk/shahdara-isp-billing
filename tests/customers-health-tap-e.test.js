/**
 * customers-health-tap-e.test.js — Customers E health/tap batch.
 * At 360px the long health label (Strong/Mixed recorded indicators)
 * held flex-none, so the tenure pill ellipsised and the Delete
 * button was pushed past the card edge. The health pill now
 * shrinks and wraps inside its own pill, tenure never clips, and
 * the small Customers controls reach a 44px tap target (visual
 * sizes recorded by the user stay, hit areas grow). Intrinsic
 * scroll estimates are rebound to the fresh harness measure
 * (en/ur 360px pattern-fake: not-set 156/160, paid 180/184,
 * due 235/239, archived 260/264).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const components = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const uiFeedback = readFileSync(new URL('../ui-feedback.css', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('health pill wraps instead of pushing Delete off the card', () => {
  assert.match(uiFeedback, /\.customer-card-pill-row--spread \.customer-card-health-pill\{[^}]*flex-shrink:1;min-width:0;white-space:normal;overflow:visible\}/);
  assert.match(uiFeedback, /\.customer-card-pill-row--spread \.customer-card-tenure-pill\{flex:none\}/);
});

test('recorded visual sizes keep a 44px hit area', () => {
  assert.match(components, /\.additional-pending-btn::after\{inset:-10px 0\}/);
  assert.match(components, /\.customer-card-delete-btn::after\{inset:-5px\}/);
  assert.match(components, /\.customer-card-action-btn::after\{inset:-4px 0\}/);
  assert.match(components, /\.additional-pending-btn\{flex-shrink:0\}/);
});

test('small Customers controls reach 44px', () => {
  assert.match(styles, /\.pagination-btn \{\n  min-height: 36px;\n  min-width: var\(--btn-min-h\);/);
  assert.match(styles, /#customerPagination #customerPageSize \{ min-height: var\(--btn-min-h\); \}/);
  assert.match(styles, /\.service-filter-toolbar \.customer-filter-button \{ flex: 0 0 auto; min-width: var\(--btn-min-h\); \}/);
  assert.match(components, /\.filter-help \.help-icon\{width:var\(--btn-min-h\);height:var\(--btn-min-h\)\}/);
  assert.match(components, /\.search-help-summary\{display:flex;align-items:center;min-height:var\(--btn-min-h\)\}/);
  assert.match(styles, /\.archived-customers-panel>summary\{min-height:var\(--btn-min-h\);/);
  assert.match(styles, /\.customer-search-clear\{[^}]*width:var\(--btn-min-h\);/);
  assert.match(styles, /padding-inline-end:48px;color:var\(--color-forest-ink\)/);
  assert.match(components, /\.global-search-chip-remove \{\n  flex: 0 0 auto;\n  min-width: var\(--btn-min-h\);/);
});

test('dark Risk health pill keeps its amber identity', () => {
  assert.match(components, /\[data-theme=dark\] \.health-risk\.customer-card-health-pill\{background:var\(--color-pending-bg\);color:var\(--color-pending\);border-color:var\(--dk-line\)\}/);
});

test('intrinsic scroll estimates rebound to fresh measure', () => {
  assert.match(styles, /\.customer-item \{ content-visibility: auto; contain-intrinsic-size: auto 158px; \}/);
  assert.match(styles, /\.customer-item\.customer-card--paid \{ contain-intrinsic-size: auto 182px; \}/);
  assert.match(styles, /\.customer-item\.customer-card--due \{ contain-intrinsic-size: auto 237px; \}/);
  assert.match(styles, /\.customer-item\.archived-customer-item \{ content-visibility: auto; contain-intrinsic-size: auto 262px; \}/);
});
