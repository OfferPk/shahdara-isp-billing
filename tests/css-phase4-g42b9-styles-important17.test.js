// CSS Phase 4 G42b9 — styles important tail 17. Census at base:
// 391 flagged declarations (comments excluded). Fourteen flags
// demote across audited families: the Quick Collect non-success
// eyebrow hide (ID-scoped, no competing display rule for the
// eyebrow), the Quick Collect success capturing/print control hides
// (ID-scoped selector lists; no other sheet sets display on those
// controls), the mobile expenses table width pair (ID-scoped, above
// the table-scroll base and its 740px phone min-width), the
// end-of-day dismiss min-width pair (the heavier button rule
// governs the same element; both min-height flags stay against the
// flagged 44px button floor), the Quick Collect search and filter
// 36px height pairs (ID/class-scoped, above the form-grid 44px
// input floor), and the top-defaulters title border reset (no h2
// border rule anywhere; its font-size flag stays against the
// flagged phone heading clamp, and the header padding/margin/top
// flags stay against the flagged sticky-header block). Kept
// load-bearing, disclosed: print visibility/display guards, modal
// sizing, statement-58 displays, phone dialog shell, button floor,
// hidden guards, focus baseline, reduced motion, health-pill
// hardening, the window-toggle active flags and the dark active
// month flag (both beat inline styles), the WhatsApp button flags
// (an inline-styled instance exists), the cert print card
// background/colour/width flags (dark twins and the flagged phone
// shell), and the non-print families not audited here. 377 stayed; G42c0 then demoted fourteen audited
// flags, so 363 stayed; G42c1 then demoted fifteen audited flags, so 348 stayed; G42c2 then demoted fourteen audited flags, so 334 stayed; G42c3 then demoted eleven audited flags, so 323 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42b9: census drops from 391 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42b9: QC eyebrow and success control hides demote', () => {
  assert.match(css, /#quickCollectModal:not\(\.qc-success-open\) \.modal-heading \.eyebrow \{\s*display: none;\s*\}/);
  assert.match(css, /#quickCollectModal\.qc-success-open\.is-capturing \.modal-close \{ display: none; \}/);
  assert.match(css, /#quickCollectModal\.qc-success-open \.modal-close \{ display: none; \}/);
});

test('G42b9: expenses table width pair demotes', () => {
  assert.match(css, /#expensesView \.table-scroll table \{\s*min-width: 100%;\s*width: 100%;\s*display: block;\s*\}/);
});

test('G42b9: dismiss min-width demotes, min-height floor flags stay', () => {
  assert.match(css, /\.eds-panel-dismiss \{\s*position: absolute;[\s\S]*?min-width: 28px;\s*min-height: 28px;/);
  assert.match(css, /button:not\(\[hidden\]\)\.eds-panel-dismiss \{\s*width: 28px;\s*height: 28px;\s*min-width: 28px;\s*min-height: 28px !important;/);
});

test('G42b9: QC 36px heights and defaulters title border demote, clamp flag stays', () => {
  assert.match(css, /#quickCollectModal \.qc-search-input \{[\s\S]*?height: 36px;\s*min-height: 36px;/);
  assert.match(css, /\.qc-filter-row-2col \.qc-input \{[\s\S]*?height: 36px;\s*min-height: 36px;/);
  assert.match(css, /\.top-defaulters-modal \.billing-modal-header h2 \{\s*font-size: 16px !important;\s*border: 0;\s*border-inline-start: 0;\s*padding-inline-start: 0;\s*\}/);
  assert.match(css, /\.top-defaulters-modal \.billing-modal-header \{\s*padding-top: var\(--space-4\) !important;/);
});
