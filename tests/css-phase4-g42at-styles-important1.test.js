// CSS Phase 4 G42at — styles important tail 1. Census at base: 644
// flagged declarations (comments excluded). The seven ID-scoped print
// modal resets lose two flags each: the ID selector already beats the
// base card rule, the later dashboard sheet, and generic dialog rules
// for border and box-shadow, and no competing important declaration
// exists for those properties. Background and color flags stay: the
// dark twins carry an extra attribute selector and would win those
// two without the flag. Width and max-width flags also stay: the
// phone dialog shell sets both in the important tier and the probe
// showed the print width shrinking without them. 630 stay; the rest of the
// tail (button floor, hidden guards, focus baseline, reduced motion,
// class-scoped print resets) is load-bearing until audited per family.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

const printBlocks = [...css.matchAll(/@media print \{\s*(#[^{}]+)\{([^{}]*)\}/g)]
  .filter((m) => m[2].includes('background: var(--color-neutral-0)'));

test('G42at: census drops from 644 to 630, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  // G42au demoted fourteen more shadow flags in the class-scoped
  // print resets, so the live census was then 616; G42av demoted
  // fifteen more print border/shadow flags, so it is now 601.
  // G42aw demoted seventeen thermal-receipt print flags, so the
  // live census was then 584; G42ax demoted fifteen thermal inner
  // spacing/justify flags, so it was then 569; G42ay demoted
  // fifteen statement-58 print flags, so it was then 554; G42az demoted sixteen
  // thermal print sizing flags; G42b0 then demoted the thermal
  // background, type, colour and field-display flags, so it was 525; G42b1 then demoted the print-flow
  // position and background flags, so it was then 505; G42b2
  // demoted twenty print inner-container flags, so it was then 485; G42b3
  // demoted thirteen reminder print flags, so it was then 472; G42b4
  // demoted fifteen QC close-button flags, so it was then 457; G42b5
  // demoted twenty-three ID close-button flags, so it was then 434; G42b6
  // demoted thirteen dark-surface flags, so it was then 421; G42b7
  // demoted fourteen cert-print border flags, so it is now 407.
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42at: seven ID print resets demote border/shadow flags', () => {
  assert.equal(printBlocks.length, 7);
  for (const [, , body] of printBlocks) {
    assert.match(body, /border: none;/);
    assert.match(body, /box-shadow: none;/);
    assert.doesNotMatch(body, /(border|box-shadow):[^;]*!important/);
  }
});

test('G42at: width flags stay load-bearing, bg/colour demote (G42d5)', () => {
  // G42d5: repeated-ID selectors beat the dark twins, so the
  // background/colour flags demote; only the width pair stays.
  for (const [, sel, body] of printBlocks) {
    assert.match(sel, /#([A-Za-z]+)#\1/);
    assert.match(body, /background: var\(--color-neutral-0\);/);
    assert.match(body, /color: #[0-9a-f]+;/);
    assert.match(body, /width: 100% !important;/);
    assert.match(body, /max-width: 100% !important;/);
    assert.equal((body.match(/!important/g) || []).length, 2);
  }
  assert.match(css, /\[data-theme="dark"\] #spliceMfdOffsetModal \.dashboard-modal-card \{[^}]*background:/);
});

test('G42at: no competing important rule for the demoted properties', () => {
  for (const f of ['dashboard.css', 'components.css', 'dark-contrast.css', 'nav.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(other, /dashboard-modal-card[^{}]*\{[^}]*(border|box-shadow):[^}]*!important/);
  }
});

test('G42at: class-scoped print resets demote (G42d7 splice last)', () => {
  // G42d7: splice print border demotes under tripled class (0,3,0),
  // beating the later dashboard card border (0,1,0) and dark (0,2,0).
  const classBlocks = [...css.matchAll(/@media print \{\s*(\.[^{}]+)\{\s*border: none !important;/g)];
  assert.equal(classBlocks.length, 0, 'no class print reset stays flagged');
});
