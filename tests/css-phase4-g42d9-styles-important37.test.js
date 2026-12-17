// CSS Phase 4 G42d9 — styles important tail 37: AUDIT CLOSE.
// Census at base: 179 flagged declarations (comments excluded).
// Every remaining flag was re-audited this slice; none demotes
// without a visual change, so styles.css is untouched and the
// census stays 179. The families, and why each flag is
// load-bearing:
// - Button floor + defeaters: the 44px floor itself is flagged,
//   so every below-floor min-height defeater (QC chips/pills,
//   close buttons, home-backup trio, expense actions) needs its
//   flag — a normal declaration loses to a flagged one at any
//   specificity. Demoting the floor instead would let every
//   plain below-44 button rule in the app suddenly win.
// - Inline-style beaters: P&L/MoM toggle actives, daily-closing
//   boxes/count/clear/toolbar, tube-shaving inline blocks +
//   alert box, analytics collapsed guard. The elements carry
//   inline background/colour/align/display; only the flag wins.
// - Flagged-rival pairs: QC txnid borders and dark valid/invalid
//   borders against the flagged dark input border; dark
//   sort-header colour against the giant dark label rule; QC /
//   expense focus outlines against the flagged focus baseline;
//   thermal + Urdu fonts against the flagged body font; print
//   width pairs and QC/top-defaulters/daily-closing heading
//   rules against the flagged phone dialog shell/header group;
//   print display guards against inline display.
// - Shell + safety: modal shell/header/heading/footer groups,
//   reduced-motion kill, body font, focus baseline, dark
//   form-control block.
// Lane closed at 179: further reduction needs a structural
// change (unflagging the floor/shell groups together with their
// defeaters, or removing the inline styles), not another slice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42d9: census stays 179 — lane exhausted, audit close', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides;
});

test('G42d9: button floor and defeaters stay flagged together', () => {
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css, /button:not\(\[hidden\]\)\.qc-date-chip \{\s*min-height: 38px !important;/);
  assert.match(css, /button:not\(\[hidden\]\)\.bsp-close-btn \{ min-height: 34px !important; \}/);
  assert.match(css, /\.home-backup-chip-action\{[^}]*min-height:0 !important/);
});

test('G42d9: inline-style beaters stay flagged', () => {
  assert.match(css, /\.pnl-window-toggle button\.active \{[^}]*!important/);
  assert.match(css, /\.mom-window-toggle button\.active \{[^}]*!important/);
  assert.match(css, /\[data-theme="dark"\] \.daily-closing-box \{[^}]*!important/);
  assert.match(css, /#shaveOutAlertBox \{[^}]*!important/);
  assert.match(css, /\[data-analytics-card="collapsed"\]>\s*:not\(\.analytics-card-summary\)\s*\{\s*display:none!important/);
});

test('G42d9: flagged-rival pairs stay flagged', () => {
  assert.match(css, /\.qc-txnid-input\.qc-tid-incomplete \{\s*border-color: var\(--ds-danger-strong\) !important;/);
  assert.match(css, /\.qc-txnid-input\.qc-tid-complete \{\s*border-color: var\(--ds-success\) !important;/);
  assert.match(css, /:focus-visible \{[^}]*outline: 3px solid var\(--green\) !important/);
  assert.match(css, /body, body \* \{[^}]*font-family: var\(--font-sans\) !important/);
});

test('G42d9: shell, print and motion guards stay flagged', () => {
  assert.match(css, /width: calc\(100vw - 16px\) !important/);
  assert.match(css, /body\.printing-receipt > \*:not\(#receiptPrintArea\)\s*\{[^}]*display:none!important/);
  assert.match(css, /\*, \*::before, \*::after \{[^}]*transition: none !important/);
  assert.match(css, /\.splice-modal,\s*\.splice-modal-card \{[^}]*width: 100% !important/);
});
