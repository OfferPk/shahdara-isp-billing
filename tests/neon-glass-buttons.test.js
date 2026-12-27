// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42y: dead surface/muted fallback literals dropped; ratchet re-pinned.
// G42x: dark brand green + ink fallback literals ride tokens; ratchet re-pinned.
// G42w: info-blue/due-orange/dark-muted literals ride tokens; ratchet re-pinned.
// G42v: strip-blue/critical-red literals ride tokens; ratchet re-pinned.
// G42u: dark-amber/deep-amber literals ride tokens; ratchet re-pinned.
// G42t: dark-danger/success-bg literals ride tokens; ratchet re-pinned.
// G42s: danger-light/deep-green literals ride tokens; ratchet re-pinned.
// G42r: dues-zero pair literals ride phs-dues-zero tokens; ratchet re-pinned.
// G42q: info pair literals ride color-info-dark/soft tokens; ratchet re-pinned.
// G42p: dark line/surface literals ride ds-line/dk-surface tokens; ratchet re-pinned.
// G42o: dark surface/ink literals ride dk tokens; ratchet re-pinned.
// tests/neon-glass-buttons.test.js
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// Neon Glassy buttons — user-told task (prep: neon-glass-buttons-prep.md).
// D1(b): ADDITIVE opt-in classes, NEVER a global redefine of the shared
// .primary-button / .secondary-button rules. The glassy classes ride
// ALONGSIDE the base class on the named surfaces only:
//   - the 9 Quick Collect buttons in index.html,
//   - the 27 primary + 51 secondary buttons inside the <div
//     class="modal-actions"> blocks in index.html,
//   - the 2 inline-bill buttons in customer-plan.js and the 3
//     Easypaisa-settings/import buttons in payments-inbox.js,
//   - the Collect Cash + Send WhatsApp CTAs in nav-pending-actions.js
//     (the Fulfill button stays .btn-success — its contrast is its own
//     item, prep §10).
// D2(a): classes in components.css (token-only, 0 hex), 5 glass tokens in
// tokens.css, dark variant in dark-contrast.css. D6(a): transition lists
// named properties only, never `all`. D7(a): this file asserts NO parity
// total and must carry NEITHER the current NOR the previous parity total
// as a bare literal anywhere, including comments (see the self-guard at
// the bottom — it uses split literals, the chain's approved form).
// The gradient stops are the CORRECTED darker stops: the spec's
// rgba(16,185,129,0.85) stop composites to #34c494 in light and white
// text on it reads 2.22:1 — the corrected stops read 6.82:1 / 9.79:1 in
// light and 8.00:1 / 11.51:1 in dark (all >= 4.5:1). The secondary tint
// reads 7.41:1 light / 12.48:1 dark. Dark dk-ink text on the two stops
// reads 7.05:1 / 10.13:1. No browser sample exists for this task (local
// headless Chrome is LNA-blocked); the 360px + on-phone contrast check is
// owed after deploy, as the PR body discloses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (n) => readFileSync(join(root, n), 'utf8');
const selfSrc = readFileSync(fileURLToPath(import.meta.url), 'utf8');
const componentsCss = read('components.css');
const darkCss = read('dark-contrast.css');
const tokensCss = read('tokens.css');
const stylesCss = read('styles.css');
const navCss = read('nav.css');
const indexHtml = read('index.html');
const customerPlanJs = read('customer-plan.js');
const paymentsInboxJs = read('payments-inbox.js');
const pendingActionsJs = read('nav-pending-actions.js');

// ---- WCAG contrast helpers (same math as the prep repro) ----
const lum = (rgb) => {
  const f = (c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
};
const cr = (a, b) => {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};
const comp = (fg, bg, al) => fg.map((v, i) => Math.round(v * al + bg[i] * (1 - al)));
const WHITE = [255, 255, 255];
const LIGHT_BG = [255, 255, 255];
const DARK_MODAL = [20, 36, 31]; // [data-theme="dark"] .modal background #14241f
const DK_INK = [232, 243, 238]; // --dk-ink #e8f3ee
const SECONDARY_TEXT_LIGHT = [54, 87, 75]; // #36574b
const STOP_TOP = [6, 95, 70]; const STOP_TOP_A = 0.95; // rgba(6,95,70,0.95)
const STOP_BOTTOM = [9, 67, 56]; const STOP_BOTTOM_A = 0.95; // rgba(9,67,56,0.95)
const TINT = [16, 185, 129]; const TINT_A = 0.08; // rgba(16,185,129,0.08)

const ruleBody = (css, selector) => {
  const m = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}').exec(css);
  return m ? m[1] : null;
};
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

test('neon glassy: the two classes exist in components.css and the gradient rides the tokens', () => {
  const neon = ruleBody(componentsCss, '.btn-neon-glass');
  const glass = ruleBody(componentsCss, '.btn-glass-secondary');
  assert.ok(neon, '.btn-neon-glass rule missing from components.css');
  assert.ok(glass, '.btn-glass-secondary rule missing from components.css');
  assert.match(neon, /background:\s*linear-gradient\(135deg,\s*var\(--btn-glass-primary-top\),\s*var\(--btn-glass-primary-bottom\)\)/,
    'primary gradient must spell the two token vars, not literals');
  assert.match(glass, /background:\s*var\(--btn-glass-secondary-bg\)/,
    'secondary background must spell the tint token');
  assert.match(neon, /border:\s*var\(--border-width\) solid var\(--btn-glass-primary-border\)/); // G13z9: width rides exact token
  assert.match(glass, /border:\s*var\(--border-width\) solid var\(--btn-glass-secondary-border\)/); // G13z9: width rides exact token
  // The spec's failing stops must be nowhere in the new CSS.
  assert.ok(!((componentsCss + tokensCss).includes('rgba(16, 185, 129, 0.85)')),
    'spec gradient stop rgba(16,185,129,0.85) still present — it fails contrast');
});

test('neon glassy: the 13 glass tokens exist in tokens.css with the sim values, rgba only', () => {
  for (const [name, value] of [
    ['--btn-glass-primary-top', 'rgba(6, 95, 70, 0.95)'],
    ['--btn-glass-primary-bottom', 'rgba(9, 67, 56, 0.95)'],
    ['--btn-glass-secondary-bg', 'rgba(16, 185, 129, 0.08)'],
    ['--btn-glass-primary-border', 'rgba(110, 231, 183, 0.65)'],
    ['--btn-glass-secondary-border', 'rgba(16, 185, 129, 0.3)'],
    ['--btn-glass-glow', 'rgba(16, 185, 129, 0.45)'],
    ['--btn-glass-glow-hover', 'rgba(16, 185, 129, 0.65)'],
    ['--btn-glass-glow-soft', 'rgba(16, 185, 129, 0.25)'],
    ['--btn-glass-shadow', 'rgba(16, 185, 129, 0.12)'],
    ['--btn-glass-border-hover', 'rgba(16, 185, 129, 0.7)'],
    ['--btn-glass-highlight', 'rgba(255, 255, 255, 0.45)'],
    ['--btn-glass-highlight-strong', 'rgba(255, 255, 255, 0.8)'],
    ['--btn-glass-text-shadow', 'rgba(0, 0, 0, 0.25)'],
  ]) {
    assert.ok(tokensCss.includes(`${name}: ${value};`), `token ${name}: ${value} missing from tokens.css`);
  }
  // The five gradient/border tokens are the prep's; the eight glow /
  // shadow / highlight tokens exist because receipt-footer-studio.test.js
  // slices components.css from its SISP-96 marker to EOF and its regex
  // bans `rgba(` there — so the glassy rules must spell every colour as
  // a var(), never a literal (see the no-literals test below).
  const tokenBlock = tokensCss.slice(tokensCss.indexOf('--btn-glass-primary-top'), tokensCss.indexOf('--btn-glass-text-shadow: rgba(0, 0, 0, 0.25);') + 60);
  assert.ok(!tokenBlock.includes('#'), 'glass token values must be rgba — no hex (ratchet)');
});

test('neon glassy: contrast table recomputed in-test — every surface >= 4.5:1', () => {
  const lightTop = comp(STOP_TOP, LIGHT_BG, STOP_TOP_A);
  const lightBottom = comp(STOP_BOTTOM, LIGHT_BG, STOP_BOTTOM_A);
  const darkTop = comp(STOP_TOP, DARK_MODAL, STOP_TOP_A);
  const darkBottom = comp(STOP_BOTTOM, DARK_MODAL, STOP_BOTTOM_A);
  const ratios = {
    'white on top stop, light': cr(WHITE, lightTop),
    'white on bottom stop, light': cr(WHITE, lightBottom),
    'white on top stop, dark': cr(WHITE, darkTop),
    'white on bottom stop, dark': cr(WHITE, darkBottom),
    'dk-ink on top stop, dark': cr(DK_INK, darkTop),
    'dk-ink on bottom stop, dark': cr(DK_INK, darkBottom),
    'secondary text on tint, light': cr(SECONDARY_TEXT_LIGHT, comp(TINT, LIGHT_BG, TINT_A)),
    'dk-ink on tint, dark': cr(DK_INK, comp(TINT, DARK_MODAL, TINT_A)),
  };
  for (const [label, v] of Object.entries(ratios)) {
    assert.ok(v >= 4.5, `${label} reads ${v.toFixed(2)}:1, below 4.5:1`);
  }
});

test('neon glassy: dark override sets dk-ink text AFTER the :is(.primary-button) dark-text rule', () => {
  const isRuleIdx = darkCss.indexOf(':is(.primary-button');
  const neonDarkIdx = darkCss.indexOf('.btn-neon-glass');
  assert.ok(isRuleIdx >= 0, 'dark-contrast.css lost the :is(.primary-button) rule');
  assert.ok(neonDarkIdx > isRuleIdx, 'dark .btn-neon-glass override must sit AFTER the :is(.primary-button) rule');
  assert.match(darkCss, /\[data-theme="dark"\]\s*\.btn-neon-glass\s*\{[^}]*color:\s*var\(--dk-ink\)\s*!important[^}]*\}/,
    'dark .btn-neon-glass must set color: var(--dk-ink) !important');
  // G44h demoted the glass-secondary flags: the element also
  // rides .secondary-button, so the flagged button group governs
  // its resting surface exactly as before; values unchanged.
  assert.match(darkCss, /\[data-theme="dark"\]\s*\.btn-glass-secondary\s*\{[^}]*background:\s*var\(--btn-glass-secondary-bg\);[^}]*color:\s*var\(--dk-ink\);[^}]*\}/,
    'dark .btn-glass-secondary must keep the tinted glass + dk-ink text');
  // The white slab (spec draft) must NOT be the dark secondary background.
  const darkSecondary = darkCss.slice(darkCss.indexOf('.btn-glass-secondary'), darkCss.indexOf('.btn-glass-secondary') + 600);
  assert.ok(!darkSecondary.includes('rgba(255, 255, 255, 0.65)'), 'white slab in dark secondary — it reads 1.89:1');
});

test('neon glassy: no new :focus-visible rule, no outline, no min-height/height, floor intact', () => {
  assert.ok(!/\.btn-neon-glass:focus-visible|\.btn-glass-secondary:focus-visible/.test(componentsCss + darkCss),
    'new classes must add no :focus-visible rule (589 tally)');
  const neon = ruleBody(componentsCss, '.btn-neon-glass');
  const glass = ruleBody(componentsCss, '.btn-glass-secondary');
  assert.ok(!neon.includes('outline') && !glass.includes('outline'), 'new classes must set no outline');
  assert.ok(!/min-height|[^a-z-]height\s*:/.test(neon + glass), 'new classes must set no min-height/height');
  assert.match(stylesCss, /button:not\(\[hidden\]\)\s*\{\s*min-height:\s*44px\s*!important;?\s*\}/,
    '44px button floor must stay intact');
  // D6(a): transition lists named properties only — never `all`.
  assert.ok(!/transition:[^;]*\ball\b/.test(neon + glass), 'new classes must never transition `all`');
  // G31b (4v-2): the 0.2s durations ride the --motion-slow token.
  assert.match(neon, /transition:\s*transform var\(--motion-slow\) ease, box-shadow var\(--motion-slow\) ease, border-color var\(--motion-slow\) ease, background-color var\(--motion-slow\) ease/);
});

test('neon glassy: hover glow + lift exist; hover sets no background (base :hover colour governs — measured, disclosed)', () => {
  const neonHover = ruleBody(componentsCss, '.btn-neon-glass:hover');
  const glassHover = ruleBody(componentsCss, '.btn-glass-secondary:hover');
  assert.ok(neonHover, '.btn-neon-glass:hover missing');
  assert.ok(glassHover, '.btn-glass-secondary:hover missing');
  assert.match(neonHover, /transform:\s*translateY\(-1px\)/);
  assert.match(neonHover, /box-shadow:\s*0 0 24px var\(--btn-glass-glow-hover\)/);
  assert.match(glassHover, /border-color:\s*var\(--btn-glass-border-hover\)/);
  // The base-class :hover rules (.primary-button:hover, .secondary-button:hover,
  // .btn-primary:hover — all (0,2,0)) still set the background on hover; the
  // glassy hover rules deliberately declare none, so the button shows the
  // base hover colour + the glassy glow and lift. That is the sim's accepted
  // behaviour; pin it so a later "fix" is a deliberate decision, not drift.
  assert.ok(!/background\s*:/.test(neonHover + glassHover), 'glassy hover rules must declare no background');
  // Phase 3 P3-2a: the neon :active selector is qualified to (0,3,1) so the
  // designed 0.97 renders — the plain (0,2,0) selector lost to the global
  // (0,2,1) press rule and never rendered. Intent unchanged: neon :active is 0.97.
  assert.match(ruleBody(componentsCss, 'button.btn-neon-glass:not(:disabled):active'), /transform:\s*scale\(0\.97\)/);
  // Phase 3 P3-2b: the glass-secondary :active selector is qualified the
  // same way so the press renders. Value is 0.98, the secondary press:
  // glass-secondary always rides alongside .secondary-button, and
  // components.css loads after styles.css, so at equal specificity this
  // rule wins — the two must agree. The old 0.97 never rendered (dead
  // (0,2,0) rule), so nothing visible changes from the value move.
  assert.match(ruleBody(componentsCss, 'button.btn-glass-secondary:not(:disabled):active'), /transform:\s*scale\(0\.98\)/);
});

test('neon glassy: the new rules spell every colour as a var() — no colour literals', () => {
  // The SISP token-only tests slice components.css from their marker to
  // EOF, and receipt-footer-studio's regex also bans `rgba(` — so the
  // glassy rules must contain no colour literal at all: no rgba(, no
  // rgb(, no hex. The values live in tokens.css (13 glass tokens).
  const tail = componentsCss.slice(componentsCss.indexOf('/* Neon Glassy buttons'));
  assert.ok(tail.length > 0, 'glassy block missing from components.css');
  assert.ok(!/rgba?\s*\(/.test(tail), 'a colour literal (rgba/rgb) slipped into the glassy rules');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'a hex literal slipped into the glassy rules');
});

test('neon glassy: the 9 QC buttons carry the glassy classes additively', () => {
  const qcOk = (id, extra, base) => {
    const m = new RegExp(`<button[^>]*id="${id}"[^>]*>`).exec(indexHtml);
    return !!m && m[0].includes(extra) && m[0].includes(base);
  };
  for (const id of ['quickCollectDirectSaveBtn', 'quickCollectConfirmSaveBtn', 'quickCollectWhatsAppBtn']) {
    assert.ok(qcOk(id, 'btn-neon-glass', 'primary-button'), `${id} must carry btn-neon-glass alongside primary-button`);
  }
  for (const id of ['quickCollectShareImageBtn', 'quickCollectPrintReceiptBtn', 'quickCollectBluetoothPrintBtn']) {
    assert.ok(qcOk(id, 'btn-glass-secondary', 'secondary-button'), `${id} must carry btn-glass-secondary alongside secondary-button`);
  }
  // QC receipt buttons tint (2026-11-21): the + Same Customer button now
  // carries the additive tint class `qc-btn-same` AFTER btn-glass-secondary
  // (the user's spec: one semantic tint per action), so the class list is
  // longer while the glassy classes are unchanged. The exact-string match
  // below used to require btn-glass-secondary to be the LAST class; it now
  // admits a trailing tint class. Intent preserved: both .qc-next-btn
  // buttons still carry btn-glass-secondary alongside secondary-button.
  const nextBtnTags = [...indexHtml.matchAll(/<button[^>]*class="([^"]*)"[^>]*>/g)]
    .map((m) => m[1])
    .filter((cls) => cls.split(/\s+/).includes('qc-next-btn'));
  assert.equal(nextBtnTags.length, 2, 'both .qc-next-btn buttons must exist');
  for (const cls of nextBtnTags) {
    const parts = cls.split(/\s+/);
    assert.ok(parts.includes('secondary-button') && parts.includes('btn-glass-secondary'),
      'both .qc-next-btn buttons must carry btn-glass-secondary');
  }
  assert.match(indexHtml, /id="quickCollectDoneCloseBtn"[^>]*class="secondary-button qc-done-btn btn-glass-secondary(\s[^"]*)?"/,
    'quickCollectDoneCloseBtn must carry btn-glass-secondary');
});

test('neon glassy: every modal-actions button in index.html is glassy (28 primary + 53 secondary)', () => {
  // Receipt customer number (2026-12-02): the new Business identity modal
  // adds one modal-actions block with one primary (Save) + one secondary
  // (Cancel) glassy button — 26 → 27 primary, 50 → 51 secondary.
  // Re-pin (Gemini API Keys settings 2026-12-10): the new dialog adds three modal-actions blocks — Add key (primary glassy), Add all + footer Close (secondary glassy) — 27 → 30 blocks, 27 → 28 primary, 51 → 53 secondary.
  // Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,473 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (Due-list block menu 2026-12-15): parity 5,473 → 5,482 — the item adds nine i18n keys, due_block_*, EN + UR.
  const opens = [...indexHtml.matchAll(/<div class="modal-actions[^"]*"/g)].map((m) => m.index);
  assert.equal(opens.length, 30, `modal-actions blocks: ${opens.length}, expected 30`);
  let primary = 0, secondary = 0, bare = 0;
  for (const o of opens) {
    let i = o, depth = 0, end = -1;
    while (true) {
      const m = /<(\/?)div\b[^>]*>/.exec(indexHtml.slice(i));
      assert.ok(m, 'unbalanced div inside a modal-actions block');
      if (m[1] === '') depth += 1;
      else {
        depth -= 1;
        if (depth === 0) { end = i + m.index + m[0].length; break; }
      }
      i += m.index + m[0].length;
    }
    const block = indexHtml.slice(o, end);
    for (const tag of block.match(/<button\b[^>]*>/g) || []) {
      const cls = (/class="([^"]*)"/.exec(tag) || [])[1]?.split(/\s+/) || [];
      if (cls.includes('primary-button') && cls.includes('btn-neon-glass')) primary += 1;
      else if (cls.includes('secondary-button') && cls.includes('btn-glass-secondary')) secondary += 1;
      else if (cls.includes('primary-button') || cls.includes('secondary-button')) bare += 1;
    }
  }
  assert.equal(bare, 0, `${bare} modal-actions button(s) left without a glassy class`);
  assert.equal(primary, 28, `glassy primary buttons in modal-actions: ${primary}, expected 28`);
  assert.equal(secondary, 53, `glassy secondary buttons in modal-actions: ${secondary}, expected 53`);
});

test('neon glassy: JS-template buttons are glassy (customer-plan 2, payments-inbox 3, pending CTAs 2)', () => {
  assert.match(customerPlanJs, /id="inlineBillCancelBtn" class="secondary-button btn-glass-secondary"/);
  assert.match(customerPlanJs, /id="inlineBillSaveBtn" class="primary-button btn-neon-glass"/);
  assert.match(paymentsInboxJs, /<button type="submit" class="primary-button btn-neon-glass">Save Settings<\/button>/);
  assert.match(paymentsInboxJs, /<button type="button" class="secondary-button btn-glass-secondary" data-close-settings>Cancel<\/button>/);
  assert.match(paymentsInboxJs, /<button type="button" class="secondary-button btn-glass-secondary" data-close-import>Close<\/button>/);
  assert.match(pendingActionsJs, /class="btn-primary pending-collect-btn btn-neon-glass"/);
  assert.match(pendingActionsJs, /class="btn-primary pending-wa-btn btn-neon-glass"/);
  // Scope pin: the Fulfill button stays .btn-success — its contrast is its
  // own item (prep §10); Mark Shared / Call / Postpone are likewise unnamed.
  assert.ok(!pendingActionsJs.includes('pending-fulfill-btn btn-neon-glass'),
    'Fulfill must NOT carry the glassy class (own item)');
});

test('neon glassy: the .pending-wa-btn scoped override is measured and beaten (0,3,0 > 0,2,0)', () => {
  // nav.css still carries the (0,2,0) scoped rule that beats plain .btn-neon-glass.
  assert.match(navCss, /\.pending-card-receipt\s+\.pending-wa-btn\s*\{[^}]*background:\s*var\(--ds-brand\);/);
  // components.css re-asserts the gradient on that element only, at (0,3,0).
  const m = /\.pending-card-receipt\s+\.pending-wa-btn\.btn-neon-glass\s*\{([^}]*)\}/.exec(componentsCss);
  assert.ok(m, 'scoped .pending-card-receipt .pending-wa-btn.btn-neon-glass rule missing');
  assert.match(m[1], /background:\s*linear-gradient\(135deg,\s*var\(--btn-glass-primary-top\),\s*var\(--btn-glass-primary-bottom\)\)/);
  const classes = ('.pending-card-receipt .pending-wa-btn.btn-neon-glass'.match(/\.[a-z-]+/g) || []).length;
  assert.equal(classes, 3, 're-assertion selector must carry 3 classes (specificity 0,3,0)');
});

// Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
test('neon glassy: shared rules, token values and hex ratchets unchanged', () => {
  // plan493/497 pin: the shared .primary-button rule text, verbatim.
  assert.match(stylesCss, /\.primary-button\{border:1px solid var\(--green\);background:var\(--green\);color:white\}/);
  // 586: .btn-primary still rides the brand token; the danger variant untouched.
  assert.match(navCss, /^\.btn-primary\s*\{[^}]*background:\s*var\(--color-brand-600\);/m);
  assert.match(read('bulk-collect.css'), /\.primary-button\.qc-duplicate-proceed\s*\{[^}]*background:\s*var\(--color-danger\)/);
  // 587: .btn-sm standalone class-token count in index.html still 1314.
  // Photo se Hisaab ADVANCED (2026-12-01): the Expenses "Scan bill"
  // button carries btn-sm, so the count moves 1314 → 1315.
  // Re-pin (Gemini API Keys settings 2026-12-10): the new dialog's Show button carries btn-sm, so the count moves 1315 → 1316.
  // Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,473 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  const btnSmCount = [...indexHtml.matchAll(/class="([^"]*)"/g)]
    .flatMap((m) => m[1].split(/\s+/)).filter((t) => t === 'btn-sm').length;
  assert.equal(btnSmCount, 1318, `.btn-sm count: ${btnSmCount}, expected 1318`); // +2 Chief 2026-12-26 batch2 clear/discard
  // Hex ratchets: styles 596 / nav 162 / dark 8 / components 0 / tokens 128 (608 → 610 is the Customers List Cards polish, D2).
  // Pending Actions modal layout 2026-12-06 re-pins nav.css 163 -> 162: the close adopts the sweep token --color-slate-100 and the old #f0f4f2 fallback is dropped (its only occurrence).  // Customers stat cards (2026-11-21): tokens 117 → 121 — four new
  // distinct hexes for the roster pill tints (--roster-sky-900
  // #0c4a6e, --roster-teal-50 #f0fdfa, --roster-teal-200 #99f6e4,
  // --roster-teal-800 #115e59); the other new --roster-* tokens reuse
  // values already in the file, so the count moves by exactly 4.
  // Total Installation animated card (2026-12-05): tokens 121 → 123 —
  // the three new strip tokens add only two new distinct hexes
  // (blue, purple); the amber stop reuses the existing
  // --qc-amber-strong-border light value.
  // Area / Mohalla Analytics 6 upgrades (2026-12-05): tokens 123 → 124 —
  // the Popular pill's border token --qc-purple-border adds the item's
  // ONLY new distinct hex (#ede9fe); the band tokens reuse existing
  // hexes and the card-shadow token is rgba, so they add 0.
  // Field Mode lower half + card middle 7 fixes (2026-12-06): tokens
  // 124 → 128 — the four new HUD tokens (--fm-hud-amber-mid,
  // --fm-hud-amber-label, --fm-hud-amber-sub, --fm-hud-mint-sub) add
  // four new distinct hexes; their dark values reuse existing amber /
  // mint dark hexes, so the pin moves by four, not eight.
  // Phase 4 G07 (2026-12-11): tokens 128 → 136 — defining the 41
  // formerly-undefined tokens names eight fallback values that
  // already lived in legacy stylesheets (--bg-soft, --line-strong,
  // --surface-2/-alt/-bg-subtle/-muted/-subtle/-sunken light values);
  // every other G07 definition aliases an existing token or reuses
  // a hex already in this file. No new colour enters the app.
  const distinctHex = (s) => new Set(stripComments(s).match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).size;
  assert.deepEqual(
    { styles: distinctHex(stylesCss), nav: distinctHex(navCss), dark: distinctHex(darkCss), comp: distinctHex(componentsCss), tokens: distinctHex(tokensCss) },
    // G42a: nav hex 162 -> 87; G42e: nav 87 -> 19; G42b: dark 8.
    // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
    // brand/emerald/status literals ride non-flipping tokens.
    // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
    // long-form white/neutral literals ride non-flipping tokens.
    { styles: 324 /* slot2-css-0646 distinct -10 */ /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next hues ride */ /* G14k0 Naming-B six-site hues ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ nav: 0, /* G42g: 19 -> 3; G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0 */ dark: 1, comp: 0, tokens: 236 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B six-site hues named */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues named */ /* G14i0: fourteen styles hues named in :root, census 145 -> 159 */ }, // G13r5: two nav dark sky hues named in tokens.css (G13l8 took it to 148)
    'a hex ratchet moved — the glassy change must be token-only (rgba)');
});

test('neon glassy: this file asserts no parity total and carries neither parity literal', () => {
  // G5a discipline: a new test file must never contain the bare digits of
  // the current or the previous parity total, anywhere — including
  // comments. Split literals keep the guard itself clean.
  // Plan 612 — this guard was one step stale (611 never moved it:
  // it checked the 5,162/5,161 totals). Now current 5,187, previous 5,168.
  // Performance & Collection Analytics — guard moves one step:
  // current 5,195, previous 5,187 (the +8 keys).
  // Area Analytics 6-tab — guard moves one step:
  // current 5,210, previous 5,204 (the +6 keys).
  // Plan 628 — guard moves one step:
  // current 5,223, previous 5,222 (the +1 key pair).
  // Reports Closing polish — guard moves one step:
  // current 5,229, previous 5,228 (the +1 key).
  // Bill card rebase (2026-11-23) — guard moves one step:
  // current 5,231, previous 5,229 (the +2 keys).
  // Billing history rebase (2026-11-23) — guard moves one step:
  // current 5,234, previous 5,231 (the +3 keys).
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,235 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
// Re-pin (Receipt screenshot history 2026-12-01): parity 5,235 → 5,254 — the item adds 19 i18n keys, receipt_img_*, EN + UR.
// Re-pin (Home Billing dashboard polish 2026-12-05): parity 5,313 → 5,314 — the item adds exactly one i18n key, dash_backup_now, EN + UR.
  // Re-pin (Area / Mohalla Analytics 6 upgrades 2026-12-05): current 5,315 → 5,317, previous 5,314 → 5,315.
  // Re-pin (Monthly staff salary cards 2026-12-08): current 5,317 → 5,321, previous 5,315 → 5,317.
  // Re-pin (Payroll tab polish 2026-12-08): current 5,321 → 5,327, previous 5,317 → 5,321.
// Re-pin (Standalone Wada section 2026-12-08): current 5,327 → 5,347, previous 5,321 → 5,327.
// Re-pin (Installations section 2026-12-09): current 5,347 → 5,360, previous 5,327 → 5,347.
// Re-pin (Field Mode lower half + card middle 7 fixes 2026-12-09): current 5,360 → 5,365, previous 5,347 → 5,360.
// Re-pin (Pending Actions modal layout 2026-12-06): current 5,365 → 5,364, previous 5,360 → 5,365.
  // Re-pin (Bottom-sheet picker 2026-12-06): current 5,410 → 5,411, previous 5,364 → 5,410.
  // Re-pin (Voice payment mic permission flow 2026-12-10): current 5,411 → 5,415, previous 5,410 → 5,411.
  // Re-pin (Gemini API Keys settings 2026-12-10): current 5,415 → 5,449, previous 5,411 → 5,415.
  // Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,473 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  assert.ok(!selfSrc.includes('59' + '07'), 'file contains the current parity total as a bare literal');
  assert.ok(!selfSrc.includes('54' + '64'), 'file contains the previous parity total as a bare literal');  assert.ok(!selfSrc.includes('nav-' + 'language.js'), 'this file must not assert a parity total');
});
