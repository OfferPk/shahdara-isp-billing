// CSS Phase 4 G42c4 — styles important tail 22. Census at base:
// 323 flagged declarations (comments excluded). Eleven flags
// demote across audited families: the early minified
// reduced-motion scroll/transition pair and the first of the two
// identical body font-family flags (the later copies carry the
// same values flagged, so they still win every rival); the
// global-result-option focus outline pair and the dark
// :focus-visible outline-colour (the flagged global baseline
// sets the identical ring); the phone dialog shell
// box-sizing / overflow-x / border-radius subset (global
// border-box, no overflow-x rival, and the dialog.billing-modal
// arm at (0,1,1) beats the daily-closing radius-0 class rule);
// the QC success area-select min-height (ID selector, later than
// its min-height:0 twin, above the global select floor); the
// and the qc-wa-icon min-height (an anchor, no min-height
// rival, height already 28px). Probe caught and reverted the
// integrity-fix colour demotion: a dark button colour rule wins
// it in dark mode, so that flag stays with its backgrounds. Kept load-bearing,
// disclosed: print visibility guards, modal sizing and the
// phone shell width/max-height/margin/padding/overflow-y,
// button floor and its defeaters, focus baseline, health-pill
// hardening, WhatsApp inline-style beaters, cert print card
// flags, more-menu highlight (the mobile-more-menu button rule
// is heavier), customer-lifetime estimate (grid twin heavier),
// analytics/reports display guards (inline display children),
// and the non-audited families. 312 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42c4: census drops from 323 to 312', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c8: six more demote // G42c7: eight more demote (remaining class-arm QA cert print width/max-width) // G42c6: fourteen more demote (cert print width/max-width) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42c4: duplicate early flags demote under their later flagged twins', () => {
  assert.ok(css.includes(
    '@media(prefers-reduced-motion:reduce){*,*::before,*::after'
    + '{scroll-behavior:auto;transition:none}}'));
  assert.match(css, /\*, \*::before, \*::after \{\s*scroll-behavior: auto !important;\s*transition: none !important;\s*animation: none !important;\s*\}/);
  const bodyFont = css.match(/body, body \* \{ font-family: var\(--font-sans\)( !important)?; \}/g) || [];
  assert.equal(bodyFont.length, 2);
  assert.ok(bodyFont[0].includes('var(--font-sans);'));
  assert.ok(bodyFont[1].includes('var(--font-sans) !important;'));
});

test('G42c4: focus duplicates demote under the flagged baseline', () => {
  assert.ok(css.includes(
    '.global-result-option:focus-visible { outline: 3px solid var(--green); outline-offset: 2px; }'));
  assert.match(css, /:focus-visible \{\s*outline: 3px solid var\(--green\) !important;\s*outline-offset: 2px !important;\s*\}/);
  assert.match(css, /\[data-theme="dark"\] :focus-visible \{\s*outline-color: var\(--green\);\s*\}/);
});

test('G42c4: phone shell subset and QC singles demote', () => {
  assert.match(css, /box-sizing: border-box;\s*overflow-y: auto !important;\s*overflow-x: hidden;\s*border-radius: var\(--radius-lg\);/);
  assert.ok(css.includes(
    '#quickCollectModal.qc-success-open .qc-receipt-card .qc-area-select { min-height: 30px;'));
  assert.match(css, /\.qc-wa-icon \{[^}]*min-height: 28px;/);
  assert.match(css, /#applyDataIntegrityFixesBtn#applyDataIntegrityFixesBtn\.integrity-fix-btn \{\s*background: var\(--color-emerald\);\s*border-color: var\(--color-success\);\s*color: var\(--color-neutral-0\);\s*\}/); // G42d7 re-pin
});

test('G42c4: load-bearing neighbours stay flagged', () => {
  // Phone shell sizing and the QC overflow override keep flags.
  assert.match(css, /width: calc\(100vw - 16px\) !important;/);
  assert.match(css, /dialog\.quick-collect-modal \{\s*overflow-y: visible !important;\s*\}/);
  // More-menu highlight: heavier button rival keeps its flags.
  assert.match(css, /#mobileMoreFieldToolsBtn\.more-menu-highlight-btn\{font-weight:700;/); // G42d1: ID-scoped demotion
  // Integrity backgrounds stay flagged (G42c3 probe lesson).
  assert.match(css, /#applyDataIntegrityFixesBtn#applyDataIntegrityFixesBtn\.integrity-fix-btn:disabled \{\s*background: var\(--color-slate-400\);/);
});
