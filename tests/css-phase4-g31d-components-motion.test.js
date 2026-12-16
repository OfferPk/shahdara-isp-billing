// CSS Phase 4 G31d — motion + contrast tail, components lane.
// Census at base: every transition already rode a motion token
// except the forecast thermo fill (literal duration); one pulse
// keyframe (global reduced-motion kill in styles.css); backdrop
// blur only on the glass pair (reduced-transparency done in
// G31b); faded rows unfaded under prefers-contrast in G31b, the
// calendar indicator not; forced-colors edge covered .ds-status
// alone while the shared status base carries twenty-two sibling
// badge classes and .ds-chip beside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const FAMILY = ['ticket-status-badge', 'ticket-warning-badge', 'fix-collect-badge',
  'sla-badge', 'wallet-ledger-badge', 'void-badge', 'channel-lock-note',
  'advance-badge', 'archived-badge', 'split-badge', 'free-connection-badge',
  'prepaid-until-badge', 'suspension-shield-badge', 'star-timely-payer-badge',
  'mac-oui-badge', 'loyalty-badge', 'same-name-badge', 'shop-aging-badge',
  'shop-aging-remind-pill', 'month-end-wizard-status', 'sla-vip-badge',
  'register-advance-badge', 'commission-badge', 'ds-chip'];

function blocks(re) {
  return [...css.matchAll(re)].map((m) => m[1]).join('\n');
}

test('G31d: no literal transition duration remains', () => {
  assert.doesNotMatch(css, /transition:[^;]*\b\d*\.?\d+m?s\b/);
  assert.match(css, /\.fcst-thermo-fill \{[^}]*transition: width calc\(var\(--motion-slow\) \* 2\) ease;/);
});

test('G31d: forced-colors edge covers the whole status family', () => {
  const forced = blocks(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g);
  for (const cls of FAMILY) {
    assert.match(forced, new RegExp('\\.' + cls + '(?=[,\\s{])'), cls);
  }
  assert.match(forced, /border: var\(--border-width\) solid CanvasText;/); // G13z9: width rides exact token
});

test('G31d: pending/overdue dashed, pressed chip Highlight outline', () => {
  const forced = blocks(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g);
  assert.match(forced, /\.ds-status--baqaya, \.ds-status--overdue,\s*\.ds-chip--pending, \.ds-chip--overdue \{ border-style: dashed; \}/);
  assert.match(forced, /\.ds-chip\[aria-pressed="true"\] \{ outline: 2px solid Highlight; outline-offset: 1px; \}/);
});

test('G31d: prefers-contrast muted edge on the same family', () => {
  const contrast = blocks(/@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}/g);
  for (const cls of FAMILY) {
    assert.match(contrast, new RegExp('\\.' + cls + '(?=[,\\s{])'), cls);
  }
  assert.match(contrast, /border: var\(--border-width\) solid var\(--muted\);/); // G13z9: width rides exact token
});

test('G31d: prefers-contrast unfades the calendar indicator', () => {
  const contrast = blocks(/@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}/g);
  assert.match(contrast, /::-webkit-calendar-picker-indicator \{ opacity: 1; \}/);
  // Normal themes keep the dimmed indicator and one pulse keyframe.
  assert.match(css, /::-webkit-calendar-picker-indicator \{\s*opacity: \.65;/);
  assert.deepEqual([...css.matchAll(/@keyframes ([\w-]*pulse[\w-]*)/g)].map((m) => m[1]), ['ds-pulse']);
});
