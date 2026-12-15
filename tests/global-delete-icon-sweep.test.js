// Global delete-icon sweep (user decision 2026-12-06): EVERY Delete button
// across the app carries one 🗑️ emoji before its label, as
// <span class="del-emoji" aria-hidden="true">🗑️</span> (wastebasket +
// VS16) in the MARKUP — never in the i18n value (so aria-labels stay
// clean) and never a second icon (the three Trash2 SVGs on Delete
// buttons are replaced, not duplicated). The sweep is per-button markup
// + one shared CSS rule in styles.css. Scope is Delete buttons only:
// "Remove" / "Clear" / "Void" buttons, the Close buttons (20th sweep),
// the decorative 20px Trash2 badge on the delete-confirm sheet, and
// Pending Actions "Clear No-Phone Receipts" are OUT (all pinned below
// as unchanged). Fixtures are generic placeholders only — no real
// customer data. (This file must never contain the bare parity digits:
// the plan591 G5a sweep counts them in every test file.)
// REBASED 2026-12-10 onto main 93e9e486 (item-20 merge): item 17 moved
// the profile Delete row out of app.js into static index.html markup,
// so site #2 lives in index.html now and the per-file counts are
// app.js 13 / index.html 4 (was 14 / 3). The shared rule's
// .profile-delete-row line was DROPPED, not retargeted (D1): the live
// profile button already gets its layout from the existing
// button.profile-action-btn rules in ui-feedback.css.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (file) => readFileSync(path.join(__dirname, '..', file), 'utf8');
const app = read('app.js');
const index = read('index.html');
const styles = read('styles.css');
const lang = read('nav-language.js');
const guide = read('styleguide.html');
const uiCss = read('ui-feedback.css');

const EMOJI = '\u{1F5D1}\uFE0F';
const SPAN = '<span class="del-emoji" aria-hidden="true">' + EMOJI + '</span>';
// A bare wastebasket (no VS16) is the pre-sweep form — none may survive
// in a Delete-button source file (ui-feedback.js keeps the one bare 🗑
// that is the appConfirm danger-tone dialog icon, not a button label).
const BARE_RE = /\u{1F5D1}(?!\uFE0F)/gu;
const countSpan = (src) => src.split(SPAN).length - 1;

// The exhaustive inventory (prep §3): 26 Delete-button render sites.
// A new Delete button must be added here with its span, or this test
// does not know about it — the per-file counts below catch a silent
// removal from a known site.
const SITES = [
  { file: 'app.js', src: app, anchor: 'data-card-delete-customer', note: 'customer card, icon-only circle' },
  { file: 'index.html', src: index, anchor: 'id="deleteCustomerButton"', note: 'profile Delete row (static markup since item 17)' },
  { file: 'app.js', src: app, anchor: 'profileDeleteConfirmButton', note: 'delete-confirm button' },
  { file: 'app.js', src: app, anchor: 'data-delete-payment="${escapeHtml(payment.id)}"', note: 'profile history, Delete payment' },
  { file: 'app.js', src: app, anchor: 'data-delete-payment="${escapeHtml(source.paymentId)}"', note: 'profile history, Delete source receipt' },
  { file: 'app.js', src: app, anchor: 'data-delete-incident', note: 'complaints, Delete incident' },
  { file: 'app.js', src: app, anchor: 'data-transaction-delete', note: 'transactions list, Delete payment' },
  { file: 'app.js', src: app, anchor: 'data-receipt-img-delete', note: 'transactions, Delete image (list)' },
  { file: 'app.js', src: app, anchor: 'data-delete-loan-entry', note: 'area intel, Delete loan entry' },
  { file: 'app.js', src: app, anchor: 'data-delete-movement', note: 'inventory movements, Delete' },
  { file: 'app.js', src: app, anchor: 'data-delete-partner-ledger', note: 'partner ledger, Delete' },
  { file: 'app.js', src: app, anchor: 'data-upstream-delete', note: 'upstream bills, Delete' },
  { file: 'app.js', src: app, anchor: 'data-delete-home-budget', note: 'home budget, Delete' },
  { file: 'app.js', src: app, anchor: 'data-delete-expense', note: 'expenses, Delete expense' },
  { file: 'index.html', src: index, anchor: 'id="receiptImageDeleteBtn"', note: 'receipt-image viewer, Delete image' },
  { file: 'index.html', src: index, anchor: 'id="campaignPlannerDeleteBtn"', note: 'campaign planner, Delete campaign' },
  { file: 'index.html', src: index, anchor: 'id="jcDeleteBtn"', note: 'fiber splice, Delete closure' },
  { file: 'lineman-payout-slip.js', src: read('lineman-payout-slip.js'), anchor: 'data-linpayout-delete', note: 'lineman payout slip, Delete' },
  { file: 'group-billing.js', src: read('group-billing.js'), anchor: 'data-group-delete', note: 'group billing, Delete group' },
  { file: 'pending-works.js', src: read('pending-works.js'), anchor: 'data-pending-delete', note: 'pending works, Delete' },
  { file: 'suspense-payments.js', src: read('suspense-payments.js'), anchor: 'data-suspense-delete', note: 'suspense payments, Delete' },
  { file: 'saad-visits.js', src: read('saad-visits.js'), anchor: 'data-delete-payment', note: 'saad visits, Delete payment' },
  { file: 'saad-visits.js', src: read('saad-visits.js'), anchor: 'data-delete-visit', note: 'saad visits, Delete visit' },
  { file: 'install-tracker.js', src: read('install-tracker.js'), anchor: 'data-delete-request', note: 'install tracker, Delete request' },
  { file: 'power-backup-monitor.js', src: read('power-backup-monitor.js'), anchor: 'data-pwr-delete', note: 'power backup, Delete node' },
  { file: 'pole-asset-tracker.js', src: read('pole-asset-tracker.js'), anchor: 'data-pole-delete', note: 'pole registry, Delete pole' },
];

test('delete sweep: every one of the 26 Delete-button sites carries the 🗑️ span', () => {
  assert.equal(SITES.length, 26, 'the inventory is 26 sites (prep §3)');
  for (const site of SITES) {
    const at = site.src.indexOf(site.anchor);
    assert.ok(at >= 0, `${site.note}: anchor ${site.anchor} must exist in ${site.file}`);
    const slice = site.src.slice(Math.max(0, at - 200), at + 600);
    assert.ok(slice.includes(SPAN), `${site.note}: the button must carry ${SPAN}`);
    assert.ok(!slice.includes("dsIcon('Trash2'"), `${site.note}: no Trash2 SVG on a Delete button`);
    assert.ok(!slice.includes('data-ds-icon="Trash2"'), `${site.note}: no Trash2 ds-icon hook on a Delete button`);
  }
});

test('delete sweep: per-file span counts — a silent removal fails', () => {
  assert.equal(countSpan(app), 13, 'app.js carries 13 Delete-button spans (profile row moved to index.html by item 17)');
  assert.equal(countSpan(index), 4, 'index.html carries 4 Delete-button spans (profile row + 3 static buttons)');
  assert.equal(countSpan(read('lineman-payout-slip.js')), 1, 'lineman payout: 1');
  assert.equal(countSpan(read('group-billing.js')), 1, 'group billing: 1');
  assert.equal(countSpan(read('pending-works.js')), 1, 'pending works: 1');
  assert.equal(countSpan(read('suspense-payments.js')), 1, 'suspense: 1');
  assert.equal(countSpan(read('saad-visits.js')), 2, 'saad visits: 2');
  assert.equal(countSpan(read('install-tracker.js')), 1, 'install tracker: 1');
  assert.equal(countSpan(read('power-backup-monitor.js')), 1, 'power backup: 1');
  assert.equal(countSpan(read('pole-asset-tracker.js')), 1, 'pole registry: 1');
  assert.equal(countSpan(guide), 1, 'styleguide demo carries the canonical span');
});

test('delete sweep: no bare 🗑 literal survives in a Delete-button source file', () => {
  for (const file of ['app.js', 'index.html', 'nav-language.js', 'group-billing.js',
    'pending-works.js', 'suspense-payments.js', 'saad-visits.js', 'install-tracker.js',
    'pole-asset-tracker.js', 'power-backup-monitor.js', 'lineman-payout-slip.js']) {
    const bare = (read(file).match(BARE_RE) || []).length;
    assert.equal(bare, 0, `${file}: zero bare 🗑 (every Delete icon is the VS16 span)`);
  }
  // The one bare 🗑 outside the sweep is the appConfirm danger-tone
  // dialog icon (ui-feedback.js) — a dialog icon, not a button label.
  const feedback = read('ui-feedback.js');
  assert.equal((feedback.match(BARE_RE) || []).length, 1, 'ui-feedback.js keeps its single dialog icon');
});

test('delete sweep: the three i18n values no longer embed 🗑️ (the markup span carries it)', () => {
  for (const [key, en, ur] of [
    ['jcmap_delete_btn', 'Delete closure', 'کلوزر حذف کریں'],
    ['pwr_btn_delete', 'Delete', 'حذف'],
    ['polereg_delete_pole', 'Delete pole', 'پول حذف کریں'],
  ]) {
    assert.ok(lang.includes(`${key}: '${en}'`), `${key} EN value is the plain label`);
    assert.ok(lang.includes(`${key}: '${ur}'`), `${key} UR value is the plain label`);
    assert.ok(!lang.includes(EMOJI), `no ${EMOJI} left in any i18n value`);
  }
  // No new keys, no removed keys: each of the three keys still appears
  // once per dictionary (EN + UR).
  for (const key of ['jcmap_delete_btn', 'pwr_btn_delete', 'polereg_delete_pole']) {
    assert.equal(lang.split(key).length - 1, 2, `${key} appears exactly twice (EN + UR)`);
  }
});

test('delete sweep: one shared CSS rule — inline-flex + 6px gap, emoji 1em / line-height 1', () => {
  assert.ok(styles.includes('.delete-payment, .delete-incident { display:inline-flex; align-items:center; justify-content:center; gap:6px; }'),
    'class rule covers the history / incident / inventory / upstream / expense buttons');
  assert.ok(styles.includes('[data-delete-payment], [data-transaction-delete], [data-linpayout-delete], [data-delete-loan-entry], [data-delete-movement], [data-delete-partner-ledger], [data-upstream-delete], [data-delete-home-budget], [data-delete-expense], [data-receipt-img-delete], [data-group-delete], [data-suspense-delete], [data-pending-delete], [data-pole-delete], [data-pwr-delete], [data-delete-visit], [data-delete-request] { display:inline-flex; align-items:center; justify-content:center; gap:6px; }'),
    'attribute rule covers the secondary-button / text-button Delete sites');
  // D1: the shared rule's .profile-delete-row line was DROPPED, not
  // retargeted — the dead selector's base rule (block layout, pinned by
  // polish24) stays, but the sweep adds no flex rule for it. The live
  // profile button gets inline-flex + 6px gap from the existing
  // button.profile-action-btn rule in ui-feedback.css (50/50 with
  // Archive, min-height 48px — not a full-width 44px row).
  assert.ok(!styles.includes('.profile-delete-row { display:flex;'),
    'no shared-rule flex line for the dead .profile-delete-row selector');
  assert.ok(index.includes('id="deleteCustomerButton" class="secondary-button profile-action-btn profile-delete-btn"'),
    'the live profile Delete button carries profile-action-btn');
  assert.ok(uiCss.includes('button.profile-action-btn:not([hidden])') &&
    uiCss.includes('display: inline-flex; align-items: center; justify-content: center; gap: var(--space-1-5);'), // G13i7: 6px rides the half-step token, same value,
    'ui-feedback.css gives profile-action-btn inline-flex + 6px gap (min-height 48px)');
  assert.ok(styles.includes('#receiptImageDeleteBtn, #campaignPlannerDeleteBtn, #jcDeleteBtn { display:inline-flex; align-items:center; justify-content:center; gap:6px; }'),
    'the three static buttons are id-scoped');
  assert.ok(styles.includes('.del-emoji { font-size:1em; line-height:1; flex-shrink:0; }'),
    'the emoji span is 1em / line-height 1 (probe-measured: centres exactly in the 34px card circle)');
});

test('delete sweep: handlers, confirmations and aria-labels are byte-identical', () => {
  assert.ok(app.includes("aria-label=\"${escapeHtml(t('prof_action_delete'))} — ${escapeHtml(customer.name)}\""),
    'card aria-label unchanged (no emoji in it)');
  assert.ok(app.includes("data-card-delete-customer"), 'card delete binding key unchanged');
  assert.ok(app.includes('requestDeleteCustomerFromCard'), 'card delete handler unchanged');
  assert.ok(app.includes('openProfileDeleteConfirmSheet'), 'confirm sheet wiring unchanged');
  assert.ok(app.includes("dsIcon('Trash2', 20)"), 'the decorative 20px Trash2 badge is untouched');
  assert.ok(app.includes("t('prof_hist_delete_pay_aria'"), 'history aria-label key unchanged');
  assert.ok(app.includes('confirmDeleteReceiptImage'), 'receipt-image delete confirmation unchanged');
  assert.ok(index.includes('<span data-ds-icon="Trash2" aria-hidden="true"></span><span data-i18n="pending_clear_nophone">'),
    'Clear No-Phone keeps its Trash2 SVG (a Clear button, out of scope)');
  assert.ok(index.includes('data-i18n="receipt_img_delete"'), 'receipt-image viewer keeps its i18n key (moved onto the inner label span)');
  assert.ok(index.includes('data-i18n="jcmap_delete_btn"'), 'fiber splice keeps its i18n key (moved onto the inner label span)');
  assert.ok(!app.includes("dsIcon('Trash2', 16)"), 'no 16px Trash2 left on any Delete button');
  assert.ok(!app.includes("dsIcon('Trash2', 14)"), 'no 14px Trash2 left on any Delete button');
});
