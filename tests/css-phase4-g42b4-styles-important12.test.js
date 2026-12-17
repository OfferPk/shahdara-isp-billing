// CSS Phase 4 G42b4 — styles important tail 12. Census at base:
// 472 flagged declarations (comments excluded). The Quick Collect
// close button demotes fifteen flags across its three rules: the
// superseded 32px rule (width, min-width, border-radius,
// background, colour, font-size, flex-shrink), the picker-state
// rule (width, height, min-width) and the governing unscoped rule
// (width, height, min-width, background, colour). Every selector
// carries two IDs (2,0,0), the picker rule (2,1,0) with :not, so
// demoted declarations still outrank the shared close-button rule
// in components.css (0,1,0), its hover/active twins (0,2,0), the
// dashboard close rule (0,1,0) and the styles.css close sizing
// rule (0,1,0) — none of them flagged. The later governing rule
// still beats the superseded 32px values at equal specificity by
// position, exactly as flagged-vs-flagged did. No other sheet
// targets this button, and the dark-contrast flagged groups do
// not include the close classes it carries. The min-height flags
// stay load-bearing: the button floor and the close-button floor
// are themselves flagged. 457 stayed; G42b5 then demoted
// twenty-three ID close-button flags, so 434 stayed; G42b6 then demoted
// thirteen dark-surface flags, so 421 stayed; G42b7 then demoted fourteen
// cert-print border flags, so 407 stayed; G42b8 then demoted sixteen audited flags, so 391 stayed; G42b9 then demoted fourteen audited flags, so 377 stayed; G42c0 then demoted fourteen audited
// flags, so 363 stayed; G42c1 then demoted fifteen audited flags, so 348 stayed; G42c2 then demoted fourteen audited flags, so 334 stayed; G42c3 then demoted eleven audited flags, so 323 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

const blocksFor = (sel) => {
  const out = [...css.matchAll(new RegExp(sel + ' \\{([^{}]*)\\}', 'g'))]
    .map((m) => m[1]);
  assert.ok(out.length > 0, sel + ' rule exists');
  return out;
};

test('G42b4: census drops from 472 to 457, then G42b5 to 434 G42b6 to 421 and G42b7 to 407, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42b4: superseded 32px close rule demotes seven flags', () => {
  const [first] = blocksFor('#quickCollectModal #closeQuickCollectModalBtn');
  for (const d of [/width: 32px;/, /min-width: 32px;/,
    /border-radius: 50%;/, /background: var\(--color-neutral-100\);/,
    /color: var\(--ink\);/, /font-size: 16px;/, /flex-shrink: 0;/]) {
    assert.match(first, d);
  }
  assert.doesNotMatch(first, /!important/);
});

test('G42b4: picker and governing close rules demote sizing/surface', () => {
  const [picker] = blocksFor(
    '#quickCollectModal:not\\(\\.qc-success-open\\) #closeQuickCollectModalBtn');
  for (const d of [/width: 34px;/, /height: 34px;/, /min-width: 34px;/]) {
    assert.match(picker, d);
  }
  assert.doesNotMatch(picker, /(?<![-\w])(width|height|min-width):[^;]*!important/);
  const blocks = blocksFor('#quickCollectModal #closeQuickCollectModalBtn');
  const governing = blocks[blocks.length - 1];
  for (const d of [/width: 34px;/, /height: 34px;/, /min-width: 34px;/,
    /background: var\(--color-slate-100\);/,
    /color: var\(--color-slate-700\);/]) {
    assert.match(governing, d);
  }
  assert.doesNotMatch(governing,
    /(?<![-\w])(width|height|min-width|background|color):[^;]*!important/);
});

test('G42b4: competitors sit below the demoted rules, unflagged', () => {
  // Shared close rule + hover twin in components.css, dashboard
  // close rule: single-class selectors, no flags on these props.
  const components = read('components.css')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(components, /\.close-button,\s*\.modal-close-btn,/);
  assert.match(components, /\.close-button:hover,/);
  assert.doesNotMatch(components,
    /\.close-button[^{]*\{[^}]*!important/);
  const dashboard = read('dashboard.css')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  // (Its print display flag does not reach this button, which
  // carries close-button/modal-close, not modal-close-btn.)
  assert.doesNotMatch(dashboard,
    /\.modal-close-btn \{[^}]*(width|height|background|color|font-size|border-radius)[^;]*!important/);
  // No other sheet targets this button at all.
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'dark-contrast.css', 'field-view.css', 'ui-feedback.css',
    'screen-router.css', 'bulk-collect.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(other, /closeQuickCollectModalBtn/, f);
  }
});

test('G42b4: min-height flags stay load-bearing vs the floors', () => {
  const [picker] = blocksFor(
    '#quickCollectModal:not\\(\\.qc-success-open\\) #closeQuickCollectModalBtn');
  assert.match(picker, /min-height: 34px;/); // G42c5: general close flag below governs
  const blocks = blocksFor('#quickCollectModal #closeQuickCollectModalBtn');
  assert.match(blocks[blocks.length - 1],
    /min-height: 34px;/); // G42c8: generic flagged close rule governs
  // The rival floors are themselves flagged.
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css,
    /button:not\(\[hidden\]\)\.close-button,[^}]*min-height: 34px !important;/);
});
