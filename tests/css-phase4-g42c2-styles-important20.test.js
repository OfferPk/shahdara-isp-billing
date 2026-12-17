// CSS Phase 4 G42c2 — styles important tail 20. Census at base:
// 348 flagged declarations (comments excluded). Fourteen flags
// demote across audited families: the phone privacy-pill /
// command-palette / shortcuts hide (ID selectors over the base
// flex pill and button defaults, later phone display-none twins
// for the pill), the batch/invoice/audit/register print control
// hides split from their modal-heading selectors (the heading
// and modal-actions display flags stay against the flagged
// phone sticky-heading/footer rules, probe-caught at print
// 360px; the remaining controls selectors at (0,2,1) sit above the
// base flex class rules and carry no inline display), the phone
// modal-heading block subset (display, justify-content, width,
// max-width, box-sizing, z-index and box-shadow — base header
// rules carry the same flex values and no rival sets the rest;
// align-items stays against the billing header centre rule, gap
// against the ID-scoped small-sheet heading gaps, position/top/
// background/padding/margin against the QC and top-defaulters
// header rules), and the phone footer/actions block subset
// (z-index, flex-wrap, width, max-width, box-sizing, box-shadow
// — no rival sets them on the actions classes; position/bottom
// stay against the sticky backup/new-customer actions, display
// against the statement grid twin, gap/margin/padding against
// the per-modal actions rules, background against their surface
// twins). Kept load-bearing, disclosed: cert print card
// background/colour/width flags (dark twins at (1,2,0) and the
// flagged phone shell), print visibility guards, modal sizing,
// phone dialog shell, button floor, hidden guards, focus
// baseline, reduced motion, health-pill hardening, and the
// non-print families not audited here. 334 stayed; G42c3 then demoted eleven audited flags, so 323 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42c2: census drops from 348 to 334', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42c2: phone privacy-pill hide demotes', () => {
  assert.match(css, /\.privacy-pill,#commandPaletteTrigger,#shortcutsHelpButton\{display:none\}/);
});

test('G42c2: print control hides demote, heading hides stay flagged', () => {
  assert.match(css, /body\.printing-batch \.batch-receipt-card \.modal-actions \{\s*display: none !important;\s*\}/); // G42d0: heading arm split out unflagged
  assert.match(css, /body\.printing-batch \.batch-receipt-controls,[\s\S]*?body\.printing-batch \.batch-slip-wa-btn \{\s*display: none;\s*\}/);
  assert.match(css, /body\.printing-invoice \.invoice-modal-controls \{\s*display: none;\s*\}/);
  assert.match(css, /body\.printing-audit \.audit-modal-actions \{\s*display: none !important;\s*\}/); // G42d0: heading arm split out unflagged
  assert.match(css, /body\.printing-register \.register-modal-actions \{\s*display: none !important;\s*\}/);
});

test('G42c2: phone modal-heading subset demotes, rival-beaten flags stay', () => {
  assert.match(css, /dialog \.modal-heading \{\s*display: flex;\s*align-items: flex-start !important;\s*justify-content: space-between;\s*gap: var\(--space-2\) !important;\s*width: 100%;\s*max-width: 100%;\s*box-sizing: border-box;\s*position: sticky !important;\s*top: -16px !important;\s*z-index: 10;/);
  assert.match(css, /box-shadow: 0 1px 0 var\(--line, var\(--color-neutral-200\)\);\s*\}/);
});

test('G42c2: phone footer subset demotes, rival-beaten flags stay', () => {
  assert.match(css, /dialog footer \{\s*position: sticky !important;\s*bottom: -16px !important;\s*z-index: 10;\s*background: var\(--modal-surface, var\(--color-neutral-0\)\) !important;\s*display: flex !important;\s*flex-wrap: wrap;\s*gap: var\(--space-2\) !important;\s*width: 100%;\s*max-width: 100%;\s*box-sizing: border-box;\s*margin-top: 14px !important;/);
  assert.match(css, /box-shadow: 0 -1px 0 var\(--line, var\(--color-neutral-200\)\);\s*\}/);
});
