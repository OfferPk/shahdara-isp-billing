/**
 * business-mashir.js — Business Khooji (AI business advisor) pure core.
 *
 * Chief faisla 2026-12-29: no paid key. Chief's own Google Gemini Pro
 * account key, entered in the app like Music Downloader, tested and saved
 * on the phone only (gemini-keys.js store, localStorage `aiGeminiKeys`).
 * Billing is not a condition; the Free/Pro limits are written plainly in
 * the UI. Only aggregate numbers ever leave the phone.
 *
 * Privacy is structural, not a promise: buildBusinessMashirAggregate()
 * reads the ledger but copies ONLY whitelisted aggregate numbers into the
 * payload. Customer name / phone / address / CNIC / one customer's amount
 * are never read into the payload object, so they cannot be sent. The
 * test suite proves pattern-fake names/numbers stay absent.
 *
 * This module is pure (no DOM). Storage and the provider call are
 * injected so tests run against fakes. The key itself never passes
 * through here — callGemini (gemini-keys.js) owns key selection.
 */

export const MASHIR_ADVICE_STORAGE_KEY = 'sisp_business_mashir_advice_v1';
export const MASHIR_ROADMAP_STORAGE_KEY = 'sisp_business_mashir_roadmap_v1';
export const MASHIR_MAX_ROADMAP_STEPS = 20;

// Expense categories are whitelisted (mirrors phase3.js EXPENSE_CATEGORIES)
// so a free-text category typed by hand can never smuggle a name out;
// anything unknown folds into "Other expenses" as a bare total.
export const MASHIR_EXPENSE_CATEGORIES = Object.freeze([
  'Nayatel bill', 'Electricity', 'Salary — Saad', 'Salary — Umair', 'Cable',
  'ONU', 'Routers', 'Charger', 'Repairs', 'OLT', 'Tools',
  'RADIUS server bill', 'Other expenses'
]);

function defaultStorage() {
  if (typeof globalThis === 'undefined') return null;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (value) => Math.round(num(value) * 100) / 100;
const monthOf = (value) => {
  const text = String(value ?? '');
  return /^\d{4}-\d{2}/.test(text) ? text.slice(0, 7) : '';
};

export function mashirMonthKey(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function mashirDayKey(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  return `${mashirMonthKey(d)}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftMonth(month, delta) {
  const [year, mon] = month.split('-').map(Number);
  const d = new Date(year, mon - 1 + delta, 1);
  return mashirMonthKey(d);
}

function monthAge(currentMonth, month) {
  const [cy, cm] = currentMonth.split('-').map(Number);
  const [y, m] = month.split('-').map(Number);
  return (cy - y) * 12 + (cm - m);
}

/**
 * Builds the ONLY payload that may leave the phone: aggregate numbers.
 *
 * Definitions (kept plain so Chief can trust the figures):
 * - billed: sum of bill dueAmount for bills of that month.
 * - collection: cash received in that month (payment date month),
 *   voided receipts excluded — same rule as the dashboard.
 * - baqi (month): that month's bills minus payments recorded on them,
 *   floored at zero per bill, then summed.
 * - totalBaqaya: the dashboard's own total-due figure when the caller
 *   passes it (includes manual baqaya, matches the KPI card exactly);
 *   otherwise the sum of every bill's remaining balance.
 * - munafa: collection minus expenses for the month (cash basis);
 *   negative means nuqsan. expectedPackageProfit is the dashboard's
 *   estimate when passed.
 * - paid/unpaid/partial: current-month bill counts.
 * - baqayaAge: counts + totals of bills still owing, by bill age.
 *
 * @param {Object} state — ledger state (customers, expenses)
 * @param {Object} [options] — { referenceDate, dashboard, roadmap, previousAdvice, question }
 * @returns {Object} aggregate payload (numbers + month/category/step text only)
 */
export function buildBusinessMashirAggregate(state, options = {}) {
  const referenceDate = options.referenceDate instanceof Date ? options.referenceDate : new Date();
  const currentMonth = mashirMonthKey(referenceDate);
  const previousMonth = shiftMonth(currentMonth, -1);
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  const expenses = Array.isArray(state?.expenses) ? state.expenses : [];

  let active = 0;
  let archived = 0;
  let newThisMonth = 0;
  let leftThisMonth = 0;
  const billed = { current: 0, previous: 0 };
  const collection = { current: 0, previous: 0 };
  const baqi = { current: 0, previous: 0 };
  let allBillsBaqi = 0;
  const billCounts = { paid: 0, partial: 0, unpaid: 0 };
  const ageBuckets = {
    currentMonth: { bills: 0, amount: 0 },
    oneMonthOld: { bills: 0, amount: 0 },
    twoMonthsOld: { bills: 0, amount: 0 },
    threePlusMonthsOld: { bills: 0, amount: 0 }
  };

  for (const customer of customers) {
    const isArchived = customer?.archived === true;
    if (isArchived) archived += 1;
    else active += 1;
    if (monthOf(customer?.connectionDate) === currentMonth) newThisMonth += 1;
    const churn = monthOf(customer?.cancellationDate)
      || (isArchived ? monthOf(customer?.archivedAt) : '');
    if (churn === currentMonth) leftThisMonth += 1;

    const bills = Array.isArray(customer?.bills) ? customer.bills : [];
    for (const bill of bills) {
      const billMonth = monthOf(bill?.month);
      const due = Math.max(0, num(bill?.dueAmount));
      let paidOnBill = 0;
      const payments = Array.isArray(bill?.payments) ? bill.payments : [];
      for (const payment of payments) {
        if (payment?.voided === true) continue;
        const amount = num(payment?.amount);
        paidOnBill += amount;
        const payMonth = monthOf(payment?.date);
        if (payMonth === currentMonth) collection.current += amount;
        else if (payMonth === previousMonth) collection.previous += amount;
      }
      const remaining = Math.max(0, due - paidOnBill);
      // Archived roster is out of billed/baqi/counts/age (same population
      // as the analytics); cash actually received still counted above.
      if (isArchived) continue;
      allBillsBaqi += remaining;
      if (billMonth === currentMonth) {
        billed.current += due;
        baqi.current += remaining;
        if (due > 0) {
          if (paidOnBill >= due) billCounts.paid += 1;
          else if (paidOnBill > 0) billCounts.partial += 1;
          else billCounts.unpaid += 1;
        }
      } else if (billMonth === previousMonth) {
        billed.previous += due;
        baqi.previous += remaining;
      }
      if (remaining > 0 && billMonth) {
        const age = monthAge(currentMonth, billMonth);
        const bucket = age <= 0 ? ageBuckets.currentMonth
          : age === 1 ? ageBuckets.oneMonthOld
            : age === 2 ? ageBuckets.twoMonthsOld
              : ageBuckets.threePlusMonthsOld;
        bucket.bills += 1;
        bucket.amount += remaining;
      }
    }
  }

  const expenseByCategory = {};
  const expenseTotal = { current: 0, previous: 0 };
  for (const expense of expenses) {
    const expMonth = monthOf(expense?.date);
    if (expMonth !== currentMonth && expMonth !== previousMonth) continue;
    const amount = num(expense?.amount);
    if (expMonth === currentMonth) {
      expenseTotal.current += amount;
      const category = MASHIR_EXPENSE_CATEGORIES.includes(expense?.category)
        ? expense.category
        : 'Other expenses';
      expenseByCategory[category] = round2((expenseByCategory[category] ?? 0) + amount);
    } else {
      expenseTotal.previous += amount;
    }
  }

  const dashboard = options.dashboard && typeof options.dashboard === 'object' ? options.dashboard : null;
  const totalBaqaya = dashboard && Number.isFinite(Number(dashboard.totalDue))
    ? round2(dashboard.totalDue)
    : round2(allBillsBaqi);
  const expectedPackageProfit = dashboard && Number.isFinite(Number(dashboard.expectedMonthlyPackageProfit))
    ? round2(dashboard.expectedMonthlyPackageProfit)
    : null;

  const roadmapSteps = Array.isArray(options.roadmap) ? options.roadmap : [];
  const roadmap = {
    doneCount: roadmapSteps.filter((step) => step?.done === true).length,
    pendingCount: roadmapSteps.filter((step) => step?.done !== true).length,
    steps: roadmapSteps.slice(0, MASHIR_MAX_ROADMAP_STEPS).map((step) => ({
      text: String(step?.text ?? '').slice(0, 200),
      done: step?.done === true
    }))
  };

  const payload = {
    kind: 'business-mashir-aggregate-v1',
    currency: 'PKR',
    currentMonth,
    previousMonth,
    customers: {
      total: customers.length,
      active,
      archived,
      newThisMonth,
      leftThisMonth
    },
    billed: { current: round2(billed.current), previous: round2(billed.previous) },
    collection: { current: round2(collection.current), previous: round2(collection.previous) },
    baqi: { current: round2(baqi.current), previous: round2(baqi.previous), total: totalBaqaya },
    collectionRatePercent: billed.current > 0
      ? Math.round((collection.current / billed.current) * 1000) / 10
      : null,
    expenses: {
      current: round2(expenseTotal.current),
      previous: round2(expenseTotal.previous),
      byCategoryCurrent: expenseByCategory
    },
    munafa: {
      current: round2(collection.current - expenseTotal.current),
      previous: round2(collection.previous - expenseTotal.previous),
      expectedPackageProfit
    },
    currentMonthBills: billCounts,
    baqayaAge: {
      currentMonth: { bills: ageBuckets.currentMonth.bills, amount: round2(ageBuckets.currentMonth.amount) },
      oneMonthOld: { bills: ageBuckets.oneMonthOld.bills, amount: round2(ageBuckets.oneMonthOld.amount) },
      twoMonthsOld: { bills: ageBuckets.twoMonthsOld.bills, amount: round2(ageBuckets.twoMonthsOld.amount) },
      threePlusMonthsOld: { bills: ageBuckets.threePlusMonthsOld.bills, amount: round2(ageBuckets.threePlusMonthsOld.amount) }
    },
    roadmap
  };

  const previous = options.previousAdvice;
  if (previous && typeof previous === 'object' && typeof previous.mashwara === 'string' && previous.mashwara) {
    payload.previousAdvice = {
      date: String(previous.date ?? '').slice(0, 10),
      mashwara: previous.mashwara.slice(0, 600),
      qadam: String(previous.qadam ?? '').slice(0, 300)
    };
  }
  if (typeof options.question === 'string' && options.question.trim()) {
    payload.question = options.question.trim().slice(0, 500);
  }
  return payload;
}

/**
 * Number-guard for the open question box: a phone number or CNIC typed by
 * hand must never be sent. Detects Pakistani mobiles (03xx…, +92 3xx…)
 * and CNICs (#####-#######-#), with spaces/dashes folded away first, plus
 * any long digit run. Ordinary amounts (230000) and years pass.
 * @returns {{ ok: boolean, reason: string|null }}
 */
export function guardMashirQuestion(text) {
  const raw = String(text ?? '');
  if (/\d{5}-\d{7}-\d/.test(raw)) return { ok: false, reason: 'cnic' };
  const folded = raw.replace(/[\s\-()]/g, '');
  if (/(?:\+?92|0)3\d{9}/.test(folded)) return { ok: false, reason: 'phone' };
  if (/\d{13}/.test(folded)) return { ok: false, reason: 'cnic' };
  if (/\d{10,}/.test(folded)) return { ok: false, reason: 'phone' };
  return { ok: true, reason: null };
}

/**
 * The advisor prompt. Salees Urdu, tajir usool as principles with dukaan /
 * stock misalein — never a claim about a community, never an invented
 * story, never a figure that is not in the payload. JSON-only answer so
 * the app can show mashwara + one qadam + the number it rests on, and
 * save roadmap steps.
 */
export function buildMashirPrompt(payload) {
  const lines = [
    'Aap ek tajurbakaar chhotay ISP ke business khooji hain. Neeche sirf majmooi number diye gaye hain (PKR), kisi ek customer ka naam, number ya raqam nahi hai.',
    'Usool: puranay tajir usool par mashwara dein — udhaar ki hadd, wasooli pehle, kharcha aamdani se bandha, stock aur cash ka farq — dukaan aur stock ki saada misal se samjhayein. Kisi qaum ya giroh ke baaray mein aam daawa na karein. Ghari hui kahani na sunayein. Jo number neeche nahi, woh daawa na karein.',
    'Agar previousAdvice diya hai to wohi baat dobara na kahein; roadmap mein jo step done hai woh ho gaya samjhein, pending par agla qadam dein.',
    'Jawab sirf JSON mein dein, koi aur text nahi:',
    '{"mashwara":"salees Urdu script mein 3 se 5 satar","qadam":"ek saaf agla qadam, ek satar","number":"woh majmooi number jis par mashwara bana","steps":["roadmap step 1","step 2","step 3"]}',
    'steps zyada se zyada 3, har step chhota aur amal ke qabil. Mashwara sirf mashwara hai, faisla malik ka hai — qeemat ya customer badalnay ka hukm na dein, sirf soch dein.'
  ];
  if (payload?.question) {
    lines.push(`Malik ka sawal: ${payload.question}`);
    lines.push('Sawal ka jawab bhi inhi majmooi numberon ki roshni mein dein.');
  }
  lines.push('Majmooi number (JSON):');
  lines.push(JSON.stringify(payload));
  return lines.join('\n');
}

/**
 * Parses the advisor answer. Tolerant: strips code fences, falls back to
 * plain text as the mashwara so a slightly-off answer still helps.
 */
export function parseMashirAdvice(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return { mashwara: '', qadam: '', number: '', steps: [] };
  const unfenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const parsed = JSON.parse(unfenced);
    if (parsed && typeof parsed === 'object') {
      return {
        mashwara: String(parsed.mashwara ?? '').trim().slice(0, 1200),
        qadam: String(parsed.qadam ?? '').trim().slice(0, 400),
        number: String(parsed.number ?? '').trim().slice(0, 300),
        steps: (Array.isArray(parsed.steps) ? parsed.steps : [])
          .map((step) => String(step ?? '').trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 3)
      };
    }
  } catch {
    // fall through to plain text
  }
  return { mashwara: raw.slice(0, 1200), qadam: '', number: '', steps: [] };
}

/* ---------------- provider interface ----------------
 * One shape for every AI provider: { id, ask(promptText) } returning
 * { ok, text } or { ok: false, error }. Gemini is the first provider,
 * riding the existing callGemini key store/rotation. A second provider
 * (another key type) later only adds one factory here — the UI and the
 * aggregate builder never change.
 */
export function createGeminiMashirProvider({ callGeminiFn, storage, fetchFn } = {}) {
  return {
    id: 'gemini',
    async ask(promptText) {
      if (typeof callGeminiFn !== 'function') return { ok: false, error: 'error' };
      const result = await callGeminiFn({
        model: 'gemini-2.5-flash',
        contents: [{ role: 'user', parts: [{ text: String(promptText ?? '') }] }],
        storage,
        fetchFn
      });
      if (!result?.ok) return { ok: false, error: result?.error ?? 'error' };
      if (!String(result.text ?? '').trim()) return { ok: false, error: 'empty' };
      return { ok: true, text: result.text };
    }
  };
}

export const MASHIR_PROVIDER_IDS = Object.freeze(['gemini']);

/* ---------------- local stores (advice + roadmap) ----------------
 * Both live ONLY in localStorage on this phone. They are deliberately
 * NOT added to backupExtras()/createJsonBackup sections: the API key
 * must never travel in a backup, and the advice/roadmap stay with the
 * phone that earned them. A test pins that absence.
 */

function readJson(storage, key) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(storage, key, value) {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadMashirAdvice(storage = defaultStorage()) {
  const parsed = readJson(storage, MASHIR_ADVICE_STORAGE_KEY);
  if (!parsed || typeof parsed !== 'object' || typeof parsed.mashwara !== 'string' || !parsed.mashwara) {
    return null;
  }
  return {
    date: String(parsed.date ?? '').slice(0, 10),
    mashwara: parsed.mashwara.slice(0, 1200),
    qadam: String(parsed.qadam ?? '').slice(0, 400),
    number: String(parsed.number ?? '').slice(0, 300)
  };
}

export function saveMashirAdvice(advice, storage = defaultStorage(), referenceDate = new Date()) {
  const record = {
    date: mashirDayKey(referenceDate),
    mashwara: String(advice?.mashwara ?? '').slice(0, 1200),
    qadam: String(advice?.qadam ?? '').slice(0, 400),
    number: String(advice?.number ?? '').slice(0, 300)
  };
  if (!record.mashwara) return null;
  writeJson(storage, MASHIR_ADVICE_STORAGE_KEY, record);
  return record;
}

/**
 * Roz pehli dafa: true when a key exists and no advice was saved today.
 * The UI shows a ready note then — it never auto-sends, because the
 * preview-confirm step is mandatory (Chief must see the exact payload).
 */
export function mashirDailyAdviceDue(advice, hasKey, referenceDate = new Date()) {
  if (!hasKey) return false;
  return !advice || advice.date !== mashirDayKey(referenceDate);
}

export function loadMashirRoadmap(storage = defaultStorage()) {
  const parsed = readJson(storage, MASHIR_ROADMAP_STORAGE_KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((step) => step && typeof step.text === 'string' && step.text.trim())
    .slice(0, MASHIR_MAX_ROADMAP_STEPS)
    .map((step) => ({ text: step.text.trim().slice(0, 200), done: step.done === true }));
}

export function saveMashirRoadmap(steps, storage = defaultStorage()) {
  const cleaned = (Array.isArray(steps) ? steps : [])
    .filter((step) => step && typeof step.text === 'string' && step.text.trim())
    .slice(0, MASHIR_MAX_ROADMAP_STEPS)
    .map((step) => ({ text: step.text.trim().slice(0, 200), done: step.done === true }));
  writeJson(storage, MASHIR_ROADMAP_STORAGE_KEY, cleaned);
  return cleaned;
}

/** Adds new advisor steps; a step already on the list (done or pending) is never duplicated. */
export function mergeMashirRoadmapSteps(existing, newSteps) {
  const steps = loadMashirRoadmapShape(existing);
  const seen = new Set(steps.map((step) => step.text.toLocaleLowerCase()));
  for (const text of Array.isArray(newSteps) ? newSteps : []) {
    const cleaned = String(text ?? '').trim().slice(0, 200);
    if (!cleaned || seen.has(cleaned.toLocaleLowerCase())) continue;
    if (steps.length >= MASHIR_MAX_ROADMAP_STEPS) break;
    steps.push({ text: cleaned, done: false });
    seen.add(cleaned.toLocaleLowerCase());
  }
  return steps;
}

function loadMashirRoadmapShape(steps) {
  return (Array.isArray(steps) ? steps : [])
    .filter((step) => step && typeof step.text === 'string' && step.text.trim())
    .slice(0, MASHIR_MAX_ROADMAP_STEPS)
    .map((step) => ({ text: step.text.trim().slice(0, 200), done: step.done === true }));
}

/** Chief ticks a step himself — the app never ticks on its own. */
export function toggleMashirRoadmapStep(steps, index) {
  const cleaned = loadMashirRoadmapShape(steps);
  if (!Number.isInteger(index) || index < 0 || index >= cleaned.length) return cleaned;
  cleaned[index] = { ...cleaned[index], done: !cleaned[index].done };
  return cleaned;
}

/**
 * Local chart data: the app draws CSS bars from the real aggregate
 * numbers itself — Gemini never makes a picture, so a bar can never
 * carry a wrong figure. Money bars share one scale; customers scale
 * against total customers.
 */
export function mashirChartBars(payload) {
  const collection = num(payload?.collection?.current);
  const baqaya = num(payload?.baqi?.total);
  const munafa = num(payload?.munafa?.current);
  const active = num(payload?.customers?.active);
  const total = num(payload?.customers?.total);
  const moneyMax = Math.max(Math.abs(collection), Math.abs(baqaya), Math.abs(munafa), 1);
  const bar = (id, value, percent) => ({
    id,
    value: round2(value),
    percent: Math.max(0, Math.min(100, Math.round(percent * 10) / 10))
  });
  return [
    bar('collection', collection, (Math.abs(collection) / moneyMax) * 100),
    bar('baqaya', baqaya, (Math.abs(baqaya) / moneyMax) * 100),
    bar('customers', active, total > 0 ? (active / total) * 100 : 0),
    bar('munafa', munafa, (Math.abs(munafa) / moneyMax) * 100)
  ];
}
