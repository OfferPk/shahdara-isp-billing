// CSS Phase 4 G13j0 — small sheets radius/font tail 1.
// Census: border-radius literals have no exact radius
// token, so that family stays literal. The convertible
// font-size literals in ui-feedback.css now use the
// existing text tokens at identical values. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const RAD = new Set([0, 8, 10, 14, 18, 24, 999]);
const TXT = new Set([10, 11, 12, 13, 14, 15, 16, 20, 24, 32]);
const lits = (prop) => SMALL.flatMap((f) => {
  const css = strip(read(f)); const vals = [];
  for (const m of css.matchAll(new RegExp(prop + '\\s*:\\s*([^;{}]+)', 'g'))) {
    for (const x of m[1].matchAll(/(-?[\d.]+)px/g)) vals.push(Number(x[1]));
  }
  return vals;
});

test('G13j0: text tokens carry the converted values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--text-xs: 12px', '--text-tab: 13px',
    '--text-sm: 14px', '--text-card-name: 15px',
    '--text-md: 16px', '--text-lg: 20px']) {
    assert.ok(tokens.includes(t), t);
  }
});

test('G13j0: ui-feedback uses the text tokens', () => {
  const ui = strip(read('ui-feedback.css'));
  const count = (t) => ui.split('var(' + t + ')').length - 1;
  // text-xs includes two sites converted before this slice.
  assert.deepEqual(['--text-xs', '--text-tab', '--text-sm',
    '--text-card-name', '--text-md', '--text-lg'].map(count),
  [6, 7, 11, 0, 2, 1]); // named-bug QC placeholder text-tab +1 // F7 summary/badge/actions text // G13n4: shorthand 13/14/16px sites ride the scale tokens
});

test('G13j0: only off-token font sizes left in ui-feedback', () => {
  const css = strip(read('ui-feedback.css'));
  const vals = [...css.matchAll(/font-size\s*:\s*([\d.]+)px/g)]
    .map((m) => Number(m[1]));
  assert.deepEqual(vals.sort((a, b) => a - b), []); // G13m9: off-scale px sizes ride --text-px-* tokens
});

test('G13j0: small-lane font census after slice 1', () => {
  const all = lits('font-size');
  assert.equal(all.length, 0); // G13o6: 15px sites ride --text-px-15 and the profile clamp pair rides --text-px-22/30; no px font-size literal remains
  assert.equal(all.filter((v) => TXT.has(v)).length, 0); // G13o6: semantic-blocked 15px sites ride --text-px-15
});

test('G13j0: radius literals have no exact token, hex stays 0', () => {
  const all = lits('border-radius');
  // G13l0: 16 literal sites now ride named radius tokens; the one
  // remaining px is the derived calc(var(--radius-sm) - 2px).
  assert.deepEqual(all, [2]);
  assert.equal(all.filter((v) => RAD.has(v)).length, 0);
  for (const f of SMALL) {
    assert.equal(strip(read(f)).match(/#[0-9a-fA-F]{3,8}\b/g), null, f);
  }
});
