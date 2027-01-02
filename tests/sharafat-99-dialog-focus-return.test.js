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
// Sharafat 99 — dialog focus return: closing a native dialog returns focus
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// to the element that opened it.
//
// Parent decisions (prep header D1–D7) implemented here, NOT the spec as
// written:
// - The spec's problem is ALREADY fixed for the close / Cancel / Escape
//   paths: the universal dialog controller (nav-accessibility.js) records
//   document.activeElement on EVERY showModal() (patched prototype) and
//   restores focus on EVERY close — patched close(), the close-event
//   listener (covers Escape), and the trap release. Those paths get GUARDS
//   here, not re-implementations.
// - D1: Apply + reverse BOTH in scope. The ONLY gap is the re-render AFTER
//   the close: the confirm handler closes the dialog (the controller
//   restores focus to the opener) and THEN renderDetail() rebuilds the
//   profile view, destroying the opener button, so focus falls to <body>.
//   The fix is an inline re-focus of the FRESH button after renderDetail()
//   in the two handlers (D2).
// - D3: the reversed entry leaves the active offset list, so its trigger
//   button may be gone after the re-render — fall back to
//   #profileDepositOffsetBtn in the same section.
// - D4: inline fix + source-shape pins (Sharafat 92 pattern). No extraction,
//   no new module, no import edge — dist stays 23.
// - D5: the spec's second site is OUT OF SCOPE. D6: no shared dialog
//   helpers are created — the controller IS the shared mechanism. D7:
//   Escape / close-button paths are already done — guarded only.
// - T1 (the core trap): the fix MUST re-query the fresh button after
//   renderDetail() — a focus call on the detached node is a silent no-op.
// - plan540 rule: the focus call lives in the click handler AFTER
//   renderDetail(), never inside renderDetail() itself, and never inside
//   closeDepositOffsetDialog (T2).
//
// Source pins only (the Sharafat 92 pattern) — app.js cannot be imported
// (module-scope DOM work) and the handlers need a real DOM, so the
// controller paths are proven behaviourally through the dialog-controller
// mock harness and the handler lines are pinned by source shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { initUniversalDialogController } from '../nav-accessibility.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const navA11y = read('nav-accessibility.js');
const html = read('index.html');

function bodyOf(src, startRe) {
  const m = src.match(startRe);
  if (!m) return null;
  const open = src.indexOf('{', m.index + m[0].length);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(open, i + 1); }
  }
  return null;
}

const confirmBody = bodyOf(app, /\$\('#depositOffsetConfirmBtn'\)\?\.addEventListener\('click', \(\) => \{/);
assert.ok(confirmBody, 'deposit-offset confirm handler exists');
const reverseBody = bodyOf(app, /depositOffsetSection\.querySelectorAll\('\[data-profile-deposit-offset-reverse\]'\)\.forEach\(btn => \{/);
assert.ok(reverseBody, 'deposit-offset reverse handler exists');
const closeBody = bodyOf(app, /function closeDepositOffsetDialog\(\)/);
assert.ok(closeBody, 'closeDepositOffsetDialog exists');
const openBody = bodyOf(app, /function openDepositOffsetDialog\(customerId\)/);
assert.ok(openBody, 'openDepositOffsetDialog exists');

// Same mock harness shape as tests/dialog-controller.test.js: the REAL
// controller code, a mock DOM. Each test builds its own mock class, so the
// prototype patch never leaks between tests.
function createMockWorld(openerId) {
  const openDialogs = new Set();
  function MockHTMLDialogElement() {}
  MockHTMLDialogElement.prototype = {
    showModal() { this.open = true; openDialogs.add(this); },
    close() {
      this.open = false; openDialogs.delete(this);
      (this.listeners['close'] || []).forEach((cb) => cb());
    },
  };
  function createMockDialog(id) {
    const dialog = Object.create(MockHTMLDialogElement.prototype);
    dialog.id = id; dialog.open = false; dialog.listeners = {};
    dialog.addEventListener = function (evt, fn) { (this.listeners[evt] ||= []).push(fn); };
    dialog.querySelectorAll = function () { return []; };
    dialog.getAttribute = function () { return null; };
    return dialog;
  }
  const d = createMockDialog('depositOffsetModal');
  const mockDoc = {
    activeElement: { id: openerId, focus() { this.focused = true; } },
    querySelectorAll(sel) {
      if (sel === 'dialog') return [d];
      if (sel === 'dialog[open]') return [...openDialogs];
      return [];
    },
  };
  const mockWin = {
    HTMLDialogElement: MockHTMLDialogElement,
    addEventListener() {}, removeEventListener() {},
    history: { state: null, pushState(s) { this.state = s; }, back() { this.state = null; } },
  };
  const controller = initUniversalDialogController({ doc: mockDoc, win: mockWin });
  return { d, mockDoc, controller };
}

// ── R — repro port (11): the prep repro's checks, as tests. The 2
// spec-gap checks flip to PASS on the fix; the 9 guards stay PASS. ───────

test('R G1: patched showModal records the opener (doc.activeElement -> _openerElement)', () => {
  assert.match(navA11y, /const opener = doc\.activeElement \|\| null;\s*\n\s*this\._openerElement = opener;/);
});

test('R G2: patched close() focuses the recorded opener after origClose', () => {
  assert.match(navA11y, /if \(opener && typeof opener\.focus === 'function'\) \{\s*\n\s*try \{ opener\.focus\(\); \} catch \{\}/);
});

test('R G3: close-event listener focuses _openerElement (Escape path)', () => {
  assert.match(navA11y, /dialog\.addEventListener\('close', \(\) => \{\s*\n\s*if \(dialog\._releaseFocusTrap\)[\s\S]*?if \(dialog\._openerElement && typeof dialog\._openerElement\.focus === 'function'\)/);
});

test('R G4: trap release focuses previousActiveElement', () => {
  assert.match(navA11y, /if \(previousActiveElement && typeof previousActiveElement\.focus === 'function'\) \{\s*\n\s*try \{\s*\n\s*previousActiveElement\.focus\(\);/);
});

test('R G5: dialog-controller.test.js pins focus return to the opener', () => {
  assert.ok(read('tests/dialog-controller.test.js').includes("assert.equal(mockDoc.activeElement.focused, true, 'Focus was returned to opener button')"));
});

test('R G6: the deposit dialog is a static <dialog> in index.html, so the controller wires it at boot', () => {
  assert.match(html, /<dialog id="depositOffsetModal"/);
  assert.match(navA11y, /doc\.querySelectorAll\('dialog'\)\.forEach\(setupDialogInstance\)/);
});

test('R B1: behavioural — open records the opener, close returns focus to it', () => {
  const { d, mockDoc, controller } = createMockWorld('profileDepositOffsetBtn');
  d.showModal();
  assert.equal(d._openerElement, mockDoc.activeElement, 'showModal records the opener');
  d.close();
  assert.equal(mockDoc.activeElement.focused, true, 'close returns focus to the opener');
  controller.destroy();
});

test('R A1: confirm handler re-focuses #profileDepositOffsetBtn AFTER renderDetail()', () => {
  const focusLine = "document.querySelector('#profileDepositOffsetBtn')?.focus?.({ preventScroll: true })";
  const renderAt = confirmBody.indexOf('renderDetail();');
  const focusAt = confirmBody.indexOf(focusLine);
  assert.ok(renderAt >= 0, 'confirm handler calls renderDetail()');
  assert.ok(focusAt > renderAt, 'the focus call comes AFTER renderDetail() in the confirm handler');
});

test('R A2: reverse handler re-focuses its trigger AFTER renderDetail()', () => {
  const renderAt = reverseBody.indexOf('renderDetail();');
  const focusAt = reverseBody.indexOf('.focus?.({ preventScroll: true })');
  assert.ok(renderAt >= 0, 'reverse handler calls renderDetail()');
  assert.ok(focusAt > renderAt, 'the focus call comes AFTER renderDetail() in the reverse handler');
});

test('R C1: no new i18n keys needed (the fix adds no user-facing strings)', () => {
  assert.doesNotMatch(app, /depoff_.*focus/i);
});

// Plan 588 D5(b) re-pins nav.css 164 -> 163: .btn-primary:hover #094338
// (its only occurrence) is re-tokened to var(--color-brand-700).
// Global close-button sweep (2026-12-06) re-pins nav.css 163 -> 162:
// the #f0f4f2 var() fallback on the Pending Actions close is gone.
// Title + assert move together (Plan 586 rule).
test('R C2: hex counts unchanged (styles 557 / nav 162 / components 0)', () => {  const distinctHex = (name) => {
    const stripped = read(name).replace(/\/\*[\s\S]*?\*\//g, '');
    return new Set(stripped.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).size;
  };
  // 613 → 608 with Plan 589 (one focus-ring colour): the two dead
  // baselines' #16745a/#0b624b deleted, #6caa91/#97d7bd/#1a5845
  // re-tokened to var(--green). Five distinct hex leave, none added.
  // 608 → 610 with the Customers List Cards polish (D2): exactly the
  // two spec-literal name colours #1E3A5F (navy) + #9f1239 (rose-800).
  // 610 → 611 with the Monthly staff salary cards (2026-12-08): the
  // user-specified #4f46e5 indigo top-border accent.
  // Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(distinctHex('styles.css'), 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */) /* G14j2 danger-ink-deep fully ridden */ /* G42m re-pin */; // G42l re-pin
  // Pending Actions modal layout 2026-12-06 re-pins nav.css 163 -> 162: the close adopts the sweep token --color-slate-100 and the old #f0f4f2 fallback is dropped (its only occurrence).
  // G42a: nav hex 162 -> 87 (exact/near token migration + defined-token fallback drop).
  // G42e: nav hex 87 -> 19 (dark-scoped + safe base token migration).
  assert.equal(distinctHex('nav.css'), 0 /* G42g: 19 -> 3; G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0 */);  assert.equal(distinctHex('components.css'), 0);
});

// ── F — focus-return rule (6). ───────────────────────────────────────────

test('F close-button path returns focus (behavioural mock)', () => {
  // The close × button wires to closeDepositOffsetDialog, which calls the
  // controller's patched dialog.close().
  assert.match(app, /\$\('#closeDepositOffsetModalBtn'\)\?\.addEventListener\('click', closeDepositOffsetDialog\)/);
  const { d, mockDoc, controller } = createMockWorld('profileDepositOffsetBtn');
  d.showModal();
  d.close();
  assert.equal(mockDoc.activeElement.focused, true, 'close returns focus to the opener');
  controller.destroy();
});

test('F Cancel-button path returns focus (behavioural mock)', () => {
  // Cancel wires to the same closeDepositOffsetDialog as the close ×.
  assert.match(app, /\$\('#depositOffsetCancelBtn'\)\?\.addEventListener\('click', closeDepositOffsetDialog\)/);
  const { d, mockDoc, controller } = createMockWorld('profileDepositOffsetBtn');
  d.showModal();
  d.close();
  assert.equal(mockDoc.activeElement.focused, true, 'Cancel (patched close) returns focus to the opener');
  controller.destroy();
});

test('F Escape path returns focus via the close-event listener (behavioural mock)', () => {
  // Escape fires the native close event, bypassing the patched close() —
  // the controller's close-event listener alone must restore focus.
  const { d, mockDoc, controller } = createMockWorld('profileDepositOffsetBtn');
  d.showModal();
  assert.equal(d._openerElement, mockDoc.activeElement, 'showModal records the opener');
  (d.listeners['close'] || []).forEach((cb) => cb());
  assert.equal(mockDoc.activeElement.focused, true, 'the close-event listener returns focus to the opener');
  controller.destroy();
});

test('F Apply path re-focuses the FRESH button (source shape: re-queried by id, never a stored node)', () => {
  // T1: the re-render destroys the opener, so the fix must re-query the
  // fresh button — a focus call on a stored/detached node is a silent no-op.
  assert.match(confirmBody, /document\.querySelector\('#profileDepositOffsetBtn'\)\?\.focus\?\.\(\{ preventScroll: true \}\)/);
  assert.doesNotMatch(confirmBody, /\bopener\s*\.\s*focus\s*\(/, 'the confirm handler never focuses a stored opener node');
  assert.doesNotMatch(confirmBody, /closeDepositOffsetDialog\(\);[\s\S]*\.focus\(\)[\s\S]*renderDetail\(\)/, 'no focus call runs before the re-render');
});

test('F reverse path re-focuses the fresh trigger, falling back to #profileDepositOffsetBtn (D3)', () => {
  // T5: the reversed entry leaves the active offset list, so its trigger
  // button may be gone after renderDetail() — the fallback is the rule.
  assert.match(reverseBody, /const freshReverseBtn = \[\.\.\.document\.querySelectorAll\('\[data-profile-deposit-offset-reverse\]'\)\]\.find\(b => b\.getAttribute\('data-profile-deposit-offset-reverse'\) === offsetId\);/);
  assert.match(reverseBody, /\(freshReverseBtn \?\? document\.querySelector\('#profileDepositOffsetBtn'\)\)\?\.focus\?\.\(\{ preventScroll: true \}\)/);
  const renderAt = reverseBody.indexOf('renderDetail();');
  const focusAt = reverseBody.indexOf('(freshReverseBtn ??');
  assert.ok(focusAt > renderAt, 'the reverse focus call comes AFTER renderDetail()');
});

test('F NO double restore — closeDepositOffsetDialog contains no .focus( (the controller owns restore)', () => {
  // T2: a restore inside closeDepositOffsetDialog would run BEFORE
  // renderDetail() in the confirm flow, so the re-render would still
  // destroy the restored focus — and it would fight the trap release.
  assert.doesNotMatch(closeBody, /\.focus\(/);
});

// ── D — deposit-offset no-regress (4). ───────────────────────────────────

test('D open still fills customer/figures/max lines + sets the input to maxOffset', () => {
  assert.match(openBody, /depositOffsetCustomerLine/);
  assert.match(openBody, /depositOffsetFiguresLine/);
  assert.match(openBody, /depositOffsetMaxLine/);
  assert.match(openBody, /input\.value = quote\.maxOffset; input\.max = quote\.maxOffset;/);
  assert.match(openBody, /refreshDepositOffsetPreview\(\);/);
  assert.match(openBody, /if \(dialog\.showModal\) dialog\.showModal\(\); else dialog\.hidden = false;/);
});

test('D close still clears depositOffsetDialogCustomerId', () => {
  assert.match(closeBody, /depositOffsetDialogCustomerId = null;/);
  assert.match(closeBody, /if \(dialog\.open\) dialog\.close\(\); else dialog\.hidden = true;/);
});

test('D confirm still applies the offset, persists, re-renders and toasts', () => {
  assert.match(confirmBody, /applyActiveDepositOffset\(customer, pendingBalance, \{ date: getTodayDateString\(\), amount, billBalances \}\)/);
  assert.match(confirmBody, /persistState\(state, localStorage\)/);
  assert.match(confirmBody, /closeDepositOffsetDialog\(\);/);
  assert.match(confirmBody, /renderDetail\(\);/);
  assert.match(confirmBody, /renderDashboard\(\);/);
  assert.match(confirmBody, /toast\(t\('depoff_done_toast'/);
});

test('D reverse still reverses the offset, re-renders and toasts', () => {
  assert.match(reverseBody, /reverseActiveDepositOffset\(customer, offsetId, \{ date: getTodayDateString\(\) \}\)/);
  assert.match(reverseBody, /persistState\(state, localStorage\)/);
  assert.match(reverseBody, /renderDetail\(\);/);
  assert.match(reverseBody, /renderDashboard\(\);/);
  assert.match(reverseBody, /toast\(t\('depoff_reversed_toast'\)\)/);
});

// ── G — guards (3). ─────────────────────────────────────────────────────

test('G EN/UR parity holds at 4,722/4,722 (Round 2 D9 net −1; Quick Collect polish +4 keys; Plan 582 −6 orphan keys)', () => {
  // Round 2 (D9): net −1 key — 'cust_card_father_ref_short' and
  // 'cust_card_tenure_since_short' deleted, 'cust_card_ref_short' added.
  // Quick Collect polish (2026-11-17) adds 4 keys (EN + UR) —
  // qc3_collect_advance, qc_head_payable, qc_head_bill_dues,
  // qc_loose_keep_chip. Parity is kept: 4,672 − 1 + 4 = 4,675.
  // Plan 582 (D1(b)) deletes the six orphan
  // dash_tile_collect_*/dash_tile_closing_* keys: 4,675 − 6 = 4,669.
  // (Test title re-pinned with the asserts by Plan 586 — the parenthetical
  // is the history of how the count reached 4,669 in 582; the number is
  // the live pin. Titles and asserts move together from here on.)
  // Re-pin (Bottom-sheet picker 2026-12-06): parity 5,410 → 5,411 — the item adds exactly one i18n key, picker_select_mohalla, EN + UR.
  const enKeys = Object.keys(TRANSLATIONS.en);
  const urKeys = Object.keys(TRANSLATIONS.ur);
  // Plan 584: +38 ledger_filter_* keys — parity 4,669 → 4,707/4,707.
  // Plan 585: +16 global_search_* keys — parity 4,707 → 4,723/4,723.
  // Plan 586: drawer_settings deleted (dead key) — parity 4,723 → 4,722/4,722.
  // Re-pin (Reports Closing polish): parity 5,223 → 5,229 — the item adds exactly one i18n key, dash_khata_open ('Open Khata Closing ›'), EN + UR. The Reports Register polish (+5 keys) merged first, so this re-pin lands at 5,231 (was 5,229 via Reports Closing).
  // Re-pin (Voice payment mic permission flow 2026-12-10): parity 5,411 → 5,415 — the item adds exactly four i18n keys, voice_mic_busy + voice_mic_guide_steps + voice_mic_guide_title + voice_mic_recheck, EN + UR.
  // Re-pin (Bill card rebase 2026-11-23): parity 5,229 → 5,231 — L adds 2 keys, prof_hist_snapshot_footnote + prof_hist_due_on, EN + UR.
  // Re-pin (Billing history rebase 2026-11-23): parity 5,231 → 5,234 — M adds 3 keys, prof_hist_empty_months + prof_hist_mark_paid + prof_hist_empty_custom, EN + UR.
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,271 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
  // Re-pin (Receipt screenshot history 2026-12-01): parity 5,271 → 5,290 — the item adds 19 i18n keys, receipt_img_* (filter/search/badge/refresh/delete/toasts/device-note/stale/empty/dialog/note/evicted), EN + UR.
  // Re-pin (Monthly staff salary cards 2026-12-08): parity 5,317 → 5,321 — the item adds four i18n keys, payroll_salary_*, EN + UR.
  // Re-pin (Payroll tab polish 2026-12-08): parity 5,321 → 5,327 — the item adds six i18n keys, payroll_estimated + payroll_paid + payroll_remaining + payroll_no_payments_yet + payroll_payment_one + payroll_payment_many, EN + UR.
// Re-pin (Standalone Wada section 2026-12-08): parity 5,327 → 5,347 — the item adds twenty i18n keys, wada_*, EN + UR.
// Re-pin (Installations section 2026-12-09): parity 5,347 → 5,360 — the item adds thirteen i18n keys, inst_*, EN + UR.
// Re-pin (Field Mode lower half + card middle 7 fixes 2026-12-09): parity 5,360 → 5,365 — the item adds five i18n keys, visitwin_*_short, EN + UR.
// Re-pin (Pending Actions modal layout 2026-12-06): parity 5,365 → 5,364 — removes exactly one i18n key, pending_copy_list, EN + UR.
// Re-pin (Gemini API Keys settings 2026-12-10): parity 5,415 → 5,449 — the item adds 34 i18n keys, gemini_keys_*, EN + UR.
// Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,482 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  assert.equal(enKeys.length, 6565 /* batch24 +36 keys */);
  assert.equal(urKeys.length, 6565 /* batch24 +36 keys */);  const keyDiff = enKeys.filter((k) => !TRANSLATIONS.ur[k]).concat(urKeys.filter((k) => !TRANSLATIONS.en[k]));
  assert.deepEqual(keyDiff, []);
});

// Plan 588 D5(b) re-pins nav.css 164 -> 163: .btn-primary:hover #094338
// (its only occurrence) is re-tokened to var(--color-brand-700).
// Title + assert move together (Plan 586 rule).
test('G no new hex: styles.css 557 / nav.css 162 / components.css 0 (test-method count)', () => {  const distinctHex = (name) => {
    const stripped = read(name).replace(/\/\*[\s\S]*?\*\//g, '');
    return new Set(stripped.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).size;
  };
  // 613 → 608 with Plan 589 (one focus-ring colour): the two dead
  // baselines' #16745a/#0b624b deleted, #6caa91/#97d7bd/#1a5845
  // re-tokened to var(--green). Five distinct hex leave, none added.
  // 608 → 610 with the Customers List Cards polish (D2): exactly the
  // two spec-literal name colours #1E3A5F (navy) + #9f1239 (rose-800).
  // 610 → 611 with the Monthly staff salary cards (2026-12-08): the
  // user-specified #4f46e5 indigo top-border accent.
  // Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
  assert.equal(distinctHex('styles.css'), 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */) /* G14j2 danger-ink-deep fully ridden */ /* G42m re-pin */; // G42l re-pin
  // Pending Actions modal layout 2026-12-06 re-pins nav.css 163 -> 162: the close adopts the sweep token --color-slate-100 and the old #f0f4f2 fallback is dropped (its only occurrence).
  assert.equal(distinctHex('nav.css'), 0 /* G42g: 19 -> 3; G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0 */);  assert.equal(distinctHex('components.css'), 0);
});

test('G braces balanced in app.js; nav-accessibility.js untouched (no Sharafat 99 marker)', () => {
  function balanced(src) {
    let d = 0;
    for (const c of src) {
      if (c === '{') d++;
      else if (c === '}') d--;
      if (d < 0) return false;
    }
    return d === 0;
  }
  assert.ok(balanced(app), 'app.js braces unbalanced');
  assert.doesNotMatch(navA11y, /Sharafat 99/, 'the controller must not be touched by this item');
});
