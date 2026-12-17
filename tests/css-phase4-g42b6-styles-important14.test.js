// CSS Phase 4 G42b6 — styles important tail 14. Census at base:
// 434 flagged declarations (comments excluded). Thirteen dark-surface
// flags demote. The dark topbar background and border colour (0,2,0)
// outrank the base topbar rule (0,1,0); the phone bottom-nav
// position and display (0,1,0, max-620) sit later than the base
// display-none twin at equal specificity, and its dark background,
// border colour and shadow (0,2,0) outrank the base bar rule, with a
// later unflagged dark twin carrying the same background and border
// values. The reduced-transparency dark twin (0,2,0, last in the
// sheet) still beats both demoted dark rules at equal specificity by
// position. The daily-closing dark toolbar background and border
// colour (0,2,0) outrank the base toolbar rule (0,1,0), and the
// receipts header background plus its light and dark hover
// backgrounds ((0,2,1) and (0,3,1)) have no competing background rule
// — the header cells carry no inline background. Kept load-bearing,
// disclosed: the daily-closing box, receipts wrap, count badge and
// clear button flags beat inline styles in the markup and script,
// the receipts-toolbar align flag beats its inline align, and the
// sort-header colour flags beat the flagged giant dark label rule.
// 421 stayed; G42b7 then demoted sixteen cert-print/dark-estimate
// flags, so 407 stayed; G42b8 then demoted sixteen audited flags, so 391 stayed; G42b9 then demoted fourteen audited flags, so 377 stayed; G42c0 then demoted fourteen audited
// flags, so 363 stayed; G42c1 then demoted fifteen audited flags, so 348 stayed; G42c2 then demoted fourteen audited flags, so 334 stayed; G42c3 then demoted eleven audited flags, so 323 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42b6: census drops from 434 to 421, then G42b7 to 407, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42b6: dark topbar and bottom-nav demote, reduced-transparency twin last', () => {
  assert.match(css, /\[data-theme="dark"\] \.topbar \{\s*background: rgb\(21 39 34 \/ 92%\);\s*backdrop-filter: blur\(12px\);\s*border-bottom-color: var\(--ds-line\);\s*\}/);
  assert.match(css, /\[data-theme="dark"\] \.mobile-bottom-nav\{background:rgb\(21 39 34 \/ 92%\);border-top-color:var\(--ds-line\);box-shadow:0 -4px 18px rgb\(0 0 0 \/ 35%\)\}/);
  assert.match(css, /\[data-theme="dark"\] \.topbar,\s*\[data-theme="dark"\] \.mobile-bottom-nav \{\s*background: var\(--ds-card\);/);
  assert.ok(css.indexOf('background: var(--ds-card);') >
    css.indexOf('[data-theme="dark"] .topbar {'),
    'reduced-transparency twin stays after the dark topbar rule');
});

test('G42b6: phone bottom-nav position and display demote after the base twin', () => {
  // G13z3: symmetric inset pair rides inset-inline at the same 0 value.
  assert.match(css, /\.mobile-bottom-nav\{position:fixed;z-index:1050;inset-inline:0;bottom:0;display:grid;/);
  assert.ok(css.indexOf('.mobile-bottom-nav{position:fixed;') >
    css.indexOf('.mobile-bottom-nav,.mobile-more-menu{display:none}'),
    'phone rule stays after the base display-none twin');
});

test('G42b6: daily-closing dark toolbar, header and hovers demote', () => {
  assert.match(css, /\[data-theme="dark"\] \.daily-closing-toolbar \{\s*background: var\(--roster-slate-800\);\s*border-color: var\(--border\);\s*\}/);
  assert.match(css, /\[data-theme="dark"\] \.daily-closing-receipts-wrap th \{\s*background: var\(--roster-slate-800\);/);
  assert.match(css, /\.daily-closing-receipts-wrap th\[data-sort-dcr\]:hover \{\s*background: rgba\(0, 0, 0, 0\.05\);\s*\}/);
  assert.match(css, /\[data-theme="dark"\] \.daily-closing-receipts-wrap th\[data-sort-dcr\]:hover \{\s*background: rgb\(51 65 85\);\s*\}/);
});

test('G42b6: inline-beating daily-closing flags stay load-bearing', () => {
  assert.match(css, /\[data-theme="dark"\] \.daily-closing-box \{\s*background: var\(--roster-slate-800\) !important;\s*border-color: var\(--border\) !important;\s*\}/); /* G42c9: wrap arm split out unflagged (no inline style), box keeps flags vs its inline background */
  assert.match(css, /\[data-theme="dark"\] #dailyClosingReceiptsCount \{\s*background: rgb\(51 65 85\) !important;/);
  assert.match(css, /\.daily-closing-receipts-toolbar \{\s*flex-direction: column;\s*align-items: stretch !important;\s*\}/);
});
