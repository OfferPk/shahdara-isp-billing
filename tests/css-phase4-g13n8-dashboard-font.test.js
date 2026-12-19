// CSS Phase 4 G13n8 — dashboard font (dashboard.css only).
// G13j5/G13j8 left the off-scale px font sizes literal because no
// exact token existed. G13m9 named exact-value --text-px-* tokens
// for the small lane, so the fourteen dashboard sites now ride
// them at identical values: 12.5px x10 (9 longhand + 1 shorthand),
// 18px x3 (2 longhand + 1 shorthand), 17px x1 shorthand. The
// 14.5px and flagged 15.5px longhands have no exact token and
// stay literal, disclosed. No new hex/token, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[},])\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

test('G13n8-1: tokens hold the exact former literal values, defined once', () => {
  for (const [name, value] of [
    ['--text-px-12-5', '12.5px'],
    ['--text-px-17', '17px'],
    ['--text-px-18', '18px'],
  ]) {
    const defs = tokens.match(new RegExp(`${name}:\\s*${value.replace('.', '\\.')};`, 'g')) || [];
    assert.equal(defs.length, 1, `${name} defined once at ${value}, never redefined for dark`);
  }
});

test('G13n8-2: shorthand sites ride the exact tokens', () => {
  assert.match(ruleBody('.quick-action-label'), /font:\s*700 var\(--text-px-12-5\)\/var\(--leading-1-3\) var\(--font-sans\)/);
  assert.match(ruleBody('.dashboard-charts-header h3'), /font:\s*700 var\(--text-px-17\)\/var\(--leading-1-3\) var\(--font-sans\)/);
  assert.match(ruleBody('.dashboard-modal-header h3'), /font:\s*800 var\(--text-px-18\)\/var\(--leading-1-25\) var\(--font-sans\)/);
  assert.equal((bare.match(/font:\s*\d+ [\d.]+px/g) || []).length, 0);
});

test('G13n8-3: longhand sites ride the exact tokens', () => {
  for (const sel of [
    '.dashboard-modal-sub',
    '.impact-label',
    '.sim-delta-badge',
    '.worklist-field label',
    '.fuel-efficiency-warn-title',
    '.fuel-efficiency-unmatched li',
    '.fuel-efficiency-ok',
    '.fuel-efficiency-empty',
  ]) {
    assert.match(ruleBody(sel), /font-size:\s*var\(--text-px-12-5\);/, sel);
  }
  for (const sel of ['.wada-home-chevron', '.worklists-card-kpi-value']) {
    assert.match(ruleBody(sel), /font-size:\s*var\(--text-px-18\);/, sel);
  }
  assert.equal((bare.match(/var\(--text-px-12-5\)/g) || []).length, 10);
  assert.equal((bare.match(/var\(--text-px-17\)/g) || []).length, 1);
  assert.equal((bare.match(/var\(--text-px-18\)/g) || []).length, 3);
});

test('G13n8-4: off-scale sizes ride exact tokens', () => {
  // G13s2: --text-px-14-5/-15-5 (G13r9 naming) at the same
  // rendered sizes, flag kept; no px font-size literal left.
  assert.equal((bare.match(/font-size:\s*var\(--text-px-14-5\);/g) || []).length, 1);
  assert.equal((bare.match(/font-size:\s*var\(--text-px-15-5\) !important;/g) || []).length, 1);
  assert.equal((bare.match(/font-size:\s*[\d.]+px/g) || []).length, 0);
});

test('G13n8-5: dashboard census otherwise unmoved', () => {
  assert.equal((bare.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((bare.match(/!important/g) || []).length, 19);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
});
