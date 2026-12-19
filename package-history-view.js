// Plan 359 — Customer package history view on the profile.
//
// Problem: a customer changes package several times, but the profile
// shows only the current package, so nobody can say when the customer
// moved from 5 Mbps to 15 Mbps or what they paid before.
//
// This module composes the one read-only history view from the
// package-change entries already recorded on the customer record
// (each entry: date, old package, new package, old monthly rate, new
// monthly rate, staff name — the audit entries the profile save flow
// appends). It sets no package and re-prices nothing: the prices
// shown are the rates recorded in the entries and the profile's own
// current price, never a price resolved from any other record.
//
// How the view is built, honestly:
//   - Entries sort by date, oldest first; same-date entries keep
//     their recorded order. An entry whose date is not a strict
//     calendar date is never assigned a date — it is counted
//     separately as undated, and the view says so plainly.
//   - Each dated change closes one package period and opens the
//     next: the period before the first change starts at an
//     unrecorded date, and the current period has no end date.
//   - Where the record is silent, the view says so: a period whose
//     start or end the record never states reads "start not
//     recorded" / "end not recorded", and a missing rate reads
//     "price not recorded". No gap is ever claimed.
//   - A broken chain — a change whose old package is not the package
//     the previous change moved the customer to — means a change was
//     never recorded in between: the earlier period ends without a
//     recorded date and the later period starts without one, so the
//     gap stays visible instead of being papered over.
//   - The current period always matches the profile: the caller
//     supplies the profile's own current package label and price
//     (the same resolution the header strip uses). When the last
//     recorded change moved the customer to a different package than
//     the profile now shows, the record is silent about when the
//     current package began, so its start reads "not recorded".
//   - A change that changed nothing — same package and same rate —
//     opens no new period: there is no package period to show for
//     it. The entry itself still lives in the profile timeline;
//     this view only lists periods.
//
// The module is pure and import-free: the caller supplies the
// entries and the current package, and it never reads storage, the
// clock, or the network, never mutates its inputs, and holds no
// store of its own. Money is integer cents throughout, so no float
// drift; all figures are in PKR, never converted.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// Urdu/Arabic-Indic digits typed on a phone keyboard read as the
// same figures; bidi/zero-width controls never become part of a
// package label (a forged invisible character must not break the
// chain into a false gap).
function asciiDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function stripInvisible(value) {
  return value.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '');
}

const PLACEHOLDER_LABELS = new Set(['-', '--', '—', '–', 'n/a', 'na', 'null', 'undefined', 'none', 'unknown']);

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// A strict YYYY-MM-DD calendar date, or null. A datetime string
// contributes only its date part; anything else is not a date.
export function validPackageHistoryDay(value) {
  const raw = typeof value === 'string' ? asciiDigits(value.trim()) : '';
  if (!raw) return null;
  // A datetime contributes only its date part, but the rest must
  // really be a time: trailing garbage ('2026-03-01XYZ',
  // '2026-03-01T99:99') is not a recorded date at all.
  if (raw.length > 10) {
    const time = /^[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.exec(raw.slice(10));
    if (!time || Number(time[1]) > 23 || Number(time[2]) > 59 || (time[3] !== undefined && Number(time[3]) > 59)) return null;
  }
  const datePart = raw.slice(0, 10);
  const match = DATE_RE.exec(datePart);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day > maxDay) return null;
  return datePart;
}

function text(value) {
  if (typeof value !== 'string') return '';
  const cleaned = stripInvisible(value).trim().replace(/\s+/g, ' ');
  return PLACEHOLDER_LABELS.has(cleaned.toLowerCase()) ? '' : cleaned;
}

function packageKey(value) {
  return text(value).toLowerCase();
}

// A monthly amount in integer cents, or null when missing or
// unusable. Zero is a real figure; a blank, a boolean, a
// non-finite value, or a negative amount is not a figure at all.
function toLedgerCents(amount) {
  if (typeof amount === 'boolean' || amount === null || amount === undefined) return null;
  if (typeof amount === 'string') {
    // A plain decimal figure only: an array wrapping a number, hex
    // ('0x10') and scientific ('1e3') text are damaged money, never
    // a rate quietly reinterpreted.
    const cleaned = asciiDigits(amount.trim());
    if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(cleaned)) return null;
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num < 0) return null;
    return Math.round(num * 100);
  }
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * 100);
}

function fromCents(cents) {
  return cents / 100;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// One recorded package-change entry, normalized. A non-object is
// refused (null). The date is null when it is not a strict calendar
// date; the entry is still returned, so the caller can count it as
// undated instead of silently dropping a recorded change.
export function normalizePackageHistoryEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return {
    date: validPackageHistoryDay(raw.date),
    oldPackage: text(raw.oldPackage),
    newPackage: text(raw.newPackage),
    oldPriceCents: toLedgerCents(raw.oldMonthlyRate),
    newPriceCents: toLedgerCents(raw.newMonthlyRate),
    staffName: text(raw.staffName),
  };
}

// A list of recorded entries, normalized. A non-array is an empty
// list; refused entries are dropped. Inputs are never mutated.
export function normalizePackageHistoryList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw) {
    const normalized = normalizePackageHistoryEntry(entry);
    if (normalized) out.push(normalized);
  }
  return out;
}

// Build the package periods for one customer, newest first.
//
// The caller supplies the recorded entries plus the profile's own
// current package (label and price, or nulls when the profile has
// none). Returns { segments, undatedCount, totalChanges } where each
// segment is { packageLabel, priceCents, price, startDate, endDate,
// isCurrent, startKnown, endKnown, gapBefore } — dates are strict
// YYYY-MM-DD strings or null, and a null date always means the
// record is silent about that end of the period, never a guess.
export function packageHistorySegmentsFor({
  packageHistory,
  currentPackageLabel,
  currentPackagePrice,
} = {}) {
  const entries = normalizePackageHistoryList(packageHistory);
  const totalChanges = entries.length;
  const undated = entries.filter((entry) => !entry.date);
  const dated = entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.date)
    .sort((a, b) => (a.entry.date < b.entry.date ? -1 : a.entry.date > b.entry.date ? 1 : a.index - b.index))
    .map(({ entry }) => entry);
  // A change that changed nothing opens no new period.
  const changes = dated.filter((entry) => {
    const samePackage = packageKey(entry.oldPackage) === packageKey(entry.newPackage);
    const samePrice = entry.oldPriceCents !== null
      && entry.oldPriceCents === entry.newPriceCents;
    return !(samePackage && samePrice);
  });
  const currentLabel = text(currentPackageLabel);
  const currentPriceCents = toLedgerCents(currentPackagePrice);

  const periods = [];
  let open = null;
  for (const change of changes) {
    if (open === null) {
      // The period before the first recorded change: the record is
      // silent about when it began.
      periods.push({
        packageLabel: change.oldPackage,
        priceCents: change.oldPriceCents,
        price: change.oldPriceCents === null ? null : fromCents(change.oldPriceCents),
        startDate: null,
        endDate: change.date,
        isCurrent: false,
        startKnown: false,
        endKnown: true,
        gapBefore: false,
      });
    } else if (packageKey(change.oldPackage) !== packageKey(open.packageLabel)) {
      // Broken chain: a change in between was never recorded. The
      // open period ends without a recorded date, and the period
      // before this change starts without one — the gap stays
      // visible instead of being claimed away.
      open.endDate = null;
      open.endKnown = false;
      periods.push(open);
      periods.push({
        packageLabel: change.oldPackage,
        priceCents: change.oldPriceCents,
        price: change.oldPriceCents === null ? null : fromCents(change.oldPriceCents),
        startDate: null,
        endDate: change.date,
        isCurrent: false,
        startKnown: false,
        endKnown: true,
        gapBefore: true,
      });
    } else {
      open.endDate = change.date;
      open.endKnown = true;
      periods.push(open);
    }
    open = {
      packageLabel: change.newPackage,
      priceCents: change.newPriceCents,
      price: change.newPriceCents === null ? null : fromCents(change.newPriceCents),
      startDate: change.date,
      endDate: null,
      isCurrent: false,
      startKnown: true,
      endKnown: false,
      gapBefore: false,
    };
  }
  if (open !== null) {
    // The current period always matches the profile. When the last
    // recorded change moved the customer to a different package than
    // the profile now shows, the record is silent about when the
    // current package began.
    if (currentLabel && packageKey(open.packageLabel) !== packageKey(currentLabel)) {
      open.endDate = null;
      open.endKnown = false;
      periods.push(open);
      periods.push({
        packageLabel: currentLabel,
        priceCents: currentPriceCents,
        price: currentPriceCents === null ? null : fromCents(currentPriceCents),
        startDate: null,
        endDate: null,
        isCurrent: true,
        startKnown: false,
        endKnown: false,
        gapBefore: true,
      });
    } else {
      if (currentLabel) open.packageLabel = currentLabel;
      if (currentPriceCents !== null) {
        open.priceCents = currentPriceCents;
        open.price = fromCents(currentPriceCents);
      }
      open.isCurrent = true;
      periods.push(open);
    }
  } else if (currentLabel) {
    // No recorded changes at all: the one period is the current
    // package, whose start the record never states.
    periods.push({
      packageLabel: currentLabel,
      priceCents: currentPriceCents,
      price: currentPriceCents === null ? null : fromCents(currentPriceCents),
      startDate: null,
      endDate: null,
      isCurrent: true,
      startKnown: false,
      endKnown: false,
      gapBefore: false,
    });
  }
  // Newest first: the current period at the top.
  const segments = periods.reverse();
  return { segments, undatedCount: undated.length, totalChanges };
}

const defaultFormatAmount = (value) => `PKR ${String(value ?? '')}`;

// Plan 601 — labels object: the app passes t('prv_ph_*') values; every
// entry defaults to the exact English string this module used to
// hardcode, so existing callers are unchanged. The module never
// imports t(). The lowercase / capitalized pairs (price / Price,
// since / Since) are separate keys by exact string, never folded
// (Trap 6: dedup by exact string only).
const DEFAULT_LABELS = {
  notRecordedPkg: 'Package not recorded',
  priceNotRecorded: 'price not recorded',
  priceMonth: '{amount}/month',
  since: 'since {date}',
  sinceNotRecorded: 'since (start not recorded)',
  startNotRecorded: '(start not recorded)',
  endNotRecorded: '(end not recorded)',
  dates: '{start} to {end}',
  currentSuffix: ' (current)',
  unavailable: 'Package history unavailable.',
  noHistory: 'No package history recorded.',
  undatedOne: '1 package change without a recorded date.',
  undatedMany: '{count} package changes without a recorded date.',
  priceNotRecordedCap: 'Price not recorded',
  sinceCap: 'Since {date}',
  sinceNotRecordedCap: 'Since (start not recorded)',
  current: 'Current',
  gap: 'Gap in the record',
  none: 'No package or monthly selling-rate changes have been recorded.',
  heading: 'Package history',
  explainer: 'Every package this customer has been on, with the dates and the price at the time — from the package changes already recorded on the profile. This view sets no package and re-prices nothing; a package is only changed through the profile Edit form.',
};

const fill = (template, params = {}) =>
  String(template ?? '').replaceAll(
    /\{(\w+)\}/g,
    // Own values only: a label template naming {constructor} or
    // {toString} must never expand to an inherited function.
    (match, name) => (Object.prototype.hasOwnProperty.call(params, name) ? (params[name] ?? match) : match),
  );

function resolveLabels(labels) {
  const out = { ...DEFAULT_LABELS };
  if (labels && typeof labels === 'object' && !Array.isArray(labels)) {
    for (const key of Object.keys(DEFAULT_LABELS)) {
      if (typeof labels[key] === 'string' && labels[key] !== '') out[key] = labels[key];
    }
  }
  return out;
}

// A segment handed in from outside this module may carry damaged
// figures: only a finite, non-negative price and a strict calendar
// date are ever shown; anything else reads as not recorded.
function segmentPriceCents(segment) {
  const cents = segment?.priceCents;
  return typeof cents === 'number' && Number.isFinite(cents) && cents >= 0 ? cents : null;
}

function segmentDay(value) {
  return validPackageHistoryDay(typeof value === 'string' ? value : '');
}

function undatedLine(count, labels) {
  return count === 1
    ? labels.undatedOne
    : fill(labels.undatedMany, { count });
}

// One period in plain words, for text summaries and CSV rows.
export function packageHistorySegmentText(segment, formatAmount = defaultFormatAmount, labels) {
  const L = resolveLabels(labels);
  if (!segment || typeof segment !== 'object') return '';
  const format = typeof formatAmount === 'function' ? formatAmount : defaultFormatAmount;
  const label = text(segment.packageLabel) || L.notRecordedPkg;
  const cents = segmentPriceCents(segment);
  const price = cents === null ? L.priceNotRecorded : fill(L.priceMonth, { amount: format(fromCents(cents)) });
  const startDate = segmentDay(segment.startDate);
  const endDate = segmentDay(segment.endDate);
  const dates = segment.isCurrent
    ? (startDate ? fill(L.since, { date: startDate }) : L.sinceNotRecorded)
    : (fill(L.dates, {
      start: startDate || L.startNotRecorded,
      end: endDate || L.endNotRecorded,
    }));
  const current = segment.isCurrent ? L.currentSuffix : '';
  return `${label} — ${price}, ${dates}${current}`;
}

// The whole view in plain words, newest first.
export function packageHistoryViewText(view, formatAmount = defaultFormatAmount, labels) {
  const L = resolveLabels(labels);
  if (!view || typeof view !== 'object') return L.unavailable;
  const segments = Array.isArray(view.segments) ? view.segments : [];
  if (segments.length === 0) return L.noHistory;
  const parts = segments.map((segment) => packageHistorySegmentText(segment, formatAmount, labels));
  if (view.undatedCount > 0) {
    parts.push(undatedLine(view.undatedCount, L));
  }
  return parts.join(' ');
}

// The read-only history section for the profile. currentPackage is
// { label, price } from the profile itself; formatAmount formats a
// monthly amount in PKR. No form, no button: the view sets no
// package and re-prices nothing.
export function packageHistoryViewSectionHtml(customer, currentPackage = {}, formatAmount = defaultFormatAmount, labels) {
  const L = resolveLabels(labels);
  const format = typeof formatAmount === 'function' ? formatAmount : defaultFormatAmount;
  const history = Array.isArray(customer?.packageHistory) ? customer.packageHistory : [];
  const view = packageHistorySegmentsFor({
    packageHistory: history,
    currentPackageLabel: currentPackage?.label,
    currentPackagePrice: currentPackage?.price,
  });
  const rows = view.segments.map((segment) => {
    const label = text(segment.packageLabel) || L.notRecordedPkg;
    const cents = segmentPriceCents(segment);
    const price = cents === null
      ? L.priceNotRecordedCap
      : fill(L.priceMonth, { amount: escapeHtml(format(fromCents(cents))) });
    const startDate = segmentDay(segment.startDate);
    const endDate = segmentDay(segment.endDate);
    const dates = segment.isCurrent
      ? (startDate ? fill(L.sinceCap, { date: escapeHtml(startDate) }) : L.sinceNotRecordedCap)
      : (fill(L.dates, {
        start: startDate ? escapeHtml(startDate) : L.startNotRecorded,
        end: endDate ? escapeHtml(endDate) : L.endNotRecorded,
      }));
    const current = segment.isCurrent ? ` <span class="phv-current">${escapeHtml(L.current)}</span>` : '';
    const gap = segment.gapBefore ? ` <span class="phv-gap">${escapeHtml(L.gap)}</span>` : '';
    return `<li><span class="phv-package">${escapeHtml(label)}</span> <span class="phv-price">${price}</span> <span class="phv-dates">${dates}</span>${current}${gap}</li>`;
  }).join('');
  const list = rows
    ? `<ul id="phvList" class="phv-list">${rows}</ul>`
    // Plan 509 — the view section is the profile's only package-history
    // list, so its empty state carries the one pinned empty-state
    // wording: the static section's text, which the plan quotes.
    : `<p class="phv-none">${escapeHtml(L.none)}</p>`;
  const undated = view.undatedCount > 0
    ? `<p class="phv-undated">${escapeHtml(undatedLine(view.undatedCount, L))}</p>`
    : '';
  const summary = view.segments.length > 0
    ? `<p class="phv-summary">${escapeHtml(packageHistoryViewText(view, format, labels))}</p>`
    : '';
  return `<section class="profile-package-history" aria-label="${escapeHtml(L.heading)}"><h4>${escapeHtml(L.heading)}</h4><p class="phv-explainer">${escapeHtml(L.explainer)}</p>${list}${undated}${summary}</section>`;
}
