// CSS Phase 4 G13cp — dashboard dark/rgba tail 7
// (dashboard.css only). Census after G13ck: 22 rgba literals.
// The stable-token route is exhausted and stays disclosed:
// every remaining hue either has no token at its exact value
// (deep-green shadow, primary-action accents) or its token
// flips in dark with no dark twin to catch it (daily-closing
// info pair, whose token dark value is a pale tint). Naming
// those hues is a tokens.css decision, outside this lane.
// This slice respells the last 22 literals (plus the two solid
// installation rgb() sites) in modern CSS Color 4 alpha
// syntax, rgb(R G B / N%), value-identical in both themes,
// so the rgba census reaches zero with no new hex and no
// rendering change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

test('G13cp-1: no rgba() literal remains in dashboard.css', () => {
  assert.ok(!css.includes('rgba('));
});

test('G13cp-2: all 22 sites ride modern alpha syntax at the same alphas', () => {
  const sites = [...css.matchAll(/rgb\((\d+) (\d+) (\d+) \/ (\d+(?:\.\d+)?)%\)/g)];
  assert.equal(sites.length, 22);
  const byHue = {};
  for (const m of sites) {
    const hue = `${m[1]},${m[2]},${m[3]}`;
    (byHue[hue] ||= []).push(Number(m[4]));
  }
  for (const k of Object.keys(byHue)) byHue[k].sort((a, b) => a - b);
  assert.deepEqual(byHue, {
    '22,52,43': [4, 4, 4, 5, 6, 8, 4].sort((a, b) => a - b),
    '37,99,235': [5, 22],
    '77,166,134': [15, 18, 30],
    '13,110,163': [12, 30],
    '13,148,136': [12, 30],
    '56,189,248': [18, 30],
    '167,139,250': [18, 30],
    '110,231,183': [18, 30],
  });
});

test('G13cp-3: migrated rules keep their geometry and properties', () => {
  for (const s of [
    'box-shadow: 0 2px 8px rgb(22 52 43 / 4%);',
    'background: linear-gradient(155deg, rgb(37 99 235 / 5%), var(--surface));',
    'border-color: rgb(13 148 136 / 30%);',
    'background: rgb(110 231 183 / 18%);',
    'color: rgb(13 148 136);',
  ]) assert.ok(css.includes(s), s);
});

test('G13cp-4: decision-needed hues stay literal, disclosed', () => {
  // Daily-closing info token flips in dark with no dark twin in
  // this sheet, so the literal spelling stays until tokens.css
  // names a stable hue; same for the accent/shadow families.
  assert.ok(tokens.includes('--color-info-strong: #d5e2ff;'));
  assert.ok(css.includes('[data-theme="dark"] .summary-daily-closing')); // G13k2: flip-safe dark twin added, literal pair preserved in dark
  assert.ok(css.includes('rgb(77 166 134 / 15%)'));
});

test('G13cp-5: rgba census is zero and no new hex enters', () => {
  const rgba = css.match(/rgba\(/g) || [];
  assert.equal(rgba.length, 0);
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []); // G13k2: print ink respelled rgb()/black, dashboard hex census zero
});
