// Owner feature (2026-10-29, voice note): Manual Loan / Baqaya — the
// presentation + shared-figures layer. The DATA lives in core.js
// (entries on the customer record, settlements stamped on payments,
// remaining amounts derived there); this module is the ONE place that
// joins the engine's bill dues with the manual baqaya into the total a
// surface shows next to the customer's name, plus the profile section
// markup. Every surface (profile, Customers card, Quick Collect, Field
// Mode) reads its outstanding figure through totalOutstandingFigures
// so the baqaya is added exactly once, in exactly the same way,
// everywhere — never as per-surface ad-hoc additions.
import { calculatePaymentAllocations, formatPKR, manualBaqayaEntriesWithRemaining, manualBaqayaOutstandingCents } from './core.js';
import { t } from './nav-language.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
// Dues baqaya/waada JS batch: Urdu/Arabic-Indic digits fold, an invalid
// calendar day (2026-02-30) shows as written instead of rolling into
// March, and a plain-decimal cents figure is the only balance trusted
// (a boolean is never 1 cent, Infinity never a total).
const foldDigits = (value) => String(value).replace(/[\u06f0-\u06f9\u0660-\u0669]/g,
  (ch) => String(ch.charCodeAt(0) - (ch.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)));
const plainCents = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = foldDigits(value).trim();
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
};
const isLiveCustomer = (customer) => !!customer && typeof customer === 'object' && !Array.isArray(customer)
  && customer.deleted !== true;
const formatEntryDate = (date) => {
  const text = typeof date === 'string' ? foldDigits(date).trim() : '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return String(date ?? '');
  const parsed = new Date(Date.UTC(2000, Number(match[2]) - 1, Number(match[3])));
  parsed.setUTCFullYear(Number(match[1]));
  const roundTrip = `${String(parsed.getUTCFullYear()).padStart(4, '0')}-${String(parsed.getUTCMonth() + 1).padStart(2, '0')}-${String(parsed.getUTCDate()).padStart(2, '0')}`;
  return roundTrip === text
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(parsed)
    : String(date ?? '');
};

/**
 * THE shared outstanding helper: the engine's bill dues for a customer
 * plus their unpaid manual baqaya. `allocations` may be passed to share
 * one engine pass across a rendered list; without it, a single-customer
 * engine pass runs (the engine is per-customer independent, so the
 * figures are identical either way). Amounts in cents + rupees.
 */
export function totalOutstandingFigures(customer, allocations = null) {
  // A malformed allocations object falls back to one engine pass
  // instead of crashing every surface that shows the total.
  const allocs = allocations && typeof allocations.forMonth === 'function'
    ? allocations
    : calculatePaymentAllocations({ customers: [customer] });
  let billDuesCents = 0;
  // One figure per bill month: a duplicated month row (hand-edited
  // backup) and null rows never double or crash the shared total.
  const seenMonths = new Set();
  for (const bill of Array.isArray(customer?.bills) ? customer.bills : []) {
    const month = typeof bill?.month === 'string' ? foldDigits(bill.month).trim() : '';
    if (!month || seenMonths.has(month)) continue;
    seenMonths.add(month);
    const summary = allocs.forMonth(customer.id, month);
    const balance = plainCents(summary?.balanceDueCents);
    if (balance !== null && balance > 0) billDuesCents += balance;
  }
  const manualRaw = plainCents(manualBaqayaOutstandingCents(customer));
  const manualBaqayaCents = manualRaw !== null && manualRaw > 0 ? manualRaw : 0;
  const totalCents = billDuesCents + manualBaqayaCents;
  return {
    billDuesCents,
    manualBaqayaCents,
    totalCents,
    billDues: billDuesCents / 100,
    manualBaqaya: manualBaqayaCents / 100,
    total: totalCents / 100
  };
}

/** Customers-card badge shown next to the name ('' when no baqaya is unpaid). */
export function manualBaqayaCardBadgeMarkup(customer) {
  // Free connections never owe and a deleted record shows no badge —
  // the same rule the additional-pending controls already apply.
  if (!isLiveCustomer(customer) || customer.isFreeConnection === true) return '';
  const outstandingCents = manualBaqayaOutstandingCents(customer);
  if (outstandingCents <= 0) return '';
  return `<span class="manual-baqaya-badge">${escapeHtml(t('baqaya_card_badge', null, { amount: formatPKR(outstandingCents / 100) }))}</span>`;
}

/**
 * OWNER-ADDPEND (2026-11-01): the quick-edit controls rendered next to
 * the Pending badge (Customers card controls row + profile summary).
 * The additional amount IS the outstanding manual baqaya — this markup
 * only DISPLAYS the shared derived figures (totalOutstandingFigures)
 * and offers the editor; it never stores a second number.
 *  - No baqaya outstanding: only the subtle "＋ Additional" affordance.
 *  - Baqaya outstanding: the TOTAL pending (bill + additional) with a
 *    breakdown line and an ✎ edit button on the additional chip.
 * FREE connections and archived customers get '' (the core refuses
 * them; there is nothing to offer).
 */
export function additionalPendingControlsMarkup(customer, allocations = null) {
  if (!isLiveCustomer(customer) || customer.archived || customer.isFreeConnection === true) return '';
  const figures = totalOutstandingFigures(customer, allocations);
  const button = `<button type="button" class="additional-pending-btn" data-additional-pending="${escapeHtml(customer.id)}" aria-label="${escapeHtml(t('addpend_edit'))}">`;
  if (figures.manualBaqayaCents <= 0) {
    return `<span class="additional-pending-controls">${button}${escapeHtml(t('addpend_add'))}</button></span>`;
  }
  return `<span class="additional-pending-controls"><span class="additional-pending-total">${escapeHtml(t('addpend_total_label', null, { amount: formatPKR(figures.totalCents / 100) }))}</span><span class="additional-pending-breakdown">${escapeHtml(t('addpend_breakdown', null, { bill: formatPKR(figures.billDuesCents / 100), additional: formatPKR(figures.manualBaqayaCents / 100) }))}</span>${button}✎</button></span>`;
}

/** Profile summary stat article ('' when no baqaya is unpaid). */
export function manualBaqayaStatMarkup(customer) {
  if (!isLiveCustomer(customer) || customer.isFreeConnection === true) return '';
  const outstandingCents = manualBaqayaOutstandingCents(customer);
  if (outstandingCents <= 0) return '';
  return `<article class="profile-summary-stat manual-baqaya-stat"><span>${escapeHtml(t('baqaya_stat_label'))}</span><strong>${escapeHtml(formatPKR(outstandingCents / 100))}</strong><small>${escapeHtml(t('baqaya_stat_sub'))}</small></article>`;
}

function entryStatus(entry) {
  if (entry.remainingCents <= 0) {
    // OWNER-ADDPEND: an entry closed purely by an owner adjustment was
    // not paid — say so instead of claiming a payment settled it.
    if (entry.settledCents <= 0 && (entry.adjustedCents ?? 0) > 0) return { key: 'adjusted', label: t('baqaya_status_adjusted') };
    return { key: 'paid', label: t('baqaya_status_paid') };
  }
  if (entry.settledCents > 0) return { key: 'partial', label: t('baqaya_status_partial') };
  // Sharafat 17: an entry partially *adjusted* (not paid) used to read as
  // 'pending', hiding that an adjustment was made. It gets its own status,
  // the partial twin of the closed 'adjusted' status above. Settled wins
  // when an entry is both paid and adjusted (the branch above runs first).
  if ((entry.adjustedCents ?? 0) > 0) return { key: 'adjusted_partial', label: t('baqaya_status_adjusted_partial') };
  return { key: 'pending', label: t('baqaya_status_pending') };
}

/**
 * The profile's Manual Baqaya section: every entry with the amount it
 * still carries, oldest first. Sharafat 17 — the actions rule is now
 * three-way (the old "edit/remove only while fully unsettled" rule
 * locked partially-settled entries completely, so a typo'd note or date
 * could only be fixed by voiding the payment):
 *  - fully unsettled (settledCents === 0): Edit + Remove, as before;
 *  - partially settled (settled > 0, still remaining): Edit ONLY, no
 *    Remove, plus a note that the amount is locked (core refuses an
 *    amount change on these — see updateManualBaqayaEntry);
 *  - fully settled/closed (remaining <= 0): the locked note, as before.
 * Only when the profile is editable (not archived); a settled entry
 * shows why it is locked instead. The Add button renders under the
 * same editability rule and never for a FREE connection (free
 * connections never owe).
 */
export function manualBaqayaSectionMarkup(customer, { archived = false } = {}) {
  const entries = manualBaqayaEntriesWithRemaining(customer);
  const outstandingCents = entries.reduce((sum, entry) => {
    const remaining = plainCents(entry?.remainingCents);
    return sum + (remaining !== null && remaining > 0 ? remaining : 0);
  }, 0);
  // No customer (or a deleted one) gets no Add/Edit affordance — the
  // section stays readable, never editable against a ghost record.
  const canEdit = isLiveCustomer(customer) && !archived && customer.archived !== true
    && customer.isFreeConnection !== true;
  const rows = entries.map((entry) => {
    const status = entryStatus(entry);
    const settledLine = entry.settledCents > 0
      ? `<small class="manual-baqaya-settled">${escapeHtml(t('baqaya_entry_settled_part', null, { amount: formatPKR(entry.settledCents / 100) }))}</small>`
      : '';
    const adjustedLine = (entry.adjustedCents ?? 0) > 0
      ? `<small class="manual-baqaya-settled">${escapeHtml(t('baqaya_entry_adjusted_part', null, { amount: formatPKR(entry.adjustedCents / 100) }))}</small>`
      : '';
    const isPartiallySettled = entry.settledCents > 0 && entry.remainingCents > 0;
    const actions = isPartiallySettled
      ? (canEdit
        ? `<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${escapeHtml(entry.id)}">${escapeHtml(t('baqaya_edit'))}</button></span><span class="manual-baqaya-locked">${escapeHtml(t('baqaya_amount_locked_note'))}</span>`
        : `<span class="manual-baqaya-locked">${escapeHtml(t('baqaya_locked_note'))}</span>`)
      : entry.settledCents > 0
        ? `<span class="manual-baqaya-locked">${escapeHtml(t('baqaya_locked_note'))}</span>`
        : (canEdit ? `<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${escapeHtml(entry.id)}">${escapeHtml(t('baqaya_edit'))}</button><button type="button" class="text-button danger" data-remove-baqaya="${escapeHtml(entry.id)}">${escapeHtml(t('baqaya_remove'))}</button></span>` : '');
    return `<li class="manual-baqaya-row">
      <span class="manual-baqaya-main"><strong>${escapeHtml(formatPKR(entry.amount))}</strong><small>${escapeHtml(t('baqaya_entry_for', null, { date: formatEntryDate(entry.date) }))}</small>${entry.note ? `<small class="manual-baqaya-note" dir="auto">${escapeHtml(entry.note)}</small>` : ''}</span>
      <span class="manual-baqaya-side"><span class="manual-baqaya-status manual-baqaya-status-${status.key}">${escapeHtml(status.label)}</span><strong>${escapeHtml(t('baqaya_entry_remaining', null, { amount: formatPKR(entry.remainingCents / 100) }))}</strong>${settledLine}${adjustedLine}${actions}</span>
    </li>`;
  }).join('');
  return `<div class="manual-baqaya-heading"><h3>${escapeHtml(t('baqaya_title'))}</h3>${canEdit ? `<button type="button" class="secondary-button" data-add-baqaya>${escapeHtml(t('baqaya_add'))}</button>` : ''}</div>
  ${outstandingCents > 0 ? `<p class="manual-baqaya-total">${escapeHtml(t('baqaya_total_label', null, { amount: formatPKR(outstandingCents / 100) }))}</p>` : ''}
  ${rows ? `<ul class="manual-baqaya-list">${rows}</ul>` : `<p class="manual-baqaya-empty">${escapeHtml(t('baqaya_empty'))}</p>`}
  <p class="manual-baqaya-hint">${escapeHtml(t('baqaya_collect_hint'))}</p>`;
}
