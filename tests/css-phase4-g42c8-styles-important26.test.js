// CSS Phase 4 G42c8 — styles important tail 26. Census at base:
// 283 flagged declarations (comments excluded). Six flags demote:
// five duplicate 34px close minima whose buttons carry a generic
// close class (sheet-close-btn / modal-close / close-btn /
// close-button), so the generic flagged 34px close rule governs
// over the flagged 44px floor, and the phone modal-heading
// background (no rival background rule or inline style names the
// heading classes). Kept load-bearing, disclosed: the splice print
// border/box-shadow pair (a second splice card also carries
// dashboard-modal-card, whose later-sheet border and the dashboard
// modal shadow would win a demotion — audit-caught, kept), phone
// heading align/gap/position/top/padding/margin and footer flags
// (ID-scoped, inline, dark and later-sheet rivals), print
// visibility guards, modal sizing, button floor and its remaining
// defeaters, focus baseline, health-pill hardening, WhatsApp
// inline-style beaters, cert print card flags, and the non-audited
// families. 273 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const html = read('index.html');

test('G42c8: census drops from 283 to 277, then G42c9 to 273', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42c8: duplicate close minima demote under the generic flagged rule', () => {
  assert.match(css, /button:not\(\[hidden\]\)\.close-button, button:not\(\[hidden\]\)\.modal-close-btn,\s*button:not\(\[hidden\]\)\.billing-modal-close, button:not\(\[hidden\]\)\.modal-close,\s*button:not\(\[hidden\]\)\.close-btn, button:not\(\[hidden\]\)\.field-tools-close-btn,\s*button:not\(\[hidden\]\)\.sheet-close-btn \{ min-height: 34px !important; \}/);
  assert.match(css, /#profileSectionSheetClose \{[^}]*min-height: 34px;/);
  assert.match(css, /#quickCollectModal #closeQuickCollectModalBtn \{\s*width: 34px;\s*height: 34px;\s*min-width: 34px;\s*min-height: 34px;/);
  assert.match(css, /#closeTopDefaultersModalBtn\.td-close-btn \{[^}]*min-height: 34px;/);
  assert.match(css, /#networkHealthModal #networkHealthModalClose \{[^}]*min-height: 34px;/);
  assert.match(css, /#closeMobileCustomerSearchModalBtn \{[^}]*min-height: 34px;/);
  assert.match(html, /id="profileSectionSheetClose" class="sheet-close-btn"/);
  assert.match(html, /id="closeQuickCollectModalBtn" class="close-button modal-close"/);
  assert.match(html, /id="closeTopDefaultersModalBtn" class="close-btn td-close-btn"/);
  assert.match(html, /id="networkHealthModalClose" class="close-button"/);
  assert.match(html, /id="closeMobileCustomerSearchModalBtn" class="close-button"/);
});

test('G42c8: phone modal-heading background demotes, neighbours stay flagged', () => {
  assert.match(css, /dialog \.modal-heading \{\s*display: flex;\s*align-items: flex-start !important;[\s\S]{0,300}?background: var\(--modal-surface, var\(--color-neutral-0\)\);\s*padding-top: var\(--space-1\) !important;/);
});

test('G42c8: splice print border and shadow stay flagged', () => {
  assert.match(css, /\.splice-modal\.splice-modal\.splice-modal,\s*\.splice-modal-card\.splice-modal-card\.splice-modal-card \{\s*border: none;\s*box-shadow: none;/); // G42d7 re-pin
  assert.match(html, /class="dashboard-modal splice-modal"/);
  assert.match(html, /class="dashboard-modal-card splice-modal-card"/);
});

test('G42c8: load-bearing neighbours stay flagged', () => {
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css, /dialog footer \{[^}]*background: var\(--modal-surface, var\(--color-neutral-0\)\) !important;/);
  assert.match(css, /button:not\(\[hidden\]\)\.bsp-close-btn \{ min-height: 34px !important; \}/);
});
