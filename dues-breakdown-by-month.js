// Plan 370 — Customer profile dues breakdown by month.
//
// The profile shows one total dues figure, so a customer who asks
// "which months do I owe for?" gets no answer without opening each
// bill separately. This module adds only the missing piece: one
// read-only breakdown on the profile — per month, billed, paid, and
// still owed — composed from the bills and payments already on the
// profile. It is a view only: it merges no records and never changes
// any bill, payment, or customer record by itself.
//
// The breakdown is composed from the same allocation figures the
// profile already uses, supplied by the caller, and invents nothing:
//   - billed is the month's bill amount (base plus late and shifting
//     fees) from the allocation summary for that month;
//   - still owed is that summary's remaining balance, floored at
//     zero, so the per-month still-owed figures sum exactly to the
//     profile's bill dues on the same fixture;
//   - paid is billed minus still owed: the amount of the bill already
//     covered (receipts, advance credit, discounts and owner offsets
//     the allocation engine applied), so billed minus paid equals
//     still owed exactly on every priced row. The engine never leaves
//     a remaining balance above the bill amount, so paid is never
//     negative on a real summary.
// A month whose bill has no priced amount yet is shown as not priced,
// never as a due and never as settled. A month fully paid shows as
// settled. The profile's total dues are the still-owed figures plus
// the manual additional amount the caller supplies (zero when there
// is none); the additional amount is shown as its own line, never
// folded into a month, so the total still reconciles exactly.
//
// The module is pure and import-free: the caller supplies the
// customer record, the allocation result, and the additional amount,
// and the module never reads storage, the clock, or the network,
// never imports another module, and never mutates an input. It holds
// no store of its own. Money is integer cents throughout, PKR only,
// never converted. Months are strict YYYY-MM keys, oldest first;
// a bill with no usable month cannot be placed in a monthly view and
// is left out, never guessed. Two records for the same month merge
// into one row, so a month is never counted twice.
//
// This view is distinct from the neighbours it sits beside:
//   - the at-a-glance strip shows the same total as one figure; this
//     view breaks that figure down by month and never re-computes it
//     from a second, competing calculation;
//   - the balance reply draft is a message the operator sends, not a
//     profile view;
//   - the multi-connection combined dues view breaks dues down by
//     connection, not by month;
//   - the shop-wide aging dashboard buckets every customer's dues by
//     days overdue; this view is one customer's months, in order;
//   - the monthly KPI sheet records shop-wide figures for one month;
//     this view records nothing and shows one customer's months;
//   - the revenue stream partition splits one month's collections
//     across the shop; this view splits one customer's dues across
//     months.

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

const defaultFormatAmount = (value) => `PKR ${String(value ?? '')}`;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function foldDigits(s) {
  return String(s).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[０-９]/g, (d) => d.charCodeAt(0) - 0xff10);
}
// Stored labels/months may carry zero-width, bidi or newline forge
// marks; they collapse to one plain line, never a fake second row.
function text(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640\u00ad]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}
// A pasted bracket wrapper is view only; '<House>' is never unwrapped.
const stripBracket = (s) => { let t = text(s).replace(/[.!,،۔]+$/g, ''); while (/^[[({].*[\])}]$/.test(t)) t = t.slice(1, -1).trim().replace(/[.!,،۔]+$/g, ''); return t; };
const PLACEHOLDER_WORDS = new Set(['null', 'undefined', 'unknown', 'none', 'na', 'n/a', '-', '--', '...', 'nan']);
const isCompoundPlaceholder = (s) => { const parts = stripBracket(s).toLowerCase().replace(/n\/a/g, ' na ').split(/[\s/|,;]+/).map((w) => w.replace(/^[.!,،۔-]+|[.!,،۔-]+$/g, '')).filter(Boolean); return parts.length > 1 && parts.every((w) => PLACEHOLDER_WORDS.has(w)); };
const flagOn = (v) => v === true || v === 1 || v === 2 || (typeof v === 'string' && ['true', 'yes', 'y', '1', 'on', 'enabled', 'ہاں', 'haan'].includes(stripBracket(v).toLowerCase()));
const safeField = (o, key) => { try { return o?.[key]; } catch { return undefined; } };
const isGone = (o) => {
  if (!o || typeof o !== 'object') return false;
  if (['deleted', 'cancelled', 'canceled', 'archived', 'optOut', 'optedOut', 'isDeleted'].some((key) => flagOn(safeField(o, key)))) return true;
  const goneWords = ['deleted', 'cancelled', 'canceled', 'archived', 'opt-out', 'optout', 'opted-out', 'optedout', 'حذف-شدہ', 'منسوخ-شدہ'];
  const goneValue = (v) => { const t = stripBracket(v).toLowerCase().replace(/[\s_]+/g, '-').replace(/[.!,،۔]+$/g, ''); return goneWords.includes(t) || t.split(/[-/|]+/).some((w) => goneWords.includes(w)); };
  return ['status', 'state'].some((key) => goneValue(safeField(o, key)));
};

function fromCents(cents) {
  return cents / 100;
}

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
// A stored month may be a full date or carry Urdu/fullwidth digits
// and zero-width marks; year 0000 and impossible days are refused.
function validMonthKey(value) {
  // Year-first only, so a single-digit month/day is unambiguous here;
  // the stored key is never rewritten, only this view canonicalises.
  const raw = foldDigits(stripBracket(value));
  const m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/.exec(raw);
  if (!m || Number(m[1]) < 1 || Number(m[2]) < 1 || Number(m[2]) > 12) return null;
  const year = Number(m[1]);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const maxDay = Number(m[2]) === 2 && !leap ? 28 : DAYS_IN_MONTH[Number(m[2]) - 1];
  if (m[3] !== undefined && (Number(m[3]) < 1 || Number(m[3]) > maxDay)) return null;
  return `${m[1]}-${String(Number(m[2])).padStart(2, '0')}`;
}

// Integer cents only: grouped/Urdu-digit strings are read, booleans
// and a fraction of a cent are refused (null), never rounded in.
function parseCents(value) {
  let n = null;
  if (typeof value === 'number' && Number.isFinite(value)) n = value;
  else if (typeof value === 'string') {
    let s = foldDigits(text(value)).replace(/\u066c/g, ',').replace(/,/g, '');
    // A currency-marked figure is rupees (Rs 1,500 = 150000 cents);
    // a plain figure stays cents, with + sign or a .00 tail allowed.
    const currency = /^(?:rs\.?|pkr|روپے)\s*:?\s*/i.test(s) || /\s*(?:rs\.?|pkr|روپے|\/-)$/i.test(s);
    s = s.replace(/^(?:rs\.?|pkr|روپے)\s*:?\s*/i, '').replace(/\s*(?:rs\.?|pkr|روپے|\/-)$/i, '');
    if (/^[+-]?\d+(\.\d{1,2})?$/.test(s)) n = currency ? Math.round(Number(s) * 100) : (/\.0{1,2}$/.test(s) || !s.includes('.') ? Number(s.replace(/\.0{1,2}$/, '')) : null);
  }
  if (n === null || !Number.isInteger(n) || !Number.isSafeInteger(n)) return null;
  return n;
}
function cleanCents(value) {
  const cents = parseCents(value);
  return cents === null ? 0 : Math.max(0, cents);
}
// A rupee figure (projection) in any digit script, grouped or plain.
function parseRupees(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') { const s = foldDigits(text(value)).replace(/\u066c/g, ',').replace(/\u066b/g, '.').replace(/,/g, '').replace(/^(?:rs\.?|pkr|روپے)\s*:?\s*/i, '').replace(/\s*(?:rs\.?|pkr|روپے|\/-)$/i, ''); if (/^-?\d+(\.\d{1,2})?$/.test(s)) return Number(s); }
  return null;
}
// Profile Billing tab M3 (Specs P+Q+R, 2026-11-22) — the module stays
// import-free, so the month label and the pill amount format locally:
// the month reads "Sep 2026" (the same shape formatReceiptMonth
// renders) and the pill reads "PKR 1,000" (the same shape formatPKR
// renders), without importing either. The total and the additional
// line keep the caller's formatter: they are the reconciliation
// anchors Plan 370 pins, so their wording never changes here.
const DUES_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function formatDuesMonth(monthKey) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(text(monthKey));
  if (!match) return text(monthKey);
  return `${DUES_MONTH_NAMES[Number(match[2]) - 1]} ${match[1]}`;
}
function formatPkrGrouped(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'PKR 0';
  const cents = Math.round(Math.abs(amount) * 100);
  const whole = String(Math.trunc(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const paisa = cents % 100;
  // Paisa is shown, never truncated away: PKR 1,000.50 stays .50.
  return `PKR ${amount < 0 ? '-' : ''}${whole}${paisa ? `.${String(paisa).padStart(2, '0')}` : ''}`;
}

// One dues breakdown for a customer, from the caller's allocation
// result and additional amount. Rows are oldest month first; each
// row carries billed, paid and still owed in integer cents (plus
// the same figures in PKR), a priced flag, and a settled flag.
// totalStillOwedCents is the sum of the rows' still-owed figures;
// profileTotalCents adds the manual additional amount, which is
// the profile's total dues on the same fixture. One row per month:
// the allocation result holds one summary per month, so two records
// for the same month still produce one row from that summary, and
// a month is never counted twice.
const safeGet = (o, key) => { try { return o?.[key]; } catch { return undefined; } };
export function duesBreakdownByMonth(customer, allocations, manualBaqayaCents = 0) {
  const rawBills = safeGet(customer, 'bills');
  const bills = (Array.isArray(rawBills) ? rawBills : []).filter((bill) => bill && typeof bill === 'object' && !Array.isArray(bill) && !isGone(bill));
  const monthOf = (bill) => validMonthKey(safeGet(bill, 'month')) ?? validMonthKey(safeGet(bill, 'billMonth')) ?? validMonthKey(safeGet(bill, 'billingMonth'));
  const months = [...new Set(bills.map(monthOf).filter((month) => month !== null))].sort();
  const rawId = safeGet(customer, 'id') ?? safeGet(customer, 'customerId');
  const customerId = typeof rawId === 'number' && Number.isFinite(rawId) ? String(rawId) : stripBracket(rawId);
  const rows = months.map((month) => {
    let summary = null;
    try {
      summary = allocations && typeof allocations.forMonth === 'function'
        ? allocations.forMonth(customerId, month)
        : null;
    } catch { summary = null; }
    const billedParsed = summary ? (parseCents(safeGet(summary, 'billAmountCents')) ?? parseCents(safeGet(summary, 'billedCents'))) : null;
    // A negative billed figure is damaged, not a settled zero bill.
    const billedCents = billedParsed === null || billedParsed < 0 ? null : billedParsed;
    const balanceParsed = summary ? (parseCents(safeGet(summary, 'balanceDueCents')) ?? parseCents(safeGet(summary, 'balanceCents'))) : null;
    // A priced bill with an unusable balance is not priced — it is
    // never shown settled on a guessed zero.
    if (billedCents === null || balanceParsed === null) {
      return { month, billedCents: null, paidCents: null, stillOwedCents: 0, billed: null, paid: null, stillOwed: 0, priced: false, settled: false };
    }
    const stillOwedCents = Math.min(billedCents, Math.max(0, balanceParsed));
    const paidCents = billedCents - stillOwedCents;
    return {
      month,
      billedCents,
      paidCents,
      stillOwedCents,
      billed: fromCents(billedCents),
      paid: fromCents(paidCents),
      stillOwed: fromCents(stillOwedCents),
      priced: true,
      settled: stillOwedCents === 0,
    };
  });
  const clampCents = (v) => Math.min(Number.MAX_SAFE_INTEGER, v);
  const totalStillOwedCents = clampCents(rows.reduce((sum, row) => clampCents(sum + row.stillOwedCents), 0));
  const manualCents = cleanCents(manualBaqayaCents);
  const profileTotalCents = clampCents(totalStillOwedCents + manualCents);
  return {
    customerId: foldDigits(customerId),
    rows,
    hasRows: rows.length > 0,
    allSettled: rows.length > 0 && rows.every((row) => row.settled),
    totalStillOwedCents,
    totalStillOwed: fromCents(totalStillOwedCents),
    manualBaqayaCents: manualCents,
    manualBaqaya: fromCents(manualCents),
    profileTotalCents,
    profileTotal: fromCents(profileTotalCents),
  };
}

// The profile section for the breakdown: one compact line per month —
// the month on the left, one status pill on the right ('✓ Settled' or
// 'PKR 1,000 Due'), a not-priced line on a month with no priced bill,
// the manual additional amount as its own line when there is one, and
// the total still owed. The intro paragraph is gone (Profile Billing
// tab M3): the heading plus the rows say what the card is. The caller
// may pass the next-month projection (projectNextMonthInvoice's own
// result) as the last argument; it renders as one footer line under
// the total ('Dec 2026 Projected: PKR 1,000') and is omitted for a
// paused or free projection, which has no due figure. A customer with
// no bills reads the none line instead of a blank. Read-only: no form,
// no button, no binding.
export function duesBreakdownSectionHtml(customer, allocations, manualBaqayaCents = 0, texts = {}, formatAmount = defaultFormatAmount, projection = null) {
  const format = (value) => {
    if (typeof formatAmount !== 'function') return defaultFormatAmount(value);
    try {
      const out = formatAmount(value);
      if ((typeof out !== 'string' && !(typeof out === 'number' && Number.isFinite(out))) || String(out).trim() === '' || ['null', 'undefined', 'nan', '—', 'unknown'].includes(String(out).trim().toLowerCase()) || isCompoundPlaceholder(String(out))) return defaultFormatAmount(value);
      return String(out);
    } catch { return defaultFormatAmount(value); }
  };
  const breakdown = duesBreakdownByMonth(customer, allocations, manualBaqayaCents);
  const label = (key, fallback) => {
    let raw;
    try { raw = texts?.[key]; } catch { raw = undefined; }
    const value = text(raw);
    return value && !['null', 'undefined', 'nan', 'unknown', 'none', 'n/a', '-', '--', '—', '–'].includes(value.toLowerCase().replace(/[.!,،۔]+$/g, '')) && !isCompoundPlaceholder(value) ? value : fallback;
  };
  const heading = label('heading', 'Dues by month');
  const rows = breakdown.rows.map((row) => {
    const monthLabel = formatDuesMonth(row.month);
    if (!row.priced) {
      return `<li><span class="dmb-month">${escapeHtml(monthLabel)}</span><span class="dmb-not-priced">${escapeHtml(label('notPriced', 'Bill not priced yet'))}</span></li>`;
    }
    if (row.settled) {
      return `<li><span class="dmb-month">${escapeHtml(monthLabel)}</span><span class="dmb-settled">✓ ${escapeHtml(label('settled', 'Settled'))}</span></li>`;
    }
    return `<li><span class="dmb-month">${escapeHtml(monthLabel)}</span><span class="dmb-due">${escapeHtml(formatPkrGrouped(row.stillOwed))} ${escapeHtml(label('due', 'Due'))}</span></li>`;
  }).join('');
  const list = rows
    ? `<ul id="dmbList" class="dmb-list">${rows}</ul>`
    : `<p class="dmb-none">${escapeHtml(label('none', 'No bills recorded yet.'))}</p>`;
  const additional = breakdown.manualBaqayaCents > 0
    ? `<p class="dmb-additional">${escapeHtml(label('additional', 'Additional amount'))} ${escapeHtml(format(breakdown.manualBaqaya))}</p>`
    : '';
  const total = `<p class="dmb-total">${escapeHtml(label('total', 'Total still owed'))} ${escapeHtml(format(breakdown.profileTotal))}</p>`;
  const projectionMonth = projection ? validMonthKey(safeGet(projection, 'targetMonth')) : null;
  const projectionDue = projection ? parseRupees(safeGet(projection, 'projectedDue')) : null;
  const projectionStates = projection ? [stripBracket(safeGet(projection, 'status')).toLowerCase(), stripBracket(safeGet(projection, 'state')).toLowerCase()] : [];
  const projectionHeld = projectionStates.some((s) => /(^|[\s_.-])(paused|pause|free)([\s_.-]|$)/.test(s));
  const projectionFooter = projectionMonth && projectionDue !== null && projectionDue >= 0 && !projectionHeld
    ? `<p class="dmb-projection">${escapeHtml(formatDuesMonth(projectionMonth))} Projected: ${escapeHtml(formatPkrGrouped(projectionDue))}</p>`
    : '';
  return `<section class="profile-dues-breakdown" aria-label="${escapeHtml(heading)}"><h4>${escapeHtml(heading)}</h4>${list}${additional}${total}${projectionFooter}</section>`;
}
