// Plan 16 (Plan 1-100) — New-connection onboarding checklist.
//
// A new connection is set up in several loose steps (enquiry, survey,
// cable, device, credentials, activation, first bill), so a step can be
// skipped and nobody notices until the customer complains. This module
// writes those steps down, per customer, in one fixed order, each ticked
// off with a date and by whom.
//
// Scope fence, stated plainly: this is a checklist ONLY. It never
// changes a billing rule, a package, a lifecycle rule (Plan U keeps the
// journey timeline), a bill, a payment, or a service status. An
// incomplete checklist blocks nothing — it is only visible, on the
// profile and in the pending list, so Saad and the owner always agree
// on which new connections are actually finished.
//
// How the fence is kept in this module:
//   - It is import-free (like contact-preferences.js): the caller
//     supplies every customer and every tick, and the module never
//     reads storage, the clock, or the network, and never mutates an
//     input. A tick date is always caller-supplied, never invented.
//   - The step order is fixed. Tick input in any order still renders
//     in the canonical order, and an unknown step id is dropped,
//     never silently relabelled as a real step.
//   - A date that is not a real YYYY-MM-DD calendar date becomes
//     null, never a guessed date. Ticking without a date or a name
//     still counts as ticked, with the missing field shown as null,
//     so the operator can see what was not recorded.
//   - Clearing a step only clears that step's tick. It never deletes
//     the checklist, and it never touches any other record.
//   - Plan 20 (pending installations queue) is the pending VIEW of
//     this checklist, not a second list: pendingOnboardingList is
//     the function Plan 20 reuses, so there is never a second
//     pending list to drift from this one.

export const ONBOARDING_STEPS = Object.freeze([
  Object.freeze({ id: 'enquiry', label: 'Enquiry' }),
  Object.freeze({ id: 'survey', label: 'Survey / feasibility' }),
  Object.freeze({ id: 'cable', label: 'Cable laid' }),
  Object.freeze({ id: 'device', label: 'Device installed' }),
  Object.freeze({ id: 'credentials', label: 'Credentials issued' }),
  Object.freeze({ id: 'activation', label: 'Service activated' }),
  Object.freeze({ id: 'first_bill', label: 'First bill raised' }),
]);

export const ONBOARDING_STEP_IDS = Object.freeze(
  ONBOARDING_STEPS.map((step) => step.id),
);

function text(value) {
  const raw = typeof value === 'string' ? value
    : (typeof value === 'number' && Number.isFinite(value) ? String(value) : '');
  return raw.normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function foldDigits(value) {
  return String(value ?? '')
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10))
    .replace(/\uFF0D/g, '-');
}

function keyOf(value) { return foldDigits(text(value)).toLowerCase(); }
const PLACEHOLDERS = new Set(['unknown','test','testing','dummy','sample','example','n/a','na','none','null','tbd','placeholder','xxx','-','--','نامعلوم','ٹیسٹ']);
function isPlaceholder(value) { return PLACEHOLDERS.has(keyOf(value)); }


function safeField(source, key) {
  try { return source?.[key]; } catch { return undefined; }
}

function isGone(record) {
  if (!record || typeof record !== 'object') return false;
  const flag = (v) => v === true || v === 1 || (typeof v === 'string' && v.trim().toLowerCase() === 'true');
  if (['deleted','archived','cancelled','canceled','void','optOut','optedOut','opt_out','voided','removed']
    .some((key) => flag(safeField(record, key)))) return true;
  const status = keyOf(safeField(record, 'status') ?? safeField(record, 'state'))
    .replace(/[\s-]+/g, '_').replace(/[^a-z_]+/g, '');
  return ['deleted', 'archived', 'cancelled', 'canceled', 'void', 'voided', 'removed', 'opt_out', 'opted_out'].includes(status);
}

// Plan 601 — labels object: the app passes t('prv_ob_*') values; every
// entry defaults to the exact English string this module used to
// hardcode, so existing callers are unchanged. The module never
// imports t(). Step labels are keyed for the HTML only: ONBOARDING_STEPS
// keeps the canonical English labels, and the CSV still writes those
// (Trap: CSV keeps EN). The Html resolves each step's label — and the
// next step's label — from the labels object by step id.
const STEP_LABEL_KEYS = Object.freeze({
  enquiry: 'stepEnquiry',
  survey: 'stepSurvey',
  cable: 'stepCable',
  device: 'stepDevice',
  credentials: 'stepCredentials',
  activation: 'stepActivation',
  first_bill: 'stepFirstBill',
});

const DEFAULT_LABELS = {
  stepEnquiry: 'Enquiry',
  stepSurvey: 'Survey / feasibility',
  stepCable: 'Cable laid',
  stepDevice: 'Device installed',
  stepCredentials: 'Credentials issued',
  stepActivation: 'Service activated',
  stepFirstBill: 'First bill raised',
  noChecklists: 'No onboarding checklists yet',
  summary: '{complete} of {total} fully onboarded · {pending} pending',
  noChecklist: 'No onboarding checklist',
  complete: 'Complete — all steps done',
  state: '{done} of {total} steps done · next: {next}',
  heading: 'Onboarding checklist — {name}',
  footer: 'An incomplete checklist blocks nothing; it only shows what is still waiting.',
  noPending: 'No pending onboardings',
};

const fill = (template, params = {}) =>
  String(template ?? '').replaceAll(
    /\{(\w+)\}/g,
    (match, name) => (params[name] ?? match),
  );

function resolveLabels(labels) {
  const out = { ...DEFAULT_LABELS };
  if (labels && typeof labels === 'object') {
    for (const [key, value] of Object.entries(labels)) {
      const clean = typeof value === 'string' ? text(value) : '';
      if (clean && !isPlaceholder(clean)) out[key] = clean;
    }
  }
  return out;
}

function stepLabel(stepId, fallback, labels) {
  const key = STEP_LABEL_KEYS[stepId];
  return key && labels[key] ? labels[key] : fallback;
}

// Plan 601 — one step's label in the operator's language, for the
// app's own Html surfaces (the checklist step picker). The CSV keeps
// the canonical English labels from ONBOARDING_STEPS.
export function onboardingStepLabel(stepId, labels) {
  const L = resolveLabels(labels);
  const canonical = ONBOARDING_STEPS.find((step) => step.id === stepId);
  return stepLabel(stepId, canonical ? canonical.label : '', L);
}

function isCompleted(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', '1'].includes(value.trim().toLowerCase()));
}

function foldStepId(value) {
  // camelCase imports (firstBill) name the same step as first_bill.
  return foldDigits(text(value))
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase().replace(/[\s\uFF3F-]+/g, '_');
}

function isOnboardingStepId(value) {
  return ONBOARDING_STEP_IDS.includes(foldStepId(value));
}

// A real calendar date in YYYY-MM-DD form, or null. 2026-02-30 is
// rejected: the Date round-trip must reproduce the same string.
function validDate(value) {
  const raw = foldDigits(text(value)).replace(/\uFF34/g, 'T');
  // An ISO datetime tick keeps its calendar date part.
  const iso = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/.exec(raw);
  const str = iso && +iso[2] <= 23 && +iso[3] <= 59 && +(iso[4] ?? 0) <= 59 ? iso[1] : raw;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const parsed = new Date(`${str}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10) === str ? str : null;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>\"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  const raw = String(value ?? '');
  const str = /^\s*[=+\-@\t\r\uFF1D\uFF0B\uFF0D\uFF20\u2212]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// Re-derive a checklist from whatever shape was stored/passed (ticks,
// steps, or a pending entry wrapping one); stored done/complete/
// percent flags are never trusted over the steps themselves.
function rederiveChecklist(entry) {
  try {
    if (!entry || typeof entry !== 'object' || isGone(entry)) return null;
    const innerRaw = safeField(entry, 'checklist');
    const inner = innerRaw && typeof innerRaw === 'object' ? innerRaw : entry;
    if (isGone(inner)) return null;
    const customerId = text(safeField(inner, 'customerId') ?? safeField(inner, 'id')
      ?? safeField(entry, 'customerId') ?? safeField(entry, 'id'));
    const innerTicks = safeField(inner, 'ticks');
    const innerSteps = safeField(inner, 'steps');
    const entryTicks = safeField(entry, 'ticks');
    const ticks = Array.isArray(innerTicks) ? innerTicks
      : Array.isArray(innerSteps) ? innerSteps
      : Array.isArray(entryTicks) ? entryTicks : [];
    return buildOnboardingChecklist(customerId, ticks);
  } catch { return null; }
}

function dedupeChecklists(checklists) {
  // Duplicate stored rows: the LAST row wins, like a repeated tick
  // and like upsert — an old incomplete row must not shadow it.
  const byKey = new Map();
  for (const entry of Array.isArray(checklists) ? checklists : []) {
    const checklist = rederiveChecklist(entry);
    if (!checklist || !checklist.customerId || isPlaceholder(checklist.customerId)) continue;
    byKey.set(keyOf(checklist.customerId), { entry, checklist });
  }
  return [...byKey.values()];
}

// One normalised tick, or null when the row names no real step.
// A tick may carry completed=false: that is a real, recorded
// unticked state, kept so an explicit untick is not lost.
export function normalizeOnboardingTick(tick) {
  const stepId = foldStepId(tick?.stepId ?? tick?.step ?? tick?.id);
  if (!isOnboardingStepId(stepId)) return null;
  return {
    stepId,
    completed: isCompleted(tick?.completed ?? tick?.done ?? tick?.ticked),
    date: validDate(tick?.date ?? tick?.completedAt ?? tick?.at),
    by: (() => { const by = text(tick?.by ?? tick?.completedBy ?? tick?.staffName); return by && !isPlaceholder(by) ? by : null; })(),
  };
}

// Ticks normalised and returned in canonical step order. A repeated
// step keeps its LAST tick, so re-ticking updates the date/by rather
// than piling up two ticks for one step.
export function normalizeOnboardingTicks(ticks) {
  const byStep = new Map();
  for (const tick of Array.isArray(ticks) ? ticks : []) {
    const normalised = normalizeOnboardingTick(tick);
    if (normalised) byStep.set(normalised.stepId, normalised);
  }
  return ONBOARDING_STEPS.map((step) => byStep.get(step.id) ?? {
    stepId: step.id, completed: false, date: null, by: null,
  });
}

// One checklist for one customer: the same ordered steps for every
// new customer, each with its completion state. done/total,
// progressPercent, complete, and the next uncompleted step are all
// derived from the steps themselves, never stored separately, so the
// summary can never drift from the steps.
export function buildOnboardingChecklist(customerId, ticks) {
  const normalised = normalizeOnboardingTicks(ticks);
  const steps = ONBOARDING_STEPS.map((step, index) => ({
    stepId: step.id,
    label: step.label,
    completed: normalised[index].completed,
    date: normalised[index].date,
    by: normalised[index].by,
  }));
  const done = steps.filter((step) => step.completed).length;
  const next = steps.find((step) => !step.completed) ?? null;
  return {
    customerId: text(customerId),
    steps,
    done,
    total: steps.length,
    complete: done === steps.length,
    progressPercent: Math.round((done / steps.length) * 100),
    nextStepId: next?.stepId ?? null,
    nextStepLabel: next?.label ?? null,
  };
}

// Tick one step (date/by caller-supplied). Returns a NEW checklist;
// the input is never mutated. An unknown step returns the input
// unchanged, never inventing a step.
export function tickOnboardingStep(checklist, stepId, details) {
  const id = foldStepId(stepId);
  if (!isOnboardingStepId(id)) return checklist;
  const base = rederiveChecklist(checklist);
  if (!base) return checklist;
  const ticks = base.steps.map((step) => (step.stepId === id
    ? {
      stepId: step.stepId,
      completed: true,
      date: validDate(details?.date),
      by: (() => { const by = text(details?.by); return by && !isPlaceholder(by) ? by : null; })(),
    }
    : {
      stepId: step.stepId,
      completed: step.completed,
      date: step.date,
      by: step.by,
    }));
  return buildOnboardingChecklist(base.customerId, ticks);
}

// Clear one step's tick (date/by cleared with it). Returns a NEW
// checklist; an unknown step returns the input unchanged.
export function untickOnboardingStep(checklist, stepId) {
  const id = foldStepId(stepId);
  if (!isOnboardingStepId(id)) return checklist;
  const base = rederiveChecklist(checklist);
  if (!base) return checklist;
  const ticks = base.steps.map((step) => (step.stepId === id
    ? { stepId: step.stepId, completed: false, date: null, by: null }
    : {
      stepId: step.stepId,
      completed: step.completed,
      date: step.date,
      by: step.by,
    }));
  return buildOnboardingChecklist(base.customerId, ticks);
}

// Stored ticks for one customer, or [] when none were recorded.
// Stored rows carry customerId; customer records carry id — both
// spellings mean the same customer, so lookups accept either.
export function findOnboardingTicks(checklists, customerId) {
  const id = keyOf(customerId);
  if (!id) return [];
  const rows = (Array.isArray(checklists) ? checklists : [])
    .filter((entry) => !isGone(entry)
      && keyOf(safeField(entry, 'customerId') ?? safeField(entry, 'id')) === id);
  const row = rows[rows.length - 1];
  if (!row) return [];
  return normalizeOnboardingTicks(safeField(row, 'ticks') ?? safeField(row, 'steps') ?? []);
}

// Replace (or add) one customer's stored ticks. Returns a NEW list.
export function upsertOnboardingChecklist(checklists, customerId, ticks) {
  const id = text(customerId);
  if (!id || isPlaceholder(id)) return Array.isArray(checklists) ? checklists.slice() : [];
  const normalised = normalizeOnboardingTicks(ticks);
  const list = (Array.isArray(checklists) ? checklists : [])
    .filter((entry) => keyOf(safeField(entry, 'customerId') ?? safeField(entry, 'id')) !== keyOf(id));
  list.push({ customerId: id, ticks: normalised });
  return list;
}

// Remove one customer's stored ticks. Returns a NEW list.
export function removeOnboardingChecklist(checklists, customerId) {
  const id = keyOf(customerId);
  if (!id) return Array.isArray(checklists) ? checklists.slice() : [];
  return (Array.isArray(checklists) ? checklists : [])
    .filter((entry) => keyOf(safeField(entry, 'customerId') ?? safeField(entry, 'id')) !== id);
}

// One pending-list entry: a customer plus their checklist. Mohalla
// comes from area or mohalla, whichever the record carries.
export function buildOnboardingEntry(customer, ticks) {
  const checklist = buildOnboardingChecklist(
    customer?.id ?? customer?.customerId, ticks,
  );
  return {
    customerId: checklist.customerId,
    customerName: (() => { const n = text(customer?.name ?? customer?.customerName); return n && !isPlaceholder(n) ? n : checklist.customerId; })(),
    mohalla: (() => { const a = text(customer?.area); if (a && !isPlaceholder(a)) return a; const m = text(customer?.mohalla); return m && !isPlaceholder(m) ? m : ''; })(),
    checklist,
  };
}

// The pending list: incomplete checklists only, sorted by customer
// name A–Z (case-insensitive) then customer id. Complete checklists
// never appear here. This is the list Plan 20 reuses as its pending
// installations view — no second list is built.
export function pendingOnboardingList(entries) {
  // Duplicate rows for one customer: last row wins (see
  // dedupeChecklists), so a completed re-import leaves pending.
  const lastByKey = new Map();
  const unkeyed = [];
  for (const entry of Array.isArray(entries) ? entries : []) {
    const checklist = entry && typeof entry === 'object' ? rederiveChecklist(entry) : null;
    const key = checklist ? keyOf(checklist.customerId) : '';
    if (key) lastByKey.set(key, entry);
    else unkeyed.push(entry);
  }
  const seen = new Set();
  const normalised = [];
  for (const entry of [...unkeyed, ...lastByKey.values()]) {
    if (!entry || typeof entry !== 'object' || isGone(entry)) continue;
    const checklist = rederiveChecklist(entry);
    if (!checklist || checklist.complete) continue;
    const key = keyOf(checklist.customerId) || keyOf(entry.customerName ?? entry.name);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    normalised.push({
      ...entry,
      // Derived figures are re-derived, never trusted from the row.
      done: checklist.done,
      total: checklist.total,
      progressPercent: checklist.progressPercent,
      complete: checklist.complete,
      nextStepId: checklist.nextStepId,
      nextStepLabel: checklist.nextStepLabel,
      customerId: checklist.customerId,
      customerName: (() => { const n = text(entry.customerName ?? entry.name); return n && !isPlaceholder(n) ? n : checklist.customerId; })(),
      mohalla: (() => { const m = text(entry.mohalla); if (m && !isPlaceholder(m)) return m; const a = text(entry.area); return a && !isPlaceholder(a) ? a : ''; })(),
      checklist,
    });
  }
  return normalised
    .sort((a, b) => {
      const byName = (a.customerName || '').localeCompare(b.customerName || '', undefined, { sensitivity: 'base' });
      return byName !== 0 ? byName : (a.customerId || '').localeCompare(b.customerId || '', undefined, { numeric: true, sensitivity: 'base' });
    });
}

export function onboardingSummaryText(checklists, labels) {
  const L = resolveLabels(labels);
  const list = dedupeChecklists(checklists).map(({ checklist }) => checklist);
  const complete = list.filter((entry) => entry.complete).length;
  const pending = list.length - complete;
  if (list.length === 0) return L.noChecklists;
  return fill(L.summary, { complete, total: list.length, pending });
}

export function onboardingChecklistHtml(checklist, customerName, labels) {
  const L = resolveLabels(labels);
  const derived = rederiveChecklist(checklist);
  if (!derived) return `<p class="empty-state">${escapeHtml(L.noChecklist)}</p>`;
  checklist = derived;
  const name = (() => { const n = text(customerName); return n && !isPlaceholder(n) ? n : checklist.customerId; })();
  // Profile Polish F: the li carries a done/pending class so the CSS can
  // pill completed steps green and pending steps neutral — a styling hook
  // only; the mark, label, date and by-line are unchanged.
  const rows = checklist.steps.map((step) => {
    const mark = step.completed ? '✓' : '○';
    const detail = step.completed
      ? [step.date, step.by].filter(Boolean).join(' · ')
      : '';
    return `<li class="${step.completed ? 'onb-done' : 'onb-pending'}">${mark} ${escapeHtml(stepLabel(step.stepId, step.label, L))}${detail ? ` — ${escapeHtml(detail)}` : ''}</li>`;
  }).join('');
  const state = checklist.complete
    ? L.complete
    : fill(L.state, {
      done: checklist.done,
      total: checklist.total,
      next: stepLabel(checklist.nextStepId, checklist.nextStepLabel, L),
    });
  return `<section class="onboarding-checklist"><h4>${escapeHtml(fill(L.heading, { name }))}</h4>`
    + `<p>${escapeHtml(state)} (${checklist.progressPercent}%)</p>`
    + `<ol>${rows}</ol>`
    + `<p>${escapeHtml(L.footer)}</p></section>`;
}

export function onboardingPendingHtml(entries, labels) {
  const L = resolveLabels(labels);
  const pending = pendingOnboardingList(entries);
  if (pending.length === 0) return `<p class="empty-state">${escapeHtml(L.noPending)}</p>`;
  const rows = pending.map((entry) => {
    const mohalla = entry.mohalla ? ` (${escapeHtml(entry.mohalla)})` : '';
    return `<li>${escapeHtml(entry.customerName)}${mohalla} — `
      + `${escapeHtml(fill(L.state, {
        done: entry.checklist.done,
        total: entry.checklist.total,
        next: stepLabel(entry.checklist.nextStepId, entry.checklist.nextStepLabel, L),
      }))}</li>`;
  }).join('');
  return `<ul>${rows}</ul>`;
}

export function onboardingChecklistCsv(checklists) {
  const header = 'customerId,customerName,step,completed,date,by';
  const rows = [];
  for (const { entry, checklist } of dedupeChecklists(checklists)) {
    const name = (() => { const n = text(entry?.customerName ?? entry?.name); return n && !isPlaceholder(n) ? n : checklist.customerId; })();
    for (const step of checklist.steps) {
      rows.push([
        csvCell(checklist.customerId),
        csvCell(name),
        csvCell(step.label),
        step.completed ? 'yes' : 'no',
        csvCell(step.date),
        csvCell(step.by),
      ].join(','));
    }
  }
  return [header, ...rows].join('\n');
}
