// SISP-8: Pro-Rata Package Upgrade & Temporary Vacation Hold (Freeze).
//
// Pure helpers for the vacation hold. This module imports nothing, so
// core.js and billing-cycle.js can both use it without a cycle.
//
// Model (flat fields on the customer record, backward compatible):
//   paused             boolean, default false
//   pauseStartDate     'YYYY-MM-DD' | null — first day of the hold
//   autoResumeDate     'YYYY-MM-DD' | null — optional auto-resume day
//   pauseSkippedMonths ['YYYY-MM', ...] — months an automatic billing
//     path skipped because of a hold. Recorded, never backfilled: a
//     skipped month stays unbilled even after the customer resumes, so
//     a frozen customer is never double-billed on resume.
//
// A month is billing-paused when it is recorded as skipped, or when the
// hold is active for it: month >= pause month and (no auto-resume, or
// month < auto-resume month). Months before the pause month are never
// paused, and a hold without a valid start date pauses nothing (the
// edit form rejects that state; billing never silently skips months it
// cannot bound).
//
// Pro-rata upgrades are NOT re-implemented here: the mid-month package
// change calculator (calculatePlanMigrationProration in
// form-validation.js, with the profile save-flow voucher) already exists
// and is pinned by tests. It charges by actual days-in-month rather
// than the spec's /30 shorthand — the more accurate of the two, and the
// preview and the saved voucher agree. SISP-8 wires the freeze into the
// billing paths and adds QA rules covering both the hold and the
// existing pro-rata history entries.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits read as ASCII, and stray
// spaces are ignored, so a hold typed on an Urdu keyboard still holds.
const PAUSE_PLACEHOLDER = /^(?:null|undefined|n\/?a|none|-|—|کوئی نہیں|نامعلوم)[.!؟?]*$/i;
function truthyFlag(v){return v===true||v===1||(typeof v==='string'&&/^(?:true|haan|ہاں)[.!]*$/i.test(v.trim()));}
function pausedWord(v){return typeof v==='string'&&/^(?:paused|on[- ]hold|hold|frozen)[.!]*$/i.test(v.trim());}
function canonicalQueueId(v){return v==null?'':String(v).trim().toLowerCase().replace(/\.+$/,'');}
function normalizePauseText(value) {
  if (typeof value !== 'string') return '';
  const raw = value.trim();
  if (PAUSE_PLACEHOLDER.test(raw)) return '';
  // Dot/slash dates and datetimes read as the same calendar date.
  const dm = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ].*)?$/.exec(raw.replace(/[۰-۹٠-٩]/g,(ch)=>{const c=ch.charCodeAt(0);return String(c>=0x06f0?c-0x06f0:c-0x0660);}));
  if (dm) return `${dm[1]}-${dm[2]}-${dm[3]}`;
  const mm = /^(\d{4})[-/.](0[1-9]|1[0-2])$/.exec(raw);
  if (mm) return `${mm[1]}-${mm[2]}`;
  return raw.replace(/[۰-۹٠-٩]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function isRealCalendarDate(value) {
  const text = normalizePauseText(value);
  if (!DATE_RE.test(text)) return false;
  const [year, month, day] = text.split('-').map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

export function isValidPauseDate(value) {
  return isRealCalendarDate(value);
}

export function isValidPauseMonth(value) {
  return MONTH_RE.test(normalizePauseText(value));
}

function normalizePauseMonth(value) {
  const text = normalizePauseText(value);
  if (MONTH_RE.test(text)) return text;
  return isRealCalendarDate(text) ? text.slice(0, 7) : null;
}

function normalizePauseDate(value) {
  const text = normalizePauseText(value);
  return isRealCalendarDate(text) ? text : null;
}

// Normalize the four hold fields from any stored shape. Unknown or
// corrupt values fall back to the "no hold" defaults, so old saves load
// exactly as before.
export function sanitizePauseFields(customer) {
  const record = customer && typeof customer === 'object' ? customer : {};
  const skipped = Array.isArray(record.pauseSkippedMonths)
    ? [...new Set(record.pauseSkippedMonths.map(normalizePauseMonth).filter(Boolean))].sort()
    : [];
  return {
    paused: truthyFlag(record.paused) || pausedWord(record.status) || pausedWord(record.state),
    pauseStartDate: normalizePauseDate(record.pauseStartDate),
    autoResumeDate: normalizePauseDate(record.autoResumeDate),
    pauseSkippedMonths: skipped
  };
}

// Validate a hold as the profile edit form saves it. Returns an error
// message, or null when the hold is valid. Not paused => always valid.
export function validatePauseFields(fields) {
  const paused = truthyFlag(fields?.paused) || pausedWord(fields?.status) || pausedWord(fields?.state);
  const pauseStartDate = normalizePauseText(fields?.pauseStartDate);
  const autoResumeDate = normalizePauseText(fields?.autoResumeDate);
  if (!paused) return null;
  if (!isValidPauseDate(pauseStartDate)) return 'Set a pause start date for the vacation hold.';
  if (autoResumeDate !== '' && !isValidPauseDate(autoResumeDate)) {
    return 'Auto-resume date is not a valid date.';
  }
  if (isValidPauseDate(autoResumeDate) && autoResumeDate <= pauseStartDate) {
    return 'Auto-resume date must be after the pause start date.';
  }
  return null;
}

function shiftMonth(month, delta) {
  const [year, number] = month.split('-').map(Number);
  const index = year * 12 + number - 1 + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

// Every month in [startMonth, endMonthExclusive). Empty when the range
// is empty or reversed; capped so a corrupt range cannot loop forever.
export function pauseMonthsBetween(startMonth, endMonthExclusive) {
  const months = [];
  const start = normalizePauseMonth(startMonth);
  const end = normalizePauseMonth(endMonthExclusive);
  if (!start || !end) return months;
  let current = start;
  while (current < end && months.length < 120) {
    months.push(current);
    current = shiftMonth(current, 1);
  }
  return months;
}

// True when no new monthly charge may be generated for this customer in
// this month: a recorded skipped month, or a month inside the active
// hold window. A month with an existing bill is handled by the callers
// (existing bills are adopted, never rewritten), so this answers only
// the "may a NEW charge be created" question.
export function isBillingPaused(customer, rawMonth) {
  const month = normalizePauseMonth(rawMonth);
  if (!month) return false;
  const { paused, pauseStartDate, autoResumeDate, pauseSkippedMonths } = sanitizePauseFields(customer);
  if (pauseSkippedMonths.includes(month)) return true;
  if (paused !== true || !pauseStartDate) return false;
  const pauseMonth = pauseStartDate.slice(0, 7);
  if (month < pauseMonth) return false;
  if (autoResumeDate && month >= autoResumeDate.slice(0, 7)) return false;
  return true;
}

// SISP-47: day-level hold state for a given day, shared by the MikroTik
// vacation-hold snippets, the defaulter lock guard, and the profile
// router section. Deliberately separate from isBillingPaused (which is
// month-based): the router cares about exact days.
//   'scheduled' — a hold is recorded but its start date is still ahead;
//   'active'    — today is inside the hold window;
//   'expired'   — an auto-resume date was set and has been reached: the
//     window is over, but the record still says paused, so resuming is
//     an explicit operator action, never a silent flip;
//   'none'      — no hold (including a paused flag without a valid
//     start date, which billing also treats as no hold).
// An unreadable todayStr can prove neither 'scheduled' nor 'expired',
// so the hold reads as 'active' — the safe direction for every consumer
// (a possibly-held customer is never locked and never billed early).
export function vacationHoldState(customer, todayStr) {
  const { paused, pauseStartDate, autoResumeDate } = sanitizePauseFields(customer);
  if (paused !== true || !pauseStartDate) return 'none';
  const today = normalizePauseDate(todayStr);
  if (today) {
    if (today < pauseStartDate) return 'scheduled';
    if (autoResumeDate && today >= autoResumeDate) return 'expired';
  }
  return 'active';
}

// One-line human label for the profile view and header badge.
export function pauseStatusLabel(customer) {
  const { paused, pauseStartDate, autoResumeDate } = sanitizePauseFields(customer);
  if (paused !== true || !pauseStartDate) return 'Not paused';
  if (autoResumeDate) return `Paused since ${pauseStartDate} · auto-resumes ${autoResumeDate}`;
  return `Paused since ${pauseStartDate} · until resumed`;
}

// SISP-186: the Dashboard "Expired Vacation Holds" alert queue. A pure
// derivation over vacationHoldState — the SAME day-level state every
// other consumer (profile router section, MikroTik lock guard) reads —
// so the queue can never disagree with them. Only the exact 'expired'
// state qualifies: the auto-resume date has been reached but the record
// still says paused, so resuming stays an explicit operator action.
// Archived customers are excluded (a disconnected record has no hold to
// resume; unarchive is its own flow). FREE connections are NOT excluded:
// a free line's hold is real for the router even though it never bills
// (SISP-47 pins the same treatment). Read-only: returns row data only,
// never mutates the input records. Order is deterministic — earliest
// auto-resume date first (longest waiting on top), then customerNumber.
export function buildExpiredVacationHoldQueue(customers, todayStr) {
  const list = Array.isArray(customers) ? customers : [];
  const rows = [];
  const seenIds = new Set();
  for (const customer of list) {
    if (!customer || typeof customer !== 'object') continue;
    if (truthyFlag(customer.archived) || truthyFlag(customer.deleted)
      || /^(?:archived|deleted|trashed)[.!]*$/i.test(String(customer.state ?? '').trim())
      || /^(?:archived|deleted|trashed)[.!]*$/i.test(String(customer.status ?? '').trim())) continue;
    const queueId = canonicalQueueId(customer.id);
    if (queueId) {
      if (seenIds.has(queueId)) continue;
      seenIds.add(queueId);
    }
    if (vacationHoldState(customer, todayStr) !== 'expired') continue;
    const { pauseStartDate, autoResumeDate } = sanitizePauseFields(customer);
    rows.push({
      customer,
      id: customer.id,
      customerNumber: customer.customerNumber,
      name: String(customer.name ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ''),
      pauseStartDate,
      autoResumeDate
    });
  }
  rows.sort((a, b) =>
    String(a.autoResumeDate).localeCompare(String(b.autoResumeDate)) ||
    (Number(a.customerNumber) || 0) - (Number(b.customerNumber) || 0));
  return rows;
}

// Months to record as skipped when a hold ends (manual resume): every
// month from the pause month up to — but not including — the resume
// month, minus months that already have a bill (a bill created before
// the pause is legitimate and must never be flagged as a skipped month).
export function pauseSkippedMonthsOnResume(customer, rawResumeMonth) {
  const { paused, pauseStartDate, pauseSkippedMonths } = sanitizePauseFields(customer);
  const resumeMonth = normalizePauseMonth(rawResumeMonth);
  if (paused !== true || !pauseStartDate || !resumeMonth) return pauseSkippedMonths;
  const billedMonths = new Set(
    (Array.isArray(customer?.bills) ? customer.bills : []).map((bill) => normalizePauseMonth(bill?.month) || normalizePauseMonth(bill?.billMonth) || normalizePauseMonth(bill?.billingMonth)).filter(Boolean)
  );
  const newlySkipped = pauseMonthsBetween(pauseStartDate.slice(0, 7), resumeMonth)
    .filter((month) => !billedMonths.has(month));
  return [...new Set([...pauseSkippedMonths, ...newlySkipped])].sort();
}
