// Plan 265 (Plan 203-350) — Vulnerable-customer care plan.
//
// A vulnerable customer is noted for a visit, but there is no dated
// plan of agreed care actions, so each visit starts from scratch.
// This module adds only the missing piece: one care plan per
// vulnerable customer — the customer, the agreed actions, a review
// date, and a note, plus dated follow-up notes and a recorded
// review date when a review happens.
//
// What this module is NOT, stated plainly:
//   - It is not the visit note itself. The Plan 173 visit note
//     only flags vulnerability for a visit; it is neither read
//     nor rewritten here. This module holds the dated plan with
//     actions, and the caller supplies the customer name.
//   - It never changes any customer record, any bill, or any
//     payment. Recording a plan or reviewing one never changes
//     any of those, and this module holds no customer, bill, or
//     payment field beyond the customer name on the plan itself,
//     so there is nothing here that could rewrite one.
//   - A care plan is never edited, only annotated and reviewed.
//     There is no edit function: only record, annotate, review,
//     and remove. A dated follow-up never rewrites the customer,
//     the agreed actions, the review date, or the note, and a
//     review only records the review date and a dated note.
//   - Overdue reviews appear on one list sorted by review date,
//     so the oldest unreviewed plan is always first.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock, or
//     the network, and never mutates an input.
//   - A plan with no id, no customer, no agreed action, no
//     strict review date, or no note is refused outright.
//     Unknown fields are dropped, so a plan can never grow a
//     customer, bill, or payment field.
//   - A duplicate id is never rewritten, and a second plan for
//     the same customer is refused, so one vulnerable customer
//     has exactly one care plan at a time.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const PLACEHOLDERS = new Set(['', 'n/a', 'na', '-', '--', 'not set', 'unknown', 'none', 'null', 'nil', 'tbd', '?', '.']);

function text(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, ' ').replace(/[\u0000-\u0008\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
}

function isPlaceholder(clean) {
  const stripped = clean.toLowerCase().replace(/^[\s()[\]{}.,:;!?'"]+/, '').replace(/[\s()[\]{}.,:;!?'"]+$/, '');
  return PLACEHOLDERS.has(clean.toLowerCase()) || PLACEHOLDERS.has(stripped);
}

function isDeletedFlag(raw) {
  const flag = (v) => v === true || v === 1 || (typeof v === 'string' && /^(yes|true|1|deleted|archived|removed)$/i.test(v.trim()));
  return flag(raw.deleted) || flag(raw.archived) || flag(raw.status);
}

function idText(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? String(value) : '';
  const clean = text(value);
  return isPlaceholder(clean) || /^-?0+$/.test(clean) || /^-\d+$/.test(clean) ? '' : clean;
}

function optText(value) {
  const clean = text(value);
  return isPlaceholder(clean) ? '' : clean;
}

function foldDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

function dateText(value) {
  return foldDigits(text(value)).replace(/^(\d{4})[/.](\d{2})[/.](\d{2})$/, '$1-$2-$3');
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validCarePlanDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function cleanActions(raw) {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const actions = [];
  for (const item of raw) {
    const action = optText(item);
    if (!action || seen.has(action.toLowerCase())) continue;
    seen.add(action.toLowerCase());
    actions.push(action);
  }
  return actions.length ? actions : null;
}

function cleanFollowup(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const date = dateText(raw.date);
  const note = optText(raw.note);
  if (!validCarePlanDate(date) || !note) return null;
  return { date, note };
}

function normalizeEntry(raw) {
  try { return normalizeEntryInner(raw); } catch { return null; }
}

function normalizeEntryInner(raw) {
  if (!raw || typeof raw !== 'object' || isDeletedFlag(raw)) return null;
  const id = idText(raw.id);
  const customer = optText(raw.customer);
  const reviewDate = dateText(raw.reviewDate);
  const note = optText(raw.note);
  if (!id || !customer || !note) return null;
  if (!validCarePlanDate(reviewDate)) return null;
  const actions = cleanActions(raw.actions);
  if (!actions) return null;
  const lastReviewedDate = dateText(optText(raw.lastReviewedDate));
  if (lastReviewedDate && !validCarePlanDate(lastReviewedDate)) return null;
  const seenFollowups = new Set();
  const followups = [];
  if (Array.isArray(raw.followups)) {
    for (const item of raw.followups) {
      const followup = cleanFollowup(item);
      if (!followup) continue;
      const key = `${followup.date}|${followup.note.toLowerCase()}`;
      if (seenFollowups.has(key)) continue;
      seenFollowups.add(key);
      followups.push(followup);
    }
  }
  return { id, customer, actions, reviewDate, note, lastReviewedDate, followups };
}

export function normalizeCarePlanList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenCustomers = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    if (seenIds.has(entry.id.toLowerCase())) continue;
    const key = entry.customer.toLowerCase();
    if (seenCustomers.has(key)) continue;
    seenIds.add(entry.id.toLowerCase());
    seenCustomers.add(key);
    out.push(entry);
  }
  return out;
}

export function recordCarePlan(list, raw) {
  const clean = normalizeCarePlanList(list);
  const entry = normalizeEntry(raw);
  if (!entry) return clean;
  if (clean.some((item) => item.id.toLowerCase() === entry.id.toLowerCase())) return clean;
  if (clean.some((item) => item.customer.toLowerCase() === entry.customer.toLowerCase())) return clean;
  return [...clean, entry];
}

export function removeCarePlan(list, id) {
  const clean = normalizeCarePlanList(list);
  const wanted = idText(id).toLowerCase();
  if (!wanted) return clean;
  return clean.filter((item) => item.id.toLowerCase() !== wanted);
}

export function findCarePlan(list, id) {
  const clean = normalizeCarePlanList(list);
  const wanted = idText(id).toLowerCase();
  if (!wanted) return null;
  return clean.find((item) => item.id.toLowerCase() === wanted) || null;
}

export function addCarePlanNote(list, id, date, note) {
  const clean = normalizeCarePlanList(list);
  const wanted = idText(id).toLowerCase();
  const followup = cleanFollowup({ date, note });
  if (!wanted || !followup) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (item.id.toLowerCase() !== wanted) return item;
    if (item.followups.some((f) => f.date === followup.date && f.note.toLowerCase() === followup.note.toLowerCase())) return item;
    changed = true;
    return { ...item, followups: [...item.followups, followup] };
  });
  return changed ? out : clean;
}

export function reviewCarePlan(list, id, date, note) {
  const clean = normalizeCarePlanList(list);
  const wanted = idText(id).toLowerCase();
  const followup = cleanFollowup({ date, note });
  if (!wanted || !followup) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (item.id.toLowerCase() !== wanted) return item;
    if (item.lastReviewedDate && followup.date < item.lastReviewedDate) return item;
    changed = true;
    const dup = item.followups.some((f) => f.date === followup.date && f.note.toLowerCase() === followup.note.toLowerCase());
    return { ...item, lastReviewedDate: followup.date, followups: dup ? item.followups : [...item.followups, followup] };
  });
  return changed ? out : clean;
}

function compareEntries(a, b) {
  if (a.reviewDate !== b.reviewDate) return a.reviewDate < b.reviewDate ? -1 : 1;
  if (a.customer.toLowerCase() !== b.customer.toLowerCase()) return a.customer.toLowerCase() < b.customer.toLowerCase() ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

export function carePlanSorted(list) {
  return normalizeCarePlanList(list).sort(compareEntries);
}

export function carePlansForCustomer(list, customer) {
  const wanted = optText(customer).toLowerCase();
  if (!wanted) return [];
  return carePlanSorted(list).filter((item) => item.customer.toLowerCase() === wanted);
}

export function overdueCarePlans(list, asOf) {
  const day = dateText(asOf);
  if (!validCarePlanDate(day)) return [];
  return carePlanSorted(list).filter((item) =>
    item.reviewDate < day && !(item.lastReviewedDate && item.lastReviewedDate >= item.reviewDate));
}

export function carePlanCustomers(list) {
  const seen = new Set();
  const out = [];
  for (const item of carePlanSorted(list)) {
    const key = item.customer.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.customer);
  }
  return out;
}

export function carePlanSummaryText(list) {
  const clean = normalizeCarePlanList(list);
  if (!clean.length) return 'No care plans recorded.';
  return `${clean.length} care plan${clean.length === 1 ? '' : 's'} for vulnerable customers.`;
}

export function carePlanText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'No care plan recorded.';
  const actions = clean.actions.join('; ');
  const reviewed = clean.lastReviewedDate ? ` Last reviewed ${clean.lastReviewedDate}.` : '';
  const notes = clean.followups.length
    ? ` Follow-ups: ${clean.followups.map((f) => `${f.date}: ${f.note}`).join('; ')}`
    : '';
  return `${clean.customer} — review by ${clean.reviewDate}. Actions: ${actions.replace(/\.+$/, '')}. Note: ${clean.note.replace(/\.+$/, '')}.${reviewed}${notes}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function carePlanHtml(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '<p>No care plan recorded.</p>';
  return `<p>${escapeHtml(carePlanText(clean))}</p>`;
}

export function carePlanAllHtml(list) {
  const sorted = carePlanSorted(list);
  if (!sorted.length) return '<p>No care plans recorded.</p>';
  return `<ul>${sorted.map((entry) => `<li>${escapeHtml(carePlanText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  let str = String(value ?? '');
  if (/^[=+@|%]/.test(str) && !/^\+?\d[\d\s-]*$/.test(str)) str = `'${str}`;
  else if (/^-/.test(str) && !/^-\d+(\.\d+)?$/.test(str)) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
}

export function carePlanCsv(list) {
  const sorted = carePlanSorted(list);
  const header = ['id', 'customer', 'actions', 'review date', 'last reviewed', 'note', 'follow-ups'];
  const rows = sorted.map((item) => [
    item.id,
    item.customer,
    item.actions.join('; '),
    item.reviewDate,
    item.lastReviewedDate,
    item.note,
    item.followups.map((f) => `${f.date}: ${f.note}`).join('; '),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function carePlanFilename() {
  return 'care-plans.csv';
}
