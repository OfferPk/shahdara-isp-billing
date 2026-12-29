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

const SALARY_CATEGORY_RE = /^salary(?:\s*[—–\-:]\s*(.*))?$/i;

/**
 * Output category for one expense: salary names stripped, unknowns Other.
 * Batch 22: salary shakhs ki tadaad bhi ginni jati hai (naam kabhi bahar
 * nahi jata, sirf andar distinct gintee ke liye) — ek hi shakhs ki teen
 * salary entries bhi ek shakhs ki tankhwah hai, teen ki majmooi nahi.
 * Bina naam wali "Salary" ek ghair-maloom shakhs ginni jati hai.
 */
function mashirExpenseCategory(rawCategory) {
  const category = String(rawCategory ?? '').trim();
  const salary = SALARY_CATEGORY_RE.exec(category);
  if (salary) {
    const person = String(salary[1] ?? '').trim().toLocaleLowerCase()
      .replace(/\s+/g, ' ').replace(/[.\s]+$/, '');
    return { category: MASHIR_SALARY_CATEGORY, person: person || 'unknown' };
  }
  return {
    category: MASHIR_EXPENSE_CATEGORIES.includes(category) ? category : MASHIR_OTHER_CATEGORY,
    person: null
  };
}

/**
 * Folds breakdown cells smaller than the minimum into the residual cell.
 * cells: [{ key, count, amount, exempt, forceFold, contributors }] —
 * exempt cells (majmooi Salary from 2+ shakhs: already an aggregate of
 * more than one person) stay named; forceFold cells (ek shakhs ki
 * salary, chahe entries kitni bhi hon) hamesha milti hain. Batch 22:
 * hadd entries/bills par nahi, distinct contributors par hai —
 * contributors ek andar ka Set hai (customer index / salary shakhs /
 * expense entry token), kabhi payload mein nahi jata. Ek customer ke
 * teen bill ek hi shakhs ki raqam hai. If the residual still has
 * < minimum distinct contributors while named cells remain, the
 * smallest named cell folds too (complementary suppression), so the
 * residual can never be derived by subtraction. Returns
 * { named: Map, residual: {count, amount|null} } where a null residual
 * amount means "rok diya" (too few contributors to show safely).
 */
function foldSmallCells(cells, residualKey) {
  const effective = (cell) => (cell.contributors ? cell.contributors.size : cell.count);
  const named = new Map();
  let residualCount = 0;
  let residualAmount = 0;
  const residualContributors = new Set();
  let residualHasContributors = false;
  const foldable = [];
  const foldIntoResidual = (cell) => {
    residualCount += cell.count;
    residualAmount += cell.amount;
    if (cell.contributors) {
      residualHasContributors = true;
      for (const token of cell.contributors) residualContributors.add(token);
    }
  };
  for (const cell of cells) {
    if (cell.key === residualKey || cell.forceFold
        || (!cell.exempt && effective(cell) < MASHIR_MIN_BUCKET_BILLS)) {
      foldIntoResidual(cell);
    } else {
      named.set(cell.key, cell);
      if (!cell.exempt) foldable.push(cell);
    }
  }
  const residualEffective = () => (residualHasContributors ? residualContributors.size : residualCount);
  foldable.sort((a, b) => effective(a) - effective(b) || a.amount - b.amount);
  // Aakhri raasta: exempt cell (majmooi Salary) bhi mil jaye, warna
  // total-minus-Salary se chhoti category ki raqam khul jayegi.
  const exemptFoldable = [...named.values()].filter((cell) => cell.exempt);
  while (residualCount > 0 && residualEffective() < MASHIR_MIN_BUCKET_BILLS
      && (foldable.length || exemptFoldable.length)) {
    const cell = foldable.length ? foldable.shift() : exemptFoldable.shift();
    named.delete(cell.key);
    foldIntoResidual(cell);
  }
  const residualShown = residualEffective() >= MASHIR_MIN_BUCKET_BILLS;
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
 * Batch 22 headline suppression: breakdown rokna kaafi nahi tha —
 * baqi.current/total, expenses.current aur munafa.current exact jatay
 * thay, ek unpaid bill ya ek shakhs ki salary headline se khul jati
 * thi. Ab har headline number distinct contributors (customer / salary
 * shakhs / expense entry) par parkha jata hai: ek contributor wali
 * raqam null jati hai (headlineSuppressed mein naam ke saath, taake
 * null zero na samjha jaye), aur subtraction walay saathi number bhi
 * roke jatay hain (munafa = collection − expenses, baqi.total =
 * current + previous + purana, billed − collection ≈ baqi). Chart
 * ke liye forLocalChart sirf phone par dikhanay ke number deta hai —
 * woh payload bhejna mana hai, prompt builder usay rok deta hai.
 *
 * @param {Object} state — ledger state (customers, expenses)
 * @param {Object} [options] — { referenceDate, dashboard, roadmap, previousAdvice, question, forLocalChart }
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
    currentMonth: { bills: 0, amount: 0, contributors: new Set() },
    oneMonthOld: { bills: 0, amount: 0, contributors: new Set() },
    twoMonthsOld: { bills: 0, amount: 0, contributors: new Set() },
    threePlusMonthsOld: { bills: 0, amount: 0, contributors: new Set() }
  };
  // Headline suppression ke distinct contributors — sirf andar ki
  // gintee, index/token kabhi payload mein nahi jata.
  const billedFrom = { current: new Set(), previous: new Set() };
  const collectionFrom = { current: new Set(), previous: new Set() };
  const owingFrom = { current: new Set(), previous: new Set(), other: new Set(), total: new Set() };
  const manualOwingFrom = new Set();

  customers.forEach((customer, customerIndex) => {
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
        if (payMonth === currentMonth) {
          collection.current += amount;
          if (amount !== 0) collectionFrom.current.add(customerIndex);
        } else if (payMonth === previousMonth) {
          collection.previous += amount;
          if (amount !== 0) collectionFrom.previous.add(customerIndex);
        }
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
          billedFrom.current.add(customerIndex);
          if (paidOnBill >= due) billCounts.paid += 1;
          else if (paidOnBill > 0) billCounts.partial += 1;
          else billCounts.unpaid += 1;
        }
      } else if (billMonth === previousMonth) {
        billed.previous += due;
        baqi.previous += remaining;
        if (due > 0) billedFrom.previous.add(customerIndex);
      }
      if (remaining > 0) {
        owingFrom.total.add(customerIndex);
        if (billMonth === currentMonth) owingFrom.current.add(customerIndex);
        else if (billMonth === previousMonth) owingFrom.previous.add(customerIndex);
        else owingFrom.other.add(customerIndex);
      }
      if (remaining > 0 && billMonth) {
        const age = monthAge(currentMonth, billMonth);
        const bucket = age <= 0 ? ageBuckets.currentMonth
          : age === 1 ? ageBuckets.oneMonthOld
            : age === 2 ? ageBuckets.twoMonthsOld
              : ageBuckets.threePlusMonthsOld;
        bucket.bills += 1;
        bucket.amount += remaining;
        bucket.contributors.add(customerIndex);
      }
    }
    // Manual baqaya (dashboard total mein shamil): sirf distinct
    // customer gintee, raqam/note/id kabhi nahi parha jata. Remaining
    // ka andaza entry − adjustments − settlement stamps se hai.
    if (!isArchived && Array.isArray(customer?.manualBaqaya) && customer.manualBaqaya.length) {
      const settledByEntry = new Map();
      for (const bill of bills) {
        for (const payment of Array.isArray(bill?.payments) ? bill.payments : []) {
          if (payment?.voided === true) continue;
          for (const line of Array.isArray(payment?.manualBaqayaSettlements)
            ? payment.manualBaqayaSettlements : []) {
            const entryId = String(line?.entryId ?? '');
            if (entryId) settledByEntry.set(entryId, (settledByEntry.get(entryId) ?? 0) + num(line?.amount));
          }
        }
      }
      let manualRemaining = 0;
      for (const entry of customer.manualBaqaya) {
        const adjusted = (Array.isArray(entry?.adjustments) ? entry.adjustments : [])
          .reduce((sum, adjustment) => sum + Math.max(0, num(adjustment?.amount)), 0);
        manualRemaining += Math.max(0,
          num(entry?.amount) - adjusted - (settledByEntry.get(String(entry?.id ?? '')) ?? 0));
      }
      if (manualRemaining > 0) manualOwingFrom.add(customerIndex);
    }
  });

  const expenseCells = new Map(); // output category -> cell
  const expenseTotal = { current: 0, previous: 0 };
  // Headline gintee: salary entry ka token shakhs hai, baqi har entry
  // apna token — ek shakhs ki kai salary entries ek hi contributor.
  const expenseFrom = { current: new Set(), previous: new Set() };
  expenses.forEach((expense, expenseIndex) => {
    const expMonth = monthOf(expense?.date);
    if (expMonth !== currentMonth && expMonth !== previousMonth) return;
    const amount = num(expense?.amount);
    const { category, person } = mashirExpenseCategory(expense?.category);
    const token = person ? `salary:${person}` : `entry:${expenseIndex}`;
    if (amount !== 0) expenseFrom[expMonth === currentMonth ? 'current' : 'previous'].add(token);
    if (expMonth === currentMonth) {
      expenseTotal.current += amount;
      const cell = expenseCells.get(category)
        ?? { key: category, count: 0, amount: 0, contributors: new Set() };
      cell.count += 1;
      cell.amount += amount;
      cell.contributors.add(token);
      expenseCells.set(category, cell);
    } else {
      expenseTotal.previous += amount;
    }
  });
  // Majmooi Salary (2+ shakhs) stays named even under the minimum;
  // ek shakhs ki salary — entries kitni bhi hon — hamesha Other mein
  // milti hai, Salary naam se kabhi nahi jati.
  for (const cell of expenseCells.values()) {
    if (cell.key !== MASHIR_SALARY_CATEGORY) continue;
    cell.exempt = cell.contributors.size >= 2;
    cell.forceFold = cell.contributors.size < 2;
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
      // Roadmap par structured rok: phone/CNIC ke saath naam/pata
      // shak wala step bhi nahi jata (Chief ne usay abhi preview
      // mein dekha nahi hota). Majmooi raqam wala step chal sakta hai.
      const warnings = mashirQuestionWarnings(step.text);
      if (!guardMashirQuestion(step.text).ok
          || warnings.includes('name') || warnings.includes('address')) {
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

  // Baqaya-age buckets: <3 distinct customer wali bucket ki raqam
  // otherAge mein milti hai (ek customer ke kai bill bhi ek hi ki
  // raqam hai); otherAge bhi <3 reh jaye to complementary fold,
  // warna amount null (rok diya).
  const ageCells = Object.entries(ageBuckets).map(([key, bucket]) => ({
    key, count: bucket.bills, amount: bucket.amount, exempt: false,
    contributors: bucket.contributors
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

  // Headline suppression (Batch 22): ek contributor wali raqam null,
  // subtraction saathi bhi null. forLocalChart sirf phone ke chart ke
  // liye hai — woh payload kabhi bheja nahi jata (prompt rokta hai).
  const localChart = options.forLocalChart === true;
  const headlineSuppressed = [];
  const suppress = (field, condition) => {
    const hit = !localChart && condition;
    if (hit) headlineSuppressed.push(field);
    return hit;
  };
  const single = (set) => set.size === 1;
  const baqiCurrentSuppressed = suppress('baqi.current', single(owingFrom.current));
  const baqiPreviousSuppressed = suppress('baqi.previous', single(owingFrom.previous));
  // baqi.total = current + previous + purana (+ manual): koi hissa ek
  // customer ka ho to total exact rehne se woh subtraction se khul
  // jata hai. Manual baqaya ek customer ka ho aur dashboard total
  // bill-baqaya se alag ho to bhi total roka jata hai.
  const manualInTotal = dashboard && Number.isFinite(Number(dashboard.totalDue))
    && Math.abs(totalBaqaya - round2(allBillsBaqi)) > 0.005;
  const baqiTotalSuppressed = suppress('baqi.total',
    single(owingFrom.total) || baqiCurrentSuppressed || baqiPreviousSuppressed
    || single(owingFrom.other)
    || (manualInTotal && manualOwingFrom.size <= 1));
  const collectionCurrentSuppressed = suppress('collection.current', single(collectionFrom.current));
  const collectionPreviousSuppressed = suppress('collection.previous', single(collectionFrom.previous));
  // billed − collection aam ledger mein baqi ke qareeb hota hai:
  // baqi ya collection ek customer ka ho to billed bhi roka jata hai.
  const billedCurrentSuppressed = suppress('billed.current',
    billedFrom.current.size >= 1
    && (single(billedFrom.current) || baqiCurrentSuppressed || collectionCurrentSuppressed));
  const billedPreviousSuppressed = suppress('billed.previous',
    billedFrom.previous.size >= 1
    && (single(billedFrom.previous) || baqiPreviousSuppressed || collectionPreviousSuppressed));
  const expensesCurrentSuppressed = suppress('expenses.current', single(expenseFrom.current));
  const expensesPreviousSuppressed = suppress('expenses.previous', single(expenseFrom.previous));
  // munafa = collection − expenses exact pehchan hai: ek taraf roki
  // ho to munafa bhi roka, warna subtraction se wohi raqam khulti hai.
  const munafaCurrentSuppressed = suppress('munafa.current',
    collectionCurrentSuppressed || expensesCurrentSuppressed);
  const munafaPreviousSuppressed = suppress('munafa.previous',
    collectionPreviousSuppressed || expensesPreviousSuppressed);
  const rateSuppressed = suppress('collectionRatePercent',
    billed.current > 0 && (billedCurrentSuppressed || collectionCurrentSuppressed));
  const expectedSuppressed = suppress('munafa.expectedPackageProfit',
    expectedPackageProfit !== null && active === 1);
  const shown = (value, suppressed) => (suppressed ? null : round2(value));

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
    billed: {
      current: shown(billed.current, billedCurrentSuppressed),
      previous: shown(billed.previous, billedPreviousSuppressed)
    },
    collection: {
      current: shown(collection.current, collectionCurrentSuppressed),
      previous: shown(collection.previous, collectionPreviousSuppressed)
    },
    baqi: {
      current: shown(baqi.current, baqiCurrentSuppressed),
      previous: shown(baqi.previous, baqiPreviousSuppressed),
      total: baqiTotalSuppressed ? null : totalBaqaya
    },
    collectionRatePercent: billed.current > 0 && !rateSuppressed
      ? Math.round((collection.current / billed.current) * 1000) / 10
      : null,
    expenses: {
      current: shown(expenseTotal.current, expensesCurrentSuppressed),
      previous: shown(expenseTotal.previous, expensesPreviousSuppressed),
      byCategoryCurrent: expenseByCategory,
      ...(expenseBreakdownSuppressed ? { byCategorySuppressed: true } : {})
    },
    munafa: {
      current: shown(collection.current - expenseTotal.current, munafaCurrentSuppressed),
      previous: shown(collection.previous - expenseTotal.previous, munafaPreviousSuppressed),
      expectedPackageProfit: expectedSuppressed ? null : expectedPackageProfit
    },
    currentMonthBills: billCounts,
    baqayaAge,
    roadmap,
    ...(headlineSuppressed.length ? { headlineSuppressed } : {}),
    ...(localChart ? { localOnlyChart: true } : {})
  };

  const previous = options.previousAdvice;
  if (previous && typeof previous === 'object' && typeof previous.mashwara === 'string' && previous.mashwara) {
    const mashwara = previous.mashwara.slice(0, 600);
    const qadam = String(previous.qadam ?? '').slice(0, 300);
    // Purana mashwara bhi structured rok par hai: phone/CNIC ya
    // naam/pata shak ho to poora previousAdvice nahi jata. Majmooi
    // raqam ka zikar chal sakta hai — woh payload se hi aaya tha.
    const previousWarnings = [...mashirQuestionWarnings(mashwara), ...mashirQuestionWarnings(qadam)];
    if (guardMashirQuestion(mashwara).ok && guardMashirQuestion(qadam).ok
        && !previousWarnings.includes('name') && !previousWarnings.includes('address')) {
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
    if (guardMashirQuestion(question).ok) {
      payload.question = question;
      // Naam/pata/raqam shak preview mein saaf dikhta hai; UI warning
      // ke baad dobara confirm mangta hai (wajah mashirQuestionWarnings
      // par likhi hai).
      const warnings = mashirQuestionWarnings(question);
      if (warnings.length) payload.questionWarnings = warnings;
    } else privacyDropped.push('question');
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
 * step, purana mashwara, jawab — ek hi guard): a phone number or CNIC
 * typed by hand must never be sent. Detects Pakistani mobiles
 * (03xx…, +92 3xx…) and CNICs (#####-#######-#). Batch 22: Urdu/Arabic
 * digits fold first, then HAR ghair-harf separator hataya jata hai —
 * space, dash, em-dash, colon, pipe, hash, dot, slash, bracket, comma,
 * underscore, zero-width, sab — sirf harf (letters) digit groups ko
 * alag rakhte hain. Is liye 0300—1234567, 0300:1234567,
 * 0300|1234567, 35202#1234567#1 sab pakray jatay hain, jabke
 * "2026 mein 300 ghar" jaisi aam baat harfon ki wajah se nahi phansti.
 * Ordinary amounts (230000) and years pass the hard guard; raqam shak
 * mashirQuestionWarnings alag se batata hai.
 * @returns {{ ok: boolean, reason: string|null }}
 */
export function guardMashirQuestion(text) {
  const digitFolded = foldMashirDigits(text);
  // Harf aur digit ke ilawa sab separator hai — sakht rok, koi
  // separator bypass nahi.
  const folded = digitFolded.replace(/[^\p{L}\p{N}]+/gu, '');
  if (/(?:92|0)3\d{9}/.test(folded)) return { ok: false, reason: 'phone' };
  if (/\d{13}/.test(folded)) return { ok: false, reason: 'cnic' };
  if (/\d{10,}/.test(folded)) return { ok: false, reason: 'phone' };
  return { ok: true, reason: null };
}

const MASHIR_KNOWN_WORDS = new Set([
  'business', 'khooji', 'gemini', 'nayatel', 'pkr', 'rs', 'isp', 'onu',
  'olt', 'cable', 'salary', 'electricity', 'routers', 'charger',
  'repairs', 'tools', 'urdu', 'english', 'january', 'february', 'march',
  'april', 'may', 'june', 'july', 'august', 'september', 'october',
  'november', 'december', 'pakistan', 'whatsapp', 'easypaisa', 'jazzcash',
  'baqaya', 'collection', 'kharcha', 'kharchon', 'munafa', 'wasooli',
  'customer', 'qeemat', 'bill', 'mahina', 'mahinay', 'aaj', 'udhaar',
  'stock', 'cash', 'roadmap', 'step', 'number', 'sawal', 'mashwara',
  'qadam', 'naye', 'purana', 'puranay', 'ghar', 'dukaan'
]);

/**
 * Naam / pata / raqam shak (Batch 22). Code se har naam pakka pehchanna
 * mumkin nahi — naam ki koi mukammal fehrist nahi hoti — is liye sakht
 * rok aam sawal bhi band kar degi aur jhooti tasalli bhi degi. Mehfooz
 * aur usable raasta ye chuna gaya: sawal par saaf Urdu warning ke
 * saath preview dobara dikhta hai aur Chief dobara confirm karte hain
 * (UI), jabke roadmap/purana mashwara/jawab par structured rok hai
 * (woh text Chief ne abhi preview mein nahi dekha hota). Heuristic
 * jaan boojh kar mehdood hai: laqab (Mr/Janab/sahab/bhai), "naam"
 * wala jumla, jumlay ke darmiyan bara harf wala lafz (known words ke
 * ilawa), pata ke lafz number/naam ke saath (gali/mohalla/block/house/
 * plot/sector/street/road), Urdu script ke naam/pata/mohalla/gali/
 * makan lafz, aur raqam (currency nishan, lakh/hazar, comma wali ya
 * 5+ digit raqam). Ye warning hai, guarantee nahi — preview hadd
 * asal hifazat hai.
 * @returns {string[]} subset of ['name','address','amount']
 */
export function mashirQuestionWarnings(text) {
  const raw = foldMashirDigits(text);
  if (!raw.trim()) return [];
  const warnings = new Set();
  // --- raqam ---
  if (/(?:\brs\.?|\bpkr\b|rupay|rupees?|روپے|روپیہ)\s*[\d,]+/i.test(raw)
      || /[\d,]+\s*(?:rupay|rupees?|lakh|lac|hazar|روپے|لاکھ|ہزار)\b/i.test(raw)
      || /\b\d{1,3}(?:,\d{3})+\b/.test(raw)
      || /\b\d{5,}\b/.test(raw)) {
    warnings.add('amount');
  }
  // --- pata ---
  if (/\b(?:gali|mohalla|block|sector|house|plot|street|road|colony|town)\s*(?:no\.?|number|#)?\s*(?:\d+|[A-Z][a-z]+)/i.test(raw)
      || /\b(?:pata|address)\s*(?:hai|:|=)/i.test(raw)
      || /(?:پتہ|محلہ|گلی|مکان|گھر\s*نمبر)/.test(raw)) {
    warnings.add('address');
  }
  // --- naam ---
  if (/\b(?:mr|mrs|miss|janab)\.?\s+\p{L}+/iu.test(raw)
      || /\p{L}+\s+(?:sahab|sahib)\b/iu.test(raw)
      || /\b(?:naam|name)\s*(?:hai|:|=)\s*\p{L}+/iu.test(raw)
      || /\p{L}+\s+naam\s+ke\b/iu.test(raw)
      || /نام/.test(raw)) {
    warnings.add('name');
  } else {
    const words = raw.split(/\s+/);
    // Jumlay ke shuru mein naam + ka/ki/ko: "Ahmed ka baqaya" —
    // aam business lafz (Baqaya/Collection...) known list mein hain.
    const first = (words[0] ?? '').replace(/[^\p{L}]/gu, '');
    if (/^[A-Z][a-z]{2,}$/.test(first)
        && !MASHIR_KNOWN_WORDS.has(first.toLocaleLowerCase())
        && /^(?:ka|ki|ke|ko|se)$/i.test((words[1] ?? '').replace(/[^\p{L}]/gu, ''))) {
      warnings.add('name');
    }
    // Andar bara harf wala jura lafz (CamelCase) naam jaisa lagta hai.
    if (!warnings.has('name')
        && words.some((word) => /^[A-Z][a-z]+(?:[A-Z][a-z]+)+$/
          .test(word.replace(/[^\p{L}]/gu, '')))) {
      warnings.add('name');
    }
    // Jumlay ke darmiyan bara harf: "... PatternFakeName ka baqaya" —
    // jumlay ka pehla lafz aur known words chhor kar.
    if (!warnings.has('name')) {
      for (let i = 1; i < words.length; i += 1) {
        const word = words[i].replace(/[^\p{L}]/gu, '');
        if (/^[A-Z][a-z]{2,}$/.test(word) && !MASHIR_KNOWN_WORDS.has(word.toLocaleLowerCase())) {
          warnings.add('name');
          break;
        }
      }
    }
  }
  return [...warnings];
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
  // Local chart payload galti se bhejnay ki koshish ho to headline
  // number prompt mein jatay hi nahi — chart sirf phone ke liye hai.
  if (clean.localOnlyChart === true) {
    delete clean.localOnlyChart;
    for (const section of ['billed', 'collection', 'baqi', 'expenses', 'munafa']) {
      if (clean[section] && typeof clean[section] === 'object') {
        clean[section] = { ...clean[section] };
        for (const key of Object.keys(clean[section])) {
          if (typeof clean[section][key] === 'number') clean[section][key] = null;
        }
      }
    }
    clean.collectionRatePercent = null;
    clean.headlineSuppressed = ['localOnlyChart'];
  }
  if (typeof clean.question === 'string' && !guardMashirQuestion(clean.question).ok) {
    delete clean.question;
    delete clean.questionWarnings;
    dropped.add('question');
  }
  if (clean.previousAdvice) {
    const warnings = [
      ...mashirQuestionWarnings(clean.previousAdvice.mashwara),
      ...mashirQuestionWarnings(clean.previousAdvice.qadam)
    ];
    if (!guardMashirQuestion(clean.previousAdvice.mashwara).ok
        || !guardMashirQuestion(clean.previousAdvice.qadam).ok
        || warnings.includes('name') || warnings.includes('address')) {
      delete clean.previousAdvice;
      dropped.add('previousAdvice');
    }
  }
  if (Array.isArray(clean.roadmap?.steps)) {
    const steps = clean.roadmap.steps.filter((step) => {
      const warnings = mashirQuestionWarnings(step?.text);
      return guardMashirQuestion(step?.text).ok
        && !warnings.includes('name') && !warnings.includes('address');
    });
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
    'Jahan number null hai woh chhoti tadaad ki hifazat mein roka gaya hai — usay zero na samjhein aur us ka andaza daawa na karein. Jawab mein koi naam, pata, phone ya CNIC na likhein, aur koi naya number na gharrein: har raqam neeche diye gaye majmooi numberon se hi lein.',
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
 * Hukm zabaan (Batch 22): mashwara sirf mashwara hai — qeemat/customer/
 * connection badalnay ka hukm, "foran/lazmi/must" wali sakhti jawab
 * mein save nahi hoti. Aam qadam ("wasooli pehle karein") hukm nahi.
 */
export function mashirHukmLanguage(text) {
  const raw = String(text ?? '');
  return /\b(?:foran|fauran|lazmi|hukm|must|immediately)\b/i.test(raw)
    || /\b(?:qeemat|price)\b[^.۔]{0,40}\b(?:barha|ghata|kam|zyada)\b/i.test(raw)
    || /\b(?:connection|customer|band|kaat|nikal|nikaal)\b[^.۔]{0,30}\b(?:dein|do|den)\b/i.test(raw)
    || /\b(?:disconnect|cut off|raise the price)\b/i.test(raw)
    || /(?:فوراً|لازمی|حکم|بند کر دیں|کاٹ دیں|نکال دیں|قیمت بڑھا|بڑھا دیں)/.test(raw);
}

/** Payload ke tamam number (mahina saal samait) — jawab ki raqam inhi se milni chahiye. */
function mashirPayloadNumbers(payload) {
  const allowed = new Set();
  const visit = (value) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      allowed.add(value);
      allowed.add(Math.abs(value));
      allowed.add(Math.round(value));
      allowed.add(Math.abs(Math.round(value)));
    } else if (typeof value === 'string') {
      for (const match of value.matchAll(/\d+(?:\.\d+)?/g)) allowed.add(Number(match[0]));
    } else if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (value && typeof value === 'object') {
      Object.values(value).forEach(visit);
    }
  };
  visit(payload ?? {});
  return allowed;
}

/**
 * Text ke number nikaalta hai (Urdu digit, comma, lakh/hazar, percent
 * samait). Chhoti gintee (31 tak: din/ghar/step) aam baat hai; us se
 * bari ya currency wali raqam payload se milni chahiye, warna ghari
 * hui hai. Lafzon mein likhi raqam ("paanch lakh") is jaanch se bahar
 * hai — ye hadd note hai, chhupai nahi gayi.
 */
function mashirUnmatchedNumbers(text, allowed) {
  const raw = foldMashirDigits(text);
  const unmatched = [];
  for (const match of raw.matchAll(/(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(lakh|lac|hazar|لاکھ|ہزار|%|percent)?/gi)) {
    let value = Number(match[1].replace(/,/g, ''));
    const unit = String(match[2] ?? '').toLocaleLowerCase();
    if (unit === 'lakh' || unit === 'lac' || unit === 'لاکھ') value *= 100000;
    else if (unit === 'hazar' || unit === 'ہزار') value *= 1000;
    const isPercent = unit === '%' || unit === 'percent';
    if (isPercent && value === 100) continue;
    if (!isPercent && value <= 31 && !match[1].includes(',')) continue;
    const matched = [...allowed].some((candidate) => Math.abs(candidate - value) <= 0.05);
    if (!matched) unmatched.push(value);
  }
  return unmatched;
}

/**
 * Jawab validation save se pehle (Batch 22): mashwara/qadam/number/
 * steps par privacy guard (phone/CNIC), naam/pata shak, hukm zabaan
 * aur ghara number — jo satar/field phanse woh save nahi hota, baqi
 * mashwara bach jata hai. dropped mein wajah ke naam jatay hain taake
 * UI saaf warning dikha sakay. Mashwara khaali reh jaye to UI kuch
 * save nahi karta.
 */
export function validateMashirAdvice(advice, payload) {
  const allowed = mashirPayloadNumbers(payload);
  const dropped = [];
  const lineBad = (line) => {
    if (!guardMashirQuestion(line).ok) return 'privacy';
    const warnings = mashirQuestionWarnings(line);
    if (warnings.includes('name') || warnings.includes('address')) return 'privacy';
    if (mashirHukmLanguage(line)) return 'hukm';
    if (mashirUnmatchedNumbers(line, allowed).length) return 'number';
    return null;
  };
  const mashwaraLines = String(advice?.mashwara ?? '')
    .split(/(?<=[.۔!?؟])\s+|\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const keptLines = [];
  for (const line of mashwaraLines) {
    const bad = lineBad(line);
    if (bad) { if (!dropped.includes(bad)) dropped.push(bad); }
    else keptLines.push(line);
  }
  const cleanField = (value, field) => {
    const text = String(value ?? '').trim();
    if (!text) return '';
    const bad = lineBad(text);
    if (bad) {
      if (!dropped.includes(bad)) dropped.push(bad);
      if (!dropped.includes(field)) dropped.push(field);
      return '';
    }
    return text;
  };
  const steps = [];
  for (const step of Array.isArray(advice?.steps) ? advice.steps : []) {
    const cleaned = cleanField(step, 'step');
    if (cleaned) steps.push(cleaned);
  }
  return {
    mashwara: keptLines.join(' ').slice(0, 1200),
    qadam: cleanField(advice?.qadam, 'qadam').slice(0, 400),
    number: cleanField(advice?.number, 'number').slice(0, 300),
    steps: steps.slice(0, 3),
    dropped
  };
}

/**
 * Parses the advisor answer. Tolerant: strips code fences, falls back to
 * plain text as the mashwara so a slightly-off answer still helps.
 * Batch 22: parse ke saath validation bhi — payload diya jaye to har
 * raqam usi se milti hai, warna sirf privacy/hukm jaanch hoti hai aur
 * bari raqam ghari hui ginni jati hai.
 */
export function parseMashirAdvice(text, payload) {
  const raw = String(text ?? '').trim();
  if (!raw) return { mashwara: '', qadam: '', number: '', steps: [], dropped: [] };
  const unfenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const parsed = JSON.parse(unfenced);
    if (parsed && typeof parsed === 'object') {
      return validateMashirAdvice({
        mashwara: String(parsed.mashwara ?? '').trim().slice(0, 1200),
        qadam: String(parsed.qadam ?? '').trim().slice(0, 400),
        number: String(parsed.number ?? '').trim().slice(0, 300),
        steps: (Array.isArray(parsed.steps) ? parsed.steps : [])
          .map((step) => String(step ?? '').trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 3)
      }, payload);
    }
  } catch {
    // fall through to plain text
  }
  return validateMashirAdvice(
    { mashwara: raw.slice(0, 1200), qadam: '', number: '', steps: [] }, payload);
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
        // JSON mode + output hadd (Batch 22): jawab bandha hua JSON
        // aata hai, lambi ghari hui kahani ki gunjaish kam hoti hai.
        // callGemini generationConfig aagay bhejta hai; key/header ka
        // raasta bilkul waisa hi hai.
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 1024,
          temperature: 0.3
        },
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
  // Aakhri hifazat: phone/CNIC wala mashwara save hi nahi hota, chahe
  // parse/validation se bach kar aaya ho.
  if (!guardMashirQuestion(record.mashwara).ok
      || !guardMashirQuestion(record.qadam).ok
      || !guardMashirQuestion(record.number).ok) return null;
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
    // Naya step save se pehle bhi parkha jata hai: phone/CNIC,
    // naam/pata shak ya hukm wala step roadmap mein nahi jata.
    // Mojooda steps ko haath nahi lagta (zero deletion).
    const warnings = mashirQuestionWarnings(cleaned);
    if (!guardMashirQuestion(cleaned).ok || mashirHukmLanguage(cleaned)
        || warnings.includes('name') || warnings.includes('address')) continue;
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
  // Roka gaya (null) number chart par zero nahi banta — value null
  // rehta hai aur UI "chhoti tadaad, roka gaya" likhta hai. Phone ka
  // chart forLocalChart payload se banta hai, is liye wahan asal
  // number dikhta hai; bheja janay wala payload alag hai.
  const shownOrNull = (value) => (value === null || value === undefined ? null : num(value));
  const collection = shownOrNull(payload?.collection?.current);
  const baqaya = shownOrNull(payload?.baqi?.total);
  const munafa = shownOrNull(payload?.munafa?.current);
  const active = num(payload?.customers?.active);
  const total = num(payload?.customers?.total);
  const moneyMax = Math.max(
    Math.abs(collection ?? 0), Math.abs(baqaya ?? 0), Math.abs(munafa ?? 0), 1);
  const bar = (id, value, percent) => ({
    id,
    value: value === null ? null : round2(value),
    percent: value === null ? 0 : Math.max(0, Math.min(100, Math.round(percent * 10) / 10))
  });
  return [
    bar('collection', collection, (Math.abs(collection ?? 0) / moneyMax) * 100),
    bar('baqaya', baqaya, (Math.abs(baqaya ?? 0) / moneyMax) * 100),
    bar('customers', active, total > 0 ? (active / total) * 100 : 0),
    bar('munafa', munafa, (Math.abs(munafa ?? 0) / moneyMax) * 100)
  ];
}
