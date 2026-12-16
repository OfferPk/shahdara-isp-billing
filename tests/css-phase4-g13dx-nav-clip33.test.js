// CSS Phase 4 G13dx — nav clip tail 33. Drawer, indicator,
// pending-promise and palette flex lines gain anywhere so a long
// unbroken word wraps inside its row. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const nav = strip(read('nav.css'));
const rule = (sel) => {
  const i = nav.indexOf('\n' + sel + ' {');
  assert.ok(i >= 0, sel);
  return nav.slice(i, nav.indexOf('}', i));
};

test('G13dx: drawer and indicator lines wrap anywhere', () => {
  for (const sel of ['.nav-drawer', '.pull-to-refresh-indicator', '.swipe-nav-indicator', '.route-footer-menu']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13dx: pending-promise lines wrap anywhere', () => {
  for (const sel of ['.pending-promise-form .form-row', '.pending-promise-form .form-row-2col', '.pending-promise-form .form-actions']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
  const i = nav.indexOf('\n.pending-card-actions button,');
  assert.ok(nav.slice(i, nav.indexOf('}', i)).includes('overflow-wrap: anywhere'));
});

test('G13dx: sheet, key and badge lines wrap anywhere', () => {
  for (const sel of ['#mobileMoreMenu #mobileActionSheetToggle', '.key-combo', '.budget-kpi-badge-wrap', '.shortcuts-modal-card']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13dx: health, whatsapp and palette lines wrap anywhere', () => {
  for (const sel of ['#healthCheckConnectionBtn', '.fdt-actions-row .btn-whatsapp', '.palette-item-text']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13dx: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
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
