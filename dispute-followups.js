// Plan 117 (Plan 101-202) — Dispute follow-up and escalation queue.
//
// A dispute case (Plans 61-65) can be logged and then sit untouched,
// because nothing tracks its next follow-up date or escalates it when
// it goes stale. This module is that queue: one follow-up record per
// open case, carrying the next follow-up date, the owner, the
// escalation step, and the latest note. It is built on existing
// dispute cases only.
//
// The fences, stated plainly:
//   - This module never reads or writes a dispute case. It takes the
//     case list as a caller-supplied input when building the queue,
//     and recording a follow-up touches only the follow-up list:
//     never the case history, never an amount, never an outcome.
//     There is no case type here — a follow-up without an existing
//     case id is just a record waiting for its case, and a resolved
//     case never appears in the queue.
//   - It creates no new case type, changes no dispute outcome, and
//     sends no message automatically. A follow-up is a date and a
//     note for the operator to act on, nothing more.
//   - Dates are strict YYYY-MM-DD calendar dates (2026-02-30 is not
//     a date). Day counts use UTC dates, so timezones never shift
//     an overdue count by a day. Inputs are never mutated, and the
//     module never reads storage, the clock, or the network.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const FOLLOWUP_OPEN_STATUSES = ['open', 'investigating', 'escalated'];

export const ESCALATION_STEPS = [
  'none',
  'reminder',
  'owner_review',
  'final_notice',
];

export const ESCALATION_STEP_LABELS = {
  none: 'No escalation step set',
  reminder: 'Reminder to customer',
  owner_review: 'Owner review',
  final_notice: 'Final notice',
};

function text(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function csvCell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r|%]/.test(s) || s.includes('|')) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Stored-shape helpers (re-audit): validFollowUpDate stays strict and
// pinned; stored records with dot/slash/datetime dates, placeholder
// fields, punctuated steps or canonical-id variants are read
// canonically in the normalize/queue paths.
function foldDigits(value) {
  return value.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}
function isPlaceholder(value) {
  const v = text(value).toLowerCase().replace(/[.!]+$/g, '');
  return ['', '-', '—', 'n/a', 'na', 'null', 'none', 'unknown', 'کوئی نہیں'].includes(v);
}
function realText(...values) {
  for (const v of values) if (!isPlaceholder(v)) return text(v);
  return '';
}
function canonId(value) {
  return text(value).toLowerCase().replace(/\.+$/g, '');
}
function storedDate(value) {
  const v = foldDigits(text(value));
  const m = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ].*)?$/.exec(v);
  if (!m) return null;
  return validFollowUpDate(`${m[1]}-${m[2]}-${m[3]}`);
}
function truthyFlag(value) {
  if (value === true || value === 1) return true;
  return ['true', 'yes', 'haan', '1'].includes(text(value).toLowerCase().replace(/[.!]+$/g, ''));
}
function dayCount(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const n = Number(foldDigits(value).trim());
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

export function validFollowUpDate(value) {
  if (typeof value !== 'string') return null;
  const m = DATE_RE.exec(value.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function daysBetween(fromDate, toDate) {
  const a = storedDate(fromDate);
  const b = storedDate(toDate);
  if (!a || !b) return null;
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Math.round(ms / 86400000);
}

export function normalizeFollowUp(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = realText(raw.id, raw.followUpId);
  const caseId = realText(raw.caseId, raw.disputeCaseId, raw.case_id);
  const owner = realText(raw.owner, raw.assignedTo, raw.ownerName);
  if (!id || !caseId || !owner) return null;
  const nextDate = storedDate(raw.nextFollowUpDate ?? raw.nextDate);
  if (!nextDate) return null;
  const lastRaw = raw.lastFollowUpDate ?? raw.followUpDate ?? null;
  const lastDate = lastRaw === null || lastRaw === '' || isPlaceholder(lastRaw) ? null : storedDate(lastRaw);
  if (lastRaw !== null && lastRaw !== '' && !isPlaceholder(lastRaw) && !lastDate) return null;
  const stepRaw = text(raw.escalationStep ?? raw.step).toLowerCase().replace(/[.!]+$/g, '').replace(/[\s-]+/g, '_');
  const stepSynonyms = { '': 'none', no: 'none', final: 'final_notice', owner: 'owner_review', remind: 'reminder' };
  const escalationStep = stepSynonyms[stepRaw] ?? stepRaw;
  if (!ESCALATION_STEPS.includes(escalationStep)) return null;
  return {
    id,
    caseId,
    customerId: realText(raw.customerId, raw.customer_id),
    owner,
    nextFollowUpDate: nextDate,
    lastFollowUpDate: lastDate,
    escalationStep,
    note: realText(raw.note),
  };
}

export function normalizeFollowUpList(list) {
  if (!Array.isArray(list)) return [];
  const byCase = new Map();
  for (const raw of list) {
    const item = normalizeFollowUp(raw);
    if (!item) continue;
    for (const [key, existing] of byCase) {
      if (canonId(key) === canonId(item.caseId) || canonId(existing.id) === canonId(item.id)) byCase.delete(key);
    }
    byCase.set(item.caseId, item);
  }
  return [...byCase.values()];
}

export function findFollowUp(list, caseId) {
  const key = realText(caseId);
  if (!key) return null;
  return normalizeFollowUpList(list).find((entry) => canonId(entry.caseId) === canonId(key)) ?? null;
}

// Record a follow-up: one record per case, so each open case shows
// exactly one next follow-up date. A second record for the same case
// replaces the first — it updates only the follow-up date, owner,
// step, and note. The case list is never an argument here, so a
// follow-up can never rewrite a case, its history, its amounts, or
// its outcome. A half-formed record leaves the list unchanged.
export function recordFollowUp(list, raw) {
  const item = normalizeFollowUp(raw);
  const base = normalizeFollowUpList(list);
  if (!item) return base;
  const next = base.filter((entry) => canonId(entry.caseId) !== canonId(item.caseId) && canonId(entry.id) !== canonId(item.id));
  next.push(item);
  return next;
}

export function removeFollowUp(list, caseId) {
  const key = realText(caseId);
  if (!key) return normalizeFollowUpList(list);
  return normalizeFollowUpList(list).filter((entry) => canonId(entry.caseId) !== canonId(key));
}

export function followUpsForOwner(list, owner) {
  const key = realText(owner);
  const base = normalizeFollowUpList(list);
  if (!key) return base;
  return base.filter((entry) => canonId(entry.owner) === canonId(key));
}

// Build the queue from caller-supplied open cases and follow-up
// records. Resolved cases never appear. A case with no follow-up
// record shows a null next date — "not set", never an invented
// date. Overdue means the next date is strictly before today;
// a case due today is not overdue. The input lists are never
// mutated, and no case field is ever changed.
export function buildFollowUpQueue(cases, followups, today) {
  const day = storedDate(today);
  if (!day) return [];
  const caseList = Array.isArray(cases) ? cases : [];
  const followList = normalizeFollowUpList(followups);
  const byCase = new Map();
  for (const f of followList) {
    if (!byCase.has(canonId(f.caseId))) byCase.set(canonId(f.caseId), f);
  }
  const queue = [];
  const seenCases = new Set();
  for (const c of caseList) {
    if (!c || typeof c !== 'object') continue;
    const cleanStatus = (v) => text(v).toLowerCase().replace(/[.!]+$/g, '').replace(/[\s-]+/g, '_');
    const gone = ['resolved', 'closed', 'done', 'cancelled', 'canceled', 'deleted', 'archived'];
    if (gone.includes(cleanStatus(c.status)) || gone.includes(cleanStatus(c.state))) continue;
    const status = FOLLOWUP_OPEN_STATUSES.includes(cleanStatus(c.status)) ? cleanStatus(c.status) : cleanStatus(c.state);
    if (!FOLLOWUP_OPEN_STATUSES.includes(status)) continue;
    const caseId = realText(c.id, c.caseId);
    if (!caseId || seenCases.has(canonId(caseId))) continue;
    seenCases.add(canonId(caseId));
    const f = byCase.get(canonId(caseId)) ?? null;
    const nextDate = f ? f.nextFollowUpDate : null;
    const overdueDays = nextDate ? daysBetween(nextDate, day) : null;
    queue.push({
      caseId,
      customerId: realText(c.customerId, c.customer_id),
      customerName: realText(c.customerName, c.name),
      billId: realText(c.billId, c.originalBillId),
      reason: realText(c.reason),
      status,
      owner: f ? f.owner : '',
      nextFollowUpDate: nextDate,
      lastFollowUpDate: f ? f.lastFollowUpDate : null,
      escalationStep: f ? f.escalationStep : 'none',
      note: f ? f.note : '',
      overdue: overdueDays !== null && overdueDays > 0,
      daysOverdue: overdueDays !== null && overdueDays > 0 ? overdueDays : 0,
    });
  }
  queue.sort((a, b) => a.caseId.localeCompare(b.caseId));
  return queue;
}

// Overdue cases only, most overdue first; ties break by case id
// so the list is stable and the oldest unresolved case surfaces
// first. Never invents a date: a case with no next date is not
// overdue and never appears here.
export function escalationList(queue) {
  const list = (Array.isArray(queue) ? queue : []).filter((entry) => entry && (truthyFlag(entry.overdue) || dayCount(entry.daysOverdue) > 0));
  list.sort((a, b) => (dayCount(b.daysOverdue) - dayCount(a.daysOverdue)) || text(a.caseId).localeCompare(text(b.caseId)));
  return list;
}

export function buildFollowUpSummary(queue) {
  const list = Array.isArray(queue) ? queue : [];
  const overdue = list.filter((entry) => truthyFlag(entry.overdue) || dayCount(entry.daysOverdue) > 0);
  const unset = list.filter((entry) => !entry.nextFollowUpDate || isPlaceholder(entry.nextFollowUpDate));
  return {
    openCases: list.length,
    overdueCases: overdue.length,
    mostOverdueDays: overdue.length
      ? Math.max(...overdue.map((entry) => (dayCount(entry.daysOverdue) > 0 ? dayCount(entry.daysOverdue) : 0)))
      : 0,
    withoutNextDate: unset.length,
  };
}

export function followUpSummaryText(summary) {
  const s = summary ?? { openCases: 0, overdueCases: 0, mostOverdueDays: 0, withoutNextDate: 0 };
  return `${s.openCases} open case(s) in the follow-up queue, ${s.overdueCases} overdue`
    + (s.overdueCases ? ` (most overdue ${s.mostOverdueDays} day(s))` : '')
    + `, ${s.withoutNextDate} without a next follow-up date set.`;
}

function queueRowHtml(entry) {
  const next = entry.nextFollowUpDate ?? 'Not set';
  const overdue = entry.overdue ? ` — OVERDUE by ${entry.daysOverdue} day(s)` : '';
  const step = ESCALATION_STEP_LABELS[entry.escalationStep] ?? entry.escalationStep;
  return `<p><strong>${escapeHtml(entry.caseId)}</strong> — ${escapeHtml(entry.customerName || entry.customerId)}`
    + ` — next follow-up: ${escapeHtml(next)}${escapeHtml(overdue)} — owner: ${escapeHtml(entry.owner || 'Not set')}`
    + ` — step: ${escapeHtml(step)}${entry.note ? ` — note: ${escapeHtml(entry.note)}` : ''}</p>`;
}

export function followUpHtml(queue) {
  const list = Array.isArray(queue) ? queue : [];
  if (!list.length) return '<p>No open dispute cases in the follow-up queue.</p>';
  return list.map(queueRowHtml).join('');
}

export function followUpCsv(queue) {
  const list = Array.isArray(queue) ? queue : [];
  const head = 'case_id,customer_id,customer_name,bill_id,reason,status,owner,next_follow_up_date,last_follow_up_date,escalation_step,overdue,days_overdue,note';
  const rows = list.map((entry) => [
    entry.caseId,
    entry.customerId,
    entry.customerName,
    entry.billId,
    entry.reason,
    entry.status,
    entry.owner,
    entry.nextFollowUpDate ?? '',
    entry.lastFollowUpDate ?? '',
    entry.escalationStep,
    entry.overdue ? 'yes' : 'no',
    entry.daysOverdue,
    entry.note,
  ].map(csvCell).join(','));
  return [head, ...rows].join('\n');
}

export function followUpFilename() {
  return 'dispute-followups.csv';
}
