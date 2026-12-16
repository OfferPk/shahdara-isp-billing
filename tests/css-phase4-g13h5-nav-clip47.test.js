// CSS Phase 4 G13h5 — nav clip tail 47. Wizard, diag,
// nav-history, van, ribbon and log prose lines upgraded from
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

test('G13h5: wizard and diag prose wraps anywhere', () => {
  for (const sel of ['.wizard-error-box', '.wizard-agreement-box', '.diag-advice-banner']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h5: nav-history and van prose wraps anywhere', () => {
  for (const sel of ['.nav-history-empty', '.nav-history-title', '.nav-muted-text', '.van-transfer-empty']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h5: vfl and nav-history-sub prose wraps anywhere', () => {
  for (const sel of ['.vfl-log-core', '.nav-history-sub']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h5: ribbon and nav log prose wraps anywhere', () => {
  for (const sel of ['.ribbon-log-empty', '.ribbon-log-item', '.ribbon-log-meta', '.nav-log-empty', '.nav-log-item', '.nav-log-meta']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h5: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
