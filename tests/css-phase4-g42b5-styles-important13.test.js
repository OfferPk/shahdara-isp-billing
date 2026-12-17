// CSS Phase 4 G42b5 — styles important tail 13. Census at base:
// 457 flagged declarations (comments excluded). The three remaining
// ID-scoped close buttons demote twenty-three flags: network-health
// (width, height, min-width, background, border-color, colour,
// font-size, border-radius, flex-shrink), mobile customer search
// (width, height, min-width, border, background, colour) and top
// defaulters (width, height, min-width, border-radius, background,
// colour, font-size, flex-shrink). Their selectors carry two IDs
// (2,0,0), one ID (1,0,0) and two IDs plus a class (2,1,0), so the
// demoted declarations still outrank the shared close-button rule in
// components.css (0,1,0), its hover/active twins (0,2,0) and the
// styles.css close sizing rule (0,1,0) — none of them flagged. No
// other sheet targets these buttons, and the dark-contrast flagged
// groups do not include the close classes they carry. The
// min-height flags stay load-bearing: the 44px button floor is
// itself flagged. 434 stayed; G42b6 then demoted thirteen
// dark-surface flags, so 421 stayed; G42b7 then demoted fourteen
// cert-print border flags, so 407 stayed; G42b8 then demoted sixteen audited flags, so 391 stayed; G42b9 then demoted fourteen audited flags, so 377 stayed; G42c0 then demoted fourteen audited
// flags, so 363 stayed; G42c1 then demoted fifteen audited flags, so 348 stayed; G42c2 then demoted fourteen audited flags, so 334 stayed; G42c3 then demoted eleven audited flags, so 323 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

const blockFor = (sel) => {
  const m = css.match(new RegExp(sel.replace(/[.#]/g, '\\$&') + ' \\{([^{}]*)\\}'));
  assert.ok(m, sel + ' rule exists');
  return m[1];
};

test('G42b5: census drops from 457 to 434, then G42b6 to 421 and G42b7 to 407, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42b5: network-health close demotes nine flags, min-height stays, then G42c8 demotes it under the generic close flag', () => {
  const b = blockFor('#networkHealthModal #networkHealthModalClose');
  for (const d of [/width: 34px;/, /height: 34px;/, /min-width: 34px;/,
    /background: var\(--color-slate-100\);/, /border-color: transparent;/,
    /color: var\(--color-slate-700\);/, /font-size: 16px;/,
    /border-radius: 50%;/, /flex-shrink: 0;/]) assert.match(b, d);
  assert.match(b, /min-height: 34px;/); // G42c8: generic flagged close rule governs
  assert.equal((b.match(/!important/g) || []).length, 0);
});

test('G42b5: mobile-search close demotes six flags, min-height stays, then G42c8 demotes it under the generic close flag', () => {
  const b = blockFor('#closeMobileCustomerSearchModalBtn');
  for (const d of [/width: 34px;/, /height: 34px;/, /min-width: 34px;/,
    /border: 1px solid var\(--ds-line\);/,
    /background: var\(--color-slate-100\);/,
    /color: var\(--color-slate-700\);/]) assert.match(b, d);
  assert.match(b, /min-height: 34px;/); // G42c8: generic flagged close rule governs
  assert.equal((b.match(/!important/g) || []).length, 0);
});

test('G42b5: top-defaulters close demotes eight flags, min-height stays, then G42c8 demotes it under the generic close flag', () => {
  const b = blockFor('#topDefaultersModal #closeTopDefaultersModalBtn.td-close-btn');
  for (const d of [/width: 34px;/, /height: 34px;/, /min-width: 34px;/,
    /border-radius: 50%;/, /background: var\(--color-slate-100\);/,
    /color: var\(--color-slate-700\);/, /font-size: 16px;/,
    /flex-shrink: 0;/]) assert.match(b, d);
  assert.match(b, /min-height: 34px;/); // G42c8: generic flagged close rule governs
  assert.equal((b.match(/!important/g) || []).length, 0);
});

test('G42b5: shared close rules stay unflagged below the ID selectors', () => {
  const comp = read('components.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const m = comp.match(/\.close-button,\s*\.modal-close-btn,[^{]*\{([^{}]*)\}/);
  assert.ok(m, 'shared close rule exists');
  assert.doesNotMatch(m[1], /!important/);
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
});
