// Plan 87 (Plan 1-100) — Near-duplicate payment warning at entry time.
//
// The same payment can be recorded twice by mistake — once in the
// field and once from a wallet message — and the duplicate is only
// noticed when a customer or the month-end sweep finds it. This
// module adds only the warning layer shown when a payment is
// entered: same customer, same amount, and same channel within an
// operator-set window (same day by default), or the same wallet
// reference (TID) already recorded, surfaces the earlier payment
// for comparison. The operator may still save the new payment with
// a recorded reason.
//
// The fences, stated plainly:
//   - The warning never blocks, merges, or deletes a payment. It
//     returns matches for comparison; saving after a warning only
//     records the operator's reason in this plan's own
//     acknowledgement log, never on the payment itself.
//   - It never changes the wallet matching rules (Plan V) or the
//     voided-TID guard (Plan K / CP-01). Plan V's matching and
//     Plan K's voided handling are neither read nor rewritten
//     here: this module takes caller-supplied payment rows and
//     applies its own two warning rules only. Voided rows are
//     skipped outright, so a TID that matches only a voided
//     payment never warns — the same outcome as the voided-TID
//     guard, reached independently.
//   - A legitimate second payment does not warn: a different
//     amount never matches, and a payment for a different bill
//     (both rows carrying a bill month, and the months differ)
//     never matches on the amount rule. The same-TID rule is the
//     exception: a TID identifies one transfer, so it warns
//     whichever bill the earlier payment sits on.
//   - Amounts are integer cents. A row carrying amountCents is
//     used as-is; a row carrying only a rupee amount converts
//     once (rounded to the nearest cent), so a stored record
//     re-read through the normaliser never inflates.
//   - Dates are strict YYYY-MM-DD calendar dates (2026-02-30
//     is not a date). The window is in whole days, inclusive at
//     both ends; window 0 means the same calendar date. An
//     unset, negative, or non-numeric window falls back to 0.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, or the network. It holds no bill,
//     payment, or balance field of its own — only the warning
//     matches and the operator's acknowledgement log shape.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
// A payment past nine-digit rupees is a damaged figure, never a
// duplicate to compare: absurd amounts are refused, not warned on.
const MAX_AMOUNT_CENTS = 99999999900;

export const DUPLICATE_WARNING_DEFAULT_WINDOW_DAYS = 0;

// Re-audit guards: one fold for every spelling a phone keyboard or an
// import can produce — fullwidth, Urdu/Arabic-Indic digits, tatweel,
// bidi isolates, soft hyphens and zero-width marks read as the plain
// spelling, so a disguised value can neither hide a duplicate nor
// invent one.
function foldText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value)
    .normalize('NFKC')
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',')
    .replace(/[\u0640\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}

function text(value) {
  return foldText(value).trim().replace(/\s+/g, ' ');
}

function safeGet(obj, key) {
  try {
    return obj === null || obj === undefined ? undefined : obj[key];
  } catch {
    return undefined;
  }
}

function safeList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    try {
      out.push(list[i]);
    } catch {
      // One damaged element skips that element only.
    }
  }
  return out;
}

const PLACEHOLDERS = new Set([
  '', 'unknown', 'n/a', 'na', 'none', 'null', 'undefined', '-', '--',
  '?', 'tbd', 'select', 'choose',
]);

function isPlaceholder(value) {
  return PLACEHOLDERS.has(text(value).toLowerCase());
}

// Canonical identity key: case, spacing, separators and leading zeros
// in a numeric run never make a second customer or payment.
function idKey(value) {
  return text(value)
    .toLowerCase()
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''))
    .replace(/[^a-z0-9]/g, '');
}

function escapeHtml(value) {
  return text(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function csvCell(value) {
  let s = text(value);
  // A cell a spreadsheet would run as a formula is quoted as text.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function strictDate(value) {
  const s = text(value);
  const m = DATE_RE.exec(s);
  if (!m) return '';
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1900 || y > 2099 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  const dt = new Date(Date.UTC(y, mo - 1, d));
  const ok = dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  return ok ? s : '';
}

function isValidDate(value) {
  return strictDate(value) !== '';
}

function strictMonth(value) {
  const s = text(value);
  const m = MONTH_RE.exec(s);
  if (!m) return '';
  const y = Number(m[1]);
  return y >= 1900 && y <= 2099 ? s : '';
}

function daysBetween(a, b) {
  const pa = DATE_RE.exec(a);
  const pb = DATE_RE.exec(b);
  const da = Date.UTC(Number(pa[1]), Number(pa[2]) - 1, Number(pa[3]));
  const db = Date.UTC(Number(pb[1]), Number(pb[2]) - 1, Number(pb[3]));
  return Math.round(Math.abs(db - da) / 86400000);
}

// Reference comparison mirrors the wallet reference rule (strip all
// non-alphanumerics, lowercase) without importing it, because this
// module stays import-free. The fold above runs first, so a
// fullwidth or Urdu-digit reference is the same reference.
function normalizeReference(value) {
  if (isPlaceholder(value)) return '';
  const key = text(value).replace(/[^a-z0-9]/gi, '').toLowerCase();
  // An all-zero reference is a placeholder, never one transfer.
  return /^0+$/.test(key) ? '' : key;
}

function normalizeChannel(value) {
  if (isPlaceholder(value)) return '';
  return text(value).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function flagIsSet(value) {
  if (value === true || value === 1) return true;
  return ['true', 'yes', 'y', 'voided', 'deleted', 'cancelled', 'canceled']
    .includes(text(value).toLowerCase());
}

function rowIsGone(row) {
  if (flagIsSet(safeGet(row, 'voided'))) return true;
  if (flagIsSet(safeGet(row, 'deleted'))) return true;
  if (flagIsSet(safeGet(row, 'cancelled'))) return true;
  const status = text(safeGet(row, 'status')).toLowerCase();
  return ['voided', 'deleted', 'cancelled', 'canceled'].includes(status);
}

// Grouped figures must really be grouped (western or lakh), so a
// damaged "1,2,3" is refused instead of read as a guessed amount.
function groupedNumber(s) {
  const m = /^(\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const whole = m[1].replace(/,/g, '');
  if (whole.length > 9) return null;
  return Number(`${whole}.${m[2] || '0'}`);
}

function amountToCents(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    const cents = Math.round(value * 100);
    // Sub-paisa figures are not a payment amount.
    if (cents <= 0 || Math.abs(value * 100 - cents) > 1e-6) return null;
    return cents <= MAX_AMOUNT_CENTS ? cents : null;
  }
  if (typeof value === 'string') {
    const rupees = groupedNumber(text(value));
    return rupees === null ? null : amountToCents(rupees);
  }
  return null;
}

function centsValue(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 && value <= MAX_AMOUNT_CENTS ? value : null;
  }
  if (typeof value === 'string') {
    const s = text(value);
    if (!/^\d+$/.test(s) && !/^(\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})$/.test(s)) return null;
    const cents = Number(s.replace(/,/g, ''));
    return cents > 0 && cents <= MAX_AMOUNT_CENTS ? cents : null;
  }
  return null;
}

function toCents(row) {
  const centsRaw = safeGet(row, 'amountCents');
  if (centsRaw !== null && centsRaw !== undefined && centsRaw !== '') {
    return centsValue(centsRaw);
  }
  return amountToCents(safeGet(row, 'amount'));
}

// One normalised view of a recorded payment row, or null when the
// row cannot be compared: voided rows, rows with no customer, no
// usable date, or no usable amount never warn.
export function normalizePaymentRow(row) {
  if (!row || typeof row !== 'object') return null;
  if (rowIsGone(row)) return null;
  const customerId = text(safeGet(row, 'customerId'));
  if (!customerId || isPlaceholder(customerId) || /^0+$/.test(idKey(customerId))) return null;
  const date = strictDate(safeGet(row, 'date'));
  if (!date) return null;
  const amountCents = toCents(row);
  if (amountCents === null) return null;
  const channelRaw = safeGet(row, 'channel') || safeGet(row, 'method');
  const referenceRaw = safeGet(row, 'reference') || safeGet(row, 'transactionId') || safeGet(row, 'tid');
  const referenceKey = normalizeReference(referenceRaw);
  const nameRaw = safeGet(row, 'customerName');
  return {
    paymentId: text(safeGet(row, 'paymentId') || safeGet(row, 'id')),
    customerId,
    customerName: isPlaceholder(nameRaw) ? '' : text(nameRaw),
    billMonth: strictMonth(safeGet(row, 'billMonth') || safeGet(row, 'month')),
    date,
    amountCents,
    channel: normalizeChannel(channelRaw) ? text(channelRaw) : '',
    channelKey: normalizeChannel(channelRaw),
    reference: referenceKey ? text(referenceRaw) : '',
    referenceKey,
  };
}

export function normalizeDuplicateWarningSettings(settings) {
  const raw = settings && typeof settings === 'object' ? safeGet(settings, 'windowDays') : undefined;
  let days = null;
  if (typeof raw === 'number' && Number.isFinite(raw)) days = raw;
  if (typeof raw === 'string' && /^\d+(?:\.\d+)?$/.test(text(raw))) days = Number(text(raw));
  // A window past a year is a damaged value, never "warn on
  // everything": it falls back to the same-day default.
  const ok = days !== null && days >= 0 && days <= 366;
  return {
    windowDays: ok ? Math.floor(days) : DUPLICATE_WARNING_DEFAULT_WINDOW_DAYS,
  };
}

function naturalIdCompare(a, b) {
  const pa = idKey(a).match(/\d+|\D+/g) || [];
  const pb = idKey(b).match(/\d+|\D+/g) || [];
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    if (pa[i] === undefined) return -1;
    if (pb[i] === undefined) return 1;
    if (/^\d+$/.test(pa[i]) && /^\d+$/.test(pb[i])) {
      if (pa[i].length !== pb[i].length) return pa[i].length - pb[i].length;
      if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
    } else if (pa[i] !== pb[i]) {
      return pa[i] < pb[i] ? -1 : 1;
    }
  }
  return 0;
}

// The two warning rules. Returns matches only — never a decision
// about the candidate itself.
export function findNearDuplicates(input) {
  const payments = safeGet(input, 'payments');
  const candidate = safeGet(input, 'candidate');
  const settings = safeGet(input, 'settings');
  const windowDays = normalizeDuplicateWarningSettings(settings).windowDays;
  const cand = normalizePaymentRow(candidate);
  if (!cand) return { candidateValid: false, matches: [] };
  const seen = new Set();
  const matches = [];
  for (const row of safeList(payments)) {
    const existing = normalizePaymentRow(row);
    if (!existing) continue;
    if (idKey(existing.customerId) !== idKey(cand.customerId)) continue;
    if (cand.paymentId && existing.paymentId && idKey(existing.paymentId) === idKey(cand.paymentId)) continue;
    let reason = null;
    if (cand.referenceKey && existing.referenceKey && existing.referenceKey === cand.referenceKey) {
      reason = 'same-reference';
    } else if (
      existing.amountCents === cand.amountCents &&
      cand.channelKey && existing.channelKey && existing.channelKey === cand.channelKey &&
      daysBetween(existing.date, cand.date) <= windowDays &&
      !(existing.billMonth && cand.billMonth && existing.billMonth !== cand.billMonth)
    ) {
      reason = 'same-amount-channel-date';
    }
    if (!reason) continue;
    const key = existing.paymentId
      ? `id:${idKey(existing.paymentId)}`
      : `${existing.date}|${existing.amountCents}|${existing.referenceKey}`;
    if (seen.has(key)) continue;
    seen.add(key);
    matches.push({ ...existing, reason });
  }
  matches.sort((a, b) => {
    if (a.reason !== b.reason) return a.reason === 'same-reference' ? -1 : 1;
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return naturalIdCompare(a.paymentId, b.paymentId);
  });
  return { candidateValid: true, matches };
}

// Entry-time check: warnings plus whether the save may proceed.
// A warning never blocks by itself; with warnings present, the
// save needs a recorded reason, which the panel stores in the
// acknowledgement log below.
export function checkNewPayment(input) {
  const payments = safeGet(input, 'payments');
  const candidate = safeGet(input, 'candidate');
  const settings = safeGet(input, 'settings');
  const overrideReason = safeGet(input, 'overrideReason');
  const found = findNearDuplicates({ payments, candidate, settings });
  if (!found.candidateValid) {
    return {
      candidateValid: false,
      warnings: [],
      requiresReason: false,
      canSave: false,
      message: 'Candidate payment is incomplete: it needs a customer, a valid date, and a usable amount before it can be checked.',
    };
  }
  const reason = isPlaceholder(overrideReason) ? '' : text(overrideReason);
  const requiresReason = found.matches.length > 0;
  const canSave = !requiresReason || reason !== '';
  return {
    candidateValid: true,
    warnings: found.matches,
    requiresReason,
    canSave,
    message: !requiresReason
      ? 'No earlier payment looks like this one.'
      : canSave
        ? `${found.matches.length} earlier payment${found.matches.length === 1 ? '' : 's'} look${found.matches.length === 1 ? 's' : ''} like this one, and a reason is recorded, so it may still be saved.`
        : `${found.matches.length} earlier payment${found.matches.length === 1 ? '' : 's'} look${found.matches.length === 1 ? 's' : ''} like this one. Check the match below, then record a reason if this really is a second payment.`,
  };
}

export function formatCents(cents) {
  if (!Number.isInteger(cents) || Math.abs(cents) > MAX_AMOUNT_CENTS) return '—';
  return `Rs. ${(cents / 100).toFixed(2)}`;
}

export const DUPLICATE_WARNING_REASON_LABELS = {
  'same-reference': 'Same wallet reference (TID)',
  'same-amount-channel-date': 'Same amount, channel, and date window',
};

// A forged match row prints only what is real: a strict month, a
// strict date, a sane figure and a known reason, never the rest.
function cleanMatchRow(r) {
  if (!r || typeof r !== 'object') return null;
  const reason = text(safeGet(r, 'reason'));
  return {
    paymentId: text(safeGet(r, 'paymentId')),
    customerId: text(safeGet(r, 'customerId')),
    customerName: isPlaceholder(safeGet(r, 'customerName')) ? '' : text(safeGet(r, 'customerName')),
    billMonth: strictMonth(safeGet(r, 'billMonth')),
    date: strictDate(safeGet(r, 'date')),
    amountCents: safeGet(r, 'amountCents'),
    channel: normalizeChannel(safeGet(r, 'channel')) ? text(safeGet(r, 'channel')) : '',
    reference: normalizeReference(safeGet(r, 'reference')) ? text(safeGet(r, 'reference')) : '',
    reason: Object.hasOwn(DUPLICATE_WARNING_REASON_LABELS, reason) ? reason : '',
  };
}

export function warningHtml(matches) {
  const rows = safeList(matches).map(cleanMatchRow).filter(Boolean);
  if (rows.length === 0) return '<p>No earlier payment looks like this one.</p>';
  return `<table><thead><tr><th>Earlier payment</th><th>Date</th><th>Amount</th><th>Channel</th><th>Reference</th><th>Why it warned</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${escapeHtml(r.customerName || r.customerId)}${r.billMonth ? ` · ${escapeHtml(r.billMonth)}` : ''}</td><td>${escapeHtml(r.date || '—')}</td><td>${escapeHtml(formatCents(r.amountCents))}</td><td>${escapeHtml(r.channel || '—')}</td><td>${escapeHtml(r.reference || '—')}</td><td>${escapeHtml(DUPLICATE_WARNING_REASON_LABELS[r.reason] || '—')}</td></tr>`).join('')}</tbody></table>`;
}

export function warningCsv(matches) {
  const rows = safeList(matches).map(cleanMatchRow).filter(Boolean);
  const header = ['paymentId', 'customerId', 'customerName', 'billMonth', 'date', 'amountCents', 'channel', 'reference', 'reason'];
  const lines = [header.join(',')];
  for (const r of rows) {
    const cents = Number.isInteger(r.amountCents) && Math.abs(r.amountCents) <= MAX_AMOUNT_CENTS ? r.amountCents : '';
    lines.push([r.paymentId, r.customerId, r.customerName, r.billMonth, r.date, cents, r.channel, r.reference, r.reason].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function warningFilename() {
  return 'duplicate-payment-warnings.csv';
}

// Acknowledgement log: one record per save-after-warning. The
// reason lives here, never on the payment itself.
export function normalizeAckList(list) {
  const out = [];
  for (const entry of safeList(list)) {
    if (!entry || typeof entry !== 'object') continue;
    const id = text(safeGet(entry, 'id'));
    const customerId = text(safeGet(entry, 'customerId'));
    const reason = isPlaceholder(safeGet(entry, 'reason')) ? '' : text(safeGet(entry, 'reason'));
    const matchedRaw = safeGet(entry, 'matchedPaymentIds');
    const matchedPaymentIds = [];
    const seenMatched = new Set();
    for (const v of safeList(matchedRaw)) {
      const one = text(v);
      if (!one || isPlaceholder(one)) continue;
      const key = idKey(one);
      if (seenMatched.has(key)) continue;
      seenMatched.add(key);
      matchedPaymentIds.push(one);
    }
    if (!id || isPlaceholder(id) || !customerId || isPlaceholder(customerId) || !reason || matchedPaymentIds.length === 0) continue;
    const centsRaw = safeGet(entry, 'candidateAmountCents');
    out.push({
      id,
      customerId,
      customerName: isPlaceholder(safeGet(entry, 'customerName')) ? '' : text(safeGet(entry, 'customerName')),
      candidateDate: strictDate(safeGet(entry, 'candidateDate')),
      candidateAmountCents: centsValue(centsRaw),
      candidateChannel: normalizeChannel(safeGet(entry, 'candidateChannel')) ? text(safeGet(entry, 'candidateChannel')) : '',
      candidateReference: normalizeReference(safeGet(entry, 'candidateReference')) ? text(safeGet(entry, 'candidateReference')) : '',
      matchedPaymentIds,
      reason,
      date: strictDate(safeGet(entry, 'date')),
    });
  }
  return out;
}

export function upsertAck(list, ack) {
  const clean = normalizeAckList(list);
  const one = normalizeAckList([ack]);
  if (one.length === 0) return clean;
  const next = clean.filter((e) => idKey(e.id) !== idKey(one[0].id));
  next.push(one[0]);
  return next;
}

export function removeAck(list, id) {
  return normalizeAckList(list).filter((e) => idKey(e.id) !== idKey(id));
}

export function ackHtml(list) {
  const rows = normalizeAckList(list);
  if (rows.length === 0) return '<p>No save-after-warning recorded yet.</p>';
  return `<table><thead><tr><th>Customer</th><th>New payment</th><th>Matched earlier payment(s)</th><th>Reason recorded</th><th>Date</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td>${escapeHtml(r.customerName || r.customerId)}</td><td>${escapeHtml(r.candidateDate || '—')} · ${escapeHtml(r.candidateAmountCents === null ? '—' : formatCents(r.candidateAmountCents))} · ${escapeHtml(r.candidateChannel || '—')}${r.candidateReference ? ` · ${escapeHtml(r.candidateReference)}` : ''}</td><td>${escapeHtml(r.matchedPaymentIds.join(', '))}</td><td>${escapeHtml(r.reason)}</td><td>${escapeHtml(r.date || '—')}</td><td><button type="button" class="duplicate-warning-ack-remove-btn secondary-button btn-sm" data-ack-id="${escapeHtml(r.id)}">Remove</button></td></tr>`).join('')}</tbody></table>`;
}
