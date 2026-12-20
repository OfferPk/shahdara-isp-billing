// CSS Phase 4 G14c9 — components radius
// (components.css only). The final audit (G14c4) left
// twelve literal border-radius px sites. Eight carry an
// exact named token — 6px, 9px and 16px ride
// --radius-6/9/16, each defined once in tokens.css and
// never redefined for dark — so every computed corner
// is identical in both themes. The remaining four
// (7px twice, 11px, 2px) have no exact radius token and
// stay literal, pinned exact below; naming them belongs
// to the tokens lane. Circles (50%) and square resets
// (0) are shapes, not scale steps, and stay. No new
// hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('components.css'));
const count = (re) => (css.match(re) || []).length;

test('G14c9-1: eight exact sites ride their radius tokens', () => {
  assert.equal(count(/border-radius:\s*var\(--radius-6\);/g), 4);
  assert.equal(count(/border-radius:\s*var\(--radius-9\);/g), 3);
  assert.equal(count(/border-radius:\s*var\(--radius-16\);/g), 1);
  assert.equal(count(/border-radius:\s*(?:6|9|16)px;/g), 0);
});

test('G14c9-2: tokens are exact and defined once', () => {
  const tokens = read('tokens.css');
  for (const t of ['--radius-6: 6px;', '--radius-9: 9px;',
    '--radius-16: 16px;']) {
    assert.equal(tokens.split(t.split(':')[0] + ':').length - 1, 1, t);
    assert.ok(tokens.includes(t), t);
  }
});

test('G14c9-3: four literals without an exact token stay', () => {
  // G14d3 re-pin: the tokens lane named --radius-2/7/11
  // (G14d0) and the consumer slice rode all four sites,
  // so no literal px radius remains in the sheet.
  const vals = [...css.matchAll(/border-radius\s*:\s*([^;{}]+);/g)]
    .flatMap((m) => [...m[1].matchAll(/(-?[\d.]+)px/g)]
      .map((x) => Number(x[1])));
  assert.deepEqual(vals, []);
  assert.ok(css.includes('.reassign-channel {'));
  assert.ok(css.includes('.register-row {'));
  assert.ok(css.includes('.ds-legend-swatch {'));
});

test('G14c9-4: radius census — token reads up, literals down', () => {
  // G14d3 re-pin: last four literals ride --radius-2/7/11.
  assert.equal(count(/border-radius\s*:[^;]*var\(--radius/g), 186) // slot2-css-0053 small-action radius +1 // slot2-css-1346 billing select+badge radius +2 // +1 upstream delete radius (2026-12-18); // Slot5 re-pin item30 editor+placeholder radius-sm (2026-12-18); prior item29 overheads input radius (2026-12-18); prior: due-list chip pill radius (2026-12-17) + item26 two radii (2026-12-18).
  assert.equal(count(/border-radius\s*:[^;]*\dpx/g), 0);
  // Shapes stay: circles and square resets.
  assert.equal(count(/border-radius:\s*50%;/g), 8);
  assert.equal(count(/border-radius:\s*0;/g), 2);
});

test('G14c9-5: sheet fences unmoved — hex zero, important 16', () => {
  assert.equal(css.match(/#[0-9a-fA-F]{3,8}\b/g), null);
  assert.equal(count(/!important/g), 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal(count(/overflow-wrap:\s*anywhere/g), 822) // +1 slot2-css-1750 summary p anywhere (2026-12-20); +3 slot2-css-next anywhere;
});
