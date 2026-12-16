// CSS Phase 4 G13ey — nav clip tail 40. Prose title, label and
// meta lines upgraded from break-word to anywhere (fallback
// kept) so a long unbroken word wraps inside its line and the
// line can shrink in a flex row. No new hex.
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

test('G13ey: shortcuts, palette and speed prose wrap anywhere', () => {
  for (const sel of ['.shortcuts-section h3', '.palette-enter-hint', '.speed-action-label']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13ey: field-tools and queue prose wrap anywhere', () => {
  for (const sel of ['.field-tools-title-group h2', '.queue-note', '.queue-item-title', '.queue-item-time']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ey: breadcrumb and wizard headings wrap anywhere', () => {
  for (const sel of ['.breadcrumb-current-label', '.wizard-header h2', '.wizard-slide-title', '.wizard-slide-sub']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ey: wizard error, label, hint and agreement wrap anywhere', () => {
  for (const sel of ['.wizard-error-line', '.wizard-label', '.wizard-hint', '.agreement-label']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ey: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
