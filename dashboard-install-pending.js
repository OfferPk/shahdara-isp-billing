// Batch21 Dashboard (Chief, 2026-12-29): installation pending, saaf
// Total Dues breakdown aur monthly closing report — sab Dashboard par.
//
// Purana accounting hisaab achhoota hai: Total Dues ki purani
// definition (bill balance + manual baqaya) waisi ki waisi rehti hai.
// Naya hisaab us ke SAATH alag labelled dikhta hai:
//   is mahinay baqaya + aglay mahinay baqaya + purana/manual baqaya
//   (= purana Total Dues) + installation pending = kul baqaya.
// Installation pending maujooda customer fields se banta hai —
// connectionFee (kul fee) minus connectionFeeCollected (diye hue) —
// is liye profile, localStorage aur JSON backup/restore pehle se
// inhein le jate hain; koi naya store, key ya password nahi.
// Jahan collected ka record hi nahi, wahan pending andazay se nahi
// banta: woh "record nahi" alag ginna jata hai aur kul mein shamil
// nahi hota, jab tak Chief edit karke pending na likh dein.
//
// Monthly closing report maujooda state.monthlyClosings snapshots
// par hai (autoClosePreviousMonth mahina badaltay hi pichhla mahina
// mehfooz kar deta hai; snapshot baad ki adaigi se nahi badalta).
// Report har mahinay ka pending aur sab mahinon ke pending ka
// jama (cumulative — adaigi se kam nahi hota, label saaf hai)
// dikhati hai; chal raha mahina "live" labelled alag satar hai aur
// ab-bhi-baqaya alag satar mein hai. Batch22: live aur mehfooz
// snapshot ek hi definition gintay hain (core monthPendingCents:
// ghair-archived priced bill ka allocation baqaya).

import { calculatePaymentAllocations, canonicalBillMonth, dedupedCustomerMonthBills, isArchivedCustomer, manualBaqayaOutstandingCents, monthPendingCents, monthsForHistory, formatPKR } from './core.js';
import { installationFeeQueueRows, parseInstallationFeeInput } from './installation-dashboard.js';
import { t } from './nav-language.js';

// Batch21 screenshot faults: style yahin inject hota hai taake
// dashboard.css census na hilay (Batch17 sabak). Rang/tartib barqarar.
try {
  if (typeof document !== 'undefined' && !document.getElementById('batch21-dashboard-faults')) {
    const style = document.createElement('style');
    style.id = 'batch21-dashboard-faults';
    style.textContent = `
.dashboard-quick-actions{grid-template-columns:repeat(auto-fit,minmax(min(var(--grid-min-170),100%),1fr))}
.quick-action-tile{min-width:0;box-sizing:border-box}
.quick-action-text{flex:1 1 auto}
#quickActionRecordExpense{height:auto;align-items:center}
#quickActionRecordExpense .home-primary-title,#quickActionRecordExpense .home-primary-subtitle{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere}
@media (max-width:620px){#quickActionRecordExpense .quick-action-sub{display:block}#quickActionRecordExpense .quick-action-icon{width:var(--space-8);height:var(--space-8)}}
@media (max-width:899px){#kpiCardActive.home-kpi-card.kpi-card-active{padding-inline-end:calc(var(--space-8) + var(--space-8) + var(--space-2));box-sizing:border-box}#kpiCardActive .home-kpi-strip-right{text-align:end}}
#wadaHomeCard.wada-home-card{padding:var(--space-2) var(--space-3);gap:var(--space-0-5);min-height:0;box-sizing:border-box}
#wadaHomeCard .home-kpi-head{gap:var(--space-2)}
.b21-user.b24-install-over .b21-status{font-weight:700}
.b21-user.b24-install-over{outline:1px solid currentColor;outline-offset:-1px}
#kpiDuesBreakdownSub{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere;line-height:1.45}`;
    document.head.appendChild(style);
  }
} catch {}

// Batch27 Dashboard (Chief, 2026-12-30 screenshot): blue Active
// Subscribers card phone par aadhi chauraai mein tang tha — title
// harf harf toot raha tha, number do satron mein, detail tang aur
// khaali jagah zyada. Ab card phone par poori chauraai leta hai,
// title aur number ek ek satar (nowrap, lafz kabhi nahi tootta),
// detail poori chauraai mein saaf, padding Cash in Hand wali
// (10px 12px) taake unchaai us ke barabar rahe. Style yahin
// module-inject hai, dashboard.css achhoota hai. Batch21 wala
// padding-inline-end reserve is card par ab nahi lagta — wohi
// tangi ki ek wajah tha, is liye ye rule us ke baad aata hai.
try {
  if (typeof document !== 'undefined' && !document.getElementById('batch27-active-card')) {
    const style = document.createElement('style');
    style.id = 'batch27-active-card';
    style.textContent = `
@media (max-width:899px){
#kpiCardActive.home-kpi-card.kpi-card-active{grid-column:1/-1;padding:10px 12px;padding-inline-end:12px;box-sizing:border-box;gap:4px;justify-content:center;overflow-wrap:normal}
#kpiCardActive .home-kpi-strip-left{min-width:0;overflow-wrap:normal}
#kpiCardActive .home-kpi-label{white-space:nowrap;overflow:visible;text-overflow:clip;overflow-wrap:normal;word-break:normal;letter-spacing:.02em}
#kpiCardActive .home-kpi-strip-right{align-items:flex-start;text-align:start;min-width:0;overflow-wrap:normal}
#kpiCardActive .home-kpi-val{white-space:nowrap;overflow:visible;text-overflow:clip;overflow-wrap:normal;word-break:normal}
#kpiCardActive .home-kpi-sub{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:break-word;word-break:normal;line-height:1.35}
}`;
    document.head.appendChild(style);
  }
} catch {}

const roundMoney = (value) => Math.round(value * 100) / 100;
const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function shiftMonthKey(month, delta) {
  const [year, number] = month.split('-').map(Number);
  const index = year * 12 + number - 1 + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/**
 * Har user ki installation haalat: kul fee, diye hue, baqaya.
 * pending sirf tab number hai jab fee aur collected dono likhay
 * hon; warna null (andaza kabhi nahi). status:
 * clear | partial | pending (kuch nahi diya) | over | unknown
 * (fee likhi, collected record nahi) | not-written (fee hi nahi).
 */
export function installationPendingRows(customers) {
  return installationFeeQueueRows(customers).map((row) => {
    let pending = null;
    let status;
    if (row.fee === null) status = 'not-written';
    else if (row.collected === null) status = 'unknown';
    else {
      pending = roundMoney(Math.max(0, row.fee - row.collected));
      status = row.collected > row.fee ? 'over'
        : pending === 0 ? 'clear'
        : row.collected > 0 ? 'partial' : 'pending';
    }
    return { ...row, pending, status };
  });
}

export function installationPendingSummary(customers) {
  const rows = installationPendingRows(customers);
  const sum = (pick) => roundMoney(rows.reduce((total, row) => total + pick(row), 0));
  return {
    rows,
    pendingTotal: sum((row) => row.pending ?? 0),
    pendingCount: rows.filter((row) => (row.pending ?? 0) > 0).length,
    clearCount: rows.filter((row) => row.status === 'clear').length,
    partialCount: rows.filter((row) => row.status === 'partial').length,
    unknownCount: rows.filter((row) => row.status === 'unknown').length,
    unknownTotal: sum((row) => (row.status === 'unknown' ? row.fee : 0)),
    notWrittenCount: rows.filter((row) => row.status === 'not-written').length,
    collectedTotal: sum((row) => row.collected ?? 0),
    writtenTotal: sum((row) => row.fee ?? 0),
    // Batch24: over satar ki zyada rakam kul mein bhi sach — pending
    // 0 ke peechay fee se zyada wasooli ghayab nahi hoti.
    overCount: rows.filter((row) => row.status === 'over').length,
    overTotal: sum((row) => (row.status === 'over' ? roundMoney(row.collected - row.fee) : 0))
  };
}

/**
 * Batch23: satar/confirm ki pehchan ek jagah — '#number Naam ·
 * Urdu naam'. Number ya Urdu naam na ho to woh hissa khaali rehta
 * hai, andazay se kuch nahi judta.
 */
export function installPendingRowSubject(row) {
  if (!row || !row.name) return '';
  const number = Number.isSafeInteger(row.customerNumber) && row.customerNumber > 0
    ? `#${row.customerNumber} ` : '';
  const urdu = row.nameUrdu ? ` · ${row.nameUrdu}` : '';
  return `${number}${row.name}${urdu}`;
}

function findRow(customers, id) {
  const key = String(id ?? '').trim().toLowerCase();
  return installationPendingRows(customers).find((row) => row.id.toLowerCase() === key) || null;
}

function withFeeCollected(customers, id, fee, collected) {
  const key = String(id).trim().toLowerCase();
  return (Array.isArray(customers) ? customers : []).map((entry) => {
    if (!entry || typeof entry !== 'object') return entry;
    if (String(entry.id ?? '').trim().toLowerCase() !== key) return entry;
    return { ...entry, id: entry.id, connectionFee: fee, connectionFeeCollected: collected };
  });
}

const blank = (raw) => raw === null || raw === undefined
  || (typeof raw === 'string' && !raw.trim());

// Batch22 (Chief, 2026-12-29): purani haalat har result ke saath —
// confirm mein naam + purana→naya aur undo mein purani fee/collected
// wapas likhne ke liye. row bhi hamesha milta hai (pehle ok result
// mein row nahi tha, is liye confirm mein naam khaali aata tha).
function previousOf(row) {
  return { fee: row.fee, collected: row.collected, pending: row.pending, status: row.status };
}

function editResult(customers, row, fee, paid, pending) {
  const nextCustomers = withFeeCollected(customers, row.id, fee, paid);
  return {
    ok: true,
    savedId: row.id,
    row,
    previous: previousOf(row),
    fee,
    collected: paid,
    pending,
    feeChanged: row.fee === null || roundMoney(fee) !== roundMoney(row.fee),
    status: pending === 0 ? 'clear' : paid > 0 ? 'partial' : 'pending',
    customers: nextCustomers,
    summary: installationPendingSummary(nextCustomers)
  };
}

/**
 * Ek user ka pending / diye hue likhna. Teen raastay, ek hi hisaab
 * (kul fee = diye hue + baqaya):
 *  - pending + diye hue dono badlay: fee dono ka jama.
 *  - sirf pending badla: diye hue maujooda record se (collected
 *    likha ho to wahi; fee likhi collected na ho to fee − pending,
 *    pending fee se zyada ho to refuse; fee hi na likhi ho to 0).
 *  - sirf diye hue badlay (qist partial/clear): fee maujooda likhi
 *    fee barqarar, baqaya khud kam; diye fee se zyada hon to refuse.
 *
 * Batch22 dirty-field: Dashboard edit dono khaanay prefilled deta
 * hai, is liye sirf BADLA hua khaana gina jata hai — prefilled
 * pending ke saath diye hue barhana ab kul fee nahi barhata, qist
 * baqaya kam karti hai. Khaali khaana saaf matlab 0 hai, lekin sirf
 * tab jab woh pehle bhara tha (blank karna ek tabdeeli hai); pehle
 * se khaali khaana (record nahi) khaali chorna tabdeeli nahi.
 * undefined/null = khaana diya hi nahi (programmatic single-field
 * call, jaisay Due installation wasooli) — woh bhi tabdeeli nahi.
 * Koi khaana na badla ho to 'no-change' refuse, kuch save nahi.
 * Refuse par kuch nahi badalta. Pure: naya roster wapas milta hai,
 * caller updateCustomerProfile + save se persist karta hai.
 */
export function applyInstallationPendingEdit(customers, id, { pending: rawPending, paid: rawPaid } = {}) {
  const row = findRow(customers, id);
  if (!row) return { ok: false, code: 'not-found', customers };
  // Har khaana: diya gaya? rakam kya (khaali = 0)? prefill se badla?
  const field = (raw, prefilled) => {
    if (raw === null || raw === undefined) return { given: false, value: null, dirty: false };
    if (blank(raw)) {
      // Khaali khaana = 0, magar sirf bhara khaana khaali karna dirty hai.
      return { given: true, value: 0, dirty: prefilled !== null && prefilled !== 0 };
    }
    const parsed = parseInstallationFeeInput(raw);
    if (!parsed.ok) return { given: true, value: null, dirty: false, code: parsed.code };
    return {
      given: true,
      value: parsed.fee,
      dirty: prefilled === null || roundMoney(parsed.fee) !== roundMoney(prefilled)
    };
  };
  const pendingField = field(rawPending, row.pending);
  if (pendingField.code) return { ok: false, code: pendingField.code, customers, row };
  const paidField = field(rawPaid, row.collected);
  if (paidField.code) return { ok: false, code: paidField.code, customers, row };
  if (!pendingField.given && !paidField.given) {
    return { ok: false, code: 'empty', customers, row };
  }
  if (!pendingField.dirty && !paidField.dirty) {
    // Dono khaanay khaali aur record bhi khaali: pehle wali 'empty'
    // wajah; bhara record waisa ka waisa: 'no-change'.
    const code = row.fee === null && row.collected === null ? 'empty' : 'no-change';
    return { ok: false, code, customers, row };
  }
  let pending = pendingField.dirty ? pendingField.value : null;
  let paid = paidField.dirty ? paidField.value : null;
  let fee;
  if (pending !== null && paid !== null) {
    fee = roundMoney(pending + paid);
  } else if (pending !== null) {
    if (row.collected !== null) {
      paid = row.collected;
      fee = roundMoney(paid + pending);
    } else if (row.fee !== null) {
      if (pending > row.fee) return { ok: false, code: 'over-fee', customers, row };
      fee = row.fee;
      paid = roundMoney(fee - pending);
    } else {
      paid = 0;
      fee = pending;
    }
  } else {
    if (row.fee === null) return { ok: false, code: 'no-fee', customers, row };
    if (paid > row.fee) return { ok: false, code: 'over-fee', customers, row };
    fee = row.fee;
    pending = roundMoney(fee - paid);
  }
  if (fee > 1000000) return { ok: false, code: 'too-large', customers, row };
  return editResult(customers, row, fee, paid, pending);
}

/**
 * Clear karna: baqaya 0, diye hue kul fee ke barabar — lekin sirf
 * jab record saaf ho. Batch22: unknown (fee likhi, diye record
 * nahi) par Clear diye hue gharhta tha aur over (diye fee se
 * zyada) par zyada record mitata tha; dono ab refuse hain, wazeh
 * wajah ke saath — pehle edit karke asal rakam likhein. Fee hi na
 * likhi ho (collected ho ya na ho) to bhi refuse: fee andazay se
 * nahi banti. Pehle se clear ho to 'already-clear'. Ok result mein
 * row + previous hamesha hai taake caller naam + purana→naya
 * confirm aur undo de sakay.
 */
export function applyInstallationClear(customers, id) {
  const row = findRow(customers, id);
  if (!row) return { ok: false, code: 'not-found', customers };
  if (row.fee === null) return { ok: false, code: 'no-fee', customers, row };
  if (row.collected === null) {
    return { ok: false, code: 'unknown-collected', customers, row };
  }
  if (row.collected > row.fee) {
    return { ok: false, code: 'over-collected', customers, row };
  }
  if (row.pending === 0) return { ok: false, code: 'already-clear', customers, row };
  return editResult(customers, row, row.fee, row.fee, 0);
}

/**
 * Total Dues ka saaf breakdown, cents mein exact. Bill hisaab wahi
 * engine balance hai jo purana Total Dues ginta hai (har bill,
 * archived bahar, manual baqaya shamil) — sirf mahinay ke hisaab
 * se baanta gaya hai, is liye:
 *   thisMonth + nextMonth + olderManual + future === oldTotal
 *   oldTotal + installationPending === grandTotal (naya kul)
 * Batch23: duplicate canonical mahina ek dafa (dedupe ek jagah
 * core mein), namumkin mahina bahar, aur aglay mahinay se aagay ke
 * bill 'purana' nahi kehlatay — woh future satar mein sachay label
 * ke saath aatay hain.
 */
export function duesBreakdown(state, referenceDate = new Date()) {
  const currentMonth = monthsForHistory(referenceDate)[0];
  const nextMonth = shiftMonthKey(currentMonth, 1);
  const allocations = calculatePaymentAllocations(state || { customers: [] });
  // Batch22: is/agla mahina wahi ek definition jo mehfooz closing
  // snapshot gintaa hai (core monthPendingCents: ghair-archived
  // priced bill ka allocation baqaya, allocation na mile to 0) —
  // live satar closing par badalti nahi.
  const thisMonthCents = monthPendingCents(state, currentMonth, allocations).pendingCents;
  const nextMonthCents = monthPendingCents(state, nextMonth, allocations).pendingCents;
  let olderManualCents = 0;
  let futureCents = 0;
  for (const customer of (Array.isArray(state?.customers) ? state.customers : [])) {
    if (!customer || typeof customer !== 'object' || isArchivedCustomer(customer)) continue;
    for (const { month } of dedupedCustomerMonthBills(customer)) {
      if (month === currentMonth || month === nextMonth) continue;
      const balance = allocations.forMonth?.(customer.id, month)?.balanceDueCents;
      if (!(typeof balance === 'number' && balance > 0)) continue;
      if (month > nextMonth) futureCents += balance;
      else olderManualCents += balance;
    }
    olderManualCents += manualBaqayaOutstandingCents(customer);
  }
  const install = installationPendingSummary(state?.customers || []);
  const installationPendingCents = Math.round(install.pendingTotal * 100);
  const oldTotalCents = thisMonthCents + nextMonthCents + olderManualCents + futureCents;
  return {
    currentMonth,
    nextMonth,
    thisMonthCents,
    nextMonthCents,
    olderManualCents,
    futureCents,
    oldTotalCents,
    installationPendingCents,
    installationPendingCount: install.pendingCount,
    installationUnknownCount: install.unknownCount,
    grandTotalCents: oldTotalCents + installationPendingCents
  };
}

/**
 * Monthly closing report: mehfooz snapshots tartib se (purana pehle),
 * har mahinay ka pending aur barhta kul. Chal raha mahina snapshot
 * mein na ho to live satar aakhir mein (saved:false) — closing par
 * wahi figure snapshot ban kar mehfooz ho jayegi. Duplicate/ghalat
 * mahina ek hi dafa, aakhri snapshot jeet-ta hai.
 * Batch23: mehfooz closingon ke darmiyan ghayab pichhla mahina
 * khamoshi se nahi koodta — woh wazeh record-nahi satar hai
 * (missing:true, pending:null), cumulative mein us ki rakam
 * andazay se nahi judti. autoClosePreviousMonth aam tor par in
 * mahinon ko tartib se band kar deta hai; jo phir bhi ghayab ho
 * (pehli closing se pehle ke mahinay, ya 24-mahina had se puranay)
 * woh yahan sachay label ke saath dikhta hai.
 */
export function monthlyClosingReport(state, livePending = null, referenceDate = new Date()) {
  const currentMonth = monthsForHistory(referenceDate)[0];
  const byMonth = new Map();
  for (const snap of (Array.isArray(state?.monthlyClosings) ? state.monthlyClosings : [])) {
    if (!snap || typeof snap !== 'object') continue;
    const month = canonicalBillMonth(snap.month);
    if (!month) continue;
    const pending = Number(snap.pending);
    if (!Number.isFinite(pending) || pending < 0) continue;
    byMonth.set(month, roundMoney(pending));
  }
  const rows = [...byMonth.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, pending]) => ({ month, pending, saved: true, missing: false, future: month > currentMonth }));
  if (livePending !== null && livePending !== undefined
    && Number.isFinite(Number(livePending)) && Number(livePending) >= 0
    && !byMonth.has(currentMonth)) {
    rows.push({ month: currentMonth, pending: roundMoney(Number(livePending)), saved: false, missing: false, future: false });
  }
  if (byMonth.size) {
    const earliestSaved = [...byMonth.keys()].sort()[0];
    const capStart = shiftMonthKey(currentMonth, -24);
    let month = earliestSaved < capStart ? capStart : earliestSaved;
    for (; month < currentMonth; month = shiftMonthKey(month, 1)) {
      if (!byMonth.has(month)) {
        rows.push({ month, pending: null, saved: false, missing: true, future: false });
      }
    }
  }
  rows.sort((a, b) => a.month.localeCompare(b.month));
  // Batch26: aanay walay mahinay ka mehfooz snapshot (kharab/
  // aagay ki tareekh) cumulative nahi barhata — woh future:true
  // alag labelled satar hai, cumulativeTotal se bahar hai.
  let cumulative = 0;
  for (const row of rows) {
    if (!row.missing && !row.future) cumulative = roundMoney(cumulative + row.pending);
    row.cumulative = cumulative;
  }
  return { rows, cumulativeTotal: cumulative, currentMonth };
}

function monthLabel(month, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-PK',
      { month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(`${month}-01T00:00:00Z`));
  } catch {
    return month;
  }
}

// Batch24 naye i18n keys (integrator nav-language mein EN+UR
// joday ga; tab tak wahi jumla yahan fallback hai taake satar
// kabhi khaali key na dikhaye). Keys: b24_install_over,
// b24_install_edit_aria, b24_install_save_aria,
// b24_install_clear_aria, b24_install_pending_aria,
// b24_install_paid_aria.
const B24_FALLBACK = {
  b24_install_over: {
    en: 'Fee {fee} · Diye hue {paid} · Fee se zyada {over}',
    ur: 'فیس {fee} · دیے ہوئے {paid} · فیس سے زیادہ {over}'
  },
  b24_install_edit_aria: { en: '{subject} ki installation edit karein', ur: '{subject} کی انسٹالیشن تبدیل کریں' },
  b24_install_save_aria: { en: '{subject} ki installation save karein', ur: '{subject} کی انسٹالیشن محفوظ کریں' },
  b24_install_clear_aria: { en: '{subject} ki installation clear karein', ur: '{subject} کی انسٹالیشن صاف کریں' },
  b24_install_pending_aria: { en: '{subject} ka installation baqaya', ur: '{subject} کا انسٹالیشن بقایا' },
  b24_install_paid_aria: { en: '{subject} ke diye hue installation paisay', ur: '{subject} کے دیے ہوئے انسٹالیشن پیسے' },
  // Batch26 naya key (integrator nav-language EN+UR joday ga):
  b26_closing_future: { en: 'Future month — not in cumulative', ur: 'آنے والا مہینہ — مجموعے میں شامل نہیں' },
  // Batch27 naya key (integrator nav-language EN+UR joday ga):
  b27_install_unknown_card: {
    en: '{count} installation record missing — not in total',
    ur: '{count} انسٹالیشن کا ریکارڈ نہیں — کل میں شامل نہیں'
  }
};
function b24Text(key, lang, params = {}) {
  const translated = t(key, lang, params);
  if (translated !== key) return translated;
  let text = (B24_FALLBACK[key]?.[lang === 'ur' ? 'ur' : 'en']) ?? key;
  for (const [name, value] of Object.entries(params)) {
    text = text.replaceAll(`{${name}}`, String(value ?? ''));
  }
  return text;
}

/**
 * Batch27 Dashboard (Chief, 2026-12-30): Total Dues card ki
 * installation-unknown wazahat — fee likhi hai magar wasooli ka
 * record nahi, is liye woh kul rakam mein shamil nahi aur card
 * par wazeh likha hai. Unknown 0 ho to khaali — card satar
 * pehle jaisi rehti hai. Kul rakam kabhi nahi badalti.
 */
export function installationUnknownCardText(count, lang) {
  const n = Number(count);
  if (!Number.isFinite(n) || n <= 0) return '';
  return b24Text('b27_install_unknown_card', lang, { count: Math.trunc(n) });
}

function rowStatusText(row, lang) {
  if (row.status === 'clear') {
    return t('b21_clear_done', lang, { paid: formatPKR(row.collected ?? 0) });
  }
  if (row.status === 'partial' || row.status === 'pending') {
    return t('b21_paid_baqaya', lang, {
      paid: formatPKR(row.collected ?? 0), pending: formatPKR(row.pending ?? 0)
    });
  }
  if (row.status === 'over') {
    // Batch24: over satar fee + diye hue + zyada rakam teeno
    // dikhati hai — 'Baqaya 0' ke peechay zyada wasooli chhupi
    // nahi rehti.
    return b24Text('b24_install_over', lang, {
      fee: formatPKR(row.fee ?? 0),
      paid: formatPKR(row.collected ?? 0),
      over: formatPKR(roundMoney((row.collected ?? 0) - (row.fee ?? 0)))
    });
  }
  if (row.status === 'unknown') {
    return t('b21_unknown', lang, { fee: formatPKR(row.fee ?? 0) });
  }
  return t('b21_not_written', lang);
}

/**
 * Dashboard box: dues breakdown + har user ki installation satar
 * (edit details ke andar pending/diye hue khaanay + Save + Clear)
 * + monthly closing report. Markup par b21- classes; size app.js
 * mount par deta hai (ifnw pattern), inline style yahan nahi.
 */
export function installPendingDashboardHtml({ state, lang, referenceDate = new Date() } = {}) {
  const dir = lang === 'ur' ? ' dir="rtl" lang="ur"' : '';
  const breakdown = duesBreakdown(state, referenceDate);
  const install = installationPendingSummary(state?.customers || []);
  const closing = monthlyClosingReport(state, breakdown.thisMonthCents / 100, referenceDate);
  const money = (cents) => escapeHtml(formatPKR(cents / 100));
  const line = (labelKey, cents, strong = false) => {
    const value = strong ? `<strong>${money(cents)}</strong>` : money(cents);
    return `<div class="b21-row"><span>${escapeHtml(t(labelKey, lang))}</span><span>${value}</span></div>`;
  };
  const breakdownHtml = `<div class="b21-breakdown"${dir}>`
    + `<strong>${escapeHtml(t('b21_dues_break_title', lang))}</strong>`
    + line('b21_this_month', breakdown.thisMonthCents)
    + line('b21_next_month', breakdown.nextMonthCents)
    + (breakdown.olderManualCents > 0 ? line('b21_older_manual', breakdown.olderManualCents) : '')
    + (breakdown.futureCents > 0 ? line('b23_future_months', breakdown.futureCents) : '')
    + line('b21_old_total_dues', breakdown.oldTotalCents)
    + line('b21_install_pending', breakdown.installationPendingCents)
    + line('b21_grand_total', breakdown.grandTotalCents, true)
    + (install.unknownCount > 0
      ? `<p class="b21-note">${escapeHtml(t('b21_unknown_note', lang, { count: install.unknownCount }))}</p>`
      : '')
    + '</div>';
  const userRows = install.rows.map((row) => {
    // Batch23: search naam/mohalla ke saath #number, khaali number
    // aur Urdu naam par bhi — ek jaisay naam alag pehchan se miltay hain.
    const numberText = row.customerNumber ? `#${row.customerNumber} ${row.customerNumber}` : '';
    const searchText = escapeHtml(`${numberText} ${row.name} ${row.nameUrdu || ''} ${row.mohalla}`.toLowerCase());
    const subject = installPendingRowSubject(row);
    const aria = (key) => escapeHtml(b24Text(key, lang, { subject }));
    return `<div class="b21-user${row.status === 'over' ? ' b24-install-over' : ''}" data-b21-search="${searchText}">`
      + `<div class="b21-user-head"><span><strong>${escapeHtml(subject)}</strong>`
      + `${row.mohalla ? ` · ${escapeHtml(row.mohalla)}` : ''}<br>`
      + `<span class="b21-status">${escapeHtml(rowStatusText(row, lang))}</span></span></div>`
      + `<details class="b21-edit"><summary aria-label="${aria('b24_install_edit_aria')}">${escapeHtml(t('b21_edit', lang))}</summary>`
      + `<label class="b21-label"${dir}>${escapeHtml(t('b21_pending_label', lang))}`
      + `<input class="b21-input" data-b21-pending="${escapeHtml(row.id)}" aria-label="${aria('b24_install_pending_aria')}" type="text" inputmode="decimal" autocomplete="off" value="${row.pending === null ? '' : escapeHtml(String(row.pending))}" placeholder="0"></label>`
      + `<label class="b21-label"${dir}>${escapeHtml(t('b21_paid_label', lang))}`
      + `<input class="b21-input" data-b21-paid="${escapeHtml(row.id)}" aria-label="${aria('b24_install_paid_aria')}" type="text" inputmode="decimal" autocomplete="off" value="${row.collected === null ? '' : escapeHtml(String(row.collected))}" placeholder="0"></label>`
      + `<div class="b21-actions">`
      + `<button type="button" class="primary-button b21-save" data-b21-action="save" data-b21-id="${escapeHtml(row.id)}" aria-label="${aria('b24_install_save_aria')}">${escapeHtml(t('b21_save', lang))}</button>`
      + `<button type="button" class="secondary-button b21-clear" data-b21-action="clear" data-b21-id="${escapeHtml(row.id)}" aria-label="${aria('b24_install_clear_aria')}">${escapeHtml(t('b21_clear', lang))}</button>`
      + '</div></details></div>';
  }).join('');
  const installHtml = `<details class="b21-install"${dir}>`
    + `<summary><strong>${escapeHtml(t('b21_install_title', lang))}</strong> · `
    + `${escapeHtml(formatPKR(install.pendingTotal))} · `
    + `${escapeHtml(t('b21_pending_users', lang, { count: install.pendingCount }))}</summary>`
    + `<p class="b21-note">${escapeHtml(t('b22_edit_hint', lang))}</p>`
    + `<label class="b21-label">${escapeHtml(t('b21_search_label', lang))}`
    + `<input class="b21-input" data-b21-filter type="search" autocomplete="off" placeholder="${escapeHtml(t('b21_search_ph', lang))}"></label>`
    + `<div class="b21-users">${userRows}</div></details>`;
  const closingRows = closing.rows.map((row) => (row.missing
    ? `<div class="b21-row"><span>${escapeHtml(monthLabel(row.month, lang))} · ${escapeHtml(t('b23_closing_missing', lang))}</span>`
      + `<span>${escapeHtml(t('b23_closing_no_record', lang))}</span></div>`
    : `<div class="b21-row">`
      + `<span>${escapeHtml(monthLabel(row.month, lang))} · ${escapeHtml(row.future ? b24Text('b26_closing_future', lang) : t(row.saved ? 'b21_closing_saved' : 'b21_closing_live', lang))}</span>`
      + `<span>${escapeHtml(t('b21_closing_pending', lang))} <strong>${escapeHtml(formatPKR(row.pending))}</strong>`
      + (row.future ? '' : ` · ${escapeHtml(t('b21_closing_cumulative', lang))} <strong>${escapeHtml(formatPKR(row.cumulative))}</strong>`)
      + `</span></div>`)).join('');
  const closingHtml = `<details class="b21-closing"${dir}>`
    + `<summary><strong>${escapeHtml(t('b21_closing_title', lang))}</strong> · `
    + `${escapeHtml(t('b22_closing_still_due', lang))} `
    + `<strong>${escapeHtml(formatPKR(breakdown.oldTotalCents / 100))}</strong></summary>`
    + (closing.rows.length ? closingRows : `<p class="b21-note">${escapeHtml(t('b21_closing_none', lang))}</p>`)
    + `<div class="b21-row"><span>${escapeHtml(t('b22_closing_still_due', lang))}</span>`
    + `<span><strong>${money(breakdown.oldTotalCents)}</strong></span></div>`
    + `<p class="b21-note">${escapeHtml(t('b21_closing_note', lang))}</p></details>`;
  return `<div class="b21-box">${breakdownHtml}${installHtml}${closingHtml}</div>`;
}

/** Refuse ki saaf wajah, operator ki zabaan mein. */
export function installPendingErrorText(code, lang) {
  if (code === 'over-fee') return t('b21_err_over', lang);
  if (code === 'no-fee') return t('b21_err_no_fee', lang);
  if (code === 'empty') return t('b21_err_empty', lang);
  if (code === 'no-change') return t('b22_err_no_change', lang);
  if (code === 'unknown-collected') return t('b22_err_unknown_clear', lang);
  if (code === 'over-collected') return t('b22_err_over_clear', lang);
  if (code === 'already-clear') return t('b22_err_already_clear', lang);
  return t('b21_err_invalid', lang);
}
