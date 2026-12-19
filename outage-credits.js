// Plan 93 (Plan 1-100) — Outage goodwill credit record: one written
// rule per resolved outage, so a long outage is owned honestly —
// same threshold, same formula, same credit for every affected
// household — instead of a silent "sorry" for some and nothing
// for others.
//
// This module is the RECORD only, and nothing else:
//
//   - It is pure and import-free: the caller supplies every outage
//     credit record and every customer, and the module never reads
//     storage, the clock, or the network, and never mutates an
//     input. It holds no bill, payment, or concession-amount field
//     of its own; the only concession trace it keeps is a reference
//     string the operator records AFTER applying the credit through
//     the existing concession path. Applying or viewing a credit
//     here never rewrites a past bill — the credit lands only on
//     the next bill, through that existing path.
//   - One record per resolved outage (Plan 22): an id, the outage
//     id and label, the operator-set qualifying threshold in hours,
//     the downtime in hours, the affected mohallas, and the month
//     the formula is measured against. The formula is stated in
//     plain words on the record itself: downtime hours divided by
//     the hours in the month, multiplied by the customer's monthly
//     package price, capped at that monthly price. The month's
//     hours come from the calendar month when one is recorded
//     (days in month x 24); with no usable month the standard
//     720-hour month is used and the formula text says so.
//   - Qualification: a record qualifies only when the downtime
//     meets the threshold — exactly at the threshold qualifies,
//     below it no customer receives a credit. A customer outside
//     the affected mohallas never receives a credit: such a
//     customer is listed under `excluded` with the reason stated,
//     never silently dropped and never credited.
//   - Planned maintenance windows (Plan 48) are excluded: a record
//     naming a maintenance window without an operator-recorded
//     reason to include it is refused outright. With a reason, the
//     reason stays visible on the record.
//   - Half-formed records are refused outright, never stored
//     half-formed: no id, no outage id, no affected mohalla, a
//     non-positive downtime or threshold, or a customer row with
//     no usable monthly price (such a row is excluded with its
//     reason, never zero-filled). A month that is not a real
//     YYYY-MM month is dropped to empty, and the 720-hour fallback
//     applies — never a guessed month.
//   - Amounts are integer cents. A field named *Cents is used
//     as-is; a plain monthly price in rupees converts once (x100,
//     rounded), so a stored record re-read through the normaliser
//     never inflates a hundredfold.
//   - Mohalla matching mirrors the Plan T canonical rule: a
//     leading generic "Mohalla" word is stripped, comparison is
//     case-insensitive, and known spellings collapse (bani ->
//     BANII, kishti -> KISHTII, chamyaa -> CHAMYAAA).
//
// Fence, checked first: the SISP-30 outage-linked concession
// calculator computes a suggested concession from logged
// downtime in the complaint register. It is neither read nor
// written here — this plan adds only the
// per-outage credit record with its threshold, formula, and
// affected customers, and leaves the applying itself to the
// existing concession path. Plan 22 outages and Plan 48 windows
// are linked by id only, never read or rewritten.

const DATE_MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

const MOHALLA_ALIASES = Object.freeze({
  bani: 'BANII',
  kishti: 'KISHTII',
  chamyaa: 'CHAMYAAA',
  // Owner-confirmed 2026-11-11: JABBIYAAA is the same mohalla as
  // JABBIYAA. Charyaa is NOT an alias — it is its own mohalla.
  jabbiyaaa: 'JABBIYAA',
});

export const OUTAGE_CREDIT_STATUSES = Object.freeze(['planned', 'applied']);

export const OUTAGE_CREDIT_STATUS_LABELS = Object.freeze({
  planned: 'Planned',
  applied: 'Applied via concession path',
});

/** Hours in the standard month used when no usable month is recorded. */
export const OUTAGE_CREDIT_STANDARD_MONTH_HOURS = 720;

function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}
const PLACEHOLDERS = new Set(['', 'n/a', 'na', 'not set', 'not-set', 'none', 'null', '-', '--', 'unknown', 'mohalla']);
function isPlaceholder(value) {
  return PLACEHOLDERS.has(String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase());
}
function text(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').trim().replace(/\s+/g, ' ');
}
function fieldText(value) {
  const cleaned = text(value);
  return isPlaceholder(cleaned) ? '' : cleaned;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  let str = String(value ?? '');
  if (/^[\t\r ]*[=+@-]/.test(str) && !/^-\d+(\.\d+)?$/.test(str.trim())) str = `'${str}`;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function numeric(value) {
  if (typeof value === 'boolean' || value == null) return NaN;
  if (typeof value === 'string') {
    if (isPlaceholder(value)) return NaN;
    return Number(foldDigits(value).trim());
  }
  return Number(value);
}
function positiveNumber(value) {
  const n = numeric(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function centsFrom(value) {
  const n = numeric(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

function rupeesToCents(value) {
  const n = numeric(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

export function canonicalCreditMohalla(raw) {
  if (isPlaceholder(raw)) return null;
  const cleaned = text(raw).replace(/^mohalla\s+/i, '').trim().toLowerCase();
  if (!cleaned || isPlaceholder(cleaned)) return null;
  const key = MOHALLA_ALIASES[cleaned] ? MOHALLA_ALIASES[cleaned].toLowerCase() : cleaned;
  return { key, label: text(raw) };
}

export function isValidCreditMonth(value) {
  return DATE_MONTH_PATTERN.test(foldDigits(text(value)));
}

function daysInMonth(month) {
  const match = DATE_MONTH_PATTERN.exec(foldDigits(text(month)));
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]);
  return new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
}

export function monthHoursFor(month) {
  const days = daysInMonth(month);
  return days === null ? OUTAGE_CREDIT_STANDARD_MONTH_HOURS : days * 24;
}

/** Pro-rata credit in integer cents, capped at the monthly price. */
export function creditForPrice(monthlyPriceCents, downtimeHours, monthHours) {
  const price = centsFrom(monthlyPriceCents);
  const hours = positiveNumber(downtimeHours);
  const total = positiveNumber(monthHours);
  if (price === null || hours === null || total === null) return null;
  return Math.min(price, Math.round((price * hours) / total));
}

export function outageCreditFormulaText(record) {
  const month = isValidCreditMonth(record?.month) ? foldDigits(text(record.month)) : null;
  const hours = month === null
    ? `${OUTAGE_CREDIT_STANDARD_MONTH_HOURS} hours (standard month)`
    : `${monthHoursFor(month)} hours (${month})`;
  return `Downtime hours ÷ ${hours} × monthly package price, capped at the monthly price.`;
}

function normalizeCustomerRow(raw, affectedKeys, monthHours, downtimeHours) {
  if (!raw || typeof raw !== 'object') return null;
  const customerId = fieldText(raw.customerId ?? raw.id);
  if (!customerId) return null;
  const mohalla = fieldText(raw.mohalla ?? raw.area);
  const canon = canonicalCreditMohalla(mohalla);
  const monthlyPriceCents = centsFrom(raw.monthlyPriceCents)
    ?? rupeesToCents(raw.monthlyPrice ?? raw.monthlySellingAmount);
  const base = {
    customerId,
    customerName: fieldText(raw.customerName ?? raw.name),
    mohalla,
    monthlyPriceCents,
  };
  if (monthlyPriceCents === null) {
    return { ...base, excluded: true, reason: 'no usable monthly price' };
  }
  if (!canon || !affectedKeys.has(canon.key)) {
    return { ...base, excluded: true, reason: 'outside affected mohallas' };
  }
  const creditCents = creditForPrice(monthlyPriceCents, downtimeHours, monthHours);
  if (creditCents === null) return { ...base, excluded: true, reason: 'credit could not be computed' };
  return {
    ...base,
    excluded: false,
    creditCents,
    status: 'planned',
    concessionRef: null,
  };
}

// One normalised outage credit record, or null when it cannot be a
// record: half-formed input, a maintenance window named without a
// reason to include it, or no affected mohalla. The returned
// object is fresh; the input is never mutated.
export function normalizeOutageCredit(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = fieldText(raw.id);
  const outageId = fieldText(raw.outageId);
  if (!id || !outageId) return null;
  const downtimeHours = positiveNumber(raw.downtimeHours);
  const thresholdHours = positiveNumber(raw.thresholdHours);
  if (downtimeHours === null || thresholdHours === null) return null;
  const affectedMohallas = [...new Set((Array.isArray(raw.affectedMohallas) ? raw.affectedMohallas : [])
    .map((m) => fieldText(m)).filter((m) => m && canonicalCreditMohalla(m)))];
  if (affectedMohallas.length === 0) return null;
  const maintenanceWindowId = fieldText(raw.maintenanceWindowId);
  const maintenanceIncludeReason = fieldText(raw.maintenanceIncludeReason);
  if (maintenanceWindowId && !maintenanceIncludeReason) return null;
  const month = isValidCreditMonth(raw.month) ? foldDigits(text(raw.month)) : '';
  const monthHours = monthHoursFor(month);
  const qualifies = downtimeHours >= thresholdHours;
  const affectedKeys = new Set(
    affectedMohallas.map((m) => canonicalCreditMohalla(m)).filter(Boolean).map((c) => c.key),
  );
  const credits = [];
  const excluded = [];
  // A stored record re-read through the normaliser keeps its credit
  // rows exactly — including an applied status and its concession
  // reference — instead of being rebuilt from a `customers` array
  // it no longer carries. Only a fresh build (with `customers`)
  // computes rows from scratch.
  const seenCustomers = new Set();
  if (Array.isArray(raw.credits) || Array.isArray(raw.excluded)) {
    for (const row of Array.isArray(raw.credits) ? raw.credits : []) {
      if (!row || typeof row !== 'object') continue;
      const customerId = fieldText(row.customerId);
      const monthlyPriceCents = centsFrom(row.monthlyPriceCents);
      if (!customerId || monthlyPriceCents === null || seenCustomers.has(customerId)) continue;
      seenCustomers.add(customerId);
      const mohalla = fieldText(row.mohalla);
      const canon = canonicalCreditMohalla(mohalla);
      // A stored credit figure is reconciled to the stated formula
      // (never dropped, so a backup conflict still surfaces), and a
      // customer outside the affected mohallas is excluded, however
      // the stored row was tampered with.
      const creditCents = creditForPrice(monthlyPriceCents, downtimeHours, monthHours);
      const rawStatus = text(row.status).toLowerCase();
      const ref = fieldText(row.concessionRef);
      const status = rawStatus === 'applied' && ref ? 'applied' : 'planned';
      if (!qualifies) {
        excluded.push({
          customerId,
          customerName: fieldText(row.customerName),
          mohalla,
          reason: 'downtime below qualifying threshold',
        });
      } else if (!canon || !affectedKeys.has(canon.key)) {
        excluded.push({
          customerId,
          customerName: fieldText(row.customerName),
          mohalla,
          reason: 'outside affected mohallas',
        });
      } else if (creditCents === null) {
        excluded.push({
          customerId,
          customerName: fieldText(row.customerName),
          mohalla,
          reason: 'credit could not be computed',
        });
      } else {
        credits.push({
          customerId,
          customerName: fieldText(row.customerName),
          mohalla,
          monthlyPriceCents,
          excluded: false,
          creditCents,
          status,
          concessionRef: status === 'applied' ? ref : null,
        });
      }
    }
    for (const row of Array.isArray(raw.excluded) ? raw.excluded : []) {
      if (!row || typeof row !== 'object') continue;
      const customerId = fieldText(row.customerId);
      if (!customerId || seenCustomers.has(customerId)) continue;
      seenCustomers.add(customerId);
      excluded.push({
        customerId,
        customerName: fieldText(row.customerName),
        mohalla: fieldText(row.mohalla),
        reason: fieldText(row.reason) || 'excluded',
      });
    }
  } else {
    for (const rawCustomer of Array.isArray(raw.customers) ? raw.customers : []) {
      const row = normalizeCustomerRow(rawCustomer, affectedKeys, monthHours, downtimeHours);
      if (!row || seenCustomers.has(row.customerId)) continue;
      seenCustomers.add(row.customerId);
      if (row.excluded || !qualifies) {
        excluded.push({
          customerId: row.customerId,
          customerName: row.customerName,
          mohalla: row.mohalla,
          reason: row.excluded ? row.reason : 'downtime below qualifying threshold',
        });
      } else {
        credits.push(row);
      }
    }
  }
  const record = {
    id,
    outageId,
    outageLabel: text(raw.outageLabel),
    month,
    downtimeHours,
    thresholdHours,
    affectedMohallas,
    maintenanceWindowId: maintenanceWindowId || null,
    maintenanceIncludeReason: maintenanceWindowId ? maintenanceIncludeReason : null,
    qualifies,
    credits,
    excluded,
  };
  record.formulaText = outageCreditFormulaText(record);
  return record;
}

export function normalizeOutageCreditList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of list) {
    const record = normalizeOutageCredit(entry);
    if (record && !seen.has(record.id)) {
      seen.add(record.id);
      out.push(record);
    }
  }
  return out;
}

export function upsertOutageCredit(list, record) {
  const clean = normalizeOutageCreditList(list);
  const next = normalizeOutageCredit(record);
  if (!next) return clean;
  const index = clean.findIndex((entry) => entry.id === next.id);
  if (index === -1) return [...clean, next];
  return clean.map((entry, i) => (i === index ? next : entry));
}

export function removeOutageCredit(list, id) {
  const clean = normalizeOutageCreditList(list);
  const wanted = text(id);
  if (!wanted) return clean;
  return clean.filter((entry) => entry.id !== wanted);
}

export function findOutageCredit(list, id) {
  const wanted = text(id);
  if (!wanted) return null;
  return normalizeOutageCreditList(list).find((entry) => entry.id === wanted) ?? null;
}

// Mark one customer's credit applied through the existing
// concession path. Only the reference string is recorded here —
// the bill itself is never touched. A blank reference, an unknown
// record, or an already-applied row leaves everything unchanged.
export function markCreditApplied(list, creditId, customerId, concessionRef) {
  const clean = normalizeOutageCreditList(list);
  const ref = fieldText(concessionRef);
  if (!ref) return clean;
  const wantedCredit = text(creditId);
  const wantedCustomer = text(customerId);
  if (!wantedCredit || !wantedCustomer) return clean;
  return clean.map((entry) => {
    if (entry.id !== wantedCredit) return entry;
    return {
      ...entry,
      credits: entry.credits.map((row) => (
        row.customerId === wantedCustomer && row.status === 'planned'
          ? { ...row, status: 'applied', concessionRef: ref }
          : row
      )),
    };
  });
}

export function reopenCredit(list, creditId, customerId) {
  const clean = normalizeOutageCreditList(list);
  const wantedCredit = text(creditId);
  const wantedCustomer = text(customerId);
  if (!wantedCredit || !wantedCustomer) return clean;
  return clean.map((entry) => {
    if (entry.id !== wantedCredit) return entry;
    return {
      ...entry,
      credits: entry.credits.map((row) => (
        row.customerId === wantedCustomer && row.status === 'applied'
          ? { ...row, status: 'planned', concessionRef: null }
          : row
      )),
    };
  });
}

export function filterOutageCredits(list, filters = {}) {
  const clean = normalizeOutageCreditList(list);
  const safeFilters = filters && typeof filters === 'object' ? filters : {};
  const outageId = fieldText(safeFilters.outageId);
  const mohalla = canonicalCreditMohalla(safeFilters.mohalla);
  return clean.filter((entry) => {
    if (outageId && entry.outageId !== outageId) return false;
    if (mohalla) {
      const affected = entry.affectedMohallas.some((m) => {
        const canon = canonicalCreditMohalla(m);
        return canon && canon.key === mohalla.key;
      });
      const credited = entry.credits.some((row) => {
        const canon = canonicalCreditMohalla(row.mohalla);
        return canon && canon.key === mohalla.key;
      });
      if (!affected && !credited) return false;
    }
    return true;
  });
}

export function buildOutageCreditSummary(list) {
  const clean = normalizeOutageCreditList(list);
  let creditedCustomers = 0;
  let appliedCustomers = 0;
  let totalCreditCents = 0;
  let excludedCustomers = 0;
  for (const entry of clean) {
    creditedCustomers += entry.credits.length;
    appliedCustomers += entry.credits.filter((row) => row.status === 'applied').length;
    totalCreditCents += entry.credits.reduce((sum, row) => sum + row.creditCents, 0);
    excludedCustomers += entry.excluded.length;
  }
  return {
    records: clean.length,
    qualifyingRecords: clean.filter((entry) => entry.qualifies).length,
    creditedCustomers,
    appliedCustomers,
    plannedCustomers: creditedCustomers - appliedCustomers,
    excludedCustomers,
    totalCreditCents,
  };
}

export function outageCreditSummaryText(summary) {
  return `${summary.records} credit record${summary.records === 1 ? '' : 's'} · `
    + `${summary.creditedCustomers} customer${summary.creditedCustomers === 1 ? '' : 's'} credited · `
    + `${summary.appliedCustomers} applied · `
    + `${summary.excludedCustomers} excluded · `
    + `total Rs. ${(summary.totalCreditCents / 100).toFixed(2)}`;
}

function moneyCents(cents) {
  return `Rs. ${(cents / 100).toFixed(2)}`;
}

export function outageCreditHtml(list) {
  const clean = normalizeOutageCreditList(list);
  if (clean.length === 0) return '<p>No outage credit records yet.</p>';
  const rows = clean.map((entry) => {
    const creditRows = entry.credits.map((row) => (
      `<tr><td>${escapeHtml(row.customerName || row.customerId)}</td>`
      + `<td>${escapeHtml(row.mohalla || 'not recorded')}</td>`
      + `<td>${moneyCents(row.monthlyPriceCents)}</td>`
      + `<td>${moneyCents(row.creditCents)}</td>`
      + `<td>${OUTAGE_CREDIT_STATUS_LABELS[row.status]}</td>`
      + `<td>${escapeHtml(row.concessionRef || '—')}</td></tr>`
    )).join('');
    const excludedRows = entry.excluded.map((row) => (
      `<tr><td>${escapeHtml(row.customerName || row.customerId)}</td>`
      + `<td>${escapeHtml(row.mohalla || 'not recorded')}</td>`
      + `<td colspan="4">No credit — ${escapeHtml(row.reason)}</td></tr>`
    )).join('');
    return `<h4>${escapeHtml(entry.id)} — outage ${escapeHtml(entry.outageId)}`
      + `${entry.outageLabel ? ` (${escapeHtml(entry.outageLabel)})` : ''}</h4>`
      + `<p>${escapeHtml(entry.formulaText)} · Downtime ${entry.downtimeHours}h, threshold ${entry.thresholdHours}h`
      + ` · ${entry.qualifies ? 'Qualifies' : 'Does not qualify — downtime below threshold'}`
      + ` · Mohallas: ${escapeHtml(entry.affectedMohallas.join(', '))}`
      + `${entry.maintenanceWindowId ? ` · Maintenance window ${escapeHtml(entry.maintenanceWindowId)} included: ${escapeHtml(entry.maintenanceIncludeReason)}` : ''}</p>`
      + '<table><thead><tr><th>Customer</th><th>Mohalla</th><th>Monthly price</th><th>Credit</th><th>Status</th><th>Concession ref</th></tr></thead>'
      + `<tbody>${creditRows || '<tr><td colspan="6">No customers credited.</td></tr>'}${excludedRows}</tbody></table>`;
  }).join('');
  return rows;
}

export function outageCreditCsv(list) {
  const clean = normalizeOutageCreditList(list);
  const lines = ['credit_id,outage_id,month,downtime_hours,threshold_hours,qualifies,customer_id,customer_name,mohalla,monthly_price_cents,credit_cents,status,concession_ref,excluded_reason'];
  for (const entry of clean) {
    for (const row of entry.credits) {
      lines.push([entry.id, entry.outageId, entry.month, entry.downtimeHours, entry.thresholdHours, 'yes',
        row.customerId, row.customerName, row.mohalla, row.monthlyPriceCents, row.creditCents, row.status, row.concessionRef ?? '',
        ''].map(csvCell).join(','));
    }
    for (const row of entry.excluded) {
      lines.push([entry.id, entry.outageId, entry.month, entry.downtimeHours, entry.thresholdHours,
        entry.qualifies ? 'yes' : 'no', row.customerId, row.customerName, row.mohalla, '', '', '', '', row.reason].map(csvCell).join(','));
    }
    if (entry.credits.length === 0 && entry.excluded.length === 0) {
      lines.push([entry.id, entry.outageId, entry.month, entry.downtimeHours, entry.thresholdHours,
        entry.qualifies ? 'yes' : 'no', '', '', '', '', '', '', '', ''].map(csvCell).join(','));
    }
  }
  return lines.join('\n');
}

export function outageCreditFilename(today) {
  const folded = foldDigits(text(today));
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(folded);
  let stamp = 'outage-credits';
  if (match) {
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    if (date.getUTCFullYear() === Number(match[1])
      && date.getUTCMonth() === Number(match[2]) - 1
      && date.getUTCDate() === Number(match[3])) stamp = folded;
  }
  return `outage-credits-${stamp}.csv`;
}
