// CSS Phase 4 G42b8 — styles important tail 16. Census at base:
// 407 flagged declarations (comments excluded). Sixteen flags
// demote across audited families: the form-wide grid column (base
// only; the inventory and phase3 phone flags stay, they must beat
// the later unflagged wide rule at narrow widths), the owner result
// estimate colour/size (its only rule), the more-menu highlight
// margin (no competing margin; its background/border/radius/weight
// flags stay, the menu button rule outranks the class), the report
// filter touch size (latest equal-specificity rule), the reminder
// queue button padding/size/radius (late rule over the primary and
// secondary button bases; its min-height flag stays against the
// flagged button floor), the integrity fix border/colour and its
// disabled pair (late equal/higher specificity; the enabled
// background flag stays, the primary hover rule outranks the class),
// the two Quick Collect success pill backgrounds (ID selectors above
// the tint rules), the Quick Collect heading row display flags (the
// flagged hidden guards now win outright; the header actions flex
// flag stays against the flagged heading-cell flex), and the roster
// expanded detail-pane display (no competing display rule). Kept
// load-bearing, disclosed: print visibility/display guards, modal
// sizing, statement-58 displays, phone dialog shell, button floor,
// hidden guards, focus baseline, reduced motion, health-pill
// hardening, the window-toggle active flags and the dark active
// month flag (both beat inline styles), and the non-print families
// not audited here. 391 stayed; G42b9 then demoted fourteen audited
// flags, so 377 stayed; G42c0 then demoted fourteen audited
// flags, so 363 stayed; G42c1 then demoted fifteen audited flags, so 348 stayed; G42c2 then demoted fourteen audited flags, so 334 stayed; G42c3 then demoted eleven audited flags, so 323 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42b8: census drops from 407 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42b8: form-wide and estimate demote, phase3 phone flag stays', () => {
  assert.match(css, /\.form-wide\{grid-column:1\/-1\}/);
  assert.match(css, /#inventoryItemForm \.form-wide \{ grid-column: 1 \/ -1; \}/); // G42d1: ID scope demotes, still beats the phone auto rule
  assert.match(css, /form\.phase3-form \.form-wide\{grid-column:auto\}/); // G42d1: strengthened selector beats the later phone full-width rule
  assert.match(css, /\.owner-result-estimate\{color:var\(--color-muted-ink-green\);font-size:11px;/); // G14k1 muted-ink ride, same colour
});

test('G42b8: menu margin, report size and queue button demote', () => {
  assert.match(css, /#mobileMoreFieldToolsBtn\.more-menu-highlight-btn\{font-weight:700;background:rgba\(14,91,77,0\.06\);border:1px solid rgba\(14,91,77,0\.18\);border-radius:var\(--radius-sm\);margin:var\(--space-1\) 0\}/); // G42d1: ID scope demotes, beats menu-button and aria-current rivals
  assert.match(css, /\.report-filter-button \{\s*font-size: 12px;\s*\}/);
  assert.match(css, /\.queue-nav-btn \{\s*padding: var\(--space-1\) var\(--space-2-5\);\s*font-size: 12px;\s*min-height: 40px !important;\s*border-radius: 6px;\s*\}/);
});

test('G42b8: integrity border colours demote, background/colour stay', () => {
  // G42c3 later demoted the QC header-actions flex flag (the
  // integrity disabled demotion was probe-caught and reverted).
  assert.match(css, /#applyDataIntegrityFixesBtn#applyDataIntegrityFixesBtn\.integrity-fix-btn \{\s*background: var\(--color-emerald\);\s*border-color: var\(--color-success\);\s*color: var\(--color-neutral-0\);\s*\}/); // G42d7 re-pin
  assert.match(css, /#applyDataIntegrityFixesBtn#applyDataIntegrityFixesBtn\.integrity-fix-btn:disabled \{\s*background: var\(--color-slate-400\);\s*border-color: var\(--color-slate-300\);/); // G42d7 re-pin
});

test('G42b8: QC pill/heading display and roster pane demote', () => {
  assert.match(css, /#quickCollectModal\.qc-success-open \.qc-success-pills-row \.sow-still-owes \{ background: var\(--color-neutral-0\);/);
  assert.match(css, /#quickCollectModal\.qc-success-open \.qc-success-pills-row \.osb-saved-badge \{ background: var\(--color-neutral-0\);/);
  assert.equal((css.match(/\.modal-heading > div \{\s*display: flex;/g) || []).length, 2);
  assert.match(css, /#quickCollectModal \.modal-heading \.qc-header-actions \{\s*flex: none;\s*display: flex;/);
  assert.match(css, /\.app-shell\.roster-table-expanded \.detail-pane \{\s*display: none;\s*\}/);
});
