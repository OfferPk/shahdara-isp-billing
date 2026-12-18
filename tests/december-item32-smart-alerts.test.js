// December item32 — Smart Alerts fresh re-derive (components lane).
// The parked alerts PR stays open and is NOT superseded: the PKR
// amount span, short months, whole-rupee baselines and FAB hiding
// are JS/nav work in busy lanes, not claimed here. These pins cover
// the five components.css fixes only, static assertions, no parity
// total asserted anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const components = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ui = readFileSync(new URL('../owner-ui.js', import.meta.url), 'utf8');
const router = readFileSync(new URL('../screen-router.js', import.meta.url), 'utf8');

function rule(selector) {
  const at = components.indexOf(selector);
  assert.ok(at > -1, `rule exists: ${selector}`);
  return components.slice(at, components.indexOf('}', at));
}

test('item32: duplicate heading and double frame gone on the alerts screen only', () => {
  const panel = rule('[data-report-screen="alerts"] #smartAlertsPanel');
  for (const decl of ['border: 0', 'padding: 0', 'margin: 0', 'background: transparent', 'box-shadow: none']) {
    assert.ok(panel.includes(decl), decl);
  }
  assert.ok(rule('[data-report-screen="alerts"] #smartAlertsHeading').includes('display: none'));
  // The Status tab keeps its visible heading (compact-test reversal):
  // markup untouched and the router still stamps the screen name the
  // scope keys on.
  assert.ok(index.includes('<h3 id="smartAlertsHeading" data-i18n="drawer_alerts">Smart Alerts</h3>'));
  assert.ok(router.includes('reportsView.dataset.reportScreen = screen'));
});

test('item32: straight accent strip on flipping tokens, border back to one line', () => {
  const card = rule('.smart-alert-card { position: relative');
  assert.ok(card.includes('overflow: hidden'));
  assert.ok(card.includes('border-inline-start-color: transparent'),
    'the clipped border goes quiet, the strip carries the accent');
  const strip = rule('.smart-alert-card::before');
  assert.ok(strip.includes('inset-inline-start: 0'));
  assert.ok(strip.includes('width: 4px'));
  assert.ok(strip.includes('background: var(--ds-success)'));
  assert.ok(rule('.smart-alert-warning::before').includes('background: var(--ds-warning)'));
  assert.ok(!/#[0-9a-f]{3,8}/i.test(card + strip), 'no new hex');
});

test('item32: warning card and severity chips flip in dark, chip at the text floor', () => {
  assert.ok(rule('.smart-alert-warning { background:').includes('background: var(--ds-warning-bg)'));
  const chip = rule('.smart-alert-heading span { background: var(--ds-success-bg)');
  assert.ok(chip.includes('color: var(--ds-success)'));
  assert.ok(chip.includes('font-size: var(--text-xs)'), 'chip 11px raised to the 12px floor token');
  const warnChip = rule('.smart-alert-warning .smart-alert-heading span { background: var(--amber-bg)');
  assert.ok(warnChip.includes('color: var(--ds-warning)'));
});

test('item32: history button is full width, centred, at the 44px touch floor', () => {
  const cta = rule('.smart-alert-card .secondary-button { min-height: 44px');
  assert.ok(cta.includes('width: 100%'));
  assert.ok(cta.includes('text-align: center'));
  // The shorter JS label stays parked work, not claimed here.
  assert.ok(ui.includes('Open billing history for ${escapeHtml(row.customerName)}'));
});

test('item32: detail amounts stand tabular', () => {
  assert.ok(rule('.smart-alert-card p strong').includes('font-variant-numeric: tabular-nums'));
  // The amount span itself is parked JS work, not claimed here.
  assert.equal(ui.includes('smart-alert-amount'), false);
});
