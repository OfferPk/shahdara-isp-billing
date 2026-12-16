// CSS Phase 4 G31h — nav motion + contrast tail. Census at base:
// nav was the last lane (besides styles) with bare transition
// durations; every one now rides an exact calc multiple of the
// motion scale (value-identical, dashboard/components precedent).
// Animation literals stay: pullSpin/spin-icon are progress
// indicators and pulse-warn is the pinned warning pulse. Colour-
// alone count badges join the forced-colors / prefers-contrast
// edges. No new hex; CRLF preserved.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const navRaw = read('nav.css');
const nav = strip(navRaw);
const tokens = read('tokens.css');
const blocks = (re) => [...nav.matchAll(re)].map((m) => m[1]).join('\n');
const forced = blocks(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g);
const contrast = blocks(/@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}/g);

test('G31h: no bare transition duration remains in nav', () => {
  assert.ok(!/transition:[^;]*\d(\.\d+)?(ms|s)\b/.test(nav),
    'every nav transition rides a motion token');
  assert.ok(!/\b0\.(1|18|22|25|26|28|3)s\b/.test(nav),
    'no literal off-scale duration left');
});

test('G31h: calc multiples are exact against the motion scale', () => {
  assert.match(tokens, /--motion-med:\s*150ms;/);
  assert.match(tokens, /--motion-slow:\s*200ms;/);
  const want = [
    ['calc(var(--motion-slow) / 2)', 8],      // 100ms
    ['calc(var(--motion-med) * 1.2)', 9],     // 180ms
    ['calc(var(--motion-slow) * 1.1)', 5],    // 220ms
    ['calc(var(--motion-slow) * 1.25)', 8],   // 250ms
    ['calc(var(--motion-slow) * 1.3)', 1],    // 260ms
    ['calc(var(--motion-slow) * 1.4)', 2],    // 280ms
    ['calc(var(--motion-slow) * 1.5)', 1],    // 300ms
  ];
  for (const [expr, n] of want) {
    assert.equal(nav.split(expr).length - 1, n, expr);
  }
});

test('G31h: animation literals and reduced-motion tails unchanged', () => {
  assert.match(nav, /animation: pullSpin 0\.75s linear infinite;/);
  assert.match(nav, /animation: spin-icon 1s infinite linear;/);
  assert.equal((nav.match(/animation: pulse-warn/g) || []).length, 3);
  assert.equal((nav.match(/@media \(prefers-reduced-motion: reduce\)/g) || []).length, 6);
  assert.ok(!nav.includes('will-change'), 'no will-change in nav');
});

test('G31h: count badges gain a forced-colors edge', () => {
  for (const cls of ['bottom-nav-badge', 'nav-drawer-badge', 'tab-count-pill',
    'queue-badge', 'topbar-pending-badge', 'more-menu-badge', 'probe-status-pill']) {
    assert.match(forced, new RegExp('\\.' + cls + '(?=[,\\s{])'), cls);
  }
  assert.match(forced, /border: var\(--border-width\) solid CanvasText;/);
});

test('G31h: count badges gain a prefers-contrast edge; hex/CRLF census', () => {
  for (const cls of ['bottom-nav-badge', 'nav-drawer-badge', 'tab-count-pill',
    'queue-badge', 'topbar-pending-badge', 'more-menu-badge', 'probe-status-pill']) {
    assert.match(contrast, new RegExp('\\.' + cls + '(?=[,\\s{])'), cls);
  }
  assert.match(contrast, /border: var\(--border-width\) solid currentColor;/);
  const hex = new Set(nav.match(/#[0-9a-fA-F]{3,8}\b/g) || []);
  assert.equal(hex.size, 0, 'nav hex census zero'); // G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0
  assert.equal((navRaw.match(/\r\n/g) || []).length, 309, 'CRLF preserved');
});
