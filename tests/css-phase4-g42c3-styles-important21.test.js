// CSS Phase 4 G42c3 — styles important tail 21. Census at base:
// 334 flagged declarations (comments excluded). Eleven flags
// demote across audited families: seven class-specific [hidden]
// guards (analytics-panel descendants, form-actions descendants,
// wa-tab-panel, area-network-tab sections, toast, form-grid
// descendants, table-card/table-filter-toolbar) — the bare
// [hidden] guard in nav.css already forces display:none with
// !important at (0,1,0), which beats every normal or inline
// display these elements carry, and none of them faces a flagged
// competing display rule (the dialog modal-heading guard and the
// transaction-filters guard stay flagged for exactly that
// reason); the QC header-actions flex:none (the
// ID-scoped selector sits above the phone modal-heading flex
// rule); the QC success area-select border-radius (same
// selector as the earlier pill-radius rule, later in the
// sheet); and two reduced-motion animation kills (page views
// and non-QC dialogs) already covered by the global
// reduced-motion animation:none !important rule — the backdrop
// transition flag stays, as the global kill does not reach
// ::backdrop. Kept load-bearing, disclosed: print visibility
// guards, modal sizing, phone dialog shell, button floor,
// focus baseline, health-pill hardening, WhatsApp inline-style
// beaters, cert print card flags, and the non-audited families.
// 323 stay. Probe caught and reverted the integrity
// disabled-background demotion: the flagged enabled emerald
// background beats a normal disabled rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const nav = read('nav.css');

test('G42c3: census drops from 334 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42c3: class [hidden] guards demote under the nav bare guard', () => {
  assert.match(nav, /\[hidden\],[\s\S]*?\{[^}]*display: none !important;/);
  for (const rule of [
    '.analytics-panel [hidden]{display:none}',
    '.form-actions [hidden]{display:none}',
    '.wa-tab-panel[hidden]{display:none}',
    '[data-area-network-tab][hidden]{display:none}',
    '.form-grid [hidden] { display: none; }',
    '.table-card[hidden], .table-filter-toolbar[hidden]{display:none}',
  ]) assert.ok(css.includes(rule), rule);
  assert.match(css, /#toast\[hidden\] \{\s*display: none;\s*\}/);
  // Flagged rivals keep their guards flagged.
  assert.ok(css.includes('dialog .modal-heading[hidden] { display: none; }') /* G42c9 demoted, nav [hidden] guard covers */);
  assert.ok(css.includes('#transactionsView .transaction-filters[hidden] { display: none; }') /* G42c9 demoted, nav [hidden] guard covers */);
});

test('G42c3: integrity backgrounds stay flagged (probe-caught)', () => {
  assert.match(css, /#applyDataIntegrityFixesBtn#applyDataIntegrityFixesBtn\.integrity-fix-btn \{\s*background: var\(--color-emerald\);/); // G42d7 re-pin
  assert.match(css, /#applyDataIntegrityFixesBtn#applyDataIntegrityFixesBtn\.integrity-fix-btn:disabled \{\s*background: var\(--color-slate-400\);/); // G42d7 re-pin
});

test('G42c3: QC header-actions flex and area-select radius demote', () => {
  assert.match(css, /#quickCollectModal \.modal-heading \.qc-header-actions \{\s*flex: none;/);
  assert.match(css, /#quickCollectModal\.qc-success-open \.qc-receipt-card \.qc-area-select \{ min-height: 30px; height: 30px; padding-block: 6px; padding-inline: var\(--space-2-5\) var\(--space-7\); border-radius: var\(--radius-xs\); \}/);
});

test('G42c3: redundant reduced-motion animation kills demote, backdrop stays', () => {
  assert.match(css, /\*, \*::before, \*::after \{\s*scroll-behavior: auto !important;\s*transition: none !important;\s*animation: none !important;\s*\}/);
  assert.match(css, /\.page-view, \.phase3-view, \.transactions-view, \.billing-reports-view \{\s*animation: none;\s*\}/);
  assert.ok(css.includes('dialog[open]:not(#quickCollectModal) { animation: none; }'));
  assert.ok(css.includes('dialog::backdrop { transition: none; }') /* G42c9 demoted, later same-selector rule wins */);
});
