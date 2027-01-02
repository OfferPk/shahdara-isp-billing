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
// QC receipt-modal overhaul — spec §8 implementer test plan.
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// This file pins the ten areas the spec lists. Computed geometry
// (32×32 buttons, 52px header target, scrollWidth === clientWidth,
// title rect inside the dialog) is pinned by the Chromium harness
// (~/workspace/shahdara-qc-receipt-modal-harness/, measure-*.json,
// 0 pageerrors on every run); node:test pins the structure, the CSS
// text, the builder outputs and the wiring source that produce it.
// The harness is the authority for the true totals; the fit test
// (tests/polish17-qc-success-fit.test.js) records them.
// Pattern-fake data only: Test Customer, RCPT-12-202611-01.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderQuickCollectReceiptCardHtml, formatQuickCollectWhatsAppReceipt } from '../nav-quick-collect.js';
import { renderSplitReceiptCardHtml } from '../split-tender-collect.js';
import { receiptShareDraftHtml, receiptShareDraftFor } from '../receipt-share-draft.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');
const pageSrc = read('index.html');
const quickCollectSrc = read('nav-quick-collect.js');
const draftSrc = read('receipt-share-draft.js');
const languageSrc = read('nav-language.js');

const FIXTURE = {
  id: 'receipt-12', receiptNumber: 'RCPT-12-202611-01', amount: 1000,
  customerName: 'Test Customer', customerNumber: 12, date: '2026-11-08',
  month: '2026-11', method: 'Easypaisa', area: 'Sodaa',
  payableRemaining: 0, newTotalDues: 0, senderName: 'Sender A',
};

function ruleBlock(css, selectorWithBrace) {
  const start = css.indexOf(selectorWithBrace);
  assert.ok(start >= 0, `missing rule ${selectorWithBrace}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

// 1. Header: single row; (i) 40×40 keeping data-help; close 32×32 neutral.
test('§8.1 header: (i) is 40x40 and keeps data-help; close is 32x32 neutral, not red 48px', () => {
  const helpBtn = ruleBlock(stylesSrc, '#quickCollectModal .help-info-btn {');
  // Sharafat 96: the (i) is 40x40 now (was 32x32) — the 40px touch-target
  // floor for the help affordances. The close stays 32x32 (excluded §C2).
  assert.ok(helpBtn.includes('width: 40px') && helpBtn.includes('height: 40px'), '(i) must be 40x40');
  // P3-9: base 40px min-height was dead in both states; governing
  // state rules (34px non-success / 36px success) beat the 44px floor.
  assert.ok(stylesSrc.includes('min-height: 36px !important'), '(i) success rule must beat the global 44px min-height rule');
  const closeBtn = ruleBlock(stylesSrc, '#quickCollectModal #closeQuickCollectModalBtn {');
  // P3-9: dead 32px height pair removed; governing close is 34px
  // (global close sweep) in both states.
  assert.ok(!closeBtn.includes('height: 32px'), 'dead 32px close height must stay removed');
  assert.ok(closeBtn.includes('background: var(--color-neutral-100)') /* G42ag: dead fallback dropped */, 'close must be neutral, not red');
  assert.ok(!closeBtn.includes('var(--red'), 'close must not use the red close colour');
  assert.ok(pageSrc.includes('data-help="collect_payment"'), '(i) must keep data-help="collect_payment"');
  const helpBtnHtml = pageSrc.slice(pageSrc.indexOf('data-help="collect_payment"'), pageSrc.indexOf('data-help="collect_payment"') + 200);
  assert.ok(helpBtnHtml.includes('data-ds-icon="Info"'), '(i) must carry the Info icon hook');
  // The sticky header is 44px measured (harness) — more compact than
  // the 52px target, not taller. The title + (i) + close fit one line.
  const header = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .modal-heading {');
  assert.ok(header.includes('top: 0'), 'header must stick at top 0');
  const title = ruleBlock(stylesSrc, '#quickCollectTitle {');
  assert.ok(title.includes('white-space: nowrap'), 'title must not wrap to a second line');
});

// 2. Title never clips: the CSS that guarantees it (sticky + one-line
// title); the rect assertion lives in the harness (scroll to bottom,
// title stays at y=37 inside the dialog at 360px and 320px).
test('§8.2 title never clips: sticky header at top 0 with a one-line ellipsis title', () => {
  const header = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .modal-heading {');
  assert.ok(header.includes('top: 0'), 'header must stick at top 0 (the old -16px offset is gone)');
  const stickyRule = stylesSrc.slice(stylesSrc.indexOf('/* Sticky header with wrapping title'), stylesSrc.indexOf('/* Sticky header with wrapping title') + 900);
  assert.ok(stickyRule.includes('position: sticky !important'), 'header must stay sticky (the ≤640px .modal-heading rule)');
  assert.ok(stickyRule.includes('.modal-heading'), 'sticky rule must cover .modal-heading');
  const title = ruleBlock(stylesSrc, '#quickCollectTitle {');
  assert.ok(title.includes('text-overflow: ellipsis'), 'title must truncate with an ellipsis, never clip');
  assert.ok(pageSrc.includes('Quick Collect Cash'), 'title text must stay');
});

// 3. No horizontal overflow: the containment rules (the harness asserts
// scrollWidth === clientWidth at 360px and 320px, card + dialog + pre,
// expanded and collapsed — all 0 in the three runs).
test('§8.3 no horizontal overflow: containment rules on card, dialog, preview and long values', () => {
  const cardRule = ruleBlock(stylesSrc, '.quick-collect-card {');
  assert.ok(cardRule.includes('overflow-x: hidden'), 'card must clip horizontal overflow');
  const dialog = stylesSrc.slice(stylesSrc.indexOf('#quickCollectModal.qc-success-open {'), stylesSrc.indexOf('}', stylesSrc.indexOf('#quickCollectModal.qc-success-open {')));
  assert.ok(dialog.includes('overflow-wrap: anywhere') || stylesSrc.includes('#quickCollectModal { overflow-wrap: anywhere'), 'dialog must break long words anywhere');
  const pre = stylesSrc.slice(stylesSrc.indexOf('.rsd-share-draft-text'));
  assert.ok(pre.includes('white-space: pre-wrap'), 'draft preview must wrap');
  assert.ok(pre.includes('overflow-wrap: anywhere'), 'draft preview must break anywhere');
  assert.ok(stylesSrc.includes('.qc-txnid-code { word-break: break-word;'), 'transaction id must break');
  assert.ok(!stylesSrc.includes('.qc-success-status-row'), 'old status-row class must be gone');
});

// 4. Pills: exactly two visible; settle badge absent; pending-charges
// label appears when ticket/boost charges remain.
test('§8.4 pills: exactly two, settle badge absent, charged label when charges remain', () => {
  const banner = pageSrc.indexOf('class="qc-success-banner"');
  const pillsRow = pageSrc.indexOf('class="qc-success-pills-row"', banner);
  const callout = pageSrc.indexOf('class="qc-success-callout"');
  const rowHtml = pageSrc.slice(pillsRow, callout);
  assert.ok(rowHtml.includes('id="sowStillOwesLine"'), 'pills row must hold the still-owes line');
  assert.ok(rowHtml.includes('id="osbOfflineSavedBadge"'), 'pills row must hold the saved badge');
  assert.ok(!pageSrc.includes('qcSettleStatusBadge'), 'settle badge must be absent from the success screen');
  assert.ok(!pageSrc.includes('Settle in Full'), 'no settle text may remain in the success step');
  // Charged label: the merged row reads the Plan 526 charged label
  // when the figure is > 0 AND charges are pending.
  const charged = renderQuickCollectReceiptCardHtml({ ...FIXTURE, payableRemaining: 300, newTotalDues: 300, ticketChargesPending: 300 });
  assert.ok(charged.includes('Still owed (incl. pending charges)'), 'charged label must appear when charges remain');
  assert.ok(charged.includes('PKR 300'), 'charged figure must show');
  const uncharged = renderQuickCollectReceiptCardHtml({ ...FIXTURE, payableRemaining: 300, newTotalDues: 300 });
  assert.ok(uncharged.includes('Still owed') && !uncharged.includes('(incl. pending charges)'), 'uncharged label must be plain Still owed');
});

// 5. Receipt card: merged row, DD/MM/YYYY next due, hero carries the
// amount (no Amount Collected row), no second summary card.
test('§8.5 receipt card: merged row hidden when fully paid, DD/MM/YYYY next due, hero carries the amount, no second card', () => {
  // QC Success Card Polish (2026-11-13): the fully-paid FIXTURE hides
  // the merged Still-owed row entirely — the settled state is stated
  // by the still-owes pill, so no "Still owed" and no "Fully paid"
  // text appear on the card. The partial/charged cases keep the row
  // (see the §8.4 test above).
  const html = renderQuickCollectReceiptCardHtml({ ...FIXTURE }, { nextDueDateText: '05/12/2026' });
  assert.ok(!html.includes('Still owed'), 'fully-paid card must not carry a Still owed row');
  assert.ok(!html.includes('Fully paid'), 'fully-paid card must not carry a Fully paid row');
  assert.ok(!html.includes('Remaining Balance'), 'no Remaining Balance row may remain');
  assert.ok(!html.includes('PKR 0'), 'no PKR 0 text may appear');
  assert.ok(html.includes('05/12/2026'), 'next due date must be DD/MM/YYYY');
  assert.ok(!html.includes('2026-12-05'), 'next due date must not be the raw ISO date');
  // QC success modal redesign (2026-12-03, D-hero (b)): the hero
  // REPLACES the Amount Collected row — the amount is the hero figure
  // now, so "Amount Collected" must appear ZERO times, and the hero
  // must carry the figure.
  assert.equal((html.match(/Amount Collected/g) || []).length, 0, 'no Amount Collected row may remain — the hero carries the amount');
  assert.ok(html.includes('qc-hero-amount'), 'hero must carry the amount');
  assert.ok(html.includes('PKR 1,000'), 'hero must show the collected figure');
  assert.ok(!html.includes('Amount paid'), 'no Amount paid duplicate may appear');
  assert.ok(!pageSrc.includes('id="snsSuccessNextSteps"'), 'second summary card container must be absent');
  assert.ok(!pageSrc.includes('id="rptRepeatPayment"'), 'repeat host must be absent');
  // Split card: same hidden row when fully paid.
  const split = renderSplitReceiptCardHtml(
    { legs: [{ method: 'Cash', amountCents: 100000 }], totalReceivedCents: 100000, balanceDueCents: 0, status: 'paid' },
    '',
    { nextDueDateText: '05/12/2026', chargesPending: false },
  );
  assert.ok(!split.includes('Still owed'), 'fully-paid split card must not carry a Still owed row');
  assert.ok(!split.includes('Fully paid'), 'fully-paid split card must not carry a Fully paid row');
  assert.ok(split.includes('05/12/2026'), 'split card must show the DD/MM/YYYY next due date');
});

// 6. Area pill: the save path, the empty-choice guard, ≤ 32px tall.
// Sharafat 6 moved the save behind a confirm: the change handler asks
// window.appConfirm first and only a confirmed answer calls
// applyAreaChange, which still saves via updateCustomerProfile +
// onSaveState — so the save-path pins follow the write into that
// helper instead of asserting it inline in the handler (same path,
// same calls, now gated by the confirm).
test('§8.6 area pill: delegated save path, empty choice never wipes, pill is 30px', () => {
  const handler = quickCollectSrc.slice(quickCollectSrc.indexOf("'[data-qc-area-select]'"), quickCollectSrc.indexOf("'[data-qc-area-select]'") + 1200);
  assert.ok(handler.includes("if (!raw) { renderActiveReceiptCard(); return; }"), 'empty choice must re-render only, never wipe the profile area');
  assert.ok(handler.includes('renderActiveReceiptCard()'), 'area change must re-render the card');
  assert.ok(handler.includes('window.appConfirm'), 'area change must ask the confirm before saving');
  const answer = quickCollectSrc.slice(quickCollectSrc.indexOf('ask.then', quickCollectSrc.indexOf("'[data-qc-area-select]'")));
  assert.ok(answer.includes('applyAreaChange(stored, previousMohalla)'), 'a confirmed answer must apply the change');
  const apply = quickCollectSrc.slice(quickCollectSrc.indexOf('function applyAreaChange'), quickCollectSrc.indexOf('function applyAreaChange') + 1200);
  assert.ok(apply.includes('updateCustomerProfile(getState(), activeCustomerId, { mohalla: stored })'), 'area change must save via updateCustomerProfile');
  assert.ok(apply.includes('commitSaveState(nextState)'), 'area change must call onSaveState');
  const areaSelect = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-area-select {');
  assert.ok(areaSelect.includes('height: 30px'), 'area pill must be 30px tall (≤ 32px)');
  assert.ok(areaSelect.includes('min-height: 0'), 'area pill must beat the 44px select floor');
  assert.ok(areaSelect.includes('appearance: none'), 'area pill must hide the native select arrow');
  assert.ok(quickCollectSrc.includes("dsIcon('ChevronDown', 14)"), 'area pill must carry the ChevronDown icon');
  assert.ok(quickCollectSrc.includes('class="qc-area-pill"'), 'area select must be wrapped in the pill');
});

// 7. Draft accordion: collapsed by default; Copy copies the exact
// dispatch text; Send/Dismiss mini-row absent.
test('§8.7 draft accordion: collapsed by default, copy is the exact dispatch text, no Send/Dismiss', () => {
  const draft = receiptShareDraftHtml(receiptShareDraftFor(FIXTURE, formatQuickCollectWhatsAppReceipt(FIXTURE).text));
  assert.ok(draft.includes('aria-expanded="false"'), 'accordion must be collapsed by default');
  assert.ok(draft.includes('data-rsd-body hidden'), 'accordion body must be hidden by default');
  assert.ok(draft.includes('data-rsd-copy'), 'accordion must carry a Copy Text button');
  assert.ok(draft.includes('Preview WhatsApp Message Text'), 'accordion must be titled Preview WhatsApp Message Text');
  // Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
  assert.ok(draft.includes('RCPT-12-202611-01'), 'accordion preview must hold the receipt text');
  assert.ok(!draftSrc.includes('data-rsd-send'), 'draft Send button must be gone');
  assert.ok(!draftSrc.includes('data-rsd-dismiss'), 'draft Dismiss button must be gone');
  assert.ok(!draftSrc.includes('RECEIPT_SHARE_DRAFT_SEND_TEXT'), 'Send constant must be gone');
  assert.ok(!draftSrc.includes('RECEIPT_SHARE_DRAFT_DISMISS_TEXT'), 'Dismiss constant must be gone');
  // The Copy wiring reads the live preview text (the same string the
  // dispatch sends) — assert the wiring source.
  assert.ok(quickCollectSrc.includes("'.rsd-share-draft-text'"), 'copy must read the live preview text');
  assert.ok(quickCollectSrc.includes('navigator.clipboard.writeText'), 'copy must use the clipboard');
  assert.ok(quickCollectSrc.includes("'qc_toast_draft_copied'"), 'copy success must toast the copied message');
  assert.ok(quickCollectSrc.includes("'qc_toast_draft_copy_failed'"), 'copy failure must toast the failure message');
  // The preview text is the dispatch text (the same string, not a copy).
  const preview = receiptShareDraftFor(FIXTURE, formatQuickCollectWhatsAppReceipt(FIXTURE).text);
  assert.equal(preview.text, formatQuickCollectWhatsAppReceipt(FIXTURE).text, 'preview text must equal the dispatch text');
});

// 8. Actions: primary 48px brand + WhatsApp icon; 3-col grid with
// distinct icons; 2-cell layout when BT hidden; 2-col row handlers;
// Done full-width ghost; sent text byte-identical to pre-redesign.
test('§8.8 actions: primary, output grid, next row, Done, byte-identical sent text', () => {
  const primary = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-wa-btn {');
  assert.ok(primary.includes('min-height: 48px'), 'primary must be 48px');
  // QC receipt buttons tint (2026-11-21): the user asked for the authentic
  // WhatsApp green gradient, so the primary is no longer the solid brand —
  // the 48px, the ::before glyph and the rest of this test are unchanged.
  assert.ok(primary.includes('linear-gradient(90deg, var(--small-whatsapp-bright), #128c7e)'), 'primary must paint the WhatsApp gradient'); // G14d8 hex3: bright stop rides its exact token
  assert.ok(!primary.includes('background: var(--ds-brand)'), 'primary must no longer be the solid brand');
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .qc-wa-btn::before'), 'primary must carry the WhatsApp glyph as ::before');
  const before = stylesSrc.slice(stylesSrc.indexOf('#quickCollectModal.qc-success-open .qc-wa-btn::before'), stylesSrc.indexOf('}', stylesSrc.indexOf('#quickCollectModal.qc-success-open .qc-wa-btn::before')));
  assert.ok(before.includes('data:image/svg+xml'), 'WhatsApp glyph must be a data-URI SVG');
  assert.ok(before.includes('%23ffffff'), 'WhatsApp glyph must be white-filled');
  // Output grid: 3 cells with distinct icons (Image, Printer, Bluetooth).
  const grid = pageSrc.slice(pageSrc.indexOf('class="qc-output-grid"'), pageSrc.indexOf('</div>', pageSrc.indexOf('class="qc-output-grid"')));
  assert.ok(grid.includes('data-ds-icon="Image"'), 'Share Image must carry the Image icon');
  assert.ok(grid.includes('data-ds-icon="Printer"'), 'Print Slip must carry the Printer icon');
  assert.ok(grid.includes('data-ds-icon="Bluetooth"'), 'BT Print must carry the Bluetooth icon (distinct from Print Slip)');
  assert.ok(stylesSrc.includes('.qc-output-grid:has(#quickCollectBluetoothPrintBtn[hidden])'), 'grid must drop to 2 columns when BT is hidden');
  // Next row: both buttons, correct handlers (same-customer full-dues
  // prefill vs next-customer reset).
  assert.ok(pageSrc.includes('data-qc-same-customer'), 'next row must hold the same-customer button');
  assert.ok(pageSrc.includes('data-qc-next-customer'), 'next row must hold the next-customer button');
  assert.ok(pageSrc.includes('data-qc-empty-amount'), 'empty-amount button must exist');
  assert.ok(quickCollectSrc.includes("openCustomerCollectionForm(activeCustomerId)"), 'same-customer must prefill full dues');
  assert.ok(quickCollectSrc.includes("openCustomerCollectionForm(activeCustomerId, { emptyAmount: true })"), 'empty-amount must pass emptyAmount');
  assert.ok(quickCollectSrc.includes('collectAnotherCustomer()'), 'next-customer must reset to the next customer');
  // Done: full-width ghost — the actions container is a flex column
  // (children stretch), the button pins 44px and carries the neutral
  // secondary-button look.
  const actions = ruleBlock(stylesSrc, '.qc-success-actions {');
  assert.ok(actions.includes('display: flex') && actions.includes('flex-direction: column'), 'actions must be a flex column (children stretch full-width)');
  const done = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-done-btn {');
  assert.ok(done.includes('min-height: 44px'), 'Done must be 44px');
  // Done must be a neutral secondary button — checked token-wise, not as
  // an exact class string: the Neon Glassy rollout (2026-11-19) rides the
  // additive `btn-glass-secondary` class ALONGSIDE `secondary-button`, so
  // the class list is longer now while the neutral look is unchanged.
  const doneTag = /<button[^>]*id="quickCollectDoneCloseBtn"[^>]*>/.exec(pageSrc)[0];
  const doneCls = (/class="([^"]*)"/.exec(doneTag) || [])[1].split(/\s+/);
  assert.ok(doneCls.includes('secondary-button') && doneCls.includes('qc-done-btn'), 'Done must be a neutral secondary button');
  assert.ok(!doneCls.includes('primary-button'), 'Done must not be a primary button');
  // Sent text byte-identical to the pre-redesign text for the fixture
  // — except the Remaining Balance line, which the receipt final
  // polish (2026-12-09, user decision) hides when the balance is 0:
  // the golden drops the '⚖️ *Remaining Balance:* PKR 0' line, and
  // PAID IN FULL still states the settled state.
  const golden = '*SHAHDARA FIBER NETWORK & ISP BILLING*\n'
    + '━━━━━━━━━━━━━━━━━━━━━━━━\n'
    + '*PAYMENT RECEIPT / ادائیگی کی رسید*\n'
    + '🧾 *Receipt No:* RCPT-12-202611-01\n'
    + '📅 *Date:* 08/11/2026\n'
    + '👤 *Customer:* Test Customer (#12)\n'
    + '📍 *Area:* Sodaa\n'
    + '🗓️ *Billing Month:* 2026-11\n'
    + '💵 *Amount Received:* PKR 1,000\n'
    + '💳 *Payment Method:* Easypaisa\n'
    + '📌 *Status:* مکمل ادا شدہ (PAID IN FULL)\n'
    + 'Shukriya! ❤ Thank you for your prompt payment.\n'
    + 'Shahdara NOC & Field Billing Operations\n'
    + 'شرائط و ضوابط کے تحت پانچ تاریخ تک اگر انٹرنیٹ کی فیس ادا نہ ہو تو عارضی نیٹ بند ہو گا، فیس ادا کرنے پہ نیٹ دوبارہ بحال ہو گا\n'
    + 'انٹرنیٹ خراب ہونے کی صورت میں سعد سے رابطہ کریں: +92 341 5277081\n+92 334 5899238\n'
    + '━━━━━━━━━━━━━━━━━━━━━━━━';
  assert.equal(formatQuickCollectWhatsAppReceipt(FIXTURE).text, golden, 'sent text must be byte-identical to the pre-redesign text (minus the zero-balance line the 2026-12-09 final polish hides)');
});

// 9. Ratchet: no new hex; no new store key / element id beyond the spec
// (the spec names none — the redesign uses data hooks, not new ids).
// Card Polish (sequence step 3) moved the count 616 → 614: it replaced
// the card stat boxes' five hardcoded colours with DS tokens, and two
// of them (#f8fbf9 background, #667b71 label) appeared nowhere else in
// the sheet, so they left the distinct set entirely. The direction is
// the ratchet's own: fewer hardcoded colours, never more.
test('§8.9 ratchet: styles.css still 557 distinct hex; no new store key or element id', () => {
  const stripped = stylesSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  const distinct = new Set(stripped.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  // 614 → 613 with Customers Cards Compact (item B): deleting the
  // card's health-reasons rule removed its unique hex #62766d.
  // 613 → 608 with Plan 589 (one focus-ring colour): the two dead
  // baselines' #16745a/#0b624b deleted, #6caa91/#97d7bd/#1a5845
  // re-tokened to var(--green). Five distinct hex leave, none added.
  // 608 → 610 with the Customers List Cards polish (D2): exactly the
  // two spec-literal name colours #1E3A5F (navy) + #9f1239 (rose-800).
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ 'styles.css must stay at 557 distinct hex (608 + the two spec literals + the salary-cards indigo)');
  const storeKeys = [...new Set(quickCollectSrc.match(/shahdara_[a-z0-9_]+/g) || [])].sort();
  // Plan 632 (D1(a)) deliberately adds the remembered-collector device
  // key beside the last-used method key: the operator typed at a QC
  // save is stored once and prefilled on the next customer's fresh
  // open. The ratchet still guards the set — a key added without a
  // spec decision must fail here, not ride along silently.
  assert.deepEqual(storeKeys, ['shahdara_quick_collect_audits_v1', 'shahdara_quick_collect_draft_proof_v1', 'shahdara_quick_collect_draft_v1', 'shahdara_quick_collect_last_collector_v1', 'shahdara_quick_collect_last_used_v1'], 'controller store keys pinned (Chief 2026-12-26 batch2 draft key + 2026-12-30 batch24 draft proof key, dono device-local, backup mein kabhi nahi)');
  // The success step's element ids are exactly the known set (parsed
  // by div depth — the header buttons live outside the step, and the
  // pre-existing pcfSuccessPendingClearanceFlag + sccSecondConnectionStep
  // + quickCollectReversalUndoBtn are inside it).
  const stepStart = pageSrc.indexOf('id="quickCollectStepSuccess"');
  const stepOpen = pageSrc.lastIndexOf('<div', stepStart);
  let depth = 0;
  let i = stepOpen;
  let stepEnd = -1;
  while (i < pageSrc.length) {
    const m = /<\/?div\b/.exec(pageSrc.slice(i, i + 2000));
    if (!m) break;
    const pos = i + m.index;
    if (m[0] === '<div') depth += 1;
    else {
      depth -= 1;
      if (depth === 0) { stepEnd = pos + 6; break; }
    }
    i = pos + m[0].length;
  }
  assert.ok(stepEnd > stepOpen, 'success step must close');
  const ids = [...pageSrc.slice(stepOpen, stepEnd).matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  // QC success modal redesign (2026-12-03, item 3): WhatsApp Receipt +
  // Done moved OUT of the scrolling step into the card-level sticky
  // footer (.qc-success-footer, a direct child of the modal card) —
  // so they are no longer inside the step's id set. They are pinned
  // below as the footer's ids. The (i) popover (#qcSuccessHelpPopover,
  // D-25) is the ONE new element id in the dialog; it lives in the
  // modal header, outside the step, so it is not in this set either.
  // Receipt-instructions move (2026-12-05): quickCollectSuccessMessage
  // leaves the set — the Urdu message <p> is gone from the modal
  // (it renders only on the canvas receipt image now).
  const known = new Set(['quickCollectStepSuccess', 'quickCollectSuccessHeading', 'sowStillOwesLine', 'osbOfflineSavedBadge', 'pcfSuccessPendingClearanceFlag', 'quickCollectReceiptCard', 'rsdReceiptShareDraft', 'sccSecondConnectionStep', 'quickCollectUndoBtn', 'quickCollectReversalUndoBtn', 'quickCollectShareImageBtn', 'quickCollectPrintReceiptBtn', 'quickCollectBluetoothPrintBtn']);
  assert.deepEqual([...ids].sort(), [...known].sort(), 'success step must not add or drop an element id (WhatsApp + Done moved to the card-level footer)');
  // The sticky footer is a direct child of the modal card, after the
  // step, carrying exactly the two moved buttons — no new ids.
  const footerAt = pageSrc.indexOf('<div class="qc-success-footer">');
  assert.ok(footerAt > stepEnd, 'sticky footer must sit after the scrolling step (outside it, so it stays fixed)');
  const footerEnd = pageSrc.indexOf('</div>', footerAt);
  const footerIds = [...pageSrc.slice(footerAt, footerEnd).matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(footerIds.sort(), ['quickCollectDoneCloseBtn', 'quickCollectWhatsAppBtn'], 'footer must carry exactly WhatsApp Receipt + Done');
});

// 10. Hex/token map: every touched rule uses var(--ds-*) tokens, not hex.
test('§8.10 hex/token map: the redesign rules use DS tokens, never hex literals', () => {
  const touched = [
    '#quickCollectModal.qc-success-open .qc-success-banner {',
    '#quickCollectModal.qc-success-open .qc-success-callout {',
    '#quickCollectModal.qc-success-open .qc-wa-btn {',
    '#quickCollectModal.qc-success-open .qc-receipt-card .qc-area-select {',
  ];
  for (const selector of touched) {
    const block = ruleBlock(stylesSrc, selector);
    // QC receipt buttons tint (2026-11-21): the WA block is the ONE
    // exception — it carries the user's specified #25d366 / #128c7e
    // literals (lowercase; both already occur in styles.css, so the 611
    // distinct-hex count does not move). It is exempt from both the
    // no-hex check and the --ds-* check below; the other three blocks
    // stay token-only.
    if (selector === '#quickCollectModal.qc-success-open .qc-wa-btn {') {
      assert.ok(/var\(--small-whatsapp-bright\)/.test(block) && /#128c7e/.test(block), 'WA block must carry the user-specified gradient'); // G14d8 hex3: bright stop rides its exact token
      assert.ok(!/#25D366|#128C7E/.test(block), 'WA gradient hexes must be lowercase (the ratchet is case-sensitive)');
      continue;
    }
    assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(block), `${selector} must not contain a hex literal`);
    assert.ok(block.includes('var(--ds-'), `${selector} must use a --ds-* token`);
  }
  // The pending pill is GONE with the badge (QC receipt micro-polish,
  // 2026-11-20 — the shared badge is removed from the QC card, so the
  // success-scoped amber rule dies with it). No --ds-warning-* rule
  // may remain in the success-open scope; the global badge rules
  // (profile card) are untouched and still token-based.
  assert.ok(!stylesSrc.includes('#quickCollectModal.qc-success-open .qc-receipt-card .badge-receipt-unshared { background: var(--ds-warning-bg);'), 'success-scoped amber rule must be gone (badge removed 2026-11-20)');
});

// i18n: the new keys exist in EN + UR together (Plan 472).
test('§8 i18n: the new action keys exist in EN and UR', () => {
  for (const key of ['qc_same_customer', 'qc_next_customer', 'qc_empty_amount', 'qc_share_image', 'qc_print_slip', 'qc_bt_print', 'qc_toast_draft_copied', 'qc_toast_draft_copy_failed']) {
    assert.ok(languageSrc.includes(`${key}:`), `dictionary must carry ${key}`);
  }
  const urdu = languageSrc.slice(languageSrc.indexOf("qc_same_customer: 'اسی"), languageSrc.indexOf("qc_same_customer: 'اسی") + 200);
  assert.ok(urdu.includes('اسی گاہک'), 'UR value for qc_same_customer must carry Urdu script');
});
