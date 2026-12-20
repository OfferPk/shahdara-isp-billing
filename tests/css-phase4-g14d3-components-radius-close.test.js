// CSS Phase 4 G14d3 — components radius close
// (components.css only). G14c9 rode every literal
// border-radius with an exact token and left four sites
// (7px twice, 11px, 2px) pinned literal for want of a
// step; the tokens lane then named those rendered
// values --radius-2/7/11 (G14d0), each defined once in
// :root and never redefined for dark. This slice rides
// the four sites on their exact tokens, so every
// computed corner is identical in both themes and no
// literal px radius remains in the sheet — the radius
// lane closes. Circles (50%) and square resets (0) are
// shapes, not scale steps, and stay. No new hex/token,
// no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('components.css'));
const count = (re) => (css.match(re) || []).length;

test('G14d3-1: the last four sites ride their exact radius tokens', () => {
  assert.equal(count(/border-radius:\s*var\(--radius-7\);/g), 2);
  assert.equal(count(/border-radius:\s*var\(--radius-11\);/g), 1);
  assert.equal(count(/border-radius:\s*var\(--radius-2\);/g), 1);
  assert.equal(count(/border-radius:\s*(?:2|7|11)px;/g), 0);
});

test('G14d3-2: tokens are exact and defined once', () => {
  const tokens = read('tokens.css');
  for (const t of ['--radius-2: 2px;', '--radius-7: 7px;',
    '--radius-11: 11px;']) {
    assert.equal(tokens.split(t.split(':')[0] + ':').length - 1, 1, t);
    assert.ok(tokens.includes(t), t);
  }
});

test('G14d3-3: the four consumer rules carry the token spelling', () => {
  for (const rule of [
    '.reassign-channel { border: var(--border-width) solid var(--line); background: var(--surface); color: var(--color-overdue); border-radius: var(--radius-7);',
    '.void-payment { border: var(--border-width) solid var(--line); background: var(--surface); color: var(--color-overdue); border-radius: var(--radius-7);',
    'border-radius: var(--radius-11); padding: var(--space-3) 14px;',
    '.ds-legend-swatch { display: inline-block; width: 12px; height: 12px; border-radius: var(--radius-2); }',
  ]) {
    assert.ok(css.includes(rule), rule);
  }
});

test('G14d3-4: radius census closed — token reads up, literals zero', () => {
  assert.equal(count(/border-radius\s*:[^;]*var\(--radius/g), 186) // slot2-css-0053 small-action radius +1 // slot2-css-1346 billing select+badge radius +2 // +1 upstream delete radius (2026-12-18); // Slot5 re-pin item30 editor+placeholder radius-sm (2026-12-18); prior item29 overheads input radius (2026-12-18); prior: due-list chip pill radius (2026-12-17) + item26 two radii (2026-12-18).
  assert.equal(count(/border-radius\s*:[^;]*\dpx/g), 0);
  // Shapes stay: circles and square resets.
  assert.equal(count(/border-radius:\s*50%;/g), 8);
  assert.equal(count(/border-radius:\s*0;/g), 2);
});

test('G14d3-5: sheet fences unmoved — hex zero, important 16', () => {
  assert.equal(css.match(/#[0-9a-fA-F]{3,8}\b/g), null);
  assert.equal(count(/!important/g), 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal(count(/overflow-wrap:\s*anywhere/g), 822) // +1 slot2-css-1750 summary p anywhere (2026-12-20); +3 slot2-css-next anywhere;
});
