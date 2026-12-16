// CSS Phase 4 G13em — nav clip tail 37. Modal and dialog
// container lines gain anywhere so a long unbroken word wraps
// inside its container. No new hex.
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

test('G13em: enrollment, van, aerial and opm modals wrap anywhere', () => {
  for (const sel of ['.enrollment-wizard-modal', '.van-inventory-modal', '.aerial-alerts-modal', '.opm-testing-modal']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13em: vfl, fusion and wifi modals wrap anywhere', () => {
  for (const sel of ['.vfl-modal', '.fusion-splice-modal', '.wifi-survey-modal']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13em: cleaver, olts, identifier and mpo modals wrap anywhere', () => {
  for (const sel of ['.mobile-cleaver-modal', '.mobile-olts-modal', '.mobile-identifier-modal', '.mobile-mpo-modal']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13em: bfa, sls, cleaning modals and pwa dialog wrap anywhere', () => {
  for (const sel of ['.mobile-bfa-modal', '.mobile-sls-modal', '.mobile-cleaning-modal', '.pwa-status-dialog']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13em: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
