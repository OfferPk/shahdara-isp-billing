/*
 * QC-2 — Priority indicator on collection cards + oldest-first sort +
 * high-balance tiers. Surfacing only: the 0–100 buildSmartDuesRecovery
 * score already exists (owner-insights.js — High ≥75 / Medium 35–74 /
 * Low <35, with verbatim reasons; the Dues Recovery Overhaul raised
 * High from ≥65 and added the 75-point floor for arrears, 2+ unpaid
 * bills or an overdue Waada, so a card that was High at 65–74 without
 * one of those signals is Medium now), but it is shown only in the
 * owner view, never where collection happens. This module is the shared
 * read-only layer the Quick Collect picker cards and the Field Mode
 * cards both use to surface that score unchanged: tier + first reason
 * + high-balance tier labels. It invents no scoring, changes no
 * score, and re-ranks nothing the score does not already rank.
 *
 * High-balance tiers (audit MISSING #4) use figures already in the
 * code, not invented thresholds: 2+ months arrears is the
 * dueMonthCount >= 2 arrears definition (roster-quick-filters.js),
 * 90+ days overdue is the 90+ aging bucket (dashboard-dues-aging.js).
 * Both inputs come from the scorer row (openBillCount /
 * longestOverdueDays), so a card with no scorer row — no open priced
 * bill, e.g. baqaya-only — gets no tier at all: missing data is
 * never shown as a value.
 *
 * Oldest-first sort orders by the oldest unpaid bill month, then by
 * amount desc, then by customer number asc — the
 * dashboard-overdue-list.js tie-break. Entries with no unpaid month
 * (null earliestUnpaidMonth, e.g. baqaya-only) sort last. The sort
 * returns a new array and never mutates its input.
 *
 * Pure: no DOM, no clock, no storage, no mutation of its inputs.
 * The caller owns the scorer call and passes the result in.
 */

// Typed figures arrive from whichever keyboard the operator last
// used: Urdu digits, Arabic-Indic digits and full-width digits name
// the same figure as ASCII digits, the Urdu decimal separator is
// the same dot and the Urdu thousands separator the same comma.
// Invisible bidi/joiner marks ride along on pasted text and name
// nothing, so they are dropped before any reading.
function foldTypedDigits(text) {
  return text
    .normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/\u066b/g, '.')
    .replace(/\u066c/g, ',');
}

// A plain figure only: a finite number, or a plain decimal string
// (grouping commas allowed) naming one. Anything else — null,
// blank, boolean, an array wrapping a figure, an object whose
// valueOf names one, hex or exponent text — is "not a number",
// never a figure somebody recorded.
function plainFigure(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = foldTypedDigits(value).trim();
  if (!/^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(text) && !/^-?\.\d+$/.test(text)) return null;
  const amount = Number(text.replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

// Placeholder spellings name nothing recorded: a dash, N/A, null
// and friends are empty, never a label, an id, or a reason.
function isPlaceholderText(value) {
  if (typeof value !== 'string') return true;
  const text = foldTypedDigits(value).trim().toLowerCase().replace(/\s+/g, ' ');
  return ['', '-', '--', '---', '...', '?', '\u2013', '\u2014', 'n/a', 'na', 'n.a.', 'null', 'undefined', 'none', 'not set', 'not-set', 'unknown', 'tbd', 'unassigned'].includes(text);
}

function cleanLabel(value) {
  return typeof value === 'string'
    ? foldTypedDigits(value).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().replace(/\s+/g, ' ')
    : '';
}

// A damaged record may throw on a plain field read; a throwing read
// is a missing field, never a crash on the collection card.
function safeField(record, field) {
  try { return record?.[field]; } catch { return undefined; }
}

// One customer, one key: a numeric id and its leading-zero spelling
// name the same customer as the plain string id, so the map key is
// canonical whichever shape the scorer row carried. A zero or
// negative number names no customer.
function canonicalCustomerId(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? String(value) : '';
  }
  const id = cleanLabel(value);
  if (isPlaceholderText(id)) return '';
  return /^\d+$/.test(id) ? id.replace(/^0+(?=\d)/, '') : id;
}

export const QC2_SORT_AMOUNT = 'amount';
export const QC2_SORT_OLDEST = 'oldest';

/** Scorer group strings, as buildSmartDuesRecovery emits them. */
export const QC2_PRIORITY_GROUPS = Object.freeze({
  high: 'High Priority',
  medium: 'Medium Priority',
  low: 'Low Priority',
});

/** Tier -> i18n key for the badge label (renderers resolve via t()). */
export const QC2_PRIORITY_LABEL_KEYS = Object.freeze({
  high: 'qc2_priority_high',
  medium: 'qc2_priority_medium',
  low: 'qc2_priority_low',
});

/** Tier -> badge classes, reusing the existing .ds-chip variants. */
export const QC2_PRIORITY_BADGE_CLASSES = Object.freeze({
  high: 'ds-chip ds-chip--danger',
  medium: 'ds-chip ds-chip--warning',
  low: 'ds-chip',
});

/** High-balance tier key -> i18n key for the tier label. */
export const QC2_HIGH_BALANCE_TIER_LABEL_KEYS = Object.freeze({
  'multi-month': 'qc2_tier_multi_month',
  'long-overdue': 'qc2_tier_long_overdue',
});

/** Open-bill-month count at which a balance is multi-month arrears. */
export const QC2_MULTI_MONTH_MIN_MONTHS = 2;

/** Overdue days at which a balance is long overdue (90+ bucket). */
export const QC2_LONG_OVERDUE_MIN_DAYS = 90;

/**
 * QC Modal Fix — the High-dues filter threshold in rupees, shared
 * by the picker pool and the card: the "High ≥ 2k" filter lists a
 * customer when totalDues reaches this figure, and the card shows
 * its "High balance" tag for the same figure, so the badge and the
 * filter can never disagree about who counts as High. The scorer
 * tiers are untouched — a Medium-scored card at or above this
 * figure keeps its Medium badge and gains the tag, which is what
 * says why it sits in the High filter.
 */
export const QC2_HIGH_DUES_MIN_RUPEES = 2000;

/**
 * True when a customer's total dues reach the High-dues filter
 * threshold. A missing or unusable figure is never High — it is
 * not a number, never zero, never a threshold met.
 */
export function qc2HasHighBalance(totalDues) {
  const dues = plainFigure(totalDues);
  // Money moves in whole paisa and nine rupee digits is the largest
  // figure the app carries: a sub-paisa or absurd dues figure is a
  // damaged record, never a High balance to filter or tag by.
  if (dues === null || dues > 999999999) return false;
  if (Math.abs(dues * 100 - Math.round(dues * 100)) > 1e-6) return false;
  return dues >= QC2_HIGH_DUES_MIN_RUPEES;
}

/**
 * Maps a sort control value to a sort order. Only 'oldest' selects
 * the oldest-first order; anything else — including unknown values —
 * falls back to the default highest-dues-first order, so a stray
 * value can never silently re-order the list.
 */
export function qc2SortOrderFromValue(value) {
  const spelling = cleanLabel(value).toLowerCase().replace(/[\s_-]+/g, '');
  return spelling === 'oldest' || spelling === 'oldestfirst' ? QC2_SORT_OLDEST : QC2_SORT_AMOUNT;
}

/**
 * Flattens a buildSmartDuesRecovery result into a Map keyed by
 * customer id. A missing or malformed result reads as an empty map,
 * so a card with no scorer row simply finds nothing.
 */
export function qc2PriorityByCustomerId(recoveryResult) {
  const byId = new Map();
  const groups = safeField(recoveryResult, 'groups');
  if (!Array.isArray(groups)) return byId;
  for (const group of groups) {
    const customers = safeField(group, 'customers');
    if (!Array.isArray(customers)) continue;
    for (const row of customers) {
      if (!row || typeof row !== 'object') continue;
      const id = canonicalCustomerId(safeField(row, 'customerId'));
      // First row wins: a duplicated row in a later group must not
      // shadow the tier the scorer already gave this customer.
      if (id && !byId.has(id)) byId.set(id, row);
    }
  }
  return byId;
}

/**
 * Maps a scorer group string to its tier: 'high' | 'medium' |
 * 'low', or null for anything else (including a missing row).
 */
export function qc2PriorityTier(group) {
  const label = cleanLabel(group).toLowerCase();
  if (label === QC2_PRIORITY_GROUPS.high.toLowerCase()) return 'high';
  if (label === QC2_PRIORITY_GROUPS.medium.toLowerCase()) return 'medium';
  if (label === QC2_PRIORITY_GROUPS.low.toLowerCase()) return 'low';
  return null;
}

/**
 * The scorer's own first reason, verbatim — or null when the row
 * carries no reasons. Dynamic sentences with amounts stay in the
 * scorer's English, exactly as the owner view shows them.
 */
export function qc2TopReason(scoreRow) {
  const reasons = safeField(scoreRow, 'reasons');
  if (!Array.isArray(reasons)) return null;
  for (const reason of reasons) {
    if (!isPlaceholderText(reason)) return cleanLabel(reason);
  }
  return null;
}

/**
 * High-balance tier keys for one scorer row, in display order:
 * 'multi-month' when the customer owes 2+ open bill months,
 * 'long-overdue' when the oldest due is 90+ days overdue. Either,
 * both, or neither — and none at all when the row is missing.
 */
export function qc2HighBalanceTiers(scoreRow) {
  if (!scoreRow || typeof scoreRow !== 'object') return [];
  const tiers = [];
  const openMonths = plainFigure(safeField(scoreRow, 'openBillCount'));
  const overdueDays = plainFigure(safeField(scoreRow, 'longestOverdueDays'));
  // Bill months and overdue days are whole counts: a fractional or
  // absurd figure is a damaged record, never a tier to label by.
  if (openMonths !== null && Number.isInteger(openMonths)
    && openMonths >= QC2_MULTI_MONTH_MIN_MONTHS && openMonths <= 1200) {
    tiers.push('multi-month');
  }
  if (overdueDays !== null && Number.isInteger(overdueDays)
    && overdueDays >= QC2_LONG_OVERDUE_MIN_DAYS && overdueDays <= 36500) {
    tiers.push('long-overdue');
  }
  return tiers;
}

/**
 * The full priority presentation for one collection card, or null
 * when the scorer has no row for the customer — the caller renders
 * nothing in that case, never a guessed tier.
 */
export function qc2CardPriority(scoreRow) {
  const tier = qc2PriorityTier(safeField(scoreRow, 'group'));
  if (!tier) return null;
  return {
    tier,
    badgeClass: QC2_PRIORITY_BADGE_CLASSES[tier],
    labelKey: QC2_PRIORITY_LABEL_KEYS[tier],
    reason: qc2TopReason(scoreRow),
    tierKeys: qc2HighBalanceTiers(scoreRow),
  };
}

/**
 * Oldest-first order: oldest unpaid bill month first; entries with
 * no unpaid month (null earliestUnpaidMonth) sort last; ties break
 * by amount desc, then customer number asc. Returns a new array —
 * the input pool is shared with Bulk Collect, Field Mode and the
 * dashboard, and is never re-ordered in place.
 */
function cleanUnpaidMonth(value) {
  const text = cleanLabel(value);
  if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(text)) return null;
  // An absurd year is a damaged month, not the oldest bill in the
  // village: it sorts with the no-month entries, never first.
  const year = Number(text.slice(0, 4));
  return year >= 2000 && year <= 2100 ? text : null;
}

export function qc2SortByOldestFirst(entries) {
  const list = Array.isArray(entries) ? [...entries] : [];
  return list.sort((a, b) => {
    const aMonth = cleanUnpaidMonth(safeField(a, 'earliestUnpaidMonth'));
    const bMonth = cleanUnpaidMonth(safeField(b, 'earliestUnpaidMonth'));
    if (aMonth && bMonth && aMonth !== bMonth) return aMonth < bMonth ? -1 : 1;
    if (aMonth && !bMonth) return -1;
    if (!aMonth && bMonth) return 1;
    const aDues = plainFigure(safeField(a, 'totalDues')) ?? 0;
    const bDues = plainFigure(safeField(b, 'totalDues')) ?? 0;
    if (aDues !== bDues) return bDues - aDues;
    const aNum = plainFigure(safeField(a, 'customerNumber')) ?? 0;
    const bNum = plainFigure(safeField(b, 'customerNumber')) ?? 0;
    if (aNum !== bNum) return aNum - bNum;
    // Exact ties still order the same way every render: by the
    // canonical customer id, never by pool accident.
    const aId = canonicalCustomerId(safeField(a, 'customerId') ?? safeField(a, 'id'));
    const bId = canonicalCustomerId(safeField(b, 'customerId') ?? safeField(b, 'id'));
    if (/^\d+$/.test(aId) && /^\d+$/.test(bId) && aId.length !== bId.length) {
      return aId.length - bId.length;
    }
    return aId < bId ? -1 : aId > bId ? 1 : 0;
  });
}

/**
 * Applies the chosen sort order to a collection pool. 'oldest'
 * returns the oldest-first order; any other order returns the pool
 * itself, untouched — the default (highest dues first) is the
 * pool's own order and is never rebuilt.
 */
export function qc2SortCollectionEntries(entries, sortOrder) {
  return qc2SortOrderFromValue(sortOrder) === QC2_SORT_OLDEST
    ? qc2SortByOldestFirst(entries)
    : entries;
}
