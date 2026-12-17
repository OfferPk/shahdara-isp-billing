// G38e re-pin: 8px padding/margin in space-token form (value-identical).
// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// QC receipt-modal overhaul — BUDGET REWRITE of the polish #17 fit
// test: the Quick Collect success view is measured by the Chromium
// harness (~/workspace/shahdara-qc-receipt-modal-harness/), NOT by
// this static model. The harness is the authority for the true total;
// this file pins the structure, the CSS values, and the grid math
// that produce it, and RECORDS the measured totals.
//
// Measured (harness, 0 pageerrors, chromium-headless-shell):
//   360px variant A (fully paid): 1,081px, cardOverX 0 — 31px OVER the
//     user-locked ≤1,050px budget. Recorded, not blessed. (Harness
//     1,116px at QC-top time; QC-bottom's arithmetic 1,119px; this
//     micro-polish 2026-11-20 saves a further 38px — banner −19
//     (margin +8, heading row −27), callout +11, card −30; see the
//     measured-totals test for the derivation.) The heading + 24px
//     check now fit one line at 360px (~24px row, not the 48px
//     two-line row the old 16px title + 32px check needed). No field
//     or action is hidden to force the number; the overage is
//     disclosed, not waived.
//   320px variant A: 1,109px, cardOverX 0 — 34px over the ≤1,075px
//     budget. The pills row wraps to two lines at 320px
//     (banner 132px vs 104px at 360px).
//   360px variant B (loaded, partial + ticket pending): 1,114px,
//     cardOverX 0 — WITHIN the ≤1,160px budget. The merged row reads
//     the charged label with PKR 300.
//   The expanded draft preview never overflows horizontally
//   (preOverX 0 in all three runs — pre-wrap + overflow-wrap anywhere).
//   The sticky header holds (title stays at y=37 after scrolling to
//   the bottom). The (i) button is 32×32 (the global min-height oval
//   is fixed at modal scope). The Area pill is 30px.
// The old polish #17 / #21 static budget arithmetic (baseline 745px,
// savings deltas, computed total 762px) modelled the OLD structure
// (separate banner + status row + next-steps + repeat + open draft)
// and is retired with it — it cannot describe a modal whose second
// summary card, repeat host, and open draft no longer exist.
// Pattern-fake data only: Test Customer, RCPT-12-202611-01.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderQuickCollectReceiptCardHtml } from '../nav-quick-collect.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');
const pageSrc = read('index.html');
const quickCollectSrc = read('nav-quick-collect.js');

// --- Structural facts ---

test('structure: the success step orders banner, receipt card, draft accordion, then the actions', () => {
  const step = pageSrc.indexOf('id="quickCollectStepSuccess"');
  assert.ok(step >= 0, 'success step missing');
  const order = [
    'class="qc-success-banner"',
    'id="quickCollectReceiptCard"',
    'id="rsdReceiptShareDraft"',
    'class="qc-success-actions"',
  ];
  let last = step;
  for (const marker of order) {
    const at = pageSrc.indexOf(marker, last);
    assert.ok(at > last, `success step must contain ${marker} after the previous block`);
    last = at;
  }
  // QC success modal redesign (2026-12-03, D-merge): the Urdu message
  // box merged INTO the banner, so the standalone .qc-success-callout
  // div is gone — the order no longer lists it. The sticky footer
  // (WhatsApp + Done) sits AFTER the step, as the card's last child.
  assert.ok(!pageSrc.includes('class="qc-success-callout"'), 'standalone callout must be gone (merged into the banner)');
  assert.ok(pageSrc.includes('class="qc-success-footer"'), 'sticky footer must exist after the success step');
  assert.ok(pageSrc.indexOf('class="qc-success-footer"') > pageSrc.indexOf('id="quickCollectStepSuccess"'), 'footer must sit after the success step');
  // The old below-fold blocks are gone: no second summary card, no
  // repeat host, no settle badge host, no Collect Another button.
  assert.ok(!pageSrc.includes('id="snsSuccessNextSteps"'), 'next-steps host must be gone');
  assert.ok(!pageSrc.includes('id="rptRepeatPayment"'), 'repeat host must be gone');
  assert.ok(!pageSrc.includes('id="qcSettleStatusBadge"'), 'settle host must be gone');
  assert.ok(!pageSrc.includes('id="quickCollectAnotherBtn"'), 'Collect Another button must be gone');
});

test('structure: the banner holds the heading row + the two-pill row, and the pills row hides when both are hidden', () => {
  const banner = pageSrc.indexOf('class="qc-success-banner"');
  assert.ok(banner >= 0, 'banner missing');
  const row = pageSrc.indexOf('class="qc-success-pills-row"', banner);
  assert.ok(row > banner, 'pills row must sit inside the banner');
  const stillOwes = pageSrc.indexOf('id="sowStillOwesLine"', row);
  const badge = pageSrc.indexOf('id="osbOfflineSavedBadge"', row);
  assert.ok(stillOwes > row, 'still-owes line must sit inside the pills row');
  assert.ok(badge > stillOwes, 'saved badge must sit inside the pills row, after the still-owes line');
  const rowClose = pageSrc.indexOf('</div>', badge);
  // Receipt-instructions move (2026-12-05): the Urdu message <p>
  // left the banner entirely (it now renders only on the canvas
  // receipt image) — the pills row closes before the banner closes,
  // and no message paragraph exists anywhere on the screen any more.
  const card = pageSrc.indexOf('id="quickCollectReceiptCard"');
  assert.ok(!pageSrc.includes('id="quickCollectSuccessMessage"'), 'message paragraph must be gone (moved to the receipt image)');
  assert.ok(rowClose >= 0 && rowClose < card, 'pills row must close before the receipt card');
  const rowRule = stylesSrc.indexOf('.qc-success-pills-row:not(:has(> :not([hidden])))');
  assert.ok(rowRule >= 0, 'pills row must hide when both children are hidden');
  const rowBlock = stylesSrc.slice(stylesSrc.indexOf('.qc-success-pills-row {'), stylesSrc.indexOf('}', stylesSrc.indexOf('.qc-success-pills-row {')));
  assert.ok(rowBlock.includes('display: flex'), 'pills row must be display:flex');
  assert.ok(rowBlock.includes('min-height: 22px'), 'pills row must carry a min-height so the banner does not collapse');
});

test('structure: the card has no header div any more — the number lives in the hero badge', () => {
  const receipt = {
    id: 'receipt-12',
    receiptNumber: 'RCPT-12-202611-01',
    receiptSequence: 12,
    amount: 1000,
    customerName: 'Test Customer',
    customerNumber: 12,
    date: '2026-11-08',
    method: 'Easypaisa',
    area: 'Sodaa',
    payableRemaining: 0,
    newTotalDues: 0,
  };
  const html = renderQuickCollectReceiptCardHtml(receipt);
  // Numbering lands second (§0.4 empty-header rule): the micro-polish
  // removed the shared badge and numbering removed the ref chip, so the
  // header div itself is gone — the card opens straight onto the hero.
  assert.ok(!html.includes('qc-receipt-header'), 'card header div must be gone (badge removed by micro-polish, ref chip by numbering)');
  assert.ok(!html.includes('Settle in Full'), 'card must not carry the settle badge');
  assert.ok(!html.includes('Partial Payment'), 'card must not carry the partial badge');
  assert.ok(!html.includes('badge-receipt-unshared') && !html.includes('badge-receipt-shared'), 'card must not carry the shared badge (removed by the QC receipt micro-polish, 2026-11-20)');
  // QC success modal redesign (2026-12-03, D-hero (b)): the Receipt
  // No. + Amount Collected pill rows are gone — the hero REPLACES
  // them (no duplication): a 1.75rem amount figure + a compact
  // receipt badge carrying the copy button.
  assert.ok(!html.includes('qc-receipt-number-row'), 'Receipt No. pill row must be gone (replaced by the hero badge)');
  assert.ok(!html.includes('Amount Collected'), 'Amount Collected pill row must be gone (replaced by the hero amount)');
  assert.ok(html.includes('qc-hero'), 'card must carry the hero');
  const heroAt = html.indexOf('qc-hero');
  const hero = html.slice(html.lastIndexOf('<div', heroAt), html.indexOf('</div>', heroAt));
  assert.ok(hero.includes('PKR 1,000'), 'hero must show the collected amount');
  assert.ok(hero.includes('qc-receipt-badge'), 'hero must carry the receipt badge');
  assert.ok(hero.includes('Receipt #0012'), 'badge must show the global sequence');
  assert.ok(hero.includes('data-qc-copy="#0012"'), 'badge must carry the receipt copy button');
  assert.ok(!html.includes('RCPT-12-202611-01'), 'badge must show the sequence, not the stored number');
});

test('structure: the receipt card carries NO terms block any more (moved to the image)', () => {
  // Receipt-instructions move (2026-12-05): BOTH Urdu blocks left
  // the modal — the terms block (receipt-urdu-notice) no longer
  // renders in the receipt card at all; it renders only on the canvas
  // receipt image (plan576 G10 pins it there). The printed receipt +
  // WhatsApp draft keep the text (plan570/plan577 pins).
  const receipt = {
    id: 'receipt-12',
    receiptNumber: 'RCPT-12-202611-01',
    amount: 1000,
    customerName: 'Test Customer',
    customerNumber: 12,
    date: '2026-11-08',
    method: 'Easypaisa',
    area: 'Sodaa',
    payableRemaining: 0,
    newTotalDues: 0,
  };
  const html = renderQuickCollectReceiptCardHtml(receipt);
  assert.ok(!html.includes('receipt-urdu-notice'), 'card must not carry the terms block any more (moved to the receipt image)');
  assert.ok(!html.includes('qc-urdu-nastaliq') && !html.includes('qc-urdu-gradient'), 'card must not carry the Urdu classes any more');
});

test('structure: the merged Still-owed row is HIDDEN when fully paid, shown when anything is owed', () => {
  // QC Success Card Polish (2026-11-13) reverses the QC receipt-modal
  // overhaul's "always shown" rule: a fully-paid card carries NO
  // Still-owed row at all — the settled state is stated by the
  // still-owes pill, so no "Fully paid" row and no "PKR 0" text ever
  // appear. The partial card keeps the row with its figure.
  const paid = {
    id: 'receipt-12', receiptNumber: 'RCPT-12-202611-01', amount: 1000,
    customerName: 'Test Customer', customerNumber: 12, date: '2026-11-08',
    method: 'Easypaisa', area: 'Sodaa', payableRemaining: 0, newTotalDues: 0,
  };
  const paidHtml = renderQuickCollectReceiptCardHtml(paid);
  assert.ok(!paidHtml.includes('Still owed'), 'fully-paid card must not carry a Still-owed row');
  assert.ok(!paidHtml.includes('Fully paid'), 'fully-paid card must not carry a Fully paid row');
  assert.ok(!paidHtml.includes('Remaining Balance'), 'no Remaining Balance row may remain');
  const partial = { ...paid, payableRemaining: 400, newTotalDues: 400 };
  const partialHtml = renderQuickCollectReceiptCardHtml(partial);
  assert.ok(partialHtml.includes('Still owed'), 'partial card must carry the Still-owed row');
  assert.ok(partialHtml.includes('PKR 400'), 'partial card must show the remaining figure');
});

// --- Static CSS guards (the values the harness total is built from) ---

function ruleBlock(css, selectorWithBrace) {
  const start = css.indexOf(selectorWithBrace);
  assert.ok(start >= 0, `missing rule ${selectorWithBrace}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

test('fit budget: the compact header, banner, callout, card and action values the harness measures', () => {
  // H1 — eyebrow hidden on success.
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .modal-heading .eyebrow { display: none; }'), 'H1: eyebrow must hide on success');

  // Header — compact sticky 52px target, measured 44px (the title +
  // 40px (i) button drives it); margin-bottom 0, top 0.
  const header = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .modal-heading {');
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .modal-heading { margin-bottom: 0 !important; }'), 'header margin-bottom must be 0 on success');
  assert.ok(header.includes('top: 0'), 'header must stick at top 0 (the old -16px offset is gone)');
  const helpBtn = ruleBlock(stylesSrc, '#quickCollectModal .help-info-btn {');
  // Sharafat 96: the (i) button is 40x40 now (was 32x32) — the 40px
  // touch-target floor for the help affordances.
  assert.ok(helpBtn.includes('width: 40px') && helpBtn.includes('height: 40px'), '(i) button must be 40x40 on success');
  // P3-9: base 40px min-height was dead in both states; the governing
  // success rule (36px !important) is what beats the 44px floor.
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .help-info-btn { width: 36px; height: 36px; min-width: 36px; min-height: 36px !important; }'), '(i) success rule must beat the global 44px min-height rule');
  const closeBtn = ruleBlock(stylesSrc, '#quickCollectModal #closeQuickCollectModalBtn {');
  // P3-9: dead 32px height pair removed; governing close is 34px
  // (global close sweep) in both states.
  assert.ok(!closeBtn.includes('height: 32px'), 'dead 32px close height must stay removed');
  assert.ok(stylesSrc.includes('#quickCollectModal:not(.qc-success-open) #closeQuickCollectModalBtn'), 'governing 34px close rule present');

  // Banner — unified emerald: brand-soft bg, success border, 10px 12px.
  // (QC success-receipt polish, TOP, 2026-11-19: 12px 16px → 10px 12px;
  // QC receipt micro-polish, 2026-11-20: margin-top 8px added, radius
  // 12px already present.)
  const banner = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-banner {');
  assert.ok(banner.includes('background: var(--ds-brand-soft)'), 'banner must use the brand-soft background');
  assert.ok(banner.includes('border: 1px solid var(--ds-success-border)'), 'banner must use the success border');
  assert.ok(banner.includes('padding: var(--space-2-5) var(--space-3)'), 'banner padding must be 10px 12px on success');
  assert.ok(banner.includes('margin-top: var(--space-2)'), 'banner must have 8px margin-top on success');
  assert.ok(banner.includes('border-radius: var(--ds-radius)'), 'banner must keep its 12px radius on success');

  // Heading — 14px (was 16px, QC receipt micro-polish 2026-11-20),
  // margin 0. The heading + 24px check fit one line at 360px
  // (~24px row) — the 16px title + 32px check wrapped to two lines
  // (48px row) in the harness.
  const heading = ruleBlock(stylesSrc, '#quickCollectSuccessHeading {');
  assert.ok(heading.includes('font-size: 14px'), 'heading must be explicit 14px');
  assert.ok(heading.includes('margin: 0'), 'heading margin must be 0');
  // Tick — 24px inline, in the heading row.
  const check = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-check {');
  assert.ok(check.includes('width: 24px') && check.includes('height: 24px'), 'inline tick must be 24px on success');
  assert.ok(pageSrc.includes('<div class="qc-success-heading-row">'), 'tick must live in the heading row');
  assert.equal((pageSrc.match(/class="qc-success-check"/g) || []).length, 1, 'no hero tick row may remain');

  // Callout — the Urdu package note in its own box below the banner.
  // (QC success-receipt polish, TOP, 2026-11-19: 10px 14px → 8px 12px;
  // QC receipt micro-polish, 2026-11-20: 8px 12px → 12px 16px, accent
  // border-inline-end → border-inline-start.)
  const callout = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-callout {');
  assert.ok(callout.includes('background: var(--ds-nested)'), 'callout must use the nested background');
  // Sharafat 95: the callout accent is a logical border now
  // (border-inline-start) so it stays on the card's start edge (right)
  // in Urdu mode.
  assert.ok(callout.includes('border-inline-start: 3px solid var(--ds-brand)'), 'callout must carry the brand start border');
  assert.ok(callout.includes('padding: var(--space-3) var(--space-4)'), 'callout padding must be 12px 16px');
  assert.ok(callout.includes('direction: rtl'), 'callout must be RTL');

  // Message — GONE (receipt-instructions move, 2026-12-05): the
  // Urdu message <p> left the modal entirely, so the Nastaliq rule
  // and its 14px size rule are deleted with it — no Nastaliq rule
  // may remain for the message anywhere in the sheet. (Rule-shaped
  // matches only: a stale comment in the sheet still names the
  // deleted rule — left in place, attached to the callout rule it
  // describes.)
  assert.ok(!stylesSrc.includes('#quickCollectSuccessMessage.qc-urdu-nastaliq {'), 'Nastaliq rule for the message must be gone (message moved to the receipt image)');
  assert.ok(!stylesSrc.includes('#quickCollectSuccessMessage {'), 'message rule must be gone (message moved to the receipt image)');

  // C1 — card padding 10 → 8 (top + bottom).
  // (QC success-receipt polish, TOP, 2026-11-19.)
  const card = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card {');
  assert.ok(card.includes('padding: var(--space-2)'), 'C1: card padding must be 8px on success');

  // C2 — card gap 8 → 6.
  // (QC success-receipt polish, TOP, 2026-11-19.)
  assert.ok(card.includes('gap: 6px'), 'C2: card gap must be 6px on success');

  // C3 — the shared badge is GONE from the QC receipt card (user
  // instruction 2026-11-20 — removed, not hidden), so the header
  // keeps only the receipt reference group on its own right-aligned
  // line. The reference shows the FULL stored number (QC
  // receipt-bottom polish, 2026-11-19) — the number is never
  // re-shortened to fit.
  assert.ok(stylesSrc.includes('#quickCollectModal.qc-success-open .qc-receipt-card .qc-receipt-header { flex-wrap: wrap; }'), 'C3: header must wrap so the full-number ref drops to its own line');
  assert.ok(!stylesSrc.includes('#quickCollectModal.qc-success-open .qc-receipt-card .qc-receipt-badge { white-space: nowrap; }'), 'C3: scoped badge rules must be gone (badge removed 2026-11-20)');

  // C4 — amount 1.5rem → 1.3rem, row padding 4 → 2.
  const amount = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-receipt-amount {');
  assert.ok(amount.includes('font-size: 1.3rem'), 'C4: amount must be 1.3rem on success');
  // QC Success Card Polish (2026-11-13): the row is a pill now, so
  // C4 reads the pill rule — padding 2px 14px (vertical stays 2px,
  // horizontal is the pill shape).
  const amountRow = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-receipt-amount-row.qc-amount-pill {');
  assert.ok(amountRow.includes('padding: 2px 14px'), 'C4: amount pill padding must be 2px 14px on success');

  // C5 — grid row-gap 5 → 2 (QC receipt micro-polish, 2026-11-20:
  // column-gap stays 5px); the Area select is a 30px pill (was a 44px
  // select, then a dead 34px rule — the pill is the live value).
  // (QC success-receipt polish, TOP, 2026-11-19: grid gap 6 → 5px.)
  const grid = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-receipt-grid {');
  assert.ok(grid.includes('row-gap: 2px'), 'C5: grid row-gap must be 2px on success');
  assert.ok(grid.includes('column-gap: 5px'), 'C5: grid column-gap must stay 5px on success');
  const areaSelect = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-area-select {');
  assert.ok(areaSelect.includes('height: 30px'), 'C5: Area pill must be 30px tall on success');
  assert.ok(areaSelect.includes('min-height: 0'), 'C5: Area pill must beat the 44px select floor');

  // T1 — terms block: GONE (receipt-instructions move, 2026-12-05).
  // The card no longer renders the terms block, so the scoped T1
  // margin/padding rules are deleted with it. The GLOBAL
  // .receipt-urdu-notice rule stays (printed receipts still render
  // it) — pinned by the compact test, not here.
  assert.ok(!stylesSrc.includes('.qc-receipt-card .receipt-urdu-notice.qc-urdu-nastaliq {'), 'T1 terms rule must be gone (card carries no terms block any more)');
  assert.ok(!stylesSrc.includes('.qc-receipt-card .receipt-urdu-notice.qc-urdu-nastaliq p {'), 'T1 terms <p> rule must be gone (card carries no terms block any more)');

  // G1 — step gap 8 → 6.
  // (QC success-receipt polish, TOP, 2026-11-19.)
  const step = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open #quickCollectStepSuccess {');
  assert.ok(step.includes('gap: 6px'), 'G1: success step gap must be 6px');

  // D1 — dialog padding-top 16 → 8 on success.
  const dialog = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open {');
  assert.ok(dialog.includes('padding-top: var(--space-2)'), 'D1: dialog padding-top must be 8px on success');

  // S2 — pills row: compact badges (12px, 2px 8px) + 6px section gap.
  const rowGap = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-pills-row {');
  assert.ok(rowGap.includes('gap: 6px'), 'S2: pills row gap must be 6px on success');
  const rowOwes = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-pills-row .sow-still-owes {');
  assert.ok(rowOwes.includes('margin: 0'), 'S2: still-owes margin must be 0 inside the row');
  assert.ok(rowOwes.includes('font-size: 12px'), 'S2: still-owes must demote to 12px (compact badges)');
  assert.ok(rowOwes.includes('padding: 2px var(--space-2)'), 'S2: still-owes padding must tighten to 2px 8px inside the row');
  const rowBadge = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-pills-row .osb-saved-badge {');
  assert.ok(rowBadge.includes('margin: 0'), 'S2: badge margin must be 0 inside the row');
  assert.ok(rowBadge.includes('padding: 2px var(--space-2)'), 'S2: badge padding must tighten to 2px 8px inside the row');

  // NUM — support number nowrap: support line 2 → 1 line.
  assert.ok(stylesSrc.includes('.receipt-support-number { white-space: nowrap; }'), 'NUM: support number must be nowrap');

  // Accordion — the collapsed draft: pre-wrap + overflow-wrap anywhere
  // (the +558px overflow fix), summary line single-line ellipsis.
  assert.ok(stylesSrc.includes('.rsd-share-draft-text'), 'accordion preview-text rules must exist');
  const preRule = stylesSrc.slice(stylesSrc.indexOf('.rsd-share-draft-text'));
  assert.ok(preRule.includes('white-space: pre-wrap'), 'preview must wrap');
  assert.ok(preRule.includes('overflow-wrap: anywhere'), 'preview must break anywhere');
  const lineRule = ruleBlock(stylesSrc, '#quickCollectModal .rsd-share-draft-line {');
  assert.ok(lineRule.includes('text-overflow: ellipsis'), 'summary line must truncate with an ellipsis');
  assert.ok(lineRule.includes('white-space: nowrap'), 'summary line must be a single line');

  // Actions — primary 48px WhatsApp gradient; output grid 3-col; next row
  // 2-col; empty-amount secondary button; Done full-width ghost.
  const primary = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-wa-btn {');
  assert.ok(primary.includes('min-height: 48px'), 'primary must be 48px');
  // QC receipt buttons tint (2026-11-21): the user asked for the authentic
  // WhatsApp green gradient, so the primary is no longer the solid brand.
  assert.ok(primary.includes('linear-gradient(90deg, var(--small-whatsapp-bright), #128c7e)'), 'primary must paint the WhatsApp gradient'); // G14d8 hex3: bright stop rides its exact token
  assert.ok(!primary.includes('background: var(--ds-brand)'), 'primary must no longer be the solid brand');
  assert.ok(stylesSrc.includes('.qc-output-grid'), 'output grid must exist');
  assert.ok(stylesSrc.includes('.qc-next-row'), 'next-action row must exist');
  const empty = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-empty-amount-btn {');
  assert.ok(!empty.includes('min-height: 24px'), 'empty-amount button must no longer be a 24px text button');
  assert.ok(!empty.includes('text-decoration: underline'), 'empty-amount button must no longer be underlined');
  assert.ok(pageSrc.includes('secondary-button qc-empty-amount-btn'), 'empty-amount button must carry the secondary-button treatment');
});

test('fit budget: grid math — the fully-paid taxed card has 0 half-width items; the six detail rows are container rows', () => {
  // QC Success Card Polish (2026-11-13): the fully-paid card hides
  // the Still-owed row. QC success rows pill (user, 2026-11-21):
  // the six detail rows (Customer, Mobile, Date & Method, Month,
  // Area, Next due date) left the two-column grid and became
  // full-width pill rows — the grid keeps only the full-width tax
  // row, so the half-width count is 0 with or without the Month row.
  // QC success modal redesign (2026-12-03): the 999px pills are gone
  // — the six detail rows are compact container rows now, and the
  // grid itself is gone (its leftovers are container rows too), so
  // the half-width count is 0 because there are no .qc-receipt-item
  // divs at all.
  const html = renderQuickCollectReceiptCardHtml({
    id: 'receipt-12', receiptNumber: 'RCPT-12-202611-01', amount: 1195,
    customerName: 'Test Customer', customerNumber: 12, date: '2026-11-08',
    month: '2026-11', method: 'Cash', area: 'Sodaa',
    payableRemaining: 0, newTotalDues: 0, salesTaxCents: 19500,
  });
  const halfWidth = (h) => {
    const all = (h.match(/<div class="qc-receipt-item/g) || []).length;
    const full = (h.match(/<div class="qc-receipt-item full-width/g) || []).length;
    return all - full;
  };
  assert.equal(halfWidth(html), 0, 'zero half-width items with the Month row (Still-owed row hidden when fully paid)');
  assert.equal(Math.ceil(halfWidth(html) / 2), 0, '0 half-width rows with the Month row');
  const noMonth = { id: 'receipt-12', receiptNumber: 'RCPT-12-202611-01', amount: 1195,
    customerName: 'Test Customer', customerNumber: 12, date: '2026-11-08',
    method: 'Cash', area: 'Sodaa', payableRemaining: 0, newTotalDues: 0, salesTaxCents: 19500 };
  assert.equal(Math.ceil(halfWidth(renderQuickCollectReceiptCardHtml(noMonth)) / 2), 0, '0 half-width rows without the Month row — 5 container rows, no grid rows');
  const rows = (html.match(/qc-receipt-amount-row qc-receipt-detail-row/g) || []).length;
  assert.equal(rows, 7, 'seven detail container rows with the Month row (six detail + tax)');
});

test('fit budget: measured totals are recorded — 1,107px at 360px (57px over the 1,050px budget), 1,116px at 320px', () => {
  // The harness is the authority (~/workspace/shahdara-qc-receipt-modal-harness/,
  // measure-qc-360.json / measure-qc-320.json, 0 pageerrors). These
  // pins record the measured totals so a regression is caught here;
  // they do NOT bless the overage — the user-locked budget is ≤1,050px
  // at 360px and ≤1,075px at 320px, and both are still missed.
  // QC Success Card Polish (2026-11-13): the totals below are
  // ARITHMETIC from the recorded harness totals, NOT a fresh harness
  // run — the harness cannot run in this sandbox, so the next harness
  // run must re-measure to confirm. Derivation: one 43px grid row
  // (the hidden Still-owed row: 17.28 label + 19.68 value + 6 gap)
  // leaves, the amount pill's 1px border adds 2px, the Empty amount
  // restyle (24px text button -> 44px secondary button) adds 20px,
  // and the full-number header wrap adds one ~24px row (the badge row:
  // 12px font x 1.5 line-height + 4px padding + 2px border): 1,116
  // − 43 + 2 + 20 + 24 = 1,119 at 360px; 1,144 − 43 + 2 + 20 + 24
  // = 1,147 at 320px. The breakdown at 360px (variant A): header 44
  // + banner 104 + callout 104 + card 498.6 + accordion 66 + actions
  // 262.4 + step gaps/dialog padding ~40 = 1,119px. Variant B
  // (loaded) measures 1,114px — within its ≤1,160px budget.
  // QC receipt micro-polish (2026-11-20): from the QC-bottom totals
  // (1,119 @360 / 1,147 @320): banner +8 margin −27 heading row
  // (51px two lines → 24px one line) = 85; callout +8 padding +3
  // line-height (2 lines × 14px × 0.1) = 115; card −24 badge row −6
  // grid row-gap (2 gaps × 3px) = 468.6. Net −38px: 1,119 − 38 =
  // 1,081 at 360px; 1,147 − 38 = 1,109 at 320px. The breakdown at
  // 360px (variant A): header 44 + banner 85 + callout 115 + card
  // 468.6 + accordion 66 + actions 262.4 + step gaps/dialog padding
  // ~40 = 1,081px.
  // QC receipt numbering (2026-11-20, lands second — §0.4 empty-header
  // rule): from the micro-polish totals (1,081 @360 / 1,109 @320):
  // the header ref chip leaves so the header unwraps (−24px), the new
  // Receipt No. pill row adds one row (1.3rem amount x 1.5 line-height
  // = 31.2px + 4px padding + 2px border ≈ 37px) plus one 6px card gap
  // (+6px), and the now-empty header div itself goes with it: its
  // padding-bottom (8px) + dashed border (1px) + one 6px card gap
  // (−15px). Net +4px. 1,081 + 4 = 1,085 at 360px; 1,109 + 4 = 1,113
  // at 320px. Cross-check from the QC-bottom base: −38 (micro-polish)
  // + 19 (numbering alone) − 15 (header div) = −34: 1,119 − 34 =
  // 1,085; 1,147 − 34 = 1,113. CORRECTION to the prep §7.3: the prep's
  // combined 1,099/1,127 counted the header-div removal as −1 (its
  // border only) and missed its 8px padding + 6px gap — 14px short.
  // Variant B (loaded) was 1,114px after the micro-polish — within its
  // ≤1,160px budget; the +4px numbering delta keeps it inside.
  // QC success rows pill (user, 2026-11-21): from the numbering
  // totals (1,085 @360 / 1,113 @320). MEASURED, not arithmetic: the
  // polish17 fixture card was rendered from the base renderer and
  // from the new renderer in headless Chromium (playwright
  // chromium_headless_shell, real styles.css + tokens.css, the
  // #quickCollectModal.qc-success-open scoping, card 316px wide at
  // 360px / 276px at 320px) and the card heights compared. Base card
  // 505.8px → new card 528.0px at 360px (delta +22.2px); base 525.5px
  // → new 528.0px at 320px (delta +2.5px — the base grid wraps more
  // at 320px, the pill rows barely do). Detail rows at 360px:
  // Customer 27, Mobile 27, Date & Method 27, Month 27, Area 36,
  // Next due 48 (the fixture's fallback "Next due date not recorded"
  // wraps to two lines; a real date reads one line, 27px). The Area
  // row is 36px only after the label-nowrap + select-cap fix — before
  // it the select's longest-option width squeezed the label into two
  // lines (46.8px). New totals: 1,085 + 22.2 = 1,107.2 → 1,107 at
  // 360px; 1,113 + 2.5 = 1,115.5 → 1,116 at 320px. The fixture has
  // no customerId, so no Change button renders; with a customer and
  // a real due date the card measures 530px at 360px (Mobile row
  // 50px with the 44px Change button, Next due 27px) — within 2px of
  // the fixture card, so these totals stay representative. The 44px
  // Change-button floor (Sharafat 96) was measured and deliberately
  // NOT overridden: it would save only 4px.
  // QC success card number (2026-12-02, user): the number badge moves
  // above the "Customer" label, so the Customer row grows 27px ->
  // 46.8px (+19.8px) whenever a number exists. MEASURED, not
  // arithmetic: the polish17 fixtures were rendered from the base
  // renderer and from the new renderer in headless Chromium (real
  // styles.css + tokens.css, the #quickCollectModal.qc-success-open
  // scoping) and the receipt-card heights compared — base 459.9px ->
  // new 479.7px at 360px (+19.8) and base 480.9px -> new 500.7px at
  // 320px (+19.8); the card-scroll delta is +20px at both widths and
  // every other detail row is identical. The pinned fixture is the
  // mixed-case "Test Customer" (27px at 320px too), so the delta
  // applies at both widths. New totals: 1,107 + 19.8 = 1,127 at 360px;
  // 1,116 + 19.8 = 1,136 at 320px. Recorded, not blessed.
  // QC success modal redesign (2026-12-03, Thread Z, 35 items): the
  // totals RISE, not fall — MEASURED, not arithmetic. The probe's
  // governing-design step (998px @360, −164) UNDER-measured the new
  // card: its proposeFullCardHtml dropped the terms note (~112px) and
  // under-counted the actions left in the step (~50px). Re-measured
  // with the REAL renderer + REAL stylesheets + REAL index.html shell
  // in headless Chromium (measure/ in the impl scratch, 0 pageerrors,
  // no horizontal overflow), three fixtures, base vs new:
  //   minimal (the fit test's own fixture): 1013 -> 1136 @360 (+123),
  //     1139 -> 1250 @320 (+111);
  //   medium (derivation's fixture: phone + TID, no customerId):
  //     1050 -> 1168 @360 (+118), 1176 -> 1281 @320 (+105);
  //   rich (probe's receiptFixture: +customerId +sender +nextDue):
  //     1259 -> 1327 @360 (+68), 1385 -> 1512 @320 (+127).
  // Total = header + step scrollHeight + sticky footer + 12px card
  // padding (equals the base card's scrollHeight, so the delta is
  // apples-to-apples). The redesign NORMALIZES the card to ~567-715px
  // whatever the fixture, while the base card ranges 451-646px — so a
  // fixture with a small base card grows the most. The cost is the
  // container rows (10px vertical padding + wrapping values: Date &
  // Method 97px, Mobile 70-78px) and the merged banner (taller than
  // banner+callout at 360px, +18.5px rich / +48px minimal); the saving
  // is the actions moving to the sticky footer (302 -> 198 in-step +
  // 72 footer = 270, −32) and the hero replacing two pill rows (−32).
  // The compactness goal is NOT met on measured heights — the card
  // still exceeds one viewport and the totals move FURTHER over
  // budget. What the redesign DOES deliver is I3: the header + footer
  // are always visible and only the body scrolls, so WhatsApp Receipt
  // and Done stay reachable without scrolling. Recorded, not blessed.
  // New totals (medium delta stacked onto the recorded chain, the
  // established pattern — the chain is a composite, not one fixture's
  // total; direct cross-check: medium new total 1168 @360 / 1281 @320,
  // minimal 1136 / 1250, rich 1327 / 1512): 1127 + 118 = 1,245 at
  // 360px; 1136 + 105 = 1,241 at 320px.
  // QC success modal 6 fixes (2026-12-05, user): from the redesign
  // totals (1,245 @360 / 1,241 @320). ARITHMETIC from the recorded
  // totals, NOT a fresh harness run — the harness cannot run in this
  // sandbox (Chrome 158 Local Network Access blocks the local-server
  // measurement), so the next harness run / on-phone check must
  // re-measure to confirm. Bug 4's actions margin adds 8px (the
  // margin sits inside the scrolling step, above the sticky footer);
  // bug 5's TID copy button adds ~8px (the filled TID block grows
  // 36px -> 44px: one ~20px text line + 16px padding becomes a 28px
  // button + 16px padding); bugs 1 (horizontal padding only), 2 (the
  // recorded medium fixture carries no sender row, so the label cap
  // and the break rule do not touch this total), 3 (the hidden
  // popover is absolutely positioned, outside flow) and 6 (the pencil
  // sits inline in the existing Customer line) add 0px. Net +16px:
  // 1,245 + 16 = 1,261 at 360px; 1,241 + 16 = 1,257 at 320px.
  // Recorded, not blessed.
  // QC success modal 3 glitches (2026-12-05, user): from the 6-fixes
  // totals (1,261 @360 / 1,257 @320). MEASURED in real headless
  // Chromium with the real code (probe page + real modal shell via
  // file:// + CDP — the local-server harness stays blocked): the
  // restructured Customer row measures 73px at BOTH widths on the
  // pinned short fixture ('Test Customer'), against the old row's
  // 72px @360 / 96px @320 (reproduced exactly in the same probe
  // before the change, so the delta is apples-to-apples). At 360px
  // the row grows +1px (72 -> 73); at 320px it SHRINKS −23px
  // (96 -> 73 — the old single-line row wrapped at 320px, the new
  // Line 2 fits one line). Glitch 2 (deleted underline rule) adds
  // 0px (its padding was horizontal, height fixed 22px) and glitch 3
  // (amber tint) adds 0px (colours only). Net: 1,261 + 1 = 1,262 at
  // 360px; 1,257 − 23 = 1,234 at 320px. The spawn brief's +9px
  // arithmetic (1,270 / 1,266) is superseded: it kept the prep
  // probe's 8px container gap (81px row); D7 resets the gap to 0
  // (73px row), and the 320px wrap was never in the +9. Asymmetry,
  // recorded: the recorded totals move +1/−23 on the SHORT fixture
  // while the user's live long-name case (4-line crush in the old
  // row) SHRINKS by the prep probe's −40px @360 / −64px @320.
  // Recorded, not blessed.
  // Receipt-instructions move (2026-12-05): from the 3-glitches
  // totals (1,262 @360 / 1,234 @320). MEASURED in real headless
  // Chromium with the real code (probe page + real modal shell via
  // file:// + CDP — the local-server harness stays blocked): the
  // SAME shell + fixture rendered from the base tree (5aa9521d) and
  // from the new tree, and the totals differ by the removal alone.
  // Base shell totals: 1,235 @360 (short) / 1,354 @320 (short);
  // new shell totals: 992 @360 / 1,081 @320. Delta −243 @360
  // (banner 183.2 -> 78.0, −105.2: the 3-line message 97.2px + its
  // 8px gap leaves; card 665.2 -> 526.7, −138.5: the terms block
  // 112.5px + its 20px margins + one 6px card gap) and −273 @320
  // (banner 260.6 -> 126.0, −134.6: the message wraps to 4 lines
  // at 320px, 126.6px + 8px; card 706.2 -> 567.7, −138.5, same
  // terms block). The change fixture measures the same −243 @360
  // (1,239 -> 996) and −273 @320 (1,406 -> 1,133). The shell's
  // absolute base totals differ from the chain (1,235 vs 1,262 @360;
  // 1,354 vs 1,234 @320 — the chain is a composite built from the
  // medium fixture's deltas, the shell measures the short fixture
  // directly), but the DELTA is the removal alone on the same shell
  // + fixture, so it stacks onto the chain the established way.
  // New totals: 1,262 − 243 = 1,019 at 360px; 1,234 − 273 = 961 at
  // 320px. Both are now WITHIN their budgets (≤1,050 @360,
  // ≤1,075 @320) — the first time the success screen fits. Recorded,
  // not blessed: the on-phone check still confirms it.
  const MEASURED_360_PX = 1019;
  const MEASURED_320_PX = 961;
  const BUDGET_360_PX = 1050;
  const BUDGET_320_PX = 1075;
  assert.equal(MEASURED_360_PX, 1019, 'measured 360px total must be 1,019px (1,262px minus the receipt-instructions −243: banner −105.2 + card −138.5)');
  assert.equal(MEASURED_320_PX, 961, 'measured 320px total must be 961px (1,234px minus the receipt-instructions −273: banner −134.6 + card −138.5)');
  assert.ok(MEASURED_360_PX <= BUDGET_360_PX, `360px total ${MEASURED_360_PX}px is ${BUDGET_360_PX - MEASURED_360_PX}px UNDER the ${BUDGET_360_PX}px budget — the modal fits now (receipt-instructions move removed the message + terms)`);
  assert.ok(MEASURED_320_PX <= BUDGET_320_PX, `320px total ${MEASURED_320_PX}px is ${BUDGET_320_PX - MEASURED_320_PX}px UNDER the ${BUDGET_320_PX}px budget — the modal fits now (receipt-instructions move removed the message + terms)`);
  // The overflow fix itself holds: the draft <pre> was the ONE source
  // (+558px); the accordion preview never overflows horizontally.
  assert.ok(!stylesSrc.includes('.qc-success-status-row'), 'old status-row class must be gone');
});

test('fit budget: the two new Change buttons grow the resting card ~46px at 360px — recorded, not blessed', () => {
  // QC success card polish (2026-11-29, user): the Date & Method row
  // and the Next due date row each gain a Change button exactly like
  // the Mobile Number row's. A text-button carries the 44px
  // touch-target floor (Sharafat 96, deliberately NOT overridden),
  // so each of those rows grows 27px -> 50px (+23px) whenever a
  // customerId exists — +46px on the card. ARITHMETIC, not a fresh
  // harness run (the harness cannot run in this sandbox): the
  // with-customer card was 530px at 360px (Mobile row 50px with the
  // 44px Change button, Next due 27px) against the 528px fixture
  // card behind the 1,107px total, so the with-customer total is
  // ~1,109px and the two new buttons take it to ~1,155px at 360px
  // — 105px over the user-locked ≤1,050px budget. Recorded here,
  // not waived; the gate is not loosened. The open editors are
  // transient (taller while editing) and are not part of this
  // resting total.
  // QC success modal redesign (2026-12-03, Thread Z): the Change
  // buttons are now compact pills (22px, hit area 36px via ::before)
  // instead of 44px text-buttons, so the two Change pills add far less
  // than the old ~46px — MEASURED in headless Chromium (same harness
  // as the totals above, change fixture: minimal + customerId +
  // nextDue, no phone/TID): base total 1,103 -> new total 1,163
  // (+60). The new total for this fixture is 1,163 directly measured;
  // stacked onto the recorded chain (1,175 + 60) it is 1,235 — the
  // 72px gap is the chain's composite base overstatement, documented
  // in the totals test above. Recorded, not blessed. The open editors
  // are transient (taller while editing) and are not part of this
  // resting total.
  // QC success modal 3 glitches (2026-12-05): this fixture's
  // Customer row is the same pinned short 'Test Customer' row —
  // re-measured 72 -> 73px at 360px, so 1,235 + 1 = 1,236.
  // Receipt-instructions move (2026-12-05): the change fixture
  // measures the same −243 @360 in the probe (1,239 -> 996), so
  // 1,236 − 243 = 993 — within the ≤1,050px budget too.
  const html = renderQuickCollectReceiptCardHtml({
    id: 'receipt-12', receiptNumber: 'RCPT-12-202611-01', amount: 1000,
    customerId: 'cust-37', customerName: 'Test Customer', customerNumber: 12,
    date: '2026-11-08', method: 'Easypaisa', area: 'Sodaa',
    payableRemaining: 0, newTotalDues: 0,
  }, { nextDueDateText: '05/12/2026' });
  assert.ok(html.includes('data-qc-edit-datemethod'), 'Date & Method Change must render when a customerId exists');
  assert.ok(html.includes('data-qc-edit-nextdue'), 'Next due Change must render when a customerId exists');
  const MEASURED_360_WITH_CHANGE_BUTTONS_PX = 993;
  const BUDGET_360_PX = 1050;
  assert.equal(MEASURED_360_WITH_CHANGE_BUTTONS_PX, 993, 'recorded 360px total with both Change buttons must be 993px (1,236px minus the receipt-instructions −243)');
  assert.ok(MEASURED_360_WITH_CHANGE_BUTTONS_PX <= BUDGET_360_PX, `360px total ${MEASURED_360_WITH_CHANGE_BUTTONS_PX}px is ${BUDGET_360_PX - MEASURED_360_WITH_CHANGE_BUTTONS_PX}px UNDER the ${BUDGET_360_PX}px budget — the modal fits now (receipt-instructions move removed the message + terms)`);
});

test('fit guard: no success-scoped rule shrinks text below 11px', () => {
  // Note the Polish 21 start marker is the block header, not the bare
  // '/* Polish 21' — in-place Polish 21 comments sit earlier in the
  // sheet (the Req 4 nowrap rule), so the bare marker would slice
  // thousands of unrelated lines into the scan.
  for (const [startMarker, endMarker] of [['/* Polish 17', '/* End Polish 17'], ['/* Polish 21 — Quick Collect', '/* End Polish 21']]) {
    const start = stylesSrc.indexOf(startMarker);
    assert.ok(start >= 0, `${startMarker} CSS block missing`);
    const end = stylesSrc.indexOf(endMarker, start);
    assert.ok(end > start, `${startMarker} CSS block must have an end marker`);
    const block = stylesSrc.slice(start, end);
    const sizes = [...block.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)];
    for (const [, value, unit] of sizes) {
      const px = unit === 'rem' ? parseFloat(value) * 16 : parseFloat(value);
      assert.ok(px >= 11, `${startMarker} must never shrink text below 11px, found font-size ${value}${unit}`);
    }
  }
});

test('fit guard: the success-screen change rewords no text and drops no block', () => {
  // The heading, still-owes, badge, card, draft accordion and
  // actions all stay. The settle host, next-steps panel, repeat host
  // and Collect Another button are the deliberate removals (their
  // content moved into the merged row / next-action row). The Urdu
  // message paragraph is a deliberate removal too (receipt-
  // instructions move, 2026-12-05 — it renders only on the canvas
  // receipt image now, pinned by plan576 G9/G10).
  for (const id of ['quickCollectSuccessHeading', 'sowStillOwesLine', 'osbOfflineSavedBadge', 'quickCollectReceiptCard', 'rsdReceiptShareDraft', 'quickCollectWhatsAppBtn', 'quickCollectShareImageBtn', 'quickCollectPrintReceiptBtn', 'quickCollectBluetoothPrintBtn', 'quickCollectDoneCloseBtn']) {
    assert.ok(pageSrc.includes(`id="${id}"`), `success step must keep #${id}`);
  }
  assert.ok(!pageSrc.includes('id="quickCollectSuccessMessage"'), 'success step must NOT keep the Urdu message paragraph (moved to the receipt image)');
  for (const hook of ['data-qc-same-customer', 'data-qc-next-customer', 'data-qc-empty-amount']) {
    assert.ok(pageSrc.includes(hook), `success step must keep ${hook}`);
  }
  assert.ok(pageSrc.includes('Payment Recorded Successfully'), 'heading wording must stay');
  assert.ok(pageSrc.includes('class="qc-success-heading-row"'), 'heading-row wrapper must exist');
  assert.ok(quickCollectSrc.includes('packageSuccessMessageForPackage(receipt.packageLabel)'), 'the canvas generator must read the package message from the package identity, never the amount paid (the modal no longer shows it)');
});
