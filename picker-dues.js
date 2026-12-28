/*
 * Plan 488 — dues beside each name on the Add payment customer
 * picker.
 *
 * The picker used to show names only on its two live lookup lists
 * (the name-prefix list of Plan 427 and the last-four-digits list
 * of Plan 441), so the operator had to open each customer to check
 * what they owe before choosing — and could pick the wrong
 * namesake. This module is the missing piece: one dues-and-status
 * line per lookup row, read from that customer's own records and
 * nothing else.
 *
 * The line carries two things, in plain words:
 *
 * - dues in PKR — the same figure the status filter of Plan 452
 *   computes and the search enrichment of Plan 463 shows: the
 *   allocation engine's positive bill balances summed over the
 *   customer's bills, in integer cents. A manual baqaya is a
 *   separate record the search sheet does not display, so it is
 *   never part of this figure; the picker row and the sheet agree
 *   exactly. A customer with no dues shows PKR 0, never a blank.
 *   Plan 524: the line names the figure "bill dues" — the same
 *   label the form header uses for the bill-only figure — because
 *   the picker's main list below it shows the shared total (bills
 *   plus unpaid manual baqaya), and the two figures must read as
 *   different kinds of figure rather than contradictory ones.
 * - the account status in plain words — the dues state first
 *   (Overdue, Due, or Paid up, from the app's own rules), then
 *   Suspended when the customer holds an open suspension record,
 *   then New when the customer was added in the current month.
 *
 * Scope, pinned: the two live lookup lists only. The picker's main
 * list and the recent-customers row already show dues (the picker's
 * own shared total, bills plus unpaid manual baqaya, with DUE and
 * SETTLED tags), so they are untouched — changing their figure
 * would rewrite the behaviour those plans pinned. The caller
 * passes the context the sheet already computes (the allocation
 * engine, the open suspension ids, the current month, and the
 * reference date); this module never reads storage, the clock, the
 * network, or the page, never changes any bill, payment, or
 * customer record, adds no new field, and keeps no store.
 */

import { searchResultEnrichment } from './search-result-enrichment.js';

/** Escapes HTML characters for safe template string interpolation. */
function escapePickerDuesHtml(value) {
  return String(value ?? '').replace(/[&<>\"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

// PKR in the plan modules' own shape: min-0 decimals, never more
// than two (PKR 3,000 · PKR 1,500.5). A null/undefined/empty/boolean
// figure is "not a number", never zero — a missing dues figure must
// never be printed as PKR 0 by this helper; the enrichment below
// always carries a real figure, so a row never has to guess.

// Damaged-record guards (Dues picker JS batch, 20 fixes): labels and
// ids arriving from imported/restored records may carry duplicate,
// placeholder, control-character, zero-width, bidi, Urdu-digit, or
// numeric forms. They are folded to one plain form here so a picker
// row never prints a forged second line, a repeated status, or a
// guessed figure, and a match still finds its own customer.
function foldPickerDigits(text) {
  return text.replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}

function cleanPickerText(value) {
  return foldPickerDigits(String(value))
    .replace(/[\u200b\ufeff\u202a-\u202e\u2066-\u2069\u0640]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PICKER_PLACEHOLDER_LABELS = new Set([
  'n/a', 'na', 'unknown', 'none', 'null', 'undefined', '-', '\u2014', '\u2013',
]);

function normalizePickerLabels(labels) {
  if (!Array.isArray(labels)) return [];
  const seen = new Set();
  const out = [];
  for (const label of labels) {
    if (typeof label !== 'string') continue;
    const cleaned = cleanPickerText(label).replace(/[.!?,;:]+$/, '').trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (PICKER_PLACEHOLDER_LABELS.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

function normalizePickerId(value) {
  let raw = null;
  if (typeof value === 'number' && Number.isFinite(value)) raw = String(value);
  else if (typeof value === 'string') raw = value;
  if (raw === null) return null;
  const display = cleanPickerText(raw).replace(/\s+/g, '');
  if (!display) return null;
  if (PICKER_PLACEHOLDER_LABELS.has(display.toLowerCase())) return null;
  const key = /^\d+$/.test(display)
    ? (display.replace(/^0+/, '') || '0')
    : display.toLowerCase();
  return { display, key };
}

function pickerFlagOn(value) {
  if (value === true) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', '1'].includes(
    cleanPickerText(value).toLowerCase().replace(/[.!?,;:]+$/, ''));
}

function pickerCustomerInactive(customer) {
  if (pickerFlagOn(customer.archived) || pickerFlagOn(customer.deleted)) return true;
  if (pickerFlagOn(customer.isArchived) || pickerFlagOn(customer.isDeleted)) return true;
  if (typeof customer.deletedAt === 'string') {
    const deletedAt = cleanPickerText(customer.deletedAt).toLowerCase();
    if (deletedAt && !PICKER_PLACEHOLDER_LABELS.has(deletedAt)
      && !['false', 'no', '0'].includes(deletedAt)) return true;
  }
  const status = typeof customer.status === 'string'
    ? cleanPickerText(customer.status).toLowerCase().replace(/[.!?,;:]+$/, '') : '';
  return status === 'deleted' || status === 'archived'
    || status === 'cancelled' || status === 'canceled';
}

function pickerCustomerIndex(customers) {
  const byId = new Map();
  for (const customer of (Array.isArray(customers) ? customers : [])) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    if (pickerCustomerInactive(customer)) continue;
    const id = normalizePickerId(customer.id);
    if (!id || byId.has(id.key)) continue;
    byId.set(id.key, customer);
  }
  return byId;
}

function pickerMatchEntries(customers, matches) {
  const byId = pickerCustomerIndex(customers);
  const seen = new Set();
  const entries = [];
  for (const match of (Array.isArray(matches) ? matches : [])) {
    const rawId = (match && typeof match === 'object' && !Array.isArray(match))
      ? match.id : match;
    const id = normalizePickerId(rawId);
    if (!id || seen.has(id.key)) continue;
    const customer = byId.get(id.key);
    if (!customer) continue;
    seen.add(id.key);
    entries.push({ displayId: id.display, customer });
  }
  return entries;
}

export function finitePickerDuesCents(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (Math.abs(value) > Number.MAX_SAFE_INTEGER) return null;
  const rounded = Math.round(value);
  // Negative cents are a credit, never bill dues; a sub-cent negative
  // rounds to a plain zero, never a printed minus zero.
  if (rounded < 0) return null;
  return rounded === 0 ? 0 : rounded;
}

export function formatPickerDuesAmount(cents) {
  const finite = finitePickerDuesCents(cents);
  if (finite === null) return null;
  const rupees = finite / 100;
  return `PKR ${rupees.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/**
 * The dues and status for one picker row: the dues in cents and the
 * account status labels in display order, straight from the search
 * enrichment — the same figure and the same labels the fast sheet
 * shows for this customer, so the two surfaces never disagree.
 */
export function pickerDuesEnrichment(customer, context = {}) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) {
    return { duesCents: 0, statusLabels: [] };
  }
  const safeContext = (context && typeof context === 'object' && !Array.isArray(context))
    ? context : {};
  const enrichment = searchResultEnrichment(customer, safeContext);
  const duesCents = finitePickerDuesCents(enrichment?.duesCents) ?? 0;
  let statusLabels = normalizePickerLabels(enrichment?.statusLabels);
  // Batch15 QC: when the caller hands a charges map, pending
  // ticket/boost charges ride beside the bill dues — a
  // charges-only customer reads the charges figure and Due,
  // never PKR 0 / Paid up. No map keeps the old line untouched.
  // Damaged map entries read as zero; a FREE connection never owes.
  const chargesMap = safeContext.chargesByCustomerId;
  if (!chargesMap || typeof chargesMap.get !== 'function') {
    return { duesCents, statusLabels };
  }
  let chargesCents = 0;
  if (customer.isFreeConnection !== true) {
    const entry = chargesMap.get(customer.id);
    if (entry && typeof entry === 'object') {
      const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };
      chargesCents = num(entry.ticketCents) + num(entry.boostCents);
    }
  }
  if (chargesCents > 0) {
    statusLabels = statusLabels.filter((label) => label !== 'Paid up');
    if (!statusLabels.includes('Due') && !statusLabels.includes('Overdue')) {
      statusLabels = ['Due', ...statusLabels];
    }
  }
  return { duesCents, statusLabels, chargesCents };
}

/**
 * The one-line dues display for a picker row, in plain words: the
 * dues in PKR, then the status labels. A customer with no dues
 * shows PKR 0, never a blank; a row with no status labels at all
 * shows the amount on its own, never a half-empty line. Plan 524:
 * the amount is named "bill dues" — the figure is bill dues only
 * (a manual baqaya is never part of it), and the picker's main
 * list shows the shared total, so the lookup line must say which
 * kind of figure it carries.
 */
export function pickerDuesText(enrichment, labels = {}) {
  const amount = formatPickerDuesAmount(enrichment?.duesCents);
  const shown = amount === null ? 'PKR 0' : amount;
  const shownBillDues = (labels.billDues || '{amount} bill dues').replace('{amount}', shown);
  // Batch15 QC: the charges part is named separately, like the
  // bill-dues label — charges-only shows the charges figure alone
  // (never "PKR 0 bill dues"), bill+charges shows both parts.
  const chargesCents = finitePickerDuesCents(enrichment?.chargesCents) ?? 0;
  const chargesText = chargesCents > 0
    ? (labels.chargesDues || '{amount} ticket/boost charges').replace('{amount}', formatPickerDuesAmount(chargesCents))
    : '';
  const figures = chargesText
    ? ((enrichment?.duesCents > 0) ? `${shownBillDues} · ${chargesText}` : chargesText)
    : shownBillDues;
  const statusLabels = normalizePickerLabels(enrichment?.statusLabels);
  if (statusLabels.length === 0) return figures;
  return `${figures} · ${statusLabels.map((l) => (labels.status && labels.status[l]) || l).join(' · ')}`;
}

/**
 * The dues-and-status line for one picker row, as HTML: the amount
 * and the status in plain words, reusing the row's own meta styling,
 * so no new class is introduced. A row with no usable enrichment
 * renders nothing rather than a guessed figure.
 */
export function pickerDuesLineHtml(enrichment, labels = {}) {
  if (!enrichment || typeof enrichment !== 'object' || Array.isArray(enrichment)) return '';
  const text = pickerDuesText(enrichment, labels);
  return `<span class="qc-cust-meta">${escapePickerDuesHtml(text)}</span>`;
}

/**
 * The dues-and-status text for each listed customer, keyed by
 * customer id: one entry per match that has a usable record, so the
 * lookup renderer can show the line beside the name and mohalla
 * without opening the profile. A match with no record on file gets
 * no entry — its row renders as before, never with a guessed
 * figure. The input lists are never mutated.
 */
export function pickerDuesTextForMatches(customers, matches, context = {}, labels = {}) {
  const lines = new Map();
  for (const { displayId, customer } of pickerMatchEntries(customers, matches)) {
    lines.set(displayId, pickerDuesText(pickerDuesEnrichment(customer, context), labels));
  }
  return lines;
}

/**
 * QC search + colours (user instruction 2026-12-08): the account
 * status labels for each listed customer, keyed by customer id —
 * the parallel of pickerDuesTextForMatches, built from the same
 * enrichment, so the lookup renderer can colour a row by state
 * (overdue dues amber, paid-up name green) without re-reading the
 * text it already prints. The labels are copied per row, so the
 * caller can never mutate the enrichment through the map. A match
 * with no record on file gets no entry — its row renders as
 * before, never with a guessed status. The input lists are never
 * mutated.
 */
export function pickerRowStatusForMatches(customers, matches, context = {}) {
  const labelsById = new Map();
  for (const { displayId, customer } of pickerMatchEntries(customers, matches)) {
    labelsById.set(displayId, [...pickerDuesEnrichment(customer, context).statusLabels]);
  }
  return labelsById;
}
