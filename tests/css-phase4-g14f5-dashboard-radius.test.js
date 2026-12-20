// CSS Phase 4 G14f5 — dashboard radius audit. The sheet's
// radius lane is already closed: every border-radius rides
// a token except three fifty-percent circles, which are
// geometry rather than a radius step and stay literal with
// why-comments at their sites. This slice accounts the
// census site by site and pins it shut.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('dashboard.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const count = (re) => (css.match(re) || []).length;
// The radius-none reset ends at the closing brace with no
// semicolon, so the value census accepts either ending.
const radii = [...css.matchAll(/border-radius\s*:\s*([^;{}]+)[;}]/g)]
  .map((m) => m[1].trim());

test('G14f5: radius census exact, token rides plus circles', () => {
  assert.equal(radii.length, 146);
  const census = {};
  for (const value of radii) census[value] = (census[value] || 0) + 1;
  assert.deepEqual(census, {
    'var(--radius-xs)': 57,
    'var(--radius-sm)': 21,
    'var(--radius-pill)': 16, /* slot2-css-1926 spinner ring */
    'var(--radius-6)': 13,
    'var(--radius-lg)': 11,
    'var(--radius-4)': 9,
    'var(--radius-16)': 5,
    'var(--radius-md)': 5,
    'var(--ds-radius)': 3,
    '50%': 3,
    'var(--radius-9)': 1,
    'var(--radius-3)': 1,
    'var(--radius-none)': 1,
  });
});

test('G14f5: no literal px radius and no corner longhand', () => {
  assert.equal(radii.filter((v) => /\dpx/.test(v)).length, 0);
  assert.equal(count(/border-(?:top|bottom)-(?:left|right)-radius/g), 0);
  // Every non-circle value is a single token read.
  for (const value of radii) {
    if (value !== '50%') assert.match(value, /^var\(--[\w-]+\)$/);
  }
});

test('G14f5: the three circles are the pinned dot sites', () => {
  for (const selector of ['.acquisition-roi-empty-icon',
    '.channel-color-dot',
    '#totalInstallationSection .total-install-dot']) {
    assert.match(css, new RegExp(
      `${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{[^}]*border-radius: 50%;`));
  }
  // Each circle carries its why-comment in the sheet.
  assert.equal((raw.match(/G14f5: fifty percent is circle geometry/g) || []).length, 3);
});

test('G14f5: every ridden step is named once in tokens', () => {
  const steps = {
    '--radius-3': '3px', '--radius-4': '4px', '--radius-6': '6px',
    '--radius-xs': '8px', '--radius-9': '9px', '--radius-sm': '10px',
    '--ds-radius': '12px', '--radius-md': '14px',
    '--radius-16': '16px', '--radius-lg': '18px',
    '--radius-pill': '999px', '--radius-none': '0',
  };
  for (const [name, value] of Object.entries(steps)) {
    assert.equal((tokens.match(new RegExp(`${name}:`, 'g')) || []).length, 1, name);
    assert.match(tokens, new RegExp(`${name}: ${value};`), name);
  }
});

test('G14f5: sheet fences unmoved by the audit', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 19);
  assert.equal(count(/overflow-wrap: anywhere/g), 369);
  // G14f7 re-pin: twenty-four px rides add twenty-four var reads.
  assert.equal(count(/var\(--/g), 2586 /* slot2-css-1926: +14 var reads */) // receipt-unify pill 30 + tap inset: +4 var reads; // slot4 focus ring: two inset rings read border-width-3 + colour // slot4 intrinsic rows: two single-token reserves become calc sums // slot4 badge pairs: eight surface reads in the 60% mixes // G14h8: geometry rides add twelve var reads // G14h8: geometry rides add twelve var reads
});
