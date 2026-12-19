// Plan 110 (Plan 101-202) — Discount and waiver approval limits.
//
// Any operator can grant any discount or waiver today, so a generous
// month by one person becomes a precedent nobody approved. This record
// fixes that without granting anything itself: it writes down who may
// approve how much, requires a reason for every discount or waiver,
// and puts an expiry date on every approval, so a large giveaway stays
// an owner decision with a paper trail.
//
// What this module is NOT:
//   - It grants no discount and no waiver. Checking a posting only
//     answers allowed/refused; the discount itself is still given
//     through its own existing path, never here.
//   - It does not change the promotional offer path (Plan 98) or the
//     dispute sign-off (Plan 64). Neither is read or rewritten here;
//     this module names no promotional offer and no dispute record.
//   - It never rewrites a past bill or a past discount. Approvals are
//     a separate review list; a recorded approval is never edited in
//     place (a duplicate id is refused, and there is no edit function).
//
// Pure and import-free: no storage, no DOM, no network, no other
// module. Money is integer cents throughout; a *Cents figure is used
// as-is, while a plain rupees figure converts to cents exactly once
// on the way in.

function foldDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

function cleanText(value) {
  // Only real text (or a finite number, e.g. a numeric id) reads;
  // a boolean/object/array never becomes "true"/"[object Object]".
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').replace(/[\u0000-\u001F\u007F\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function idKey(value) {
  return cleanText(value).toLowerCase();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  let text = String(value ?? '');
  // A leading =, +, -, @, tab or CR is a spreadsheet formula, not text.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function formatMoney(cents) {
  const value = Number.isSafeInteger(cents) ? cents : 0;
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const rupees = Math.floor(abs / 100).toLocaleString('en-US');
  return `${sign}PKR ${rupees}.${String(abs % 100).padStart(2, '0')}`;
}

/** Strict integer cents: Urdu/grouped text reads; no coercion games. */
function parseCents(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = foldDigits(value.trim());
  if (!/^-?(\d{1,3}(,\d{3})+|\d+)$/.test(text)) return null;
  const cents = Number(text.replace(/,/g, ''));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Plain rupees to exact paisa; hex/exponent/bad grouping refused. */
function toCents(value) {
  if (value === null || value === undefined || value === '') return null;
  let text;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    text = String(value);
  } else if (typeof value === 'string') {
    text = foldDigits(value.trim());
  } else {
    return null;
  }
  const match = /^(-?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) return null;
  const whole = Number(match[2].replace(/,/g, ''));
  const frac = match[3] || '';
  let cents = whole * 100 + Number((frac + '00').slice(0, 2));
  if (frac.length > 2 && frac[2] >= '5') cents += 1;
  if (!Number.isSafeInteger(cents)) return null;
  return match[1] === '-' ? -cents : cents;
}

/** A *Cents figure as-is, else plain rupees once; never both guessed. */
function amountFrom(raw, centsKey, plainKey) {
  if (raw[centsKey] !== undefined && raw[centsKey] !== null && raw[centsKey] !== '') {
    return parseCents(raw[centsKey]);
  }
  if (raw[plainKey] !== undefined && raw[plainKey] !== null && raw[plainKey] !== '') {
    return toCents(raw[plainKey]);
  }
  return null;
}

function cleanDate(value) {
  return typeof value === 'string' ? foldDigits(value.trim()) : '';
}

/** A strict YYYY-MM-DD date that really exists on the calendar. */
export function validApprovalDate(value) {
  const text = cleanDate(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    if (day > (leap ? 29 : 28)) return false;
  } else if (day > daysInMonth) {
    return false;
  }
  return true;
}

/** Discount/waiver kinds, in catalogue order. */
export const APPROVAL_KINDS = ['discount', 'waiver'];

export const APPROVAL_KIND_LABELS = {
  discount: 'Discount',
  waiver: 'Waiver',
};

/** One approval tier: who may approve, up to what amount. */
export function normalizeTier(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = cleanText(raw.id);
  const role = cleanText(raw.role);
  if (!id || !role) return null;
  const upToCents = amountFrom(raw, 'upToCents', 'upTo');
  if (upToCents === null || upToCents <= 0) return null;
  return { id, role, upToCents };
}

export function normalizeTierList(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const tier = normalizeTier(item);
    if (!tier || seen.has(idKey(tier.id))) continue;
    seen.add(idKey(tier.id));
    out.push(tier);
  }
  return out.sort((a, b) => a.upToCents - b.upToCents || (idKey(a.id) < idKey(b.id) ? -1 : 1));
}

/** Add a tier; a duplicate id leaves the list exactly unchanged. */
export function upsertTier(list, raw) {
  const tiers = normalizeTierList(list);
  const tier = normalizeTier(raw);
  if (!tier) return tiers;
  if (tiers.some((item) => idKey(item.id) === idKey(tier.id))) return tiers;
  return normalizeTierList([...tiers, tier]);
}

export function removeTier(list, id) {
  return normalizeTierList(list).filter((item) => idKey(item.id) !== idKey(id));
}

export function findTier(list, id) {
  return normalizeTierList(list).find((item) => idKey(item.id) === idKey(id)) || null;
}

/**
 * The smallest tier whose limit covers the amount, or null when no
 * tier covers it. Exactly at a tier's limit is covered by that tier;
 * one cent over it moves to the next tier (or to null).
 */
export function tierForAmount(list, amountCents) {
  const tiers = normalizeTierList(list);
  const amount = parseCents(amountCents);
  if (amount === null || amount <= 0) return null;
  return tiers.find((tier) => amount <= tier.upToCents) || null;
}

/** One recorded approval: tier, approver, and reason are mandatory. */
export function normalizeApproval(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = cleanText(raw.id);
  const customerId = cleanText(raw.customerId);
  const kind = cleanText(raw.kind).toLowerCase();
  const tierId = cleanText(raw.tierId);
  const approver = cleanText(raw.approver);
  const reason = cleanText(raw.reason);
  if (!id || !customerId || !APPROVAL_KINDS.includes(kind)) return null;
  if (!tierId || !approver || !reason) return null;
  const amountCents = amountFrom(raw, 'amountCents', 'amount');
  if (amountCents === null || amountCents <= 0) return null;
  const date = cleanDate(raw.date);
  const expiresDate = cleanDate(raw.expiresDate);
  if (!validApprovalDate(date) || !validApprovalDate(expiresDate)) return null;
  if (expiresDate < date) return null;
  return {
    id,
    customerId,
    customerName: cleanText(raw.customerName),
    kind,
    tierId,
    approver,
    reason,
    amountCents,
    date,
    expiresDate,
  };
}

export function normalizeApprovalList(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const approval = normalizeApproval(item);
    if (!approval || seen.has(idKey(approval.id))) continue;
    seen.add(idKey(approval.id));
    out.push(approval);
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : idKey(a.id) < idKey(b.id) ? -1 : 1));
}

/**
 * Record an approval; a duplicate id, or a half-formed record, leaves
 * the list exactly unchanged (returns null when nothing was recorded).
 */
export function addApproval(list, raw) {
  const approvals = normalizeApprovalList(list);
  const approval = normalizeApproval(raw);
  if (!approval) return null;
  if (approvals.some((item) => idKey(item.id) === idKey(approval.id))) return null;
  return normalizeApprovalList([...approvals, approval]);
}

export function findApproval(list, id) {
  return normalizeApprovalList(list).find((item) => idKey(item.id) === idKey(id)) || null;
}

export function approvalsForCustomer(list, customerId) {
  return normalizeApprovalList(list).filter((item) => idKey(item.customerId) === idKey(customerId));
}

/** An approval is expired the day after its expiry date, not on it. */
export function approvalExpired(approval, onDate) {
  const item = normalizeApproval(approval);
  if (!item) return true;
  const date = cleanDate(onDate);
  if (!validApprovalDate(date)) return true;
  return date > item.expiresDate;
}

/**
 * Approvals for review, oldest first, each carrying its expired flag
 * on the supplied review date. Filters by customer and/or kind.
 */
export function approvalsForReview(list, { customerId = '', kind = '', onDate = '' } = {}) {
  let rows = normalizeApprovalList(list);
  if (customerId) rows = rows.filter((item) => idKey(item.customerId) === idKey(customerId));
  if (kind) rows = rows.filter((item) => item.kind === cleanText(kind).toLowerCase());
  return rows.map((item) => ({ ...item, expired: approvalExpired(item, onDate) }));
}

/**
 * The posting gate. A discount or waiver may be posted when:
 *   - a reason is recorded, and
 *   - either the operator's own tier covers the amount, or
 *   - a recorded, unexpired approval names the same kind, covers at
 *     least the amount, and its tier covers the amount.
 * Anything else is refused, and nothing is written anywhere: this
 * function only answers allowed/refused with the reason why.
 */
export function checkPosting({ tiers = [], operatorTierId = '', amountCents = null, kind = '', reason = '', approvals = [], date = '', customerId = '' } = {}) {
  const tierList = normalizeTierList(tiers);
  const amount = parseCents(amountCents);
  const cleanKind = cleanText(kind).toLowerCase();
  const cleanReason = cleanText(reason);
  if (amount === null || amount <= 0) {
    return { allowed: false, tier: null, refusal: 'Amount must be a positive figure.' };
  }
  if (!APPROVAL_KINDS.includes(cleanKind)) {
    return { allowed: false, tier: null, refusal: 'Kind must be a discount or a waiver.' };
  }
  if (!cleanReason) {
    return { allowed: false, tier: null, refusal: 'A reason is required for every discount or waiver.' };
  }
  if (!validApprovalDate(date)) {
    return { allowed: false, tier: null, refusal: 'A real posting date is required.' };
  }
  const operatorTier = findTier(tierList, operatorTierId);
  if (!operatorTier) {
    return { allowed: false, tier: null, refusal: 'The operator tier is not recorded in the limits.' };
  }
  if (amount <= operatorTier.upToCents) {
    return { allowed: true, tier: operatorTier, refusal: '' };
  }
  const postingDate = cleanDate(date);
  const covering = normalizeApprovalList(approvals).find((item) => {
    if (item.kind !== cleanKind) return false;
    if (customerId && idKey(item.customerId) !== idKey(customerId)) return false;
    if (postingDate < item.date) return false;
    if (item.amountCents < amount) return false;
    const approvalTier = findTier(tierList, item.tierId);
    if (!approvalTier || amount > approvalTier.upToCents) return false;
    if (approvalExpired(item, date)) return false;
    return true;
  });
  if (!covering) {
    return {
      allowed: false,
      tier: tierForAmount(tierList, amount),
      refusal: 'Above the operator tier: a higher approval covering this amount, with a reason, must be recorded first.',
    };
  }
  return { allowed: true, tier: findTier(tierList, covering.tierId), refusal: '' };
}

export function approvalSummaryText(approvals) {
  const rows = normalizeApprovalList(approvals);
  if (rows.length === 0) return 'No approvals recorded yet.';
  const discounts = rows.filter((item) => item.kind === 'discount').length;
  const waivers = rows.length - discounts;
  const total = rows.reduce((sum, item) => sum + item.amountCents, 0);
  return `${rows.length} approval${rows.length === 1 ? '' : 's'} recorded (${discounts} discount${discounts === 1 ? '' : 's'}, ${waivers} waiver${waivers === 1 ? '' : 's'}), totalling ${formatMoney(total)}.`;
}

export function tierHtml(tier) {
  const item = normalizeTier(tier);
  if (!item) return '';
  return `<p><strong>${escapeHtml(item.role)}</strong> — approves up to ${escapeHtml(formatMoney(item.upToCents))}</p>`;
}

export function approvalHtml(approval) {
  const item = normalizeApproval(approval);
  if (!item) return '';
  const name = item.customerName || item.customerId;
  return `<p><strong>${escapeHtml(APPROVAL_KIND_LABELS[item.kind])}</strong> ${escapeHtml(formatMoney(item.amountCents))} · ${escapeHtml(name)} · tier ${escapeHtml(item.tierId)} · approved by ${escapeHtml(item.approver)} · ${escapeHtml(item.date)} to ${escapeHtml(item.expiresDate)} · ${escapeHtml(item.reason)}</p>`;
}

export function approvalCsv(approvals) {
  const rows = normalizeApprovalList(approvals);
  const header = 'id,customer,kind,tier,approver,reason,amount_cents,date,expires_date';
  const lines = rows.map((item) =>
    [item.id, item.customerId, item.kind, item.tierId, item.approver, item.reason, item.amountCents, item.date, item.expiresDate]
      .map(csvCell)
      .join(','),
  );
  return [header, ...lines].join('\n');
}

export function approvalFilename() {
  return 'approval-limits.csv';
}
