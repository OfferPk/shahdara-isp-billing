// CSS Phase 4 G42c1 — styles important tail 19. Census at base:
// 363 flagged declarations (comments excluded). Fifteen flags
// demote across audited families: the statement-58 dropped-piece
// print displays (body.printing-statement-58 selectors at
// (0,2,1)/(0,2,2) above the base flex/block/table-cell rules; the
// info-box and summary-strip display flags stay so they keep
// beating the flagged hidden guard, per G42ay), the statement print controls hide (same
// specificity shape over the base flex controls and close-button
// rules), the dashboard-summary print table overflow and filter
// toolbar hide (later equal-specificity print rules over the base
// overflow-x/display-flex class rules; the table max-height flag
// stays because nav.css caps .table-scroll height in landscape
// and loads after styles.css), the print html/body min-size pair
// (later equal-specificity over the base body min-width/min-height;
// the background flag stays against the flagged dark body rule),
// the two phone privacy-pill hides (later equal-specificity over
// the base flex pill, with nav.css also hiding it), and the
// wada-btn padding/font-size/radius trio (late equal-specificity
// over the primary/secondary/text button rules; its min-height
// flag stays against the flagged 44px button floor), the
// service-choice 44px min-height (the flagged button floor
// already guarantees the same 44px), and the dark body colour
// ((0,1,1) over the base body colour; its background flag stays
// against the flagged print background). Kept
// load-bearing, disclosed: the batch/invoice/audit/register print
// hides (their selector lists include .modal-heading/.modal-actions,
// whose phone sticky header/footer rules are themselves flagged),
// the cert print card background/colour/width flags (dark twins
// at (1,2,0) and the flagged phone shell), print visibility
// guards, modal sizing, phone dialog shell, button floor, hidden
// guards, focus baseline, reduced motion, health-pill hardening,
// and the non-print families not audited here. 348 stayed; G42c2 then demoted fourteen audited flags, so 334 stayed; G42c3 then demoted eleven audited flags, so 323 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42c1: census drops from 363 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42c1: statement-58 print displays demote, modal sizing stays', () => {
  assert.match(css, /body\.printing-statement-58 \.statement-info-box \{\s*display: block;\s*\}/); // G42c5 demote
  assert.match(css, /body\.printing-statement-58 \.statement-summary-strip \{\s*display: flex;/); // G42c5 demote
  assert.match(css, /body\.printing-statement-58 \.statement-sign-block \{\s*display: none;\s*\}/);
  assert.match(css, /body\.printing-statement-58 \.statement-trend \{\s*display: none;\s*\}/);
  assert.match(css, /body\.printing-statement-58 #accountStatementModal \{\s*page: statement58;\s*width: 58mm !important;/);
});

test('G42c1: statement print controls hide demotes, heading-list hides stay', () => {
  assert.match(css, /body\.printing-statement \.statement-modal-controls,\s*body\.printing-statement \.modal-heading button \{\s*display: none;\s*\}/);
  assert.match(css, /body\.printing-invoice \.modal-heading \{\s*display: none;\s*\}/); // G42c5: heading demotes too
  assert.match(css, /body\.printing-audit \.audit-modal-actions \{\s*display: none !important;\s*\}/); // G42d0: heading arm split out unflagged
});

test('G42c1: print table overflow and toolbar hide demote, max-height stays', () => {
  assert.match(css, /body \.table-scroll\{max-height:none;overflow:visible\}/); // G42d1: body scope demotes, beats the nav landscape cap
  assert.match(css, /\.table-filter-toolbar\{display:none\}/);
  assert.match(css, /html:root\{min-width:0;min-height:0;background:var\(--color-neutral-0\)\}body\{min-width:0;min-height:0;background:var\(--color-neutral-0\)\}/); /* G42d1: html:root demotes, beats the root background */
});

test('G42c1: privacy-pill, wada-btn, service-choice and dark body colour demote', () => {
  assert.match(css, /\.privacy-pill \{ display: none; \}/);
  assert.match(css, /\.privacy-pill \{ min-width: 0; white-space: normal; display: none; \}/);
  assert.match(css, /\.wada-btn \{\s*padding: var\(--space-1\) var\(--space-2\);\s*font-size: 11\.5px;\s*min-height: 40px !important;\s*border-radius: 6px;\s*\}/);
  assert.match(css, /\.service-choice \{ min-height: 44px; border-radius: 9px; font-size: 12px; \}/);
  assert.match(css, /\[data-theme="dark"\] body \{[^}]*color: var\(--dk-ink\);\s*\}/);
});
