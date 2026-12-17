// CSS Phase 4 G42d7 — styles important tail 35. Census at base:
// 199 flagged declarations (comments excluded). Eight flags
// demote, no visual change:
// - dark body background: [data-theme="dark"] body (0,1,1) already
//   beats the light body gradient and the print body background
//   (both (0,0,1)); no inline body style anywhere.
// - integrity fix button (3): selector strengthened to the
//   repeated ID (2,1,0), beating .primary-button (0,1,0), its
//   hover (0,2,0) and the dark-contrast primary colour rule
//   whose :is() carries an ID argument, so (1,1,0) in a later
//   sheet (probe caught the class-only strengthening losing).
// - splice print border/shadow/background/colour (4): class
//   tripled (0,3,0), beating the dark splice card rules (0,2,0,
//   styles + dashboard) and the dashboard card base (0,1,0).
//   The width pair stays flagged in its own rule (phone shell).
// Kept load-bearing, disclosed: inline-style beaters (WhatsApp,
// P&L/MoM toggles, daily-closing, tube-shaving, analytics
// collapsed), button floor + defeaters (inline 36px buttons),
// focus baseline + expense/QC focus, health-pill hardening,
// print display guards + modal sizing, cert/ID-arm print width
// pairs, QC heading guards, dark sort-header colour, dark
// form-control block, reduced motion, body font, invalid
// borders, thermal/lang fonts, QC txnid borders. 191 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42d7: census drops from 199 to 191, then 179 (G42d8)', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border);
});

test('G42d7: dark body background demotes', () => {
  assert.match(css, /\[data-theme="dark"\] body \{\s*background: radial-gradient\(ellipse at 86% -10%, rgb\(23 54 44\) 0, transparent 40%\), rgb\(12 21 18\);/);
});

test('G42d7: integrity button strengthened, no flag', () => {
  assert.match(css, /#applyDataIntegrityFixesBtn#applyDataIntegrityFixesBtn\.integrity-fix-btn \{\s*background: var\(--color-emerald\);\s*border-color: var\(--color-success\);\s*color: var\(--color-neutral-0\);\s*\}/);
  assert.match(css, /#applyDataIntegrityFixesBtn#applyDataIntegrityFixesBtn\.integrity-fix-btn:disabled \{\s*background: var\(--color-slate-400\);/);
});

test('G42d7: splice print tripled class demotes, width stays', () => {
  assert.match(css, /\.splice-modal\.splice-modal\.splice-modal,\s*\.splice-modal-card\.splice-modal-card\.splice-modal-card \{\s*border: none;\s*box-shadow: none;\s*background: var\(--color-neutral-0\);\s*color: #000;\s*\}/);
  assert.match(css, /\.splice-modal,\s*\.splice-modal-card \{\s*width: 100% !important;\s*max-width: 100% !important;\s*\}/);
});

test('G42d7: load-bearing families stay flagged', () => {
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css, /\.whatsapp-button\.whatsapp-button\.whatsapp-button \{[^}]*background: var\(--color-whatsapp\);/); // G42d8: tripled class demotes
  assert.match(css, /\.customer-card-health-pill\.customer-card-health-pill\.health-risk \{ background: var\(--qc-amber-soft-bg\); color: var\(--ds-warning\);/); // G42d8: tripled class demotes
});
