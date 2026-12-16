// CSS Phase 4 G13h1 — nav clip tail 46. QC, nav-inline,
// route-stop, macro and audit prose lines upgraded from
// break-word to anywhere (fallback kept) so a long unbroken
// word wraps inside its line and the line can shrink in a
// flex row. No new hex, CRLF kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const nav = strip(read('nav.css'));
const rule = (sel) => {
  const i = nav.indexOf(sel + ' {');
  assert.ok(i >= 0, sel);
  return nav.slice(i, nav.indexOf('}', i));
};

test('G13h1: qc and nav-inline prose wraps anywhere', () => {
  for (const sel of ['.qc-duplicate-card', '.nav-inline-meta', '.nav-inline-role']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h1: route-stop and macro prose wraps anywhere', () => {
  for (const sel of ['.route-stop-promise-info', '.route-stop-note-info', '.macro-history-empty', '.macro-history-title']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h1: nav-inline and audit prose wraps anywhere', () => {
  for (const sel of ['.nav-inline-strong-meta', '.nav-audit-row', '.nav-log-alert']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h1: clean-audit prose wraps anywhere', () => {
  for (const sel of ['.clean-audit-empty', '.clean-audit-title', '.clean-audit-meta', '.clean-audit-time', '.clean-audit-risk']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h1: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
