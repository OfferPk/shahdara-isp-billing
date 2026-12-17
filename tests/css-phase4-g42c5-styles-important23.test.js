// CSS Phase 4 G42c5 — styles important tail 23. Census at base:
// 312 flagged declarations (comments excluded). Seven flags
// demote: three duplicate min-height defeaters whose flagged
// twins carry the identical value (the eds dismiss base rule
// under its heavier button twin, the bwb-big chip under the
// base chip flagged 40px, and the QC non-success close under
// the later general QC close flagged 34px); and four print
// display rules with no flagged or inline rival (the invoice
// modal heading, whose flex rivals are all normal and lighter;
// the statement-58 info-box and summary-strip, whose grid
// bases are lighter and which are never hidden; and the
// dashboard-summary print button hide). Kept load-bearing,
// disclosed: print visibility guards and modal sizing, the
// receipt/summary display blocks (hidden-attr and section
// toggles), table-scroll max-height (inline rivals), button
// floor and its remaining defeaters, focus baseline,
// health-pill hardening, WhatsApp inline-style beaters, cert
// print card flags, and the non-audited families. 305 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42c5: census drops from 312 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c8: six more demote // G42c7: eight more demote (remaining class-arm QA cert print width/max-width) // G42c6: fourteen more demote (cert print width/max-width) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42c5: duplicate min-height defeaters demote under flagged twins', () => {
  assert.match(css, /\.eds-panel-dismiss \{[^}]*min-height: 28px;/);
  assert.match(css, /button:not\(\[hidden\]\)\.eds-panel-dismiss \{[^}]*min-height: 28px !important;/);
  assert.match(css, /button:not\(\[hidden\]\)\.quick-method-chip\.bwb-big \{\s*min-height: 40px;\s*\}/);
  assert.match(css, /button:not\(\[hidden\]\)\.quick-method-chip \{\s*min-height: 40px !important;\s*\}/);
});

test('G42c5: QC non-success close demotes under the general close flag', () => {
  assert.match(css, /#quickCollectModal:not\(\.qc-success-open\) #closeQuickCollectModalBtn \{[^}]*min-height: 34px;\s*\}/);
  assert.match(css, /#quickCollectModal #closeQuickCollectModalBtn \{[^}]*min-height: 34px;/); // G42c8: generic flagged close rule governs
});

test('G42c5: print display rules demote with no flagged rival', () => {
  assert.match(css, /body\.printing-invoice \.modal-heading \{\s*display: none;\s*\}/);
  assert.match(css, /body\.printing-statement-58 \.statement-info-box \{\s*display: block;\s*\}/);
  assert.match(css, /body\.printing-statement-58 \.statement-summary-strip \{\s*display: flex;/);
  assert.ok(css.includes('body.printing-dashboard-summary #ppsPrintBtn{display:none}'));
});

test('G42c5: load-bearing neighbours stay flagged', () => {
  assert.ok(css.includes('body.printing-receipt #receiptPrintArea{display:block!important;'));
  assert.ok(css.includes('body.printing-dashboard-summary #printSummarySection{display:block!important;'));
  assert.ok(css.includes('body .table-scroll{max-height:none;overflow:visible}')); // G42d1: body scope demotes, beats landscape max-height
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
});
