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
// Batch 21 P0: "Salary — <naam>" categories NEVER leave with the name —
// every salary entry folds into one majmooi "Salary" total. A breakdown
// cell built from fewer than MASHIR_MIN_BUCKET_BILLS bills/entries can be
// one person's exact amount, so small expense categories fold into
// "Other expenses" and small baqaya-age buckets fold into "otherAge"
// (complementary folding: the residual bucket itself must also reach the
// minimum, otherwise total-minus-named would reveal it by subtraction;
// when even that is impossible the breakdown amount is rok diya jata hai
// — amount: null — rather than sent).
export const MASHIR_EXPENSE_CATEGORIES = Object.freeze([
  'Nayatel bill', 'Electricity', 'Salary — Saad', 'Salary — Umair', 'Cable',
  'ONU', 'Routers', 'Charger', 'Repairs', 'OLT', 'Tools',
  'RADIUS server bill', 'Other expenses'
]);
export const MASHIR_MIN_BUCKET_BILLS = 3;
export const MASHIR_SALARY_CATEGORY = 'Salary';
export const MASHIR_OTHER_CATEGORY = 'Other expenses';

const SALARY_CATEGORY_RE = /^salary(?:\s*[—–\-:]\s*.*)?$/i;

/** Output category for one expense: salary names stripped, unknowns Other. */
function mashirExpenseCategory(rawCategory) {
  const category = String(rawCategory ?? '').trim();
  if (SALARY_CATEGORY_RE.test(category)) return MASHIR_SALARY_CATEGORY;
  return MASHIR_EXPENSE_CATEGORIES.includes(category) ? category : MASHIR_OTHER_CATEGORY;
}

/**
 * Folds breakdown cells smaller than the minimum into the residual cell.
 * cells: [{ key, count, amount, exempt }] — exempt cells (majmooi Salary
 * from 2+ entries: already an aggregate of more than one person) stay
 * named. If the residual still has < minimum entries while named cells
 * remain, the smallest named cell folds too (complementary suppression),
 * so the residual can never be derived by subtraction. Returns
 * { named: Map key->amount, residual: {count, amount|null} } where a null
 * residual amount means "rok diya" (too few entries to show safely).
 */
function foldSmallCells(cells, residualKey) {
  const named = new Map();
  let residualCount = 0;
  let residualAmount = 0;
  const foldable = [];
  for (const cell of cells) {
    if (cell.key === residualKey || (!cell.exempt && cell.count < MASHIR_MIN_BUCKET_BILLS)) {
      residualCount += cell.count;
      residualAmount += cell.amount;
    } else {
      named.set(cell.key, cell);
      if (!cell.exempt) foldable.push(cell);
    }
  }
  foldable.sort((a, b) => a.count - b.count || a.amount - b.amount);
  // Aakhri raasta: exempt cell (majmooi Salary) bhi mil jaye, warna
  // total-minus-Salary se chhoti category ki raqam khul jayegi.
  const exemptFoldable = [...named.values()].filter((cell) => cell.exempt);
  while (residualCount > 0 && residualCount < MASHIR_MIN_BUCKET_BILLS
      && (foldable.length || exemptFoldable.length)) {
    const cell = foldable.length ? foldable.shift() : exemptFoldable.shift();
    named.delete(cell.key);
    residualCount += cell.count;
    residualAmount += cell.amount;
  }
  const residualShown = residualCount >= MASHIR_MIN_BUCKET_BILLS;
  return {
    named,
    residual: {
      count: residualCount,
      amount: residualCount === 0 ? 0 : (residualShown ? round2(residualAmount) : null)
    }
  };
}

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

  const expenseCells = new Map(); // output category -> { key, count, amount }
  const expenseTotal = { current: 0, previous: 0 };
  for (const expense of expenses) {
    const expMonth = monthOf(expense?.date);
    if (expMonth !== currentMonth && expMonth !== previousMonth) continue;
    const amount = num(expense?.amount);
    if (expMonth === currentMonth) {
      expenseTotal.current += amount;
      const category = mashirExpenseCategory(expense?.category);
      const cell = expenseCells.get(category) ?? { key: category, count: 0, amount: 0 };
      cell.count += 1;
      cell.amount += amount;
      expenseCells.set(category, cell);
    } else {
      expenseTotal.previous += amount;
    }
  }
  // Majmooi Salary (2+ entries = more than one person) stays named even
  // under the minimum; a single salary entry is one person's pay and
  // folds into Other like any other small cell.
  for (const cell of expenseCells.values()) {
    cell.exempt = cell.key === MASHIR_SALARY_CATEGORY && cell.count >= 2;
  }
  const foldedExpenses = foldSmallCells([...expenseCells.values()], MASHIR_OTHER_CATEGORY);
  const expenseByCategory = {};
  for (const cell of foldedExpenses.named.values()) {
    expenseByCategory[cell.key] = round2(cell.amount);
  }
  if (foldedExpenses.residual.count > 0 && foldedExpenses.residual.amount !== null) {
    expenseByCategory[MASHIR_OTHER_CATEGORY] = foldedExpenses.residual.amount;
  }
  const expenseBreakdownSuppressed = foldedExpenses.residual.count > 0
    && foldedExpenses.residual.amount === null;

  const dashboard = options.dashboard && typeof options.dashboard === 'object' ? options.dashboard : null;
  const totalBaqaya = dashboard && Number.isFinite(Number(dashboard.totalDue))
    ? round2(dashboard.totalDue)
    : round2(allBillsBaqi);
  const expectedPackageProfit = dashboard && Number.isFinite(Number(dashboard.expectedMonthlyPackageProfit))
    ? round2(dashboard.expectedMonthlyPackageProfit)
    : null;

  // Ek hi guard har bheji janay wali text par: sawal, roadmap step aur
  // purana mashwara — jo text phone/CNIC jaisa lage woh payload mein
  // jata hi nahi, aur privacyDropped preview mein saaf dikhta hai ke
  // kuch roka gaya (bina woh text dikhaye).
  const privacyDropped = [];
  const roadmapSteps = (Array.isArray(options.roadmap) ? options.roadmap : [])
    .slice(0, MASHIR_MAX_ROADMAP_STEPS)
    .map((step) => ({ text: String(step?.text ?? '').slice(0, 200), done: step?.done === true }))
    .filter((step) => {
      if (!step.text.trim()) return false;
      if (!guardMashirQuestion(step.text).ok) {
        if (!privacyDropped.includes('roadmapStep')) privacyDropped.push('roadmapStep');
        return false;
      }
      return true;
    });
  const roadmap = {
    doneCount: roadmapSteps.filter((step) => step.done).length,
    pendingCount: roadmapSteps.filter((step) => !step.done).length,
    steps: roadmapSteps
  };

  // Baqaya-age buckets: <3 bills wali bucket ki raqam otherAge mein
  // milti hai (ek bill ki raqam kabhi akeli nahi jati); otherAge bhi
  // <3 reh jaye to complementary fold, warna amount null (rok diya).
  const ageCells = Object.entries(ageBuckets).map(([key, bucket]) => ({
    key, count: bucket.bills, amount: bucket.amount, exempt: false
  }));
  const foldedAge = foldSmallCells(ageCells, 'otherAge');
  const baqayaAge = {};
  for (const [key, bucket] of Object.entries(ageBuckets)) {
    baqayaAge[key] = {
      bills: bucket.bills,
      amount: bucket.bills === 0 ? 0
        : foldedAge.named.has(key) ? round2(bucket.amount) : null
    };
  }
  baqayaAge.otherAge = {
    bills: foldedAge.residual.count,
    amount: foldedAge.residual.amount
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
      byCategoryCurrent: expenseByCategory,
      ...(expenseBreakdownSuppressed ? { byCategorySuppressed: true } : {})
    },
    munafa: {
      current: round2(collection.current - expenseTotal.current),
      previous: round2(collection.previous - expenseTotal.previous),
      expectedPackageProfit
    },
    currentMonthBills: billCounts,
    baqayaAge,
    roadmap
  };

  const previous = options.previousAdvice;
  if (previous && typeof previous === 'object' && typeof previous.mashwara === 'string' && previous.mashwara) {
    const mashwara = previous.mashwara.slice(0, 600);
    const qadam = String(previous.qadam ?? '').slice(0, 300);
    if (guardMashirQuestion(mashwara).ok && guardMashirQuestion(qadam).ok) {
      payload.previousAdvice = {
        date: String(previous.date ?? '').slice(0, 10),
        mashwara,
        qadam
      };
    } else {
      privacyDropped.push('previousAdvice');
    }
  }
  if (typeof options.question === 'string' && options.question.trim()) {
    const question = options.question.trim().slice(0, 500);
    if (guardMashirQuestion(question).ok) payload.question = question;
    else privacyDropped.push('question');
  }
  if (privacyDropped.length) payload.privacyDropped = privacyDropped;
  return payload;
}

/**
 * Folds Urdu/Arabic-Indic digits (۰-۹ U+06F0, ٠-٩ U+0660) and fullwidth
 * digits (０-９) to ASCII so a number typed in Urdu script is checked
 * exactly like one typed in English digits.
 */
export function foldMashirDigits(text) {
  return String(text ?? '').replace(/[٠-٩۰-۹０-９]/g, (ch) => {
    const code = ch.codePointAt(0);
    const digit = code >= 0xFF10 ? code - 0xFF10
      : code >= 0x06F0 ? code - 0x06F0
        : code - 0x0660;
    return String(digit);
  });
}

/**
 * Number-guard for every text that may leave the phone (sawal, roadmap
 * step, purana mashwara — ek hi guard): a phone number or CNIC typed by
 * hand must never be sent. Detects Pakistani mobiles (03xx…, +92 3xx…)
 * and CNICs (#####-#######-#). Urdu/Arabic digits fold first, then
 * spaces, dashes, dots, slashes, brackets, commas and zero-width
 * characters are removed, so 0300.1234567, 0300/1234567,
 * 35202.1234567.1 and zero-width-split numbers are all caught. Ordinary
 * amounts (230000) and years pass.
 * @returns {{ ok: boolean, reason: string|null }}
 */
export function guardMashirQuestion(text) {
  const digitFolded = foldMashirDigits(text);
  if (/\d{5}[-./]\d{7}[-./]\d/.test(digitFolded)) return { ok: false, reason: 'cnic' };
  const folded = digitFolded.replace(/[\s\-().\/\\,_\u200B-\u200D\uFEFF\u00AD\u060C\u066B\u066C]/g, '');
  if (/(?:\+?92|0)3\d{9}/.test(folded)) return { ok: false, reason: 'phone' };
  if (/\d{13}/.test(folded)) return { ok: false, reason: 'cnic' };
  if (/\d{10,}/.test(folded)) return { ok: false, reason: 'phone' };
  return { ok: true, reason: null };
}

/**
 * The same guard over a whole payload, checked again right before
 * sending (preview ke baad payload badla ho to bhi number bahar na jaye).
 * @returns {{ ok: boolean, reason: string|null, field: string|null }}
 */
export function guardMashirPayload(payload) {
  if (!payload || typeof payload !== 'object') return { ok: true, reason: null, field: null };
  const checks = [
    ['question', payload.question],
    ['previousAdvice', payload.previousAdvice?.mashwara],
    ['previousAdvice', payload.previousAdvice?.qadam],
    ...(Array.isArray(payload.roadmap?.steps)
      ? payload.roadmap.steps.map((step) => ['roadmapStep', step?.text])
      : [])
  ];
  for (const [field, text] of checks) {
    if (typeof text !== 'string' || !text) continue;
    const guard = guardMashirQuestion(text);
    if (!guard.ok) return { ok: false, reason: guard.reason, field };
  }
  return { ok: true, reason: null, field: null };
}

/**
 * Last-line defence for the prompt builder: returns a copy of the
 * payload with any guarded text removed, so even a hand-built payload
 * cannot carry a phone/CNIC into the prompt.
 */
export function sanitizeMashirPayloadForSend(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const clean = { ...payload };
  const dropped = new Set(Array.isArray(clean.privacyDropped) ? clean.privacyDropped : []);
  if (typeof clean.question === 'string' && !guardMashirQuestion(clean.question).ok) {
    delete clean.question;
    dropped.add('question');
  }
  if (clean.previousAdvice
      && (!guardMashirQuestion(clean.previousAdvice.mashwara).ok
        || !guardMashirQuestion(clean.previousAdvice.qadam).ok)) {
    delete clean.previousAdvice;
    dropped.add('previousAdvice');
  }
  if (Array.isArray(clean.roadmap?.steps)) {
    const steps = clean.roadmap.steps.filter((step) => guardMashirQuestion(step?.text).ok);
    if (steps.length !== clean.roadmap.steps.length) {
      dropped.add('roadmapStep');
      clean.roadmap = {
        ...clean.roadmap,
        steps,
        doneCount: steps.filter((step) => step?.done === true).length,
        pendingCount: steps.filter((step) => step?.done !== true).length
      };
    }
  }
  if (dropped.size) clean.privacyDropped = [...dropped];
  return clean;
}

/**
 * The advisor prompt. Salees Urdu, tajir usool as principles with dukaan /
 * stock misalein — never a claim about a community, never an invented
 * story, never a figure that is not in the payload. JSON-only answer so
 * the app can show mashwara + one qadam + the number it rests on, and
 * save roadmap steps.
 */
export function buildMashirPrompt(rawPayload) {
  const payload = sanitizeMashirPayloadForSend(rawPayload);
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
      if (!result?.ok) {
        // Error sachai aagay tak: ghalat key (invalid) aur quota khatam
        // ek paighaam mein na ghulay; cooldown tareekh bhi saath jaye.
        const failure = { ok: false, error: result?.error ?? 'error' };
        if (result?.reason) failure.reason = result.reason;
        if (Number.isFinite(result?.cooldownUntil)) failure.cooldownUntil = result.cooldownUntil;
        if (Number.isFinite(result?.httpStatus)) failure.httpStatus = result.httpStatus;
        return failure;
      }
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
