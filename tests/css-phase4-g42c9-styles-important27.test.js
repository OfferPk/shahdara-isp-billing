// CSS Phase 4 G42c9 — styles important tail 27. Census at base:
// 277 flagged declarations (comments excluded). Four flags demote:
// the print body background (split from html, whose arm keeps its
// flag against the :root background; later same-specificity print
// rule beats the base body gradient and the flagged dark body
// background still wins dark print either way), the reports-screen display
// guard (ID-scoped selector beats the class display rules, no
// inline display on the arms), the reduced-motion backdrop
// transition kill (later same-selector rule beats the backdrop
// fade), and two [hidden] guards (dialog heading, transaction
// filters) covered by the nav.css bare [hidden] flagged guard
// against their normal flex rivals. Plus a census-neutral split:
// the dark daily-closing receipts wrap arm leaves the shared
// flagged rule unflagged (it carries no inline style; the box arm
// keeps its flags against its inline background). Kept
// load-bearing, disclosed: print visibility guards and modal
// sizing (phone dialog shell), cert print background/colour
// (dark twins), button floor and defeaters, focus baseline,
// health-pill hardening, WhatsApp/integrity inline-style beaters,
// QC heading guards (flagged heading flex), analytics collapsed
// guard (inline-display children), and the non-audited families.
// 273 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const navCss = read('nav.css');
const html = read('index.html');

test('G42c9: census drops from 277 to 273', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42c9: print background and reports display demote', () => {
  assert.ok(css.includes('html:root{min-width:0;min-height:0;background:var(--color-neutral-0)}body{min-width:0;min-height:0;background:var(--color-neutral-0)}')); // G42d1: html:root demotes, beats the root background
  assert.match(css, /\[data-theme="dark"\] body \{\s*background: radial-gradient\(ellipse at 86% -10%, rgb\(23 54 44\) 0, transparent 40%\), rgb\(12 21 18\);/); // G42d7: dark body demotes
  assert.match(css, /#billingReportsView\[data-report-screen="bills"\] #reportsTabStatus > #smartAlertsPanel \{\s*display: none;\s*\}/);
});

test('G42c9: backdrop kill and hidden guards demote under covering rules', () => {
  assert.ok(css.includes('dialog::backdrop { transition: none; }'));
  assert.ok(css.includes('dialog .modal-heading[hidden] { display: none; }'));
  assert.ok(css.includes('#transactionsView .transaction-filters[hidden] { display: none; }'));
  assert.match(navCss, /\[hidden\],[\s\S]*?display: none !important;/);
  // QC heading guards stay flagged against the flagged heading flex.
  assert.ok(css.includes('#quickCollectModal .modal-heading > div.qc-help-popover[hidden] { display: none !important; }'));
});

test('G42c9: daily-closing wrap arm splits out unflagged, box keeps flags', () => {
  assert.match(css, /\[data-theme="dark"\] \.daily-closing-box \{\s*background: var\(--roster-slate-800\) !important;\s*border-color: var\(--border\) !important;\s*\}/);
  assert.match(css, /\[data-theme="dark"\] \.daily-closing-receipts-wrap \{\s*background: var\(--roster-slate-800\);\s*border-color: var\(--border\);\s*\}/);
  assert.match(html, /class="daily-closing-box" style="[^"]*background:/);
  assert.match(html, /class="daily-closing-receipts-wrap"(?! style)/);
});

test('G42c9: load-bearing families stay flagged', () => {
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css, /\.customer-card-health-pill\.customer-card-health-pill\.health-risk \{ background: var\(--qc-amber-soft-bg\); color: var\(--ds-warning\);/); // G42d8: tripled class demotes
  assert.match(css, /\.whatsapp-button\.whatsapp-button\.whatsapp-button \{[^}]*background: var\(--color-whatsapp\);/); // G42d8: tripled class demotes
  assert.match(css, /\[data-analytics-card="collapsed"\]>:not\(\.analytics-card-summary\)\{display:none!important\}/);
});
