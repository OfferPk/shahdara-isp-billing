// Plan 9 (Plan 1-100) — Collector performance view (visits, promises kept, cash).
//
// READ-ONLY. This module aggregates existing records into one
// per-collector view. It changes no payment, Waada, or commission
// record, and it recalculates nothing:
//
//   * Cash is the verbatim sum of the caller-supplied payment
//     records. Voided payments are skipped, exactly like the
//     existing monthly collector scorecard
//     (buildCollectorScorecards in lineman-scorecard.js) — that
//     scorecard already covers cash + payment count per month, so
//     this module does NOT duplicate it: its new figures are visit
//     coverage, first-attempt collections, and promises
//     made/kept/broken, which no existing view reports.
//   * Commission rules (Plan S / collector-commission.js) are
//     untouched: no commission figure is computed here at all.
//   * A 'paid' or 'partial' visit outcome is a visit note, never
//     money by itself: cash comes only from payment records.
//     Partial counts as a visit done (the collector did attend
//     and take a payment split); the money still comes from the
//     ledger, not from the outcome note.
//   * Promises are classified from the promise record itself:
//     kept when fulfilled (status fulfilled/kept/paid, or a
//     fulfilledAt / fulfilledPaymentId present), broken when
//     explicitly broken or when still pending past its promise
//     date, open otherwise. A pending promise with no usable
//     promise date is open, never silently broken.
//
// The module is import-free by design (like owner-digest.js and
// receivables-ageing.js), so the Analytics panel can use it
// without pulling in the app graph. It never mutates its inputs
// and never reads storage, dates from the clock, or any other
// module: the caller passes records and today's date explicitly.
//
// Collector grouping: names are trimmed and collapsed, grouped
// case-insensitively, and displayed with the first-seen spelling.
// A record with no collector name lands in the explicit
// "Unassigned" bucket — never dropped, never silently assigned
// to a person. That bucket is also what the Analytics panel uses
// today, because route visits and promises carry no collector
// name in storage yet (see the panel copy); the module itself is
// already per-collector for a future second collector.

export const UNASSIGNED_COLLECTOR = 'Unassigned';

// Outcomes that mean the collector attended and collected on
// that visit. 'pending' (no outcome recorded yet) and every
// non-collection outcome are not collections, and an
// unrecognised outcome is not a visit at all.
const COLLECTION_OUTCOMES = Object.freeze(['paid', 'partial']);

// Outcomes that mean the collector attended but did not collect.
const VISITED_OUTCOMES = Object.freeze([
  'promised',
  'not_home',
  'refused',
  'dispute',
  'no_answer',
  // QC-1: a call-later visit is attended too — no money, follow up
  // by phone — so it counts as visited, never as collected.
  'call_later',
]);

function str(value) {
  // NFKC folds fullwidth spellings to the same collector/outcome.
  return value == null ? '' : String(value).normalize('NFKC');
}

// Read one field past damaged (throwing) primaries: alternate stored
// keys are read separately, the first usable value wins.
function readField(record, keys) {
  for (const key of keys) {
    try {
      const value = record ? record[key] : undefined;
      if (value !== undefined && value !== null && value !== '') return value;
    } catch { /* damaged field, try the alternate */ }
  }
  return undefined;
}

// Arabic-script letter variants are one identity for matching; the
// first spelling seen stays the one shown.
function foldArabic(text) {
  return String(text).replace(/\u064A/g, '\u06CC').replace(/\u0643/g, '\u06A9')
    .replace(/\u0629/g, '\u06C1').replace(/\u0649/g, '\u06CC');
}

// Urdu/Arabic/fullwidth digits fold before money/attempt/date parses.
function foldDigits(text) {
  // Keycap, Devanagari and Bengali digits are the same digits too.
  return text.replace(/[\uFE0F\u20E3]/g, '')
    .replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19\u0966-\u096F\u09E6-\u09EF]/g, (ch) => {
      const code = ch.codePointAt(0);
      if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
      if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
      if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966);
      if (code >= 0x09e6 && code <= 0x09ef) return String(code - 0x09e6);
      return String(code - 0xff10);
    });
}
function stripBidi(text) {
  // Tatweel, Arabic letter mark, zero-width marks, word joiner and
  // BOM are invisible decoration too: a marked name/id is the same
  // collector/customer as the clean spelling, never a second row.
  return text.replace(/[\u0640\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '');
}
const PLACEHOLDER_TEXT = new Set(['', 'n/a', 'na', '-', '--', 'null', 'undefined', 'none', 'unknown', 'نامعلوم', 'معلوم نہیں', 'ٹیسٹ']);
// Compound placeholders (نامعلوم۔ / معلوم نہیں / unknown:) are
// nobody; a single letter or a substring is never a placeholder.
function isPlaceholderText(value) {
  return PLACEHOLDER_TEXT.has(stripBidi(str(value)).trim().toLowerCase().replace(/[\s:\u06D4.]+$/, ''));
}
function flagOn(value) {
  if (value === true || value === 1) return true;
  // A written نہیں (no) is never a gone flag.
  return typeof value === 'string'
    && ['true', 'yes', 'y', 'on', '1', 'voided', 'ہاں'].includes(value.normalize('NFKC').trim().toLowerCase().replace(/[\s:\u06D4.]+$/, ''));
}
function isVoidedPayment(payment) {
  if (!payment || typeof payment !== 'object') return false;
  if (flagOn(readField(payment, ['voided'])) || flagOn(readField(payment, ['deleted'])) || flagOn(readField(payment, ['archived']))) return true;
  const clean = (v) => foldArabic(stripBidi(str(v))).trim().toLowerCase().replace(/[\s:\u06D4.]+$/, '');
  const gone = ['deleted', 'archived', 'voided', 'void', 'cancelled', 'canceled', 'removed', 'منسوخ', 'حذف'];
  return gone.includes(clean(readField(payment, ['status']))) || gone.includes(clean(readField(payment, ['state'])));
}

function isValidDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function isValidPerformanceDate(value) {
  return isValidDateString(value);
}

// A stored slash / single-digit / Indic-digit date reads
// canonically; isValidPerformanceDate above stays strict and the
// stored record itself is never rewritten.
function storedDate(value) {
  const match = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/.exec(foldDigits(str(value)).trim());
  if (!match) return null;
  const canonical = `${match[1]}-${String(Number(match[2])).padStart(2, '0')}-${String(Number(match[3])).padStart(2, '0')}`;
  return isValidDateString(canonical) ? canonical : null;
}

// Canonical collector display name for a raw value, or
// 'Unassigned' when none is recorded.
export function normalizeCollectorName(value) {
  const name = stripBidi(str(value)).trim().replace(/\s+/g, ' ');
  // A placeholder ('N/A', '-') is no collector, not a person.
  return !name || isPlaceholderText(name) ? UNASSIGNED_COLLECTOR : name;
}

function collectorKey(value) {
  return foldArabic(foldDigits(normalizeCollectorName(value))).toLowerCase();
}

function customerKey(value) {
  return foldArabic(foldDigits(stripBidi(str(value)))).trim();
}

// Canonicalises a raw visit outcome to 'collected', 'visited',
// or null (pending, empty, or unrecognised — not a visit).
export function normalizePerformanceOutcome(value) {
  const raw = stripBidi(str(value)).trim().toLowerCase().replace(/[.,;:!\u06D4]+$/, '').replace(/[\s\-./]+/g, '_');
  if (!raw) return null;
  if (COLLECTION_OUTCOMES.includes(raw)) return 'collected';
  if (VISITED_OUTCOMES.includes(raw)) return 'visited';
  return null;
}

// Classifies one promise record. `today` must be a valid
// YYYY-MM-DD date for date-based broken detection; when it is
// not, only explicitly kept/broken promises are classified and
// everything else stays open.
export function classifyPromise(promise, today) {
  if (!promise || typeof promise !== 'object') return 'open';
  // A throwing getter on one damaged record is 'open', never a crash
  // that hides every clean promise beside it.
  // Each field is read separately past a damaged primary, so one
  // throwing field never hides the fulfilment evidence beside it.
  const status = stripBidi(str(readField(promise, ['status', 'state']))).trim().toLowerCase().replace(/[.,;:!\u06D4]+$/, '');
  const fulfilledAt = readField(promise, ['fulfilledAt', 'fulfilled_at']);
  // A stored receipt reference is evidence only as stored, never
  // invented; a placeholder reference is no evidence at all.
  const fulfilledId = readField(promise, ['fulfilledPaymentId', 'fulfilled_payment_id', 'receiptRef', 'receipt_ref']);
  const promisedRaw = readField(promise, ['promisedDate', 'promiseDate', 'promised_date', 'promise_date']);
  if (status === 'fulfilled' || status === 'kept' || status === 'paid') return 'kept';
  // A written 'false'/'no'/'0' or a 0/negative id is not fulfilment
  // evidence, exactly like a placeholder id.
  const fakeEvidence = (v) => typeof v === 'string' && ['false', 'no', '0'].includes(stripBidi(v).trim().toLowerCase());
  const hasFulfilledAt = fulfilledAt === true || (typeof fulfilledAt === 'number' && fulfilledAt > 0)
    || (typeof fulfilledAt === 'string' && !isPlaceholderText(fulfilledAt) && !fakeEvidence(fulfilledAt));
  const hasFulfilledId = (typeof fulfilledId === 'string' && !isPlaceholderText(fulfilledId) && !fakeEvidence(fulfilledId))
    || (typeof fulfilledId === 'number' && Number.isFinite(fulfilledId) && fulfilledId > 0);
  if (hasFulfilledAt || hasFulfilledId) return 'kept';
  if (status === 'broken' || status === 'missed') return 'broken';
  const promisedDate = storedDate(str(promisedRaw).trim().slice(0, 10).replace(/\./g, '-'));
  const todayCanonical = storedDate(today);
  if (todayCanonical && promisedDate && promisedDate < todayCanonical) return 'broken';
  return 'open';
}

function moneyValue(value) {
  if (typeof value === 'boolean' || value == null || typeof value === 'object') return 0;
  if (typeof value !== 'string') {
    const amount = Number(value);
    return Number.isFinite(amount) && amount > 0 ? amount : 0;
  }
  // Typed figures: an Rs:/PKR prefix, valid comma/space grouping
  // and a trailing ہزار (thousand) read whole; malformed grouping
  // (1,00,0), hex and exponent spellings are not amounts.
  let text = stripBidi(foldDigits(str(value))).trim().replace(/^(?:rs\.?|pkr)\s*:?\s*/i, '');
  let multiplier = 1;
  const hazar = /^(.+?)\s*ہزار$/.exec(text);
  if (hazar) { text = hazar[1].trim(); multiplier = 1000; }
  const plain = /^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/;
  const spaced = /^(?:\d{1,3}(?: \d{3})+|\d{1,2}(?: \d{2})* \d{3})(?:\.\d+)?$/;
  if (!plain.test(text) && !spaced.test(text)) return 0;
  const amount = Number(text.replace(/[, ]/g, '')) * multiplier;
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

function escapeHtml(value) {
  return str(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeCsv(value) {
  let text = str(value);
  // Spreadsheet formula guard: a collector named '=2+5' (even with a
  // leading space, which sheets trim) stays text.
  if (/^\s*[=+\-@]/.test(text) || /^[\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function ratePercent(numerator, denominator) {
  if (!(denominator > 0)) return null;
  return Math.round((numerator / denominator) * 100);
}

function emptyRow(name) {
  return {
    collector: name,
    visitsPlanned: 0,
    visitsDone: 0,
    plannedVisitsDone: 0,
    unplannedVisitsDone: 0,
    firstAttemptCollections: 0,
    promisesMade: 0,
    promisesKept: 0,
    promisesBroken: 0,
    promisesOpen: 0,
    cashCollected: 0,
    paymentCount: 0,
    visitCoverageRate: null,
    firstAttemptRate: null,
    promiseKeptRate: null,
  };
}

function finalizeRow(row) {
  row.cashCollected = Math.round(row.cashCollected * 100) / 100;
  row.visitCoverageRate = ratePercent(row.plannedVisitsDone, row.visitsPlanned);
  row.firstAttemptRate = ratePercent(row.firstAttemptCollections, row.visitsDone);
  row.promiseKeptRate = ratePercent(row.promisesKept, row.promisesMade);
  return row;
}

// Builds the per-collector view from caller-supplied records:
//   plannedVisits: [{ collector, customerId }] — the route plan.
//   visits: [{ collector, customerId, outcome, attempt }] —
//     recorded visit outcomes. `attempt` is the visit attempt
//     number for that customer; a missing attempt counts as the
//     first attempt (a single recorded visit is, by definition,
//     the first attempt). A customer visited more than once
//     counts once in visitsDone; the first-attempt collection
//     test uses the lowest attempt number recorded.
//   payments: [{ collector, amount, voided }] — the ledger.
//     Voided payments are skipped, never counted as cash.
//   promises: [{ collector, customerId, promisedDate, status,
//     fulfilledAt, fulfilledPaymentId }] — the promise register.
//   today: YYYY-MM-DD, for broken-promise detection only.
//
// Every figure is derived from these records and nothing else,
// so on the same fixture the view matches its source screens
// exactly: planned/done from the route plan and visit outcomes,
// cash from the payment ledger, promises from the register.
export function buildCollectorPerformance(input = {}) {
  const today = storedDate(readField(input, ['today'])) || '';
  const valid = isValidDateString(today);
  const rowsByKey = new Map();

  const rowFor = (collector) => {
    const key = collectorKey(collector);
    if (!rowsByKey.has(key)) rowsByKey.set(key, emptyRow(normalizeCollectorName(collector)));
    return rowsByKey.get(key);
  };

  // Planned visits, deduplicated per collector + customer.
  const plannedByCollector = new Map();
  for (const planned of Array.isArray(input.plannedVisits) ? input.plannedVisits : []) {
   try {
    if (!planned || typeof planned !== 'object') continue;
    const customerId = customerKey(readField(planned, ['customerId', 'customer_id', 'customerID']));
    if (!customerId || isPlaceholderText(customerId)) continue;
    const plannedCollector = readField(planned, ['collector', 'collector_name', 'collectorName']);
    const key = collectorKey(plannedCollector);
    if (!plannedByCollector.has(key)) plannedByCollector.set(key, new Set());
    const plannedSet = plannedByCollector.get(key);
    if (plannedSet.has(customerId)) continue;
    plannedSet.add(customerId);
    rowFor(plannedCollector).visitsPlanned += 1;
   } catch { /* one damaged planned record never hides the route */ }
  }

  // Recorded visits, grouped per collector + customer so a
  // repeat visit never inflates visitsDone.
  const visitsByCollectorCustomer = new Map();
  for (const visit of Array.isArray(input.visits) ? input.visits : []) {
   try {
    if (!visit || typeof visit !== 'object') continue;
    const kind = normalizePerformanceOutcome(readField(visit, ['outcome', 'visit_outcome', 'status', 'result']));
    if (kind === null) continue;
    const customerId = customerKey(readField(visit, ['customerId', 'customer_id', 'customerID']));
    if (!customerId || isPlaceholderText(customerId)) continue;
    const visitCollector = readField(visit, ['collector', 'collector_name', 'collectorName']);
    const key = `${collectorKey(visitCollector)}\n${customerId}`;
    if (!visitsByCollectorCustomer.has(key)) {
      visitsByCollectorCustomer.set(key, {
        collector: visitCollector,
        customerId,
        lowestAttempt: null,
        lowestAttemptCollected: false,
      });
    }
    const group = visitsByCollectorCustomer.get(key);
    const attemptValue = readField(visit, ['attempt', 'attempt_number', 'attemptNumber']);
    const attemptRaw = typeof attemptValue === 'string' ? Number(foldDigits(attemptValue).trim()) : Number(attemptValue);
    const attempt = Number.isFinite(attemptRaw) && attemptRaw >= 1 ? Math.floor(attemptRaw) : 1;
    if (group.lowestAttempt === null || attempt < group.lowestAttempt) {
      group.lowestAttempt = attempt;
      group.lowestAttemptCollected = kind === 'collected';
    } else if (attempt === group.lowestAttempt && kind === 'collected') {
      group.lowestAttemptCollected = true;
    }
   } catch { /* one damaged visit record never hides the rest */ }
  }
  for (const group of visitsByCollectorCustomer.values()) {
    const row = rowFor(group.collector);
    row.visitsDone += 1;
    const plannedSet = plannedByCollector.get(collectorKey(group.collector));
    if (plannedSet && plannedSet.has(group.customerId)) {
      row.plannedVisitsDone += 1;
    } else {
      row.unplannedVisitsDone += 1;
    }
    // Only an actual first attempt counts: a lone attempt-2 paid
    // visit collected on the second try, not the first.
    if (group.lowestAttempt === 1 && group.lowestAttemptCollected) row.firstAttemptCollections += 1;
  }

  // Promises, classified from the record itself.
  for (const promise of Array.isArray(input.promises) ? input.promises : []) {
   try {
    if (!promise || typeof promise !== 'object') continue;
    const row = rowFor(readField(promise, ['collector', 'collector_name', 'collectorName']));
    row.promisesMade += 1;
    const classification = classifyPromise(promise, valid ? today : null);
    if (classification === 'kept') row.promisesKept += 1;
    else if (classification === 'broken') row.promisesBroken += 1;
    else row.promisesOpen += 1;
   } catch { /* one damaged promise record never hides the rest */ }
  }

  // Cash, verbatim from the payment ledger; voided skipped.
  for (const payment of Array.isArray(input.payments) ? input.payments : []) {
   try {
    if (!payment || typeof payment !== 'object') continue;
    if (isVoidedPayment(payment)) continue;
    const amount = moneyValue(readField(payment, ['amount', 'amount_amount', 'collected_amount', 'collectedAmount']));
    const row = rowFor(readField(payment, ['collector', 'collector_name', 'collectorName', 'paidBy', 'paid_by']));
    row.cashCollected += amount;
    row.paymentCount += 1;
   } catch { /* one damaged payment record never hides the cash */ }
  }

  const collectors = [...rowsByKey.values()].map(finalizeRow).sort(
    (a, b) => b.cashCollected - a.cashCollected || a.collector.localeCompare(b.collector),
  );

  const totals = emptyRow('Total');
  for (const row of collectors) {
    totals.visitsPlanned += row.visitsPlanned;
    totals.visitsDone += row.visitsDone;
    totals.plannedVisitsDone += row.plannedVisitsDone;
    totals.unplannedVisitsDone += row.unplannedVisitsDone;
    totals.firstAttemptCollections += row.firstAttemptCollections;
    totals.promisesMade += row.promisesMade;
    totals.promisesKept += row.promisesKept;
    totals.promisesBroken += row.promisesBroken;
    totals.promisesOpen += row.promisesOpen;
    totals.cashCollected += row.cashCollected;
    totals.paymentCount += row.paymentCount;
  }
  finalizeRow(totals);

  return { valid, today: valid ? today : null, collectors, totals };
}

export function collectorPerformanceSummaryText(view) {
  if (!view || !view.valid) return 'Collector performance unavailable — the view needs a valid today date.';
  const { totals } = view;
  const coverage = totals.visitCoverageRate === null ? '—' : `${totals.visitCoverageRate}%`;
  const firstAttempt = totals.firstAttemptRate === null ? '—' : `${totals.firstAttemptRate}%`;
  const kept = totals.promiseKeptRate === null ? '—' : `${totals.promiseKeptRate}%`;
  return `${view.collectors.length} collector${view.collectors.length === 1 ? '' : 's'} · ${totals.visitsDone} of ${totals.visitsPlanned} planned visits done (${coverage} coverage) · ${totals.firstAttemptCollections} first-attempt collections (${firstAttempt}) · ${totals.promisesKept} of ${totals.promisesMade} promises kept (${kept}) · Rs. ${totals.cashCollected} collected.`;
}

function rateCell(rate) {
  return rate === null ? '—' : `${rate}%`;
}

export function collectorPerformanceHtml(view) {
  if (!view || !view.valid) return '';
  const rows = [...view.collectors, view.totals].map((row, index) => {
    const isTotal = index === view.collectors.length;
    const label = isTotal ? 'Total' : row.collector;
    return `<tr${isTotal ? ' class="ds-total-row"' : ''}><td>${escapeHtml(label)}</td><td>${row.visitsPlanned}</td><td>${row.visitsDone}</td><td>${rateCell(row.visitCoverageRate)}</td><td>${row.firstAttemptCollections}</td><td>${rateCell(row.firstAttemptRate)}</td><td>${row.promisesMade}</td><td>${row.promisesKept}</td><td>${row.promisesBroken}</td><td>${row.promisesOpen}</td><td>Rs. ${row.cashCollected}</td><td>${row.paymentCount}</td></tr>`;
  }).join('');
  // Owner 5-part fix: the twelve-column table scrolls inside its own
  // card on a phone instead of clipping the right-side columns.
  return `<p>${escapeHtml(collectorPerformanceSummaryText(view))}</p><div class="table-scroll"><table class="data-table"><thead><tr><th>Collector</th><th>Planned</th><th>Done</th><th>Coverage</th><th>First-attempt collections</th><th>First-attempt rate</th><th>Promises made</th><th>Kept</th><th>Broken</th><th>Open</th><th>Cash collected</th><th>Payments</th></tr></thead><tbody>${rows}</tbody></table></div><p class="ds-note-text">Sources: route plan + visit outcomes for visits, promise register for promises, payment ledger for cash (voided payments skipped). No commission figure is shown here — commission rules are untouched.</p>`;
}

export function collectorPerformanceCsv(view) {
  if (!view || !view.valid) return '';
  const header = 'Collector,Planned,Done,Planned done,Unplanned done,Coverage %,First-attempt collections,First-attempt %,Promises made,Kept,Broken,Open,Kept %,Cash collected,Payments';
  const lines = [...view.collectors, view.totals].map((row, index) => [
    index < view.collectors.length ? row.collector : 'Total',
    row.visitsPlanned,
    row.visitsDone,
    row.plannedVisitsDone,
    row.unplannedVisitsDone,
    row.visitCoverageRate === null ? '' : row.visitCoverageRate,
    row.firstAttemptCollections,
    row.firstAttemptRate === null ? '' : row.firstAttemptRate,
    row.promisesMade,
    row.promisesKept,
    row.promisesBroken,
    row.promisesOpen,
    row.promiseKeptRate === null ? '' : row.promiseKeptRate,
    row.cashCollected,
    row.paymentCount,
  ].map(escapeCsv).join(','));
  return [header, ...lines].join('\n');
}

export function collectorPerformanceFilename(view) {
  const date = view && view.valid && view.today ? view.today : 'collector-performance';
  return `collector-performance-${date}.csv`;
}
