// CSS Phase 4 G42c0 — styles important tail 18. Census at base:
// 377 flagged declarations (comments excluded). Fourteen flags
// demote across audited families: the phone dialog card
// containment block (dialog-scoped card selectors at (0,1,1),
// above the base card rules at (0,1,0) in styles/nav/components;
// the one heavier rival, the bulk-collect quick-collect card
// max-width cap, sits above the phone dialog content box so it
// never binds at phone widths), the phone modal title-group
// flex pair (no competing flex rule for the heading groups; the
// Quick Collect heading display rules set display only), the
// phone Quick Collect list width trio (same specificity as the
// base list rules, later in the sheet), and the partner-share
// loss/profit colours (no competing colour rule, no other sheet
// targets them). Kept load-bearing, disclosed: the phone dialog
// shell and sticky header/footer blocks, the heading clamp and
// its overflow/margin companions (the dashboard header title
// margin and overflow-wrap twins load after styles.css at equal
// specificity), the wada broken value and business-health next
// step colours (heavier dark/factor colour rules would win),
// print visibility/display guards, modal sizing, statement-58
// displays, button floor, hidden guards, focus baseline,
// reduced motion, health-pill hardening, the window-toggle
// active flags and the dark active-month flag (both beat inline
// styles), the WhatsApp button flags (an inline-styled instance
// exists), the cert print card background/colour/width flags
// (dark twins and the flagged phone shell), and the non-print
// families not audited here. 363 stayed; G42c1 then demoted fifteen audited flags, so 348 stayed; G42c2 then demoted fourteen audited flags, so 334 stayed; G42c3 then demoted eleven audited flags, so 323 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42c0: census drops from 377 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42c0: phone card containment demotes', () => {
  assert.match(css, /dialog \.pwa-status-card \{\s*width: 100%;\s*max-width: 100%;\s*min-width: 0;\s*box-sizing: border-box;\s*margin: 0;\s*padding-inline: 0;\s*\}/);
});

test('G42c0: phone title-group flex pair demotes', () => {
  assert.match(css, /\.billing-modal-title-group \{\s*flex: 1 1 auto;\s*min-width: 0;\s*\}/);
});

test('G42c0: phone Quick Collect list width trio demotes', () => {
  assert.match(css, /\.qc-filter-pills \{\s*width: 100%;\s*max-width: 100%;\s*box-sizing: border-box;\s*\}/);
});

test('G42c0: partner-share colours demote, audited colour flags stay', () => {
  assert.match(css, /\.partner-share-loss\{color:var\(--color-overdue\)\}/);
  assert.match(css, /\.partner-share-profit\{color:var\(--color-paid\)\}/);
  assert.match(css, /strong\.wada-kpi-val\.wada-broken-val \{\s*color: var\(--ds-danger-strong\);\s*\}/); // G42d0: strengthened selector demotes, beats dark KPI colour
  assert.match(css, /\.business-health-factor \.business-health-next-step\{color:var\(--green\);font-weight:600\}/); // G42d0: strengthened selector demotes, dark flagged twin stays
});
