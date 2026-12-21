// Customer profile quick actions row (Plan 369): one row of four
// everyday actions on the profile — record a payment, write a fault
// note, draft a message, check the balance — each opening its screen
// with this customer already selected. It adds no new action type:
// payment reuses the Quick Collect flow, the fault note reuses the
// complaint register, the message draft reuses the balance reply
// draft, and the balance view reuses the at-a-glance strip. The row
// never changes any bill, payment, ticket, or customer record by
// itself, and it is never sent anywhere.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const PROFILE_QUICK_ACTIONS = Object.freeze([
  { key: 'payment', buttonId: 'pqaPaymentBtn', labelKey: 'prof_quick_action_payment' },
  { key: 'fault', buttonId: 'pqaFaultBtn', labelKey: 'prof_quick_action_fault' },
  { key: 'message', buttonId: 'pqaMessageBtn', labelKey: 'prof_quick_action_message' },
  { key: 'balance', buttonId: 'pqaBalanceBtn', labelKey: 'prof_quick_action_balance' },
]);

export const PROFILE_QUICK_ACTION_KEYS = Object.freeze(
  PROFILE_QUICK_ACTIONS.map(action => action.key),
);

function foldFullwidthText(value) {
  return value.replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function placeholderKeyText(value) {
  return foldFullwidthText(value).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, '');
}
const PLACEHOLDER_KEYS = new Set(['na', 'none', 'null', 'undefined', 'unknown', 'tbd', 'nil', 'notset', 'notrecorded', 'نامعلوم']);
function safeGet(raw, key) {
  try { return raw?.[key]; } catch { return undefined; }
}
function isCompoundPlaceholderText(cleaned) {
  const parts = cleaned.split(/\s*[-–—|,:;]\s*|\s+\/\s+/).map(part => placeholderKeyText(part)).filter(Boolean);
  return parts.length > 1 && parts.every(part => PLACEHOLDER_KEYS.has(part));
}

function cleanProfileQuickActionsText(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g, ' ')
    .replace(/[\u200B-\u200D\u2060\uFE00-\uFE0F\uFEFF\u00AD\u0640]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const pkey = placeholderKeyText(cleaned);
  return (PLACEHOLDER_KEYS.has(pkey) || isCompoundPlaceholderText(cleaned) || (!pkey && !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(cleaned))) ? '' : cleaned;
}

function canonicalProfileQuickActionKey(key) {
  if (typeof key !== 'string') return '';
  const folded = foldFullwidthText(key)
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u0640\u061C]/g, '')
    .trim().toLowerCase().replace(/[^a-z]/g, '');
  return PROFILE_QUICK_ACTION_KEYS.includes(folded) ? folded : '';
}

function escapeProfileQuickActionsHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function defaultProfileQuickActionLabel(key) {
  if (key === 'payment') return 'Record payment';
  if (key === 'fault') return 'New fault note';
  if (key === 'message') return 'Message draft';
  if (key === 'balance') return 'Balance view';
  return '';
}

export function isProfileQuickActionKey(key) {
  return canonicalProfileQuickActionKey(key) !== '';
}

/**
 * Where one quick action opens. Every key maps to a real opener, so
 * no tap opens nothing: payment and fault open their modals with the
 * customer already selected, while message and balance open the
 * profile's own draft and at-a-glance sections for that customer.
 * Unknown keys map to null.
 */
export function profileQuickActionTarget(rawKey) {
  const key = canonicalProfileQuickActionKey(rawKey);
  if (key === 'payment') return { kind: 'quick-collect', selector: null };
  if (key === 'fault') return { kind: 'complaint-register', selector: null };
  if (key === 'message') return { kind: 'balance-reply', selector: '#balanceReplyShowBtn' };
  if (key === 'balance') return { kind: 'header-strip', selector: '#phsStrip' };
  return null;
}

export function profileQuickActionsRowHtml(customerId, labels = {}) {
  const id = cleanProfileQuickActionsText(customerId);
  if (!id || /^0+$/.test(id)) return '';
  const safeLabels = labels && typeof labels === 'object' && !Array.isArray(labels) ? labels : {};
  const heading = cleanProfileQuickActionsText(safeGet(safeLabels, 'heading')) || 'Quick actions';
  // Profile Polish B (13) — the four buttons share one merged group
  // already; each takes its own colour (pqa-btn-<key>, styled in
  // styles.css from the customer-id pill palette), so the operator can
  // tell them apart at a glance. Order and targets never change.
  const buttons = PROFILE_QUICK_ACTIONS.map(action => {
    const label = cleanProfileQuickActionsText(safeGet(safeLabels, action.key)) || defaultProfileQuickActionLabel(action.key);
    // Plan 615: recording a payment is the profile's job, so its button
    // is the row's only primary-button. Wiring is by button id, never by
    // class, so the weight change cannot break it. The pqa-btn-payment
    // colour class stays: the scoped override in styles.css makes the
    // primary green win the cascade (a bare class swap would be a
    // visual no-op — .pqa-btn-payment comes later at the same
    // specificity and would keep the pale green).
    const weight = action.key === 'payment' ? 'primary-button' : 'secondary-button';
    return `<button type="button" class="${weight} pqa-btn pqa-btn-${action.key}" id="${action.buttonId}" data-quick-action="${action.key}">${escapeProfileQuickActionsHtml(label)}</button>`;
  }).join('');
  return `<div class="profile-quick-actions" id="pqaRow" role="group" aria-label="${escapeProfileQuickActionsHtml(heading)}" data-customer-id="${escapeProfileQuickActionsHtml(id)}">${buttons}</div>`;
}
