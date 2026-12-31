/**
 * dashboard-top-defaulters.js
 * High-Risk Defaulters & Delinquent Accounts Management Suite.
 *
 * Implements:
 * - Ranked Top Defaulters by outstanding balance with real cash-allocation derivation.
 * - Multi-month unpaid tracking with individual overdue month tags and oldest overdue days.
 * - Last recorded payment tracking (date, amount, method) to identify abandoned vs active accounts.
 * - Portfolio debt concentration analytics (% of total receivables held in top accounts).
 * - Risk cohort classification: Critical (3+ months / 60+ days), High (2 months / 30+ days), Moderate.
 * - One-tap bilingual Urdu & English WhatsApp payment reminder drafts (draft-only, never auto-sent).
 * - Debt-concentration visualizer (renderTopDefaultersSvg, kept name for
 *   callers) with HTML flex bar rows and concentration HUD.
 * - Formal RFC-4180 CSV export with UTF-8 BOM.
 * - Dual printable formats: A4 Executive Recovery Manifest and 80mm POS field collector slip.
 * - Accessible modal dialog controller (setupTopDefaultersModal) with filters and direct customer profile navigation.
 */

import {
  calculatePaymentAllocations,
  formatPKR,
  monthsForHistory,
  whatsappPhoneFor,
  manualBaqayaOutstandingCents,
  sanitizeCustomerBlock,
  missingCurrentMonthBillDue,
  isArchivedCustomer,
  isFreeConnectionCustomer
} from './core.js';
import {
  formatWhatsAppUrl,
  buildPaymentReminderMessage
} from './form-validation.js';
import {
  getWaadaTier,
  computeWaadaScore,
  setupWaadaChipDialog
} from './waada-queue.js';
import { setLiveWaada } from './waada-write.js';
import { t, getAppLanguage } from './nav-language.js';
import {
  buildDefaulterLockScript,
  buildDefaulterRestoreScript,
  buildLockDueSuspensionScript
} from './mikrotik-generator.js';
import {
  getEscalationStage,
  escalationBadgeLabel,
  escalationBadgeLabelKey,
  escalationBadgeClass,
  ESCALATION_STAGES,
  buildPrelockNoticeQueue,
  recordReminderDispatched,
  PRELOCK_NOTICE_STAGE
} from './reminder-queue.js';
import {
  sanitizePauseFields,
  vacationHoldState
} from './pause-billing.js';
import {
  sanitizeShieldFields,
  isShielded
} from './suspension-shield.js';
import {
  CONTACT_CHANNELS,
  contactBadgeHtml,
  contactChannelLabel,
  contactMarkedMessage,
  contactedToday,
  stampContact
} from './contact-cooldown-tracker.js';
import {
  classifyDefaulterFromMonths
} from './defaulter-risk-segment.js';
import { areaFilterKey, customerAreaKey } from './area-operations.js';
import { canonicalMohalla } from './phase3.js';
import { totalOutstandingFigures } from './manual-baqaya.js';
import { billReminderStatusPillHtml, billReminderButtonMarkup } from './bill-reminder.js';
import { packageReminderButtonMarkup } from './package-reminder.js';

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(str) {
  return escapeHtml(str);
}

// Residual batch (2026-12-19): damaged/imported records must never
// crash the dues list or print NaN/undefined figures.
const numOr0 = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const pkrText = (v) => Math.round(numOr0(v)).toLocaleString('en-PK');
// Search fold: Urdu/Arabic-Indic digits and phone separators, so
// ۹۰۰۱ finds #9001 and 03001234567 finds a dashed stored phone.
const foldSearch = (v) => String(v ?? '')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6F0))
  .toLowerCase();
const digitsOnly = (v) => foldSearch(v).replace(/\D/g, '');

/**
 * Formats a Date object as YYYY-MM-DD using Pakistan Standard Time (Asia/Karachi).
 * @param {Date} date
 * @returns {string}
 */
export function formatDateYmd(date) {
  if (!date || isNaN(date.getTime())) return '';
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).filter(p => p.type !== 'literal').map(p => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Calculates calendar day difference between two YYYY-MM-DD dates in Pakistan Standard Time.
 * @param {string} dateStrA
 * @param {string} dateStrB
 * @returns {number} Days difference (dateStrA - dateStrB)
 */
export function diffCalendarDays(dateStrA, dateStrB) {
  if (!dateStrA || !dateStrB) return 0;
  const parseYmd = s => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const msA = parseYmd(dateStrA);
  const msB = parseYmd(dateStrB);
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) return 0;
  return Math.round((msA - msB) / (1000 * 60 * 60 * 24));
}

/**
 * Evaluates full defaulters list ranked by outstanding balance.
 *
 * @param {Object} state - Full application state
 * @param {Object} [options]
 * @param {Date} [options.referenceDate=new Date()]
 * @param {number|null} [options.limit=20] - Top N accounts (null or 0 for all)
 * @param {string} [options.area='all'] - Area filter
 * @param {string} [options.riskLevel='all'] - 'all', 'critical', 'high', 'moderate'
 * @param {string} [options.search=''] - Search query (name, number, phone, mohalla)
 * @param {number} [options.minOutstanding=1] - Minimum PKR outstanding
 * @returns {Object} Defaulter data and portfolio concentration metrics
 */
export function calculateTopDefaulters(state, {
  referenceDate = new Date(),
  limit = 20,
  area = 'all',
  riskLevel = 'all',
  search = '',
  minOutstanding = 1,
  waadaTier = 'all',
  escalation = 'all'
} = {}) {
  const refYmd = formatDateYmd(referenceDate);
  const allocations = calculatePaymentAllocations(state || { customers: [] });
  const customers = Array.isArray(state?.customers) ? state.customers : [];

  let totalReceivablesDues = 0;
  let allDefaulters = [];

  for (const c of customers) {
    // Batch32 Dashboard: archived/free ki canonical pehchan core
    // se, bridge ke saath ek sach — 'false'/'0'/'no' zinda paid
    // customer Due list mein hai, 'yes'/1 archived/free bahar hai.
    if (isArchivedCustomer(c)) continue;
    // Owner rule (2026-10-29): free connections never owe anything —
    // they are excluded from defaulter lists and receivables totals.
    if (isFreeConnectionCustomer(c)) continue;

    let customerDuesCents = 0;
    // Partially-paid badge figures: across the still-unpaid bills,
    // how much of their gross price has already been paid toward
    // them (gross minus balance due), so the card can badge
    // "Partially Paid PKR paid/total" beside the remaining due.
    let partialPaidCents = 0;
    let partialTotalCents = 0;
    const unpaidMonthsList = [];
    let oldestDueDateYmd = null;
    let maxOverdueDays = 0;

    // Collect all historical payments to find the most recent one
    let latestPayment = null;

    const bills = Array.isArray(c.bills) ? c.bills : [];
    for (const bill of bills) {
      if (Array.isArray(bill.payments)) {
        for (const p of bill.payments) {
          if (!latestPayment || (p.date && p.date.localeCompare(latestPayment.date) > 0)) {
            latestPayment = p;
          }
        }
      }

      // Check remaining balance for this bill from allocations
      const allocSummary = allocations.forMonth?.(c.id, bill.month);
      const balanceDueCents = allocSummary?.balanceDueCents !== null && allocSummary?.balanceDueCents !== undefined
        ? allocSummary.balanceDueCents
        : Math.round(Number(bill.dueAmount || bill.amount || 0) * 100);

      if (balanceDueCents > 0) {
        customerDuesCents += balanceDueCents;
        const grossCents = Math.round(Number(bill.dueAmount || bill.amount || 0) * 100);
        if (grossCents > balanceDueCents) {
          partialPaidCents += grossCents - balanceDueCents;
          partialTotalCents += grossCents;
        }
        const billMonth = typeof bill.month === 'string' && /^\d{4}-\d{2}$/.test(bill.month) ? bill.month : '';
        const dueYmd = (typeof bill.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(bill.dueDate)) ? bill.dueDate : (billMonth ? `${billMonth}-05` : refYmd);
        const daysOverdue = Math.max(0, diffCalendarDays(refYmd, dueYmd));

        unpaidMonthsList.push({
          month: billMonth || dueYmd.slice(0, 7),
          dueYmd,
          daysOverdue,
          balanceDue: Math.round(balanceDueCents / 100)
        });

        if (!oldestDueDateYmd || dueYmd.localeCompare(oldestDueDateYmd) < 0) {
          oldestDueDateYmd = dueYmd;
        }
        if (daysOverdue > maxOverdueDays) {
          maxOverdueDays = daysOverdue;
        }
      }
    }

    // December-paid bug (2026-12-16): the current month bill missing
    // or unpriced (price-schedule gap) after a settled previous month
    // is a real due at the known price — list it, or the customer
    // vanishes from the due list although the month was never paid.
    // Genuine advance covering it nets to 0 and stays unlisted.
    const currentMonth = refYmd.slice(0, 7);
    const missingCurrent = missingCurrentMonthBillDue(c, currentMonth, allocations);
    if (missingCurrent?.amountCents > 0) {
      customerDuesCents += missingCurrent.amountCents;
      const dueYmd = `${currentMonth}-05`;
      const daysOverdue = Math.max(0, diffCalendarDays(refYmd, dueYmd));
      unpaidMonthsList.push({ month: currentMonth, dueYmd, daysOverdue, balanceDue: Math.round(missingCurrent.amountCents / 100), billMissing: true });
      if (!oldestDueDateYmd || dueYmd.localeCompare(oldestDueDateYmd) < 0) oldestDueDateYmd = dueYmd;
      if (daysOverdue > maxOverdueDays) maxOverdueDays = daysOverdue;
    }

    // Due Add-amount: the card figure is the collectable total — bill
    // dues PLUS unpaid manual baqaya (the Additional Pending write
    // path), matching the dues-recovery list.
    // Due manual-add (2026-12-16, owner rule): listing needs only a
    // positive TOTAL — a baqaya-only customer (manually added bill /
    // installation-fee / remaining bakaya, no open bill) is exactly
    // the reh-gaya customer the owner adds by hand, so he lists here
    // and counts in the header/receivables totals like everyone else.
    const billOutstanding = Math.round(customerDuesCents / 100);
    const manualBaqaya = Math.round(manualBaqayaOutstandingCents(c) / 100);
    const totalOutstanding = billOutstanding + manualBaqaya;
    if (totalOutstanding > 0) {
      totalReceivablesDues += totalOutstanding;

      // Determine risk category based on unpaid months and age
      let riskCategory = 'moderate';
      if (unpaidMonthsList.length >= 3 || maxOverdueDays >= 60) {
        riskCategory = 'critical';
      } else if (unpaidMonthsList.length >= 2 || maxOverdueDays >= 30) {
        riskCategory = 'high';
      }

      allDefaulters.push({
        id: c.id,
        customerNumber: c.customerNumber,
        name: c.name == null || c.name === '' ? 'Unnamed Subscriber' : String(c.name),
        phone: c.phone == null ? '' : String(c.phone),
        billReminders: c.billReminders,
        packageReminders: c.packageReminders,
        packageReminderMonths: c.packageReminderMonths,
        area: c.area || 'Shahdara',
        // Top Defaulters polish (2026-11-13): normalize the mohalla once
        // here so the card, the CSV Mohalla column and the print/briefing
        // rows share one value (canonicalMohalla folds spelling variants
        // like "Mohalla Bani" to the fixed-list label; a stored value that
        // matches nothing keeps its own label — a literally truncated
        // stored value cannot be recovered, that is a live-ledger data fix).
        mohalla: canonicalMohalla(c.mohalla || '')?.label || '',
        address: c.address || '',
        serviceStatus: c.serviceStatus || 'active',
        // Due-list block (2026-12-15): the card badge + menu read the
        // sanitized block stamp; the due figure is untouched, so a
        // blocked customer stays listed with the same total.
        blockState: sanitizeCustomerBlock(c).blockState,
        blockedAt: sanitizeCustomerBlock(c).blockedAt,
        package: c.packageSpeed || c.package || 'Standard',
        totalOutstanding,
        billOutstanding,
        manualBaqaya,
        partialPaidAmount: Math.round(partialPaidCents / 100),
        partialTotalAmount: Math.round(partialTotalCents / 100),
        unpaidMonths: unpaidMonthsList.sort((a, b) => a.month.localeCompare(b.month)),
        unpaidMonthsCount: unpaidMonthsList.length,
        oldestDueDate: oldestDueDateYmd || 'N/A',
        oldestOverdueDays: maxOverdueDays,
        lastPaymentDate: latestPayment?.date || null,
        lastPaymentAmount: latestPayment?.amount != null && Number.isFinite(Number(latestPayment.amount)) ? Number(latestPayment.amount) : null,
        lastPaymentMethod: latestPayment?.method || null,
        riskCategory,
        // SISP-3: Waada promise fields live on the customer record.
        promiseDate: typeof c.promiseDate === 'string' ? c.promiseDate : null,
        promiseAmount: c.promiseAmount ?? null,
        promiseNote: c.promiseNote ?? '',
        waadaTier: getWaadaTier(c, totalOutstanding, refYmd),
        // SISP-159: defaulter risk segment (🟢 polite / 🟡 standard /
        // 🔴 chronic) derived from this row's own unpaid months and the
        // customer's waada record — informational chip only.
        riskSegment: classifyDefaulterFromMonths(c, {
          outstanding: totalOutstanding,
          unpaidMonths: unpaidMonthsList.map(m => m.month),
          todayStr: refYmd
        }),
        // SISP-98: lifetime Waada reliability (kept vs broken promises),
        // derived from recorded resolutions by waada-queue — the row
        // badge below renders it next to the live promise badge.
        waadaScore: computeWaadaScore(c, totalOutstanding, refYmd),
        // SISP-38: calendar-day escalation stage (grace / final-notice /
        // lock-due) for the reference date; null before the 5th.
        escalationStage: getEscalationStage(c, totalOutstanding, refYmd)?.stage ?? null,
        // SISP-47: vacation-hold state for the reference date. The row
        // stays visible — pre-hold arrears are real — but it is badged
        // On Hold, and the MikroTik lock/suspension generators refuse
        // to sweep the customer (mikrotik-generator.js guard).
        vacationHold: vacationHoldState(c, refYmd),
        pauseAutoResumeDate: sanitizePauseFields(c).autoResumeDate,
        // SISP-148: do-not-suspend shield for the reference date. The
        // row stays visible — the debt is real and still owed — but it
        // is badged, and the MikroTik lock/suspension generators skip
        // the customer while the shield is active (generator guard).
        // Null when there is no active shield.
        suspensionShield: isShielded(c, refYmd)
          ? { until: sanitizeShieldFields(c).doNotSuspendUntil, reason: sanitizeShieldFields(c).doNotSuspendReason }
          : null
      });
    }
  }

  // Sort descending by total outstanding; tie-break by oldest overdue days then customer number
  allDefaulters.sort((a, b) =>
    b.totalOutstanding - a.totalOutstanding ||
    b.oldestOverdueDays - a.oldestOverdueDays ||
    a.customerNumber - b.customerNumber
  );

  const totalDefaultersCount = allDefaulters.length;

  // Apply filters
  let filtered = allDefaulters;

  if (minOutstanding > 1) {
    filtered = filtered.filter(item => item.totalOutstanding >= minOutstanding);
  }

  if (area && area !== 'all') {
    // Plan T (intentional behaviour change): the area filter now uses
    // the shared canonical-mohalla rule from area-operations.js, so a
    // defaulter whose mohalla is "BANII" is found by the "Bani" filter
    // even when the saved area field says something else — the same
    // rule the Customers list already used. Zone-merging rules and all
    // figures are untouched; only which rows the filter keeps changes.
    const targetKey = areaFilterKey(area);
    filtered = filtered.filter(item => targetKey !== null && customerAreaKey(item) === targetKey);
  }

  if (riskLevel && riskLevel !== 'all') {
    filtered = filtered.filter(item => item.riskCategory === riskLevel);
  }

  // SISP-3: Waada tier filter — 'broken' (overdue promises), 'active' (no
  // promise), 'promised' (snoozed, future promise). 'all' keeps ranking.
  if (waadaTier && waadaTier !== 'all') {
    filtered = filtered.filter(item => item.waadaTier === waadaTier);
  }

  // SISP-38: escalation stage counts for the set filtered so far (drives
  // the Lock Due filter button), then the escalation stage filter itself
  // ('grace' / 'final-notice' / 'lock-due'). 'all' keeps ranking.
  const escalationCounts = { grace: 0, finalNotice: 0, lockDue: 0 };
  for (const item of filtered) {
    if (item.escalationStage === ESCALATION_STAGES.GRACE) escalationCounts.grace++;
    else if (item.escalationStage === ESCALATION_STAGES.FINAL_NOTICE) escalationCounts.finalNotice++;
    else if (item.escalationStage === ESCALATION_STAGES.LOCK_DUE) escalationCounts.lockDue++;
  }
  if (escalation && escalation !== 'all') {
    filtered = filtered.filter(item => item.escalationStage === escalation);
  }

  if (search && String(search).trim()) {
    const q = foldSearch(search).trim();
    const qDigits = digitsOnly(search);
    filtered = filtered.filter(item =>
      String(item.customerNumber ?? '').includes(q) ||
      foldSearch(item.name).includes(q) ||
      (item.phone && foldSearch(item.phone).includes(q)) ||
      (qDigits.length >= 4 && digitsOnly(item.phone).includes(qDigits)) ||
      (item.mohalla && foldSearch(item.mohalla).includes(q)) ||
      (item.area && foldSearch(item.area).includes(q))
    );
  }

  // Assign rankings before slicing
  const ranked = filtered.map((item, index) => ({
    ...item,
    rank: index + 1
  }));

  // Slice to limit if specified
  const limitNum = Number(limit);
  const accounts = (limitNum && limitNum > 0) ? ranked.slice(0, limitNum) : ranked;

  // Metrics for the active set
  const topDefaultersDues = accounts.reduce((sum, item) => sum + item.totalOutstanding, 0);
  // Header total: every defaulter in the (filtered) list before the
  // Top-N slice, so the header never understates the list it heads.
  const listTotalDues = ranked.reduce((sum, item) => sum + item.totalOutstanding, 0);
  const topConcentrationPercent = totalReceivablesDues > 0
    ? Math.round((topDefaultersDues / totalReceivablesDues) * 100)
    : 0;
  const criticalDefaultersCount = accounts.filter(item => item.riskCategory === 'critical').length;
  // Blocked total (2026-12-17, owner request): every blocked /
  // temporary-blocked user in the ledger, split by kind — not just
  // the filtered defaulter slice, so the header always answers
  // "kitne banday blocked hain". Archived / FREE never count.
  let temporaryBlockedCount = 0;
  let unpaidBlockedCount = 0;
  for (const c of customers) {
    if (isArchivedCustomer(c) || isFreeConnectionCustomer(c)) continue; // Batch32 canonical, blocked count bhi wahi sach
    const kind = sanitizeCustomerBlock(c).blockState;
    if (kind === 'temporary') temporaryBlockedCount++;
    else if (kind === 'unpaid') unpaidBlockedCount++;
  }
  const blockedTotalCount = temporaryBlockedCount + unpaidBlockedCount;
  const highDefaultersCount = accounts.filter(item => item.riskCategory === 'high').length;
  const moderateDefaultersCount = accounts.filter(item => item.riskCategory === 'moderate').length;
  const maxSingleDues = accounts.length ? accounts[0].totalOutstanding : 0;
  const averageDues = accounts.length ? Math.round(topDefaultersDues / accounts.length) : 0;

  const summaryByArea = {};
  const summaryByRisk = {
    critical: { count: criticalDefaultersCount, dues: 0 },
    high: { count: highDefaultersCount, dues: 0 },
    moderate: { count: moderateDefaultersCount, dues: 0 }
  };
  accounts.forEach(item => {
    const a = item.area || 'Shahdara';
    if (!summaryByArea[a]) summaryByArea[a] = { accounts: 0, totalDues: 0 };
    summaryByArea[a].accounts++;
    summaryByArea[a].totalDues += item.totalOutstanding;
    if (summaryByRisk[item.riskCategory]) {
      summaryByRisk[item.riskCategory].dues += item.totalOutstanding;
    }
  });

  return {
    accounts,
    summaryByArea,
    summaryByRisk,
    metrics: {
      totalReceivablesDues,
      totalDefaultersCount,
      topDefaultersCount: accounts.length,
      topDefaultersDues,
      listTotalDues,
      headerTotalDues: totalReceivablesDues,
      topConcentrationPercent,
      criticalDefaultersCount,
      blockedTotalCount,
      temporaryBlockedCount,
      unpaidBlockedCount,
      highDefaultersCount,
      moderateDefaultersCount,
      maxSingleDues,
      averageDues,
      limit: limitNum || totalDefaultersCount,
      areaFilter: area,
      riskFilter: riskLevel,
      waadaFilter: waadaTier,
      escalationFilter: escalation,
      escalationCounts,
      searchQuery: search,
      referenceDateYmd: refYmd
    }
  };
}

/** Overdue WhatsApp reminder (owner template, verbatim): one short
 *  Urdu message with the customer name and the card's collectable
 *  total filled in automatically. Draft-only via wa.me, never sent. */
export function buildOverdueWhatsAppReminderMessage({ name = '', amount = 0, template = 'named' } = {}) {
  const shown = `PKR ${Math.round(Number(amount) || 0).toLocaleString('en-PK')}`;
  // Simple Janab variant (owner request 2026-12-17): same short Urdu
  // template with no customer name — 'جناب' instead, amount still
  // auto-filled. The named template stays the default.
  if (template === 'janab') {
    return `اسلام علیکم جناب، برائے مہربانی اپنا بقایا بل ${shown} ادا کر دیں تاکہ انٹرنیٹ سروس بحال رہے۔ شکریہ`;
  }
  return `اسلام علیکم ${String(name).trim()} برائے مہربانی اپنا بقایا بل ${shown} ادا کر دیں تاکہ انٹرنیٹ سروس بحال رہے۔ شکریہ`;
}

/**
 * Builds high-priority bilingual Urdu & English WhatsApp payment reminder draft.
 * @param {Object} params
 * @param {Object} params.customer
 * @param {Object} params.defaulterRow
 * @param {string} [params.customNote]
 * @returns {string} Text of message
 */
export function buildDefaulterWhatsAppMessage({
  customer,
  defaulterRow,
  customNote = ''
}) {
  const monthsStr = (Array.isArray(defaulterRow.unpaidMonths) ? defaulterRow.unpaidMonths : []).map(m => m?.month).filter(Boolean).join(', ');
  const lastPayText = defaulterRow.lastPaymentDate
    ? `Last payment: PKR ${pkrText(defaulterRow.lastPaymentAmount)} on ${defaulterRow.lastPaymentDate}`
    : 'No recent payments on record';
  const lastPayUrdu = defaulterRow.lastPaymentDate
    ? `آخری ادائیگی: PKR ${pkrText(defaulterRow.lastPaymentAmount)} بروز ${defaulterRow.lastPaymentDate}`
    : 'پچھلے کسی ریکارڈ پر ادائیگی نہیں ملی';

  return [
    `*🚨 SHAH DARA BROADBAND - OVERDUE RECOVERY NOTICE / بل ادائیگی کا حتمی نوٹس*`,
    `----------------------------------------`,
    `محترم صارف: *${customer.name || defaulterRow.name}* (ID: #${customer.customerNumber || defaulterRow.customerNumber})`,
    `علاقہ / محلہ: ${customer.mohalla || customer.area || defaulterRow.area || 'Shahdara'}`,
    `پیکیج: *${customer.packageSpeed || customer.package || defaulterRow.package || 'Internet'}*`,
    ``,
    `*کل واجب الادا بقایا جات / Total Outstanding Dues:*`,
    `💰 *PKR ${pkrText(defaulterRow.totalOutstanding)}*`,
    ``,
    `غیر ادا شدہ مہینے / Unpaid Months: *${monthsStr}* (${defaulterRow.unpaidMonthsCount} months)`,
    `تاخیر کی مدت / Overdue Period: *${defaulterRow.oldestOverdueDays} days*`,
    `${lastPayUrdu} (${lastPayText})`,
    ``,
    `⚠️ *اہم انتباہ / Disconnection Notice:*`,
    `آپ کا کنکشن واجب الادا بل کی عدم ادائیگی کی وجہ سے معطل کیا جا سکتا ہے۔ بلاتفطل انٹرنیٹ سروس کے لیے آج ہی بقایا رقم جمع کروائیں۔`,
    `Kindly settle your outstanding balance immediately to avoid service suspension.`,
    customNote ? `\nنوٹ: ${customNote}` : '',
    ``,
    `ادائیگی کے ذرائع / Payment Options:`,
    `• JazzCash / Easypaisa qabool hai — number bill reminder picture par diya gaya hai.`,
    `• برائے مہربانی ادائیگی کی رسید کا سکرین شاٹ بھیج دیں۔`,
    `• فیلڈ کلکٹر وزٹ پر نقد رسید حاصل کریں۔`,
    `شکریہ · شاہدرہ براڈبینڈ کسٹمر کیئر`
  ].filter(Boolean).join('\n');
}

/**
 * Renders the debt-concentration chart as HTML flex rows.
 * Mobile layout fix (2026-12-17): the old SVG put rank + long name +
 * area/age metadata + amount on one text line, so long names collided
 * with the amount on a phone. Each row is now a clean 2-row flex
 * header — row 1: rank + name (ellipsis) left, amount (nowrap,
 * tabular) right; row 2: muted area/age metadata — above the bar.
 * The export keeps its historical name for existing callers.
 * @param {Object} defaulterData - Output of calculateTopDefaulters
 * @returns {string} HTML markup string
 */
export function renderTopDefaultersSvg(defaulterData) {
  const accounts = defaulterData?.accounts ? defaulterData.accounts.slice(0, 10) : [];
  const metrics = defaulterData?.metrics || {};
  const maxDues = accounts.length ? Math.max(1, ...accounts.map(a => numOr0(a.totalOutstanding))) : 1000;

  const rows = accounts.map((acc) => {
    const widthPct = Math.min(100, Math.max(4, Math.round((numOr0(acc.totalOutstanding) / maxDues) * 100)));
    const risk = acc.riskCategory === 'critical' ? 'critical'
      : acc.riskCategory === 'high' ? 'high' : 'moderate';
    return `
      <div class="td-bar-row" data-cust-id="${escapeHtml(acc.id)}">
        <div class="td-bar-head">
          <span class="td-bar-name" dir="auto" title="#${escapeHtml(acc.rank)} ${escapeHtml(acc.name)}">#${escapeHtml(acc.rank)} ${escapeHtml(acc.name)}</span>
          <span class="td-bar-amount td-bar-amount--${risk}">PKR ${pkrText(acc.totalOutstanding)}</span>
        </div>
        <div class="td-bar-meta">${escapeHtml(acc.area || 'Shahdara')} · ${numOr0(acc.unpaidMonthsCount)}m</div>
        <div class="td-bar-track"><span class="td-bar-fill td-bar-fill--${risk}" style="width: ${widthPct}%"></span></div>
      </div>`;
  }).join('');

  return `
    <div class="td-chart-card">
      <div class="td-chart-title">Top Defaulters Debt Concentration</div>
      <div class="td-chart-sub">Outstanding accounts ranked by total cumulative overdue</div>
      <span class="td-chart-badge">Top Debt: ${metrics.topConcentrationPercent || 0}% of Receivables</span>
      ${accounts.length ? `<div class="td-bar-list">${rows}</div>` : `
        <p class="td-chart-empty">No delinquent accounts on record. All subscriber balances are fully settled!</p>
      `}
      ${accounts.length ? `
      <div class="td-chart-legend">
        <span><i class="td-legend-dot td-legend-dot--critical"></i>Critical (3m+ / 60d+)</span>
        <span><i class="td-legend-dot td-legend-dot--high"></i>High (2m / 30d+)</span>
        <span><i class="td-legend-dot td-legend-dot--moderate"></i>Moderate (1m)</span>
      </div>` : ''}
      <div class="td-chart-telemetry">
        <span>Top Accounts Dues: <strong class="td-telemetry-critical">PKR ${(metrics.topDefaultersDues || 0).toLocaleString('en-PK')}</strong></span>
        <span>Total Portfolio: <strong>PKR ${(metrics.totalReceivablesDues || 0).toLocaleString('en-PK')}</strong></span>
      </div>
    </div>
  `;
}

/**
 * Generates RFC-4180 CSV content with UTF-8 BOM.
 * @param {Object} defaulterData - Output of calculateTopDefaulters
 * @returns {string} CSV string
 */
export function generateTopDefaultersCsv(defaulterData) {
  const accounts = defaulterData?.accounts || [];
  const headers = [
    'Rank',
    'Customer Number',
    'Customer Name',
    'Phone',
    'Area',
    'Mohalla',
    'Package',
    'Service Status',
    'Total Outstanding (PKR)',
    'Unpaid Months Count',
    'Unpaid Months List',
    'Oldest Due Date',
    'Days Overdue',
    'Last Payment Date',
    'Last Payment Amount (PKR)',
    'Last Payment Method',
    'Risk Level'
  ];

  const escapeCsv = val => {
    let s = String(val ?? '');
    // Spreadsheet formula injection: a name/area starting with
    // = + - @ (or tab/CR) must open as text, never as a formula.
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  const rows = accounts.map(acc => [
    acc.rank,
    acc.customerNumber,
    acc.name,
    acc.phone || 'None',
    acc.area,
    acc.mohalla || 'None',
    acc.package,
    acc.serviceStatus,
    numOr0(acc.totalOutstanding),
    numOr0(acc.unpaidMonthsCount),
    (Array.isArray(acc.unpaidMonths) ? acc.unpaidMonths : []).map(m => m?.month).filter(Boolean).join('; '),
    acc.oldestDueDate,
    acc.oldestOverdueDays,
    acc.lastPaymentDate || 'Never',
    acc.lastPaymentAmount !== null ? acc.lastPaymentAmount : 0,
    acc.lastPaymentMethod || 'None',
    String(acc.riskCategory || 'moderate').toUpperCase()
  ].map(escapeCsv).join(','));

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

/**
 * Generates printable HTML recovery report (A4 or 80mm thermal receipt slip).
 * @param {Object} params
 * @param {Object} params.defaulterData
 * @param {string} [params.format='a4'] - 'a4' or 'thermal'
 * @param {Date} [params.referenceDate=new Date()]
 * @returns {string} HTML markup string
 */
export function generateTopDefaultersPrintHtml({
  defaulterData,
  format = 'a4',
  referenceDate = new Date()
}) {
  const accounts = defaulterData?.accounts || [];
  const metrics = defaulterData?.metrics || {};
  const dateStr = formatDateYmd(referenceDate);

  if (format === 'thermal') {
    const items = accounts.map(acc => `
      <div style="border-bottom:1px dashed #444; padding:4px 0; font-size:11px;">
        <div style="display:flex; justify-content:space-between; font-weight:bold;">
          <span>#${escapeHtml(acc.rank)} ID:${escapeHtml(acc.customerNumber)} ${escapeHtml(acc.name)}</span>
          <span>PKR ${pkrText(acc.totalOutstanding)}</span>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:10px; color:#333;">
          <span>Ph: ${escapeHtml(acc.phone || 'None')}</span>
          <span>${numOr0(acc.unpaidMonthsCount)}m overdue (${numOr0(acc.oldestOverdueDays)}d)</span>
        </div>
        <div style="font-size:9px; color:#555;">
          ${escapeHtml(acc.mohalla || acc.area || 'Shahdara')}
        </div>
      </div>
    `).join('');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Top Defaulters Field Slip</title>
        <style>
          @page { size: 80mm auto; margin: 0; }
          body { font-family: monospace; width: 80mm; margin: 0; padding: 6px; font-size: 11px; color:#000; }
          .head { text-align: center; border-bottom: 2px solid #000; padding-bottom: 4px; margin-bottom: 6px; }
          .kpi { display: flex; justify-content: space-between; font-weight: bold; margin: 2px 0; }
        </style>
      </head>
      <body>
        <div class="head">
          <h3 style="margin:0;">SHAHDARA BROADBAND</h3>
          <div style="font-weight:bold;">TOP DEFAULTERS COLLECTION MANIFEST</div>
          <div>Date: ${dateStr}</div>
        </div>
        <div class="kpi"><span>Top Accounts:</span><span>${accounts.length}</span></div>
        <div class="kpi"><span>Total Top Dues:</span><span>PKR ${pkrText(metrics.topDefaultersDues)}</span></div>
        <div class="kpi"><span>Debt Concentration:</span><span>${numOr0(metrics.topConcentrationPercent)}%</span></div>
        <div style="border-top:1px solid #000; margin:6px 0;"></div>
        <div>
          ${items || '<div style="text-align:center;">No defaulters on record</div>'}
        </div>
        <div style="text-align:center; margin-top:8px; font-size:9px; border-top:1px solid #000; padding-top:4px;">
          *** FIELD RECOVERY RUN SHEET ***
        </div>
      </body>
      </html>
    `;
  }

  // Formal A4 Report
  const tableRows = accounts.map(acc => {
    const riskBadge = acc.riskCategory === 'critical'
      ? '<span style="background:#f8d7da; color:#721c24; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:bold;">CRITICAL</span>'
      : acc.riskCategory === 'high'
        ? '<span style="background:#fff3cd; color:#856404; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:bold;">HIGH</span>'
        : '<span style="background:#d4edda; color:#155724; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:bold;">MODERATE</span>';

    const monthsBadges = (Array.isArray(acc.unpaidMonths) ? acc.unpaidMonths : []).map(m =>
      `<span style="background:#e2e8f0; padding:1px 4px; border-radius:3px; font-size:9px; margin-right:2px;">${escapeHtml(m?.month ?? '')}</span>`
    ).join('');

    return `
      <tr>
        <td style="text-align:center; font-weight:bold;">#${escapeHtml(acc.rank)}</td>
        <td>
          <strong>#${escapeHtml(acc.customerNumber)} ${escapeHtml(acc.name)}</strong><br>
          <small style="color:#64748b;">${escapeHtml(acc.mohalla || acc.area || 'Shahdara')}</small>
        </td>
        <td>${escapeHtml(acc.phone || '—')}</td>
        <td>${escapeHtml(acc.area)}</td>
        <td>${monthsBadges}<br><small style="color:#d9534f;">${numOr0(acc.oldestOverdueDays)} days overdue</small></td>
        <td><small>${acc.lastPaymentDate ? `${escapeHtml(acc.lastPaymentDate)}<br>PKR ${pkrText(acc.lastPaymentAmount)}` : 'Never'}</small></td>
        <td style="font-weight:bold; color:#dc2626; font-size:13px;">PKR ${pkrText(acc.totalOutstanding)}</td>
        <td class="text-center">${riskBadge}</td>
      </tr>
    `;
  }).join('');

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Top Defaulters & Receivables Recovery Ledger - A4</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 15mm; color: #1e293b; font-size: 12px; line-height: 1.4; }
        .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0056b3; padding-bottom: 10px; margin-bottom: 14px; }
        .brand { font-size: 20px; font-weight: 800; color: #0056b3; }
        .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
        .kpi-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px; }
        .kpi-card span { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: bold; display: block; }
        .kpi-card strong { font-size: 16px; color: #0f172a; }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
        th { background: #f1f5f9; font-size: 11px; font-weight: 700; }
        .footer { margin-top: 20px; border-top: 1px solid #cbd5e1; padding-top: 8px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
        .signature-block { display: flex; justify-content: space-between; margin-top: 30px; font-size: 11px; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <div class="brand">SHAHDARA BROADBAND ISP</div>
          <div style="font-size:14px; font-weight:600; color:#334155;">Top Defaulters & High-Risk Receivables Recovery Manifest</div>
          <div style="font-size:11px; color:#64748b;">Prioritized recovery triage for field collectors & billing management</div>
        </div>
        <div style="text-align:right;">
          <div><strong>Report Date:</strong> ${dateStr} PKT</div>
          <div><strong>Accounts Listed:</strong> ${accounts.length}</div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><span>Top Accounts Dues</span><strong style="color:#dc2626;">PKR ${pkrText(metrics.topDefaultersDues)}</strong></div>
        <div class="kpi-card"><span>Total Portfolio Debt</span><strong style="color:#0056b3;">PKR ${pkrText(metrics.totalReceivablesDues)}</strong></div>
        <div class="kpi-card"><span>Debt Concentration</span><strong style="color:#ea580c;">${numOr0(metrics.topConcentrationPercent)}%</strong></div>
        <div class="kpi-card"><span>Critical Accounts (3m+)</span><strong style="color:#dc2626;">${numOr0(metrics.criticalDefaultersCount)}</strong></div>
      </div>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Subscriber</th>
            <th>Phone</th>
            <th>Area</th>
            <th>Unpaid Months & Overdue</th>
            <th>Last Payment</th>
            <th>Total Outstanding</th>
            <th>Risk</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows || '<tr><td colspan="8" style="text-align:center; padding:15px;">No delinquent accounts found.</td></tr>'}
        </tbody>
      </table>

      <div class="signature-block">
        <div>Prepared by: _______________________ (Billing Desk)</div>
        <div>Collector Assigned: _______________________</div>
        <div>Owner Authorization: _______________________</div>
      </div>

      <div class="footer">
        <span>Shahdara ISP Offline Billing & Business Engine · Confidential Internal Recovery Document</span>
        <span>Generated from local storage · Zero third-party cloud dependency</span>
      </div>
    </body>
    </html>
  `;
}

/**
 * Builds clipboard-ready executive summary text.
 * @param {Object} defaulterData
 * @param {Date} [referenceDate=new Date()]
 * @returns {string} Text summary
 */
export function generateTopDefaultersBriefing(defaulterData, referenceDate = new Date()) {
  const accounts = defaulterData?.accounts || [];
  const metrics = defaulterData?.metrics || {};
  const dateStr = formatDateYmd(referenceDate);

  const lines = [
    `📊 SHAHDARA BROADBAND - TOP DEFAULTERS EXECUTIVE BRIEFING`,
    `Generated: ${dateStr} PKT`,
    `--------------------------------------------------`,
    `• Total Delinquent Accounts: ${numOr0(metrics.totalDefaultersCount)}`,
    `• Total Outstanding Receivables: PKR ${pkrText(metrics.totalReceivablesDues)}`,
    `• Top ${accounts.length} Accounts Debt Volume: PKR ${pkrText(metrics.topDefaultersDues)}`,
    `• Debt Concentration: ${numOr0(metrics.topConcentrationPercent)}% of all debt is in top ${accounts.length} accounts`,
    `• Critical Risk Accounts (3+ months): ${numOr0(metrics.criticalDefaultersCount)}`,
    `• Highest Single Debt: PKR ${pkrText(metrics.maxSingleDues)}`,
    `• Average Top Debt: PKR ${pkrText(metrics.averageDues)}`,
    ``,
    `TOP ${accounts.length} ACCOUNTS ROSTER:`
  ];

  accounts.forEach(acc => {
    lines.push(
      `#${acc.rank ?? ''} [ID #${acc.customerNumber ?? ''}] ${acc.name ?? ''} (${acc.area ?? ''}): PKR ${pkrText(acc.totalOutstanding)} - ${numOr0(acc.unpaidMonthsCount)} mos unpaid (Ph: ${acc.phone || 'None'})`
    );
  });

  lines.push(``);
  lines.push(`Immediate Action: Dispatch WhatsApp disconnection warnings & field recovery visits.`);
  return lines.join('\n');
}

/**
 * Due manual-add (2026-12-16, owner request): the due list carries a
 * manual-add section so a customer who reh gaya (missed) can be added
 * by hand — search + dropdown select, bakaya type (bill / installation
 * fee / remaining bill amount), amount + note + date, saved through
 * core's additive addManualBaqayaEntry by the host. The type rides the
 * entry note prefix (no new schema field), so the history stays
 * readable everywhere the note already shows.
 */
export const DUE_MANUAL_ADD_TYPES = {
  bill: 'Bill bakaya',
  installation: 'Installation fee',
  remaining: 'Remaining bill amount'
};

export function dueManualAddNote(type, note) {
  const label = DUE_MANUAL_ADD_TYPES[type] || DUE_MANUAL_ADD_TYPES.bill;
  const clean = String(note || '').trim();
  return clean ? `${label} — ${clean}` : label;
}

/** Dropdown options for manual-add: active, non-archived, non-FREE
 *  customers (the core guards refuse the rest), filtered by the same
 *  name / number / phone / mohalla matching as the defaulter search. */
export function dueManualAddOptions(state, query = '') {
  const q = foldSearch(query).trim();
  const qDigits = digitsOnly(query);
  return (Array.isArray(state?.customers) ? state.customers : [])
    // Batch32: manual-add bhi canonical — 'yes'/1 free bahar,
    // 'false' paid andar, archived 'false' zinda andar.
    .filter(c => c && !isArchivedCustomer(c) && !isFreeConnectionCustomer(c))
    .filter(c => !q
      || String(c.customerNumber ?? '').includes(q)
      || foldSearch(c.name).includes(q)
      || foldSearch(c.phone).includes(q)
      || (qDigits.length >= 4 && digitsOnly(c.phone).includes(qDigits))
      || foldSearch(c.mohalla).includes(q)
      || foldSearch(c.area).includes(q))
    .sort((a, b) => (a.customerNumber ?? 0) - (b.customerNumber ?? 0))
    .map(c => ({
      id: c.id,
      customerNumber: c.customerNumber,
      name: c.name || 'Unnamed Subscriber',
      mohalla: canonicalMohalla(c.mohalla || '')?.label || ''
    }));
}

/**
 * Controller to wire and manage the Top Defaulters modal dialog and UI actions.
 * @param {Object} state - Application state
 * @param {Object} [options]
 * @param {Function} [options.onFilterCustomer] - Callback when viewing customer profile
 * @param {Function} [options.onToast] - Toast notification function
 * @param {Object} [options.clipboard] - Optional navigator.clipboard override for testing
 * @returns {Object} Controller interface
 */
export function setupTopDefaultersModal(state, {
  onFilterCustomer = null,
  onToast = null,
  onWaadaChange = null,
  onContactStamp = null,
  onAddAmount = null,
  onDueBlockAction = null,
  onManualAdd = null,
  // Sharafat 64: the Waada dialog mirrors through the single writer —
  // the host reads the record store and saves the mirrored list.
  getWadaRecords = null,
  onWadaRecords = null,
  clipboard = null
} = {}) {
  if (typeof document === 'undefined') return null;

  const modal = document.getElementById('topDefaultersModal');
  if (!modal) return null;

  let activeState = state;
  const getState = () => (typeof activeState === 'function' ? activeState() : activeState);

  const openTriggers = [
    document.getElementById('dashboardOpenTopDefaultersBtn'),
    document.getElementById('quickActionTopDefaulters')
  ].filter(Boolean);
  const closeBtn = document.getElementById('closeTopDefaultersModalBtn');

  const searchInput = document.getElementById('topDefaultersSearchInput');
  const areaSelect = document.getElementById('topDefaultersAreaSelect');
  const limitSelect = document.getElementById('topDefaultersLimitSelect');
  const riskSelect = document.getElementById('topDefaultersRiskSelect');
  const waadaSelect = document.getElementById('topDefaultersWaadaSelect');

  const headerTotal = document.getElementById('topDefaultersHeaderTotal');
  const blockedSummary = document.getElementById('topDefaultersBlockedSummary');
  const kpiTopDues = document.getElementById('topDefaultersKpiTopDues');
  const kpiConcentration = document.getElementById('topDefaultersKpiConcentration');
  const kpiTotalDebt = document.getElementById('topDefaultersKpiTotalDebt');
  const kpiCriticalCount = document.getElementById('topDefaultersKpiCriticalCount');

  const listEl = document.getElementById('topDefaultersList');
  const emptyState = document.getElementById('topDefaultersEmptyState');
  const chartContainer = document.getElementById('topDefaultersChartContainer');

  const exportCsvBtn = document.getElementById('topDefaultersExportCsvBtn');
  const printA4Btn = document.getElementById('topDefaultersPrintA4Btn');
  const printThermalBtn = document.getElementById('topDefaultersPrintThermalBtn');
  const copyBriefingBtn = document.getElementById('topDefaultersCopyBriefingBtn');

  let currentData = null;

  // SISP-38: 1-click "Lock Due (15th+)" filter toggle state.
  let lockDueOnly = false;

  // SISP-138: "Hide Contacted Today" view toggle state (session-only;
  // it filters the on-screen table rows, never the underlying data,
  // KPIs or exports).
  let hideContactedOnly = false;

  const getFilterOptions = () => ({
    search: searchInput ? searchInput.value : '',
    area: areaSelect ? areaSelect.value : 'all',
    // Limit "All" is value 0 and calculateTopDefaulters reads 0 as
    // every defaulter — `|| 20` silently turned All back into Top 20.
    limit: limitSelect ? (Number.isFinite(Number(limitSelect.value)) ? Number(limitSelect.value) : 20) : 20,
    riskLevel: riskSelect ? riskSelect.value : 'all',
    waadaTier: waadaSelect ? waadaSelect.value : 'all',
    escalation: lockDueOnly ? ESCALATION_STAGES.LOCK_DUE : 'all',
    referenceDate: new Date()
  });

  // SISP-3: lazy Waada chip dialog — created on first use so the modal keeps
  // working even if the dialog markup is absent (setup returns null there).
  let waadaDialog = null;
  const openWaadaDialog = (custId) => {
    if (!waadaDialog) {
      waadaDialog = setupWaadaChipDialog({
        getCustomer: (id) => (getState().customers || []).find(c => c.id === id) || null,
        pastDateMessage: t('prv_wr_toast_past_date'),
        onApply: (updated) => {
          // Sharafat 64: the chip-set waada goes through the single
          // writer, so it is mirrored into the wada-record store (the
          // dashboard/history) as well as the live promise.
          const written = setLiveWaada(updated, typeof getWadaRecords === 'function' ? getWadaRecords() : [], { promiseDate: updated.promiseDate, promiseAmount: updated.promiseAmount, promiseNote: updated.promiseNote });
          const list = getState().customers || [];
          const idx = list.findIndex(c => c.id === written.customer.id);
          if (idx >= 0) list[idx] = written.customer;
          if (written.mirrorWritten && typeof onWadaRecords === 'function') onWadaRecords(written.records);
          if (typeof onWaadaChange === 'function') onWaadaChange(written.customer);
          renderContent();
        },
        onToast
      });
    }
    if (waadaDialog) waadaDialog.open(custId);
    else if (typeof onToast === 'function') onToast('Waada dialog is not available.');
  };

  const renderContent = () => {
    const opts = getFilterOptions();
    currentData = calculateTopDefaulters(getState(), opts);
    const { accounts, metrics } = currentData;

    // SISP-138: live customer records drive the contact badge and the
    // Hide-contacted filter (accounts are aggregates without the stamp).
    const custById = new Map((getState().customers || []).map(c => [c.id, c]));
    const visibleAccounts = hideContactedOnly
      ? accounts.filter(acc => !contactedToday(custById.get(acc.id), new Date()))
      : accounts;

    // Header total (all defaulters in the list, baqaya-inclusive) —
    // re-rendered on every renderContent, so an Add Amount save that
    // refreshes the modal moves it immediately.
    // Amount only: the label lives in the balance strip markup.
    // Batch8 Dashboard: header carries the account count too, so
    // the KPI count and the list it opens can be compared at a glance.
    if (headerTotal) headerTotal.textContent = `PKR ${metrics.headerTotalDues.toLocaleString('en-PK')} · ${t('dash_today_dues_count', null, { count: metrics.totalDefaultersCount })}`;
    // Blocked total + split, live on every render (block / unblock /
    // auto-unblock after full payment all refresh through here).
    if (blockedSummary) {
      blockedSummary.textContent = t('due_blocked_summary', null, { count: metrics.blockedTotalCount, temporary: t('due_block_temporary'), temporaryCount: metrics.temporaryBlockedCount, unpaid: t('due_block_unpaid'), unpaidCount: metrics.unpaidBlockedCount });
    }

    // Update KPI summary cards
    if (kpiTopDues) kpiTopDues.textContent = `PKR ${metrics.topDefaultersDues.toLocaleString('en-PK')}`;
    if (kpiConcentration) kpiConcentration.textContent = `${metrics.topConcentrationPercent}%`;
    if (kpiTotalDebt) kpiTotalDebt.textContent = `PKR ${metrics.totalReceivablesDues.toLocaleString('en-PK')}`;
    if (kpiCriticalCount) kpiCriticalCount.textContent = metrics.criticalDefaultersCount;

    // Update SVG chart
    if (chartContainer) {
      chartContainer.innerHTML = renderTopDefaultersSvg(currentData);
    }

    // Area options refresh (waada batch fix 4): the old populate-once
    // guard froze the first area set forever — a new mohalla never
    // appeared and a removed one stayed selectable. Rebuild only when
    // the area signature changes, keep the current selection (fall
    // back to 'all' when its area is gone), and title every option
    // with its full name so a truncated long mohalla stays readable.
    if (areaSelect && areaSelect.dataset) {
      const areas = Array.from(new Set(
        (getState().customers || []).map(c => c.area).filter(Boolean)
      )).sort();
      const signature = areas.join('\u0001');
      if (areaSelect.dataset.areaSignature !== signature) {
        const keep = areaSelect.value;
        areaSelect.dataset.areaSignature = signature;
        areaSelect.innerHTML = '<option value="all" title="All Areas / Mohallas">All Areas</option>'
          + areas.map(ar => `<option value="${escapeHtml(ar)}" title="${escapeHtml(ar)}">${escapeHtml(ar)}</option>`).join('');
        areaSelect.value = areas.includes(keep) ? keep : 'all';
        // Selection may have fallen back to 'all' — the select title
        // must follow, or it keeps naming a mohalla that is gone.
        const selOpt = areaSelect.options?.[areaSelect.selectedIndex];
        areaSelect.title = selOpt ? (selOpt.title || selOpt.textContent) : 'All Areas / Mohallas';
      }
    }

    // Populate the card list (Top Defaulters Modal Fix item 1,
    // 2026-11-13): one full-width stacked card per defaulter replaces
    // the wide 8-column table that clipped horizontally on a phone.
    if (listEl) {
      if (!visibleAccounts.length) {
        listEl.innerHTML = '';
        if (emptyState) emptyState.hidden = false;
      } else {
        if (emptyState) emptyState.hidden = true;
        listEl.innerHTML = visibleAccounts.map(acc => {
          const riskBadgeText = acc.riskCategory === 'critical' ? t('due_risk_critical') : acc.riskCategory === 'high' ? t('due_risk_high') : t('due_risk_moderate');
          const riskBadge = acc.riskCategory === 'critical'
            // Top Defaulters modal cards polish (2026-11-22, prep-found
            // latent fix): the card used 'badge badge-danger', but no
            // standalone .badge-danger rule exists anywhere (only
            // .safety-badge.badge-danger) — Critical rendered as
            // unstyled text in an invisible pill. .badge-critical
            // exists (styles.css:12379, #fee2e2 / #991b1b).
            ? `<span class="badge badge-critical" dir="auto" title="${escapeHtml(riskBadgeText)}">${escapeHtml(riskBadgeText)}</span>`
            : acc.riskCategory === 'high'
              ? `<span class="badge badge-warning" dir="auto" title="${escapeHtml(riskBadgeText)}">${escapeHtml(riskBadgeText)}</span>`
              : `<span class="badge badge-info" dir="auto" title="${escapeHtml(riskBadgeText)}">${escapeHtml(riskBadgeText)}</span>`;

          const monthsList = acc.unpaidMonths.length
            ? acc.unpaidMonths.map(m =>
              `<span class="unpaid-month-tag">${escapeHtml(m.month)}</span>`
            ).join('')
            // Due manual-add: a baqaya-only card has no unpaid month —
            // name the bakaya instead of an empty tag row.
            : `<span class="unpaid-month-tag">${escapeHtml(t('due_manual_baqaya_only'))}</span>`;

          // SISP-3: Waada promise badge — broken promises pulse red.
          const waadaBadge = acc.waadaTier === 'broken'
            ? `<span class="wada-badge wada-badge-broken waada-pulse" dir="auto" title="${escapeHtml(t('due_waada_expired', null, { date: acc.promiseDate }))}">${escapeHtml(t('due_waada_expired', null, { date: acc.promiseDate }))}</span>`
            : acc.waadaTier === 'promised'
              ? `<span class="wada-badge wada-badge-upcoming" dir="auto" title="${escapeHtml(t('due_waada_promised', null, { date: acc.promiseDate }))}">${escapeHtml(t('due_waada_promised', null, { date: acc.promiseDate }))}</span>`
              : '';

          // SISP-98: Waada reliability score badge — rendered only once
          // the customer has at least one resolved promise on record.
          const waadaScoreBadge = acc.waadaScore && acc.waadaScore.total > 0
            ? `<span class="wada-badge waada-score-badge" dir="auto" title="${escapeHtml(t('wscore_badge', null, { kept: acc.waadaScore.kept, broken: acc.waadaScore.broken }))}">${escapeHtml(t('wscore_badge', null, { kept: acc.waadaScore.kept, broken: acc.waadaScore.broken }))}</span>`
            : '';

          // SISP-38: calendar-day escalation badge (Grace / Final Notice /
          // Lock Due) for the modal's reference date.
          const escalationBadge = acc.escalationStage
            ? `<span class="escalation-badge ${escalationBadgeClass(acc.escalationStage)}" dir="auto" title="${escapeHtml(t(escalationBadgeLabelKey(acc.escalationStage)))}">${escapeHtml(t(escalationBadgeLabelKey(acc.escalationStage)))}</span>`
            : '';

          // SISP-47: vacation-hold badge — a held customer owes pre-hold
          // arrears but is away, not a lock candidate; the lock and
          // suspension scripts exclude them (generator-level guard).
          const vacationBadge = acc.vacationHold === 'active' || acc.vacationHold === 'scheduled'
            ? `<span class="wada-badge vacation-hold-badge" dir="auto" title="${escapeHtml(t('zsheet_on_hold'))}">${escapeHtml(t('zsheet_on_hold'))}</span>`
            : acc.vacationHold === 'expired'
              ? `<span class="wada-badge vacation-hold-badge" dir="auto" title="${escapeHtml(t('due_vacation_ended', null, { date: acc.pauseAutoResumeDate || '' }))}">${escapeHtml(t('due_vacation_ended', null, { date: acc.pauseAutoResumeDate || '' }))}</span>`
              : '';

          // SISP-159: risk segment chip (theme-token safety-badge tones).
          // Top Defaulters polish (2026-11-13, D-B): the chip is NOT
          // rendered on the card any more — its words ("Polite Reminder")
          // duplicate the Polite action button below it. The row still
          // carries acc.riskSegment as data; the helper stays exported
          // and tested in defaulter-risk-segment.js.

          // SISP-148: do-not-suspend shield badge — the customer still
          // owes and stays on the list; only suspension skips them.
          const shieldBadge = acc.suspensionShield
            ? `<span class="wada-badge suspension-shield-badge" dir="auto" title="${escapeHtml(t('shield_badge', null, { reason: t(`shield_reason_${acc.suspensionShield.reason}`), date: acc.suspensionShield.until }))}">${escapeHtml(t('shield_badge', null, { reason: t(`shield_reason_${acc.suspensionShield.reason}`), date: acc.suspensionShield.until }))}</span>`
            : '';
          // SISP-138: "✓ Reminded Today HH:MM" cooldown badge from the
          // live customer record (empty unless contacted today).
          const contactBadge = contactBadgeHtml(custById.get(acc.id), new Date());

          // Partially-paid badge: part of the bill is already paid,
          // the rest stays due above — paid/total in one pill.
          const partialBadge = acc.partialPaidAmount > 0 && acc.partialTotalAmount > acc.partialPaidAmount
            ? `<span class="wada-badge partial-paid-badge" dir="auto" title="${escapeHtml(t('due_partial_paid', null, { paid: acc.partialPaidAmount.toLocaleString('en-PK'), total: acc.partialTotalAmount.toLocaleString('en-PK') }))}">${escapeHtml(t('due_partial_paid', null, { paid: acc.partialPaidAmount.toLocaleString('en-PK'), total: acc.partialTotalAmount.toLocaleString('en-PK') }))}</span>`
            : '';

          // Due-list block badge — words + tone, never colour alone.
          const blockBadge = acc.blockState
            ? `<span class="wada-badge due-block-badge" dir="auto" title="${escapeHtml(t(acc.blockState === 'unpaid' ? 'due_block_unpaid' : 'due_block_temporary'))}">${escapeHtml(t(acc.blockState === 'unpaid' ? 'due_block_unpaid' : 'due_block_temporary'))}</span>`
            : '';

          // Due-list block menu: Temporary Blocked / Unpaid Blocked /
          // Clear All Due (+ Unblock when already blocked, + Cancel).
          const blockMenu = `<span class="defaulter-block-menu" data-block-menu-for="${escapeHtml(acc.id)}" hidden>
                <button type="button" class="btn-xs defaulter-block-option" data-cust-id="${escapeHtml(acc.id)}" data-block-action="temporary">${escapeHtml(t('due_block_temporary'))}</button>
                <button type="button" class="btn-xs defaulter-block-option" data-cust-id="${escapeHtml(acc.id)}" data-block-action="unpaid">${escapeHtml(t('due_block_unpaid'))}</button>
                <button type="button" class="btn-xs defaulter-block-option" data-cust-id="${escapeHtml(acc.id)}" data-block-action="clear-all">${escapeHtml(t('due_block_clear_all'))}</button>
                ${acc.blockState ? `<button type="button" class="btn-xs defaulter-block-option" data-cust-id="${escapeHtml(acc.id)}" data-block-action="unblock">${escapeHtml(t('due_block_unblock'))}</button>` : ''}
                <button type="button" class="btn-xs defaulter-block-option" data-cust-id="${escapeHtml(acc.id)}" data-block-action="cancel">${escapeHtml(t('cancel'))}</button>
              </span>`;

          // SISP-138: explicit Mark-contacted channel picker — the
          // honest route for call / SMS / visit contacts that have no
          // digital dispatch tap of their own.
          const contactPicker = `<span class="defaulter-contact-picker" data-picker-for="${escapeHtml(acc.id)}" hidden>${CONTACT_CHANNELS.map(ch => `<button type="button" class="btn-xs defaulter-contact-chip" data-cust-id="${escapeHtml(acc.id)}" data-channel="${ch}">${escapeHtml(contactChannelLabel(ch))}</button>`).join('')}</span>`;

          // Top Defaulters Modal Fix item 1 (2026-11-13): stacked mobile
          // card. Top row: 'rank. · #ID-pill NAME (Mohalla)' left, bold red
          // due + overdue days right. Middle row: the Waada status pill
          // — only when a promise exists (no invented 'No Waada' pill).
          // The redundant 'Shahdara' city column is gone: the mohalla
          // shows only when recorded, otherwise the parens are omitted
          // (never '(Shahdara)'). Months and last payment ride in a
          // compact meta line; all status badges (risk, Waada,
          // escalation, score, vacation, shield, contact) ride in one
          // wrapping .defaulter-card-badges row below it (modal cards
          // polish 2026-11-22 — the old stacked block divs made each
          // badge its own row at 360px).
          const mohallaText = String(acc.mohalla || '').trim();
          const lastPayText = acc.lastPaymentDate
            ? escapeHtml(t('due_last_payment', null, { date: acc.lastPaymentDate, amount: pkrText(acc.lastPaymentAmount) }))
            : escapeHtml(t('due_never_paid'));
          return `
            <article data-cust-id="${escapeHtml(acc.id)}" class="defaulter-card ${acc.riskCategory}">
              <div class="defaulter-card-top">
                <div class="defaulter-card-id">
                  <span class="defaulter-card-rank">${escapeHtml(acc.rank)}.</span>
                  <span class="defaulter-card-id-pill">#${escapeHtml(acc.customerNumber)}</span> <span class="defaulter-card-name">${escapeHtml(acc.name)}</span>${mohallaText ? ` <span class="defaulter-card-mohalla">(${escapeHtml(mohallaText)})</span>` : ''}
                </div>
                <div class="defaulter-card-due">
                  <strong>PKR ${acc.totalOutstanding.toLocaleString('en-PK')}</strong>
                  <small>${escapeHtml(t('due_days_overdue_short', null, { days: acc.oldestOverdueDays }))}</small>
                </div>
              </div>
              ${acc.manualBaqaya > 0 ? `<div class="defaulter-card-breakdown">${escapeHtml(t('addpend_breakdown', null, { bill: formatPKR(acc.billOutstanding), additional: formatPKR(acc.manualBaqaya) }))}</div>` : ''}
              <div class="defaulter-card-meta">
                <div class="defaulter-months-tags">${monthsList}</div>
                <span class="defaulter-card-lastpay">${lastPayText}</span>
              </div>
              <div class="defaulter-card-badges">
                ${riskBadge}
                ${waadaBadge}
                ${escalationBadge}
                ${waadaScoreBadge}
                ${vacationBadge}
                ${shieldBadge}
                ${contactBadge}
                ${partialBadge}
                ${blockBadge}
                ${billReminderStatusPillHtml(acc)}
              </div>
              <div class="defaulter-card-actions">
                ${billReminderButtonMarkup(acc, 'defaulter-reminder-btn defaulter-reminder-polite', 1, `🟢 ${t('due_reminder_polite')}`, t('due_reminder_polite_title'))}
                ${billReminderButtonMarkup(acc, 'defaulter-reminder-btn defaulter-reminder-final', 3, `🟠 ${t('due_reminder_final')}`, t('due_reminder_final_title'))}
                <button type="button" class="defaulter-collect-btn" data-cust-id="${escapeHtml(acc.id)}" aria-label="${escapeHtml(t('due_collect_title'))}" title="${escapeHtml(t('due_collect_title'))}">${escapeHtml(t('recovery_collect'))}</button>
              </div>
              <div class="defaulter-card-actions defaulter-card-actions-pair">
                ${billReminderButtonMarkup(acc, 'defaulter-reminder-btn defaulter-bill-reminder-btn')}
                <button type="button" class="defaulter-reminder-btn defaulter-add-amount-btn" data-cust-id="${escapeHtml(acc.id)}" title="${escapeHtml(t('addpend_edit'))}">
                  ${escapeHtml(t('recovery_add_amount'))}
                </button>
              </div>
              <div class="defaulter-card-actions defaulter-card-actions-block">
                <button type="button" class="defaulter-reminder-btn defaulter-block-btn" data-cust-id="${escapeHtml(acc.id)}" aria-haspopup="true" aria-expanded="false" title="${escapeHtml(t('due_block_btn'))}">
                  ${escapeHtml(t('due_block_btn'))}
                </button>
                ${blockMenu}
              </div>
              <div class="package-reminder-row">${packageReminderButtonMarkup(acc, 'defaulter-reminder-btn package-reminder-btn')}</div>
              <div class="defaulter-card-actions-secondary">
                <button type="button" class="btn-xs secondary-button defaulter-waada-btn" data-cust-id="${escapeHtml(acc.id)}" title="${escapeHtml(t('due_waada_title'))}">
                  🤝 ${escapeHtml(t('recovery_waada'))}
                </button>
                <button type="button" class="btn-xs secondary-button defaulter-contact-btn" data-cust-id="${escapeHtml(acc.id)}" aria-haspopup="true" aria-expanded="false" title="${escapeHtml(t('cct_mark_title'))}">
                  ✓ ${escapeHtml(t('cct_contacted'))}
                </button>
                ${contactPicker}
                <button type="button" class="btn-xs secondary-button defaulter-view-btn" data-cust-id="${escapeHtml(acc.id)}" title="${escapeHtml(t('due_profile_title'))}">
                  👤 ${escapeHtml(t('cust_card_open_profile'))}
                </button>
              </div>
            </article>
          `;
        }).join('');
      }
    }

    // SISP-38: keep the Lock Due toggle label/count in sync after render.
    syncLockDueBtn();
    syncHideContactedBtn();
  };

  // SISP-138: stamp a real contact on the customer record (the modal's
  // state list is the live ledger array — replace the record, then let
  // the host persist via onContactStamp, mirroring the Waada flow).
  const applyContactStamp = (custId, channel, { silent = false } = {}) => {
    const list = getState().customers || [];
    const idx = list.findIndex(c => c.id === custId);
    if (idx < 0) return;
    const updated = stampContact(list[idx], channel, new Date());
    list[idx] = updated;
    if (typeof onContactStamp === 'function') onContactStamp(updated);
    if (!silent && typeof onToast === 'function') onToast(contactMarkedMessage(channel));
    renderContent();
  };

  // Short filter labels (waada batch fix 1-3): the visible option
  // text is short so nothing truncates at 360px; the select title
  // always carries the selected option's full meaning.
  const syncSelectTitle = (sel) => {
    if (!sel) return;
    const opt = sel.options?.[sel.selectedIndex];
    sel.title = opt ? (opt.title || opt.textContent) : '';
  };
  const syncFilterTitles = () => [areaSelect, limitSelect, riskSelect, waadaSelect].forEach(syncSelectTitle);
  syncFilterTitles();

  // Event Listeners for Filters
  if (searchInput) {
    // Search Escape (fix 5): one key clears the query and re-renders.
    searchInput.addEventListener('keydown', (e) => {
      if (e?.key === 'Escape' && searchInput.value) {
        // Keep the dialog open: Escape here means "clear search",
        // not "close the dues list" (native dialog cancel).
        e.preventDefault?.();
        e.stopPropagation?.();
        searchInput.value = '';
        renderContent();
      }
    });
    searchInput.addEventListener('input', renderContent);
  }
  [areaSelect, limitSelect, riskSelect, waadaSelect].forEach(sel => {
    if (sel) sel.addEventListener('change', () => { syncSelectTitle(sel); renderContent(); });
  });

  // Card action clicks (Waada, Polite/Final reminders, Collect, Mark-contacted & View Profile)
  // Top Defaulters Modal Fix item 1 (2026-11-13): the generic
  // WhatsApp button is replaced by the two stage buttons. Both open a
  // wa.me draft — never auto-sent — from the existing stage-driven
  // reminder builder: Polite Reminder is the 'overdue' draft, Final
  // Notice is the 'disconnection' (FINAL NOTICE) draft. There is no
  // separate 'finalNotice' template id in the studio catalogue
  // (finalPrelockNotice is the SISP-180 queue, a different thing), so
  // the stage builder is the draft source for both.
  const openReminderDraft = (custId, templateType) => {
    const customer = (getState().customers || []).find(c => c.id === custId);
    const row = currentData?.accounts.find(a => a.id === custId);
    if (!customer || !row) return;
    const msg = buildPaymentReminderMessage({
      customer,
      templateType,
      billingData: { balance: row.totalOutstanding, billAmount: row.totalOutstanding }
    });
    const phoneRes = formatWhatsAppUrl(whatsappPhoneFor(customer), msg);
    if (phoneRes.validPhone && phoneRes.url) {
      window.open(phoneRes.url, '_blank');
      // SISP-138: a successfully opened WhatsApp draft IS the contact —
      // stamp it (silent: the opened tab is the feedback). An invalid
      // phone never reaches this line.
      applyContactStamp(custId, 'whatsapp', { silent: true });
    } else {
      onToast?.(`${t('prelock_invalid_phone')} (#${customer.customerNumber})`);
    }
  };

  const openOverdueReminder = (custId, template = 'named') => {
    const customer = (getState().customers || []).find(c => c.id === custId);
    const row = currentData?.accounts.find(a => a.id === custId);
    if (!customer || !row) return;
    const msg = buildOverdueWhatsAppReminderMessage({ name: customer.name || row.name, amount: row.totalOutstanding, template });
    const phoneRes = formatWhatsAppUrl(whatsappPhoneFor(customer), msg);
    if (phoneRes.validPhone && phoneRes.url) {
      window.open(phoneRes.url, '_blank', 'noopener,noreferrer');
      applyContactStamp(custId, 'whatsapp', { silent: true });
    } else {
      onToast?.(`${t('prelock_invalid_phone')} (#${customer.customerNumber})`);
    }
  };

  // One open menu at a time (fix 6): opening a block menu or contact
  // picker closes every other one and resets its toggle; Escape
  // closes the open one and returns focus to its toggle button.
  const closeCardMenus = (except = null) => {
    if (!listEl || typeof listEl.querySelectorAll !== 'function') return;
    listEl.querySelectorAll('.defaulter-block-menu:not([hidden]), .defaulter-contact-picker:not([hidden])').forEach(menu => {
      if (menu === except) return;
      menu.hidden = true;
      const toggle = menu.closest('.defaulter-card')?.querySelector(
        menu.classList.contains('defaulter-block-menu') ? '.defaulter-block-btn' : '.defaulter-contact-btn');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    });
  };
  if (listEl) {
    listEl.addEventListener('keydown', e => {
      if (e?.key !== 'Escape') return;
      const open = listEl.querySelector('.defaulter-block-menu:not([hidden]), .defaulter-contact-picker:not([hidden])');
      if (!open) return;
      e.preventDefault?.();
      e.stopPropagation?.();
      const toggle = open.closest('.defaulter-card')?.querySelector(
        open.classList.contains('defaulter-block-menu') ? '.defaulter-block-btn' : '.defaulter-contact-btn');
      closeCardMenus();
      if (toggle) toggle.focus();
    });
    listEl.addEventListener('click', e => {
      // Tap anywhere else on a card closes an open block/contact menu.
      if (!e.target.closest('.defaulter-block-btn, .defaulter-contact-btn, .defaulter-block-menu, .defaulter-contact-picker')) closeCardMenus();
      const addAmountBtn = e.target.closest('.defaulter-add-amount-btn');
      if (addAmountBtn) {
        if (typeof onAddAmount === 'function') onAddAmount(addAmountBtn.dataset.custId);
        else onToast?.('Add amount is not available.');
        return;
      }

      // HD picture reminder opens via document delegation; the
      // Name/Janab long-text buttons are retired (text = copy fallback).

      const blockBtn = e.target.closest('.defaulter-block-btn');
      if (blockBtn) {
        const menu = blockBtn.closest('.defaulter-card')?.querySelector('.defaulter-block-menu');
        if (menu) {
          const opening = menu.hidden;
          closeCardMenus(opening ? menu : null);
          menu.hidden = !opening;
          blockBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
        }
        return;
      }

      const blockOption = e.target.closest('.defaulter-block-option');
      if (blockOption) {
        const action = blockOption.dataset.blockAction;
        const menu = blockOption.closest('.defaulter-block-menu');
        if (menu) {
          menu.hidden = true;
          menu.closest('.defaulter-card')?.querySelector('.defaulter-block-btn')?.setAttribute('aria-expanded', 'false');
        }
        if (action === 'cancel') {
          menu?.closest('.defaulter-card')?.querySelector('.defaulter-block-btn')?.focus?.();
          return;
        }
        const row = currentData?.accounts.find(a => a.id === blockOption.dataset.custId) || null;
        if (typeof onDueBlockAction === 'function') onDueBlockAction(blockOption.dataset.custId, action, row);
        else onToast?.('Block options are not available.');
        return;
      }

      const waadaBtn = e.target.closest('.defaulter-waada-btn');
      if (waadaBtn) {
        openWaadaDialog(waadaBtn.dataset.custId);
        return;
      }

      // Polite/Final now open the HD picture reminder via the
      // document-level [data-bill-reminder] delegation (stage preset
      // on the button) — long text drafts are fallback-only.
      if (e.target.closest('.defaulter-reminder-polite, .defaulter-reminder-final, .defaulter-whatsapp-reminder-btn')) return;

      // Top Defaulters Modal Fix item 1 (2026-11-13): Collect closes
      // this modal FIRST (the Profile-button precedent below), then
      // opens Quick Collect for the customer. Closing first means the
      // QC modal opens on its own — no nested-dialog trap (the QC fix
      // item 14 trap needed a dialog opened inside another dialog).
      const collectBtn = e.target.closest('.defaulter-collect-btn');
      if (collectBtn) {
        const custId = collectBtn.dataset.custId;
        // Controller check FIRST (fix 7): without Quick Collect the
        // modal stays open with the toast — the old order closed the
        // list and stranded the owner on the dashboard.
        if (!window.quickCollectModalController?.selectAndOpen) {
          onToast?.('Payment screen unavailable — try again.');
          return;
        }
        if (modal.close) modal.close();
        else modal.hidden = true;
        window.quickCollectModalController.selectAndOpen(custId);
        return;
      }

      // SISP-138: Mark-contacted button toggles its channel picker.
      const contactBtn = e.target.closest('.defaulter-contact-btn');
      if (contactBtn) {
        const picker = contactBtn.closest('.defaulter-card')?.querySelector('.defaulter-contact-picker');
        if (picker) {
          const opening = picker.hidden;
          closeCardMenus(opening ? picker : null);
          picker.hidden = !opening;
          contactBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
        }
        return;
      }

      // SISP-138: a channel chip records the contact on the record.
      const contactChip = e.target.closest('.defaulter-contact-chip');
      if (contactChip) {
        applyContactStamp(contactChip.dataset.custId, contactChip.dataset.channel);
        return;
      }

      const viewBtn = e.target.closest('.defaulter-view-btn');
      if (viewBtn) {
        const custId = viewBtn.dataset.custId;
        if (typeof onFilterCustomer !== 'function') {
          onToast?.('Profile is not available.');
          return;
        }
        if (modal.close) modal.close();
        else modal.hidden = true;
        onFilterCustomer(custId);
      }
    });
  }

  // Export CSV
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', () => {
      if (!currentData) currentData = calculateTopDefaulters(getState(), getFilterOptions());
      const csv = generateTopDefaultersCsv(currentData);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shahdara-top-defaulters-${formatDateYmd(new Date())}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      // Delayed revoke: an immediate revoke can cut the download off
      // in some browsers before it starts (package-reminder pattern).
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onToast?.('Top defaulters list exported to CSV.');
    });
  }

  // Print A4
  if (printA4Btn) {
    printA4Btn.addEventListener('click', () => {
      if (!currentData) currentData = calculateTopDefaulters(getState(), getFilterOptions());
      const html = generateTopDefaultersPrintHtml({ defaulterData: currentData, format: 'a4' });
      const win = window.open('', '_blank');
      if (win) {
        win.document.write(html);
        win.document.close();
        win.focus();
        win.print();
      } else {
        onToast?.('Print window blocked — allow pop-ups and try again.');
      }
    });
  }

  // Print Thermal
  if (printThermalBtn) {
    printThermalBtn.addEventListener('click', () => {
      if (!currentData) currentData = calculateTopDefaulters(getState(), getFilterOptions());
      const html = generateTopDefaultersPrintHtml({ defaulterData: currentData, format: 'thermal' });
      const win = window.open('', '_blank');
      if (win) {
        win.document.write(html);
        win.document.close();
        win.focus();
        win.print();
      } else {
        onToast?.('Print window blocked — allow pop-ups and try again.');
      }
    });
  }

  // Copy Executive Briefing
  if (copyBriefingBtn) {
    copyBriefingBtn.addEventListener('click', async () => {
      if (!currentData) currentData = calculateTopDefaulters(getState(), getFilterOptions());
      const text = generateTopDefaultersBriefing(currentData, new Date());
      const clip = clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
      if (clip && typeof clip.writeText === 'function') {
        try {
          await clip.writeText(text);
          onToast?.('Executive defaulters briefing copied to clipboard!');
        } catch {
          onToast?.('Failed to write to clipboard.');
        }
      } else {
        onToast?.('Clipboard is not available on this device.');
      }
    });
  }

  // SISP-13: MikroTik lock / restore scripts for the currently visible
  // (filtered) defaulter list. Accounts map back to full customer records
  // so stored PPPoE / package / Waada fields drive the scripts.
  const mikrotikLockBtn = document.getElementById('topDefaultersMikrotikLockBtn');
  const mikrotikRestoreBtn = document.getElementById('topDefaultersMikrotikRestoreBtn');
  const mikrotikOutput = document.getElementById('topDefaultersMikrotikOutput');
  const mikrotikScriptBox = document.getElementById('topDefaultersMikrotikScript');
  const mikrotikNote = document.getElementById('topDefaultersMikrotikNote');
  const mikrotikCopyBtn = document.getElementById('topDefaultersMikrotikCopyBtn');

  const visibleCustomers = () => {
    if (!currentData) currentData = calculateTopDefaulters(getState(), getFilterOptions());
    const customers = getState().customers || [];
    return (currentData.accounts || [])
      .map((acc) => customers.find((c) => c.id === acc.id))
      .filter(Boolean);
  };
  const showMikrotikScript = (script, note) => {
    if (mikrotikScriptBox) mikrotikScriptBox.value = script;
    if (mikrotikNote) mikrotikNote.textContent = note;
    if (mikrotikOutput) mikrotikOutput.hidden = false;
  };
  if (mikrotikLockBtn) {
    mikrotikLockBtn.addEventListener('click', () => {
      const todayStr = formatDateYmd(new Date());
      if (lockDueOnly) {
        // SISP-38: the visible set is the Lock Due (15th+) suspension set.
        const { script, locked, skippedWaada, skippedPaused, skippedShielded } = buildLockDueSuspensionScript(visibleCustomers(), { todayStr });
        showMikrotikScript(script, `Lock Due suspension script for ${locked.length} customer${locked.length === 1 ? '' : 's'} · ${skippedWaada.length} skipped (active future Waada) · ${skippedPaused.length} skipped (vacation hold) · ${skippedShielded.length} skipped (do-not-suspend shield). Review before pasting into WinBox Terminal.`);
      } else {
        const { script, locked, skippedWaada, skippedPaused, skippedShielded } = buildDefaulterLockScript(visibleCustomers(), { todayStr });
        showMikrotikScript(script, `Lock script for ${locked.length} customer${locked.length === 1 ? '' : 's'} · ${skippedWaada.length} skipped (active future Waada) · ${skippedPaused.length} skipped (vacation hold) · ${skippedShielded.length} skipped (do-not-suspend shield). Review before pasting into WinBox Terminal.`);
      }
      onToast?.('MikroTik lock script generated.');
    });
  }

  // SISP-38: "Lock Due (15th+)" 1-click filter — narrows the modal to the
  // suspension-ready set (unpaid, 15th or later, no active Waada). The
  // MikroTik Lock button above then feeds exactly this visible set to the
  // generator. Toggling off restores the full defaulter ranking.
  const lockDueBtn = document.getElementById('topDefaultersLockDueBtn');
  function syncLockDueBtn() {
    if (!lockDueBtn) return;
    const count = currentData?.metrics?.escalationCounts?.lockDue;
    lockDueBtn.textContent = typeof count === 'number' && !lockDueOnly
      ? `🔴 Lock Due (15th+) · ${count}`
      : '🔴 Lock Due (15th+)';
    lockDueBtn.classList.toggle('is-active', lockDueOnly);
    lockDueBtn.setAttribute('aria-pressed', lockDueOnly ? 'true' : 'false');
  }
  if (lockDueBtn) {
    lockDueBtn.addEventListener('click', () => {
      lockDueOnly = !lockDueOnly;
      renderContent();
    });
  }

  // SISP-138: "Hide Contacted Today" toggle — same 1-click pattern as
  // the Lock Due filter; view-only, it narrows the on-screen rows.
  const hideContactedBtn = document.getElementById('topDefaultersHideContactedBtn');
  function syncHideContactedBtn() {
    if (!hideContactedBtn) return;
    hideContactedBtn.classList.toggle('is-active', hideContactedOnly);
    hideContactedBtn.setAttribute('aria-pressed', hideContactedOnly ? 'true' : 'false');
  }
  if (hideContactedBtn) {
    hideContactedBtn.addEventListener('click', () => {
      hideContactedOnly = !hideContactedOnly;
      renderContent();
    });
  }
  if (mikrotikRestoreBtn) {
    mikrotikRestoreBtn.addEventListener('click', () => {
      const { script, restored } = buildDefaulterRestoreScript(visibleCustomers());
      showMikrotikScript(script, `Restore script for ${restored.length} customer${restored.length === 1 ? '' : 's'}. Paste only after the customer has paid in full.`);
      onToast?.('MikroTik restore script generated.');
    });
  }
  if (mikrotikCopyBtn) {
    mikrotikCopyBtn.addEventListener('click', async () => {
      const text = mikrotikScriptBox ? mikrotikScriptBox.value : '';
      if (!text) { onToast?.('Generate the MikroTik script first, then copy.'); return; }
      const clip = clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
      try {
        if (clip && typeof clip.writeText === 'function') {
          await clip.writeText(text);
        } else {
          mikrotikScriptBox.select();
          if (!document.execCommand('copy')) throw new Error('copy refused');
        }
        onToast?.('MikroTik script copied to clipboard!');
      } catch {
        onToast?.('Failed to write to clipboard.');
      }
    });
  }

  // Due manual-add section wiring (2026-12-16): search filters the
  // customer dropdown live; selecting shows the current shared figures
  // + the double-count warning; Save hands the entry to the host
  // (additive core write + har-jagah refresh), then auto-searches the
  // customer's name so his card is visibly confirmed in the list.
  const manualSearch = document.getElementById('dueManualSearch');
  const manualCustomer = document.getElementById('dueManualCustomer');
  const manualType = document.getElementById('dueManualType');
  const manualAmount = document.getElementById('dueManualAmount');
  const manualDate = document.getElementById('dueManualDate');
  const manualNote = document.getElementById('dueManualNote');
  const manualCurrent = document.getElementById('dueManualCurrent');
  const manualSaveBtn = document.getElementById('dueManualSaveBtn');

  const showManualCurrent = () => {
    if (!manualCurrent) return;
    const customer = (getState().customers || []).find(c => c.id === manualCustomer?.value);
    if (!customer) { manualCurrent.textContent = ''; return; }
    const figures = totalOutstandingFigures(customer, calculatePaymentAllocations(getState()));
    manualCurrent.textContent = `${t('due_manual_current', null, {
      bill: formatPKR(figures.billDues),
      baqaya: formatPKR(figures.manualBaqaya),
      total: formatPKR(figures.total)
    })} ${t('addpend_warning', null, { amount: formatPKR(figures.billDues) })}`;
  };

  const populateManualCustomers = () => {
    if (!manualCustomer) return;
    const keep = manualCustomer.value;
    const options = dueManualAddOptions(getState(), manualSearch ? manualSearch.value : '');
    manualCustomer.innerHTML = `<option value="">${escapeHtml(t('due_manual_select'))}</option>`
      + options.map(o => `<option value="${escapeHtml(o.id)}" title="#${escapeHtml(o.customerNumber)} ${escapeHtml(o.name)}${o.mohalla ? ` — ${escapeHtml(o.mohalla)}` : ''}">#${escapeHtml(o.customerNumber)} ${escapeHtml(o.name)}${o.mohalla ? ` — ${escapeHtml(o.mohalla)}` : ''}</option>`).join('');
    if (keep && options.some(o => o.id === keep)) manualCustomer.value = keep;
    showManualCurrent();
  };

  if (manualSearch) manualSearch.addEventListener('input', populateManualCustomers);
  if (manualCustomer) manualCustomer.addEventListener('change', showManualCurrent);
  if (manualSaveBtn) manualSaveBtn.addEventListener('click', async () => {
    const customerId = manualCustomer ? manualCustomer.value : '';
    const amount = manualAmount ? Number(manualAmount.value) : NaN;
    if (!customerId || !Number.isFinite(amount) || amount <= 0) {
      if (typeof onToast === 'function') onToast(t('due_manual_choose'), { type: 'error' });
      return;
    }
    if (typeof onManualAdd !== 'function') { if (typeof onToast === 'function') onToast(t('due_manual_choose'), { type: 'error' }); return; }
    const saved = await onManualAdd(customerId, {
      amount,
      date: manualDate && manualDate.value ? manualDate.value : formatDateYmd(new Date()),
      note: dueManualAddNote(manualType ? manualType.value : 'bill', manualNote ? manualNote.value : '')
    });
    if (!saved) return;
    const customer = (getState().customers || []).find(c => c.id === customerId);
    if (manualAmount) manualAmount.value = '';
    if (manualNote) manualNote.value = '';
    // Auto-search his name: a small manual bakaya can sit below the
    // Top-N slice — the search makes the saved card visible at once.
    if (searchInput && customer) searchInput.value = customer.name || '';
    populateManualCustomers();
    renderContent();
  });

  // Open & Close
  // Dues-list tile live fix (2026-11-12): a <dialog> throws
  // InvalidStateError when showModal() is called while it is already
  // open — a second tap (or a tap while the modal is still up from
  // another path) made the tile look dead. Opening an already-open
  // dialog is a no-op; the caller still re-renders the list below.
  function showModalOnce() {
    if (modal.open) return;
    if (modal.showModal) modal.showModal();
    else modal.hidden = false;
  }

  openTriggers.forEach(btn => {
    btn.addEventListener('click', () => {
      showModalOnce();
      // A date left from yesterday must not stamp today's bakaya.
      if (manualDate && (!manualDate.value || manualDate.value < formatDateYmd(new Date()))) manualDate.value = formatDateYmd(new Date());
      populateManualCustomers();
      renderContent();
    });
  });

  if (closeBtn) closeBtn.addEventListener('click', () => { modal.close?.() || (modal.hidden = true); });

  return {
    open: () => {
      showModalOnce();
      // A date left from yesterday must not stamp today's bakaya.
      if (manualDate && (!manualDate.value || manualDate.value < formatDateYmd(new Date()))) manualDate.value = formatDateYmd(new Date());
      populateManualCustomers();
      renderContent();
    },
    // Batch8 Dashboard: KPI tap lands clean — stale search/area/
    // risk/waada/lock/hide-contacted never shrink the landing
    // below the KPI figure (Month/Active taps already reset).
    openClean: () => {
      if (searchInput) searchInput.value = '';
      if (areaSelect) areaSelect.value = 'all';
      if (riskSelect) riskSelect.value = 'all';
      if (waadaSelect) waadaSelect.value = 'all';
      if (limitSelect) limitSelect.value = '0';
      lockDueOnly = false;
      hideContactedOnly = false;
      showModalOnce();
      if (manualDate && (!manualDate.value || manualDate.value < formatDateYmd(new Date()))) manualDate.value = formatDateYmd(new Date());
      populateManualCustomers();
      renderContent();
    },
    close: () => {
      modal.close?.() || (modal.hidden = true);
    },
    refresh: renderContent,
    updateState: (newState) => {
      activeState = newState;
      renderContent();
    },
    getData: () => currentData
  };
}

/**
 * SISP-180: Final Pre-Lock WhatsApp Notice queue dialog.
 *
 * Opened from the Top Defaulters footer ("📲 Send Final Pre-Lock
 * WhatsApp Notice", beside the Lock Due filter). The queue is rebuilt
 * from live state on every open and on every language-variant switch:
 * buildPrelockNoticeQueue (reminder-queue.js) yields exactly the Lock
 * Due customers the suspension script would lock — Waada-promised and
 * vacation-held customers are spared by isPrelockNoticeEligible, the
 * same guards the generator applies. Each row's Send button opens that
 * customer's wa.me draft in a new tab and stamps the reminder-history
 * audit (recordReminderDispatched); a row can be opened once per dialog
 * session. NOTHING is auto-sent and there is deliberately no "send
 * all" affordance.
 *
 * Placement call: the dialog lives with the Top Defaulters modal (its
 * footer button is the entry point and the queue IS the Lock Due set),
 * not inside the Reminders Today modal — that queue is stage-driven
 * and renders through a different template system
 * (buildPaymentReminderMessage), while this notice is a
 * whatsapp-templates.js catalogue template.
 */
export function setupPrelockNoticeDialog(getState, { onToast = null } = {}) {
  if (typeof document === 'undefined') return null;

  const dialog = document.getElementById('prelockNoticeModal');
  if (!dialog) return null;

  const readState = () => (typeof getState === 'function' ? getState() : getState);

  const openBtn = document.getElementById('topDefaultersPrelockNoticeBtn');
  const closeBtn = document.getElementById('prelockNoticeCloseBtn');
  const closeBtn2 = document.getElementById('prelockNoticeCloseBtn2');
  const langSelect = document.getElementById('prelockNoticeLangSelect');
  const summaryEl = document.getElementById('prelockNoticeSummary');
  const listEl = document.getElementById('prelockNoticeList');
  const emptyEl = document.getElementById('prelockNoticeEmpty');
  const progressEl = document.getElementById('prelockNoticeProgress');

  let currentQueue = [];
  const sentIds = new Set();

  const syncProgress = () => {
    if (!progressEl) return;
    const sentCount = currentQueue.filter(item => sentIds.has(String(item.customerId))).length;
    progressEl.textContent = currentQueue.length
      ? t('prelock_progress', null, { sent: sentCount, count: currentQueue.length })
      : '';
  };

  const rowHtml = (item) => {
    const sent = sentIds.has(String(item.customerId));
    const subParts = [
      item.area ? escapeHtml(item.area) : '',
      item.normalizedPhone ? escapeHtml(item.normalizedPhone) : ''
    ].filter(Boolean).join(' · ');
    return `
      <div class="prelock-row" data-cust-id="${escapeHtml(item.customerId)}">
        <div class="prelock-row-main">
          <div class="prelock-row-name">#${escapeHtml(item.customerNumber ?? '')} ${escapeHtml(item.customerName)}</div>
          <div class="prelock-row-sub">${subParts}</div>
        </div>
        <div class="prelock-row-due">
          <strong>${formatPKR(item.balance)}</strong>
          <span>${t('prelock_days_overdue', null, { days: item.daysOverdue })}</span>
        </div>
        <button type="button" class="primary-button prelock-send-btn" data-cust-id="${escapeHtml(item.customerId)}" ${sent ? 'disabled' : ''}>
          ${sent ? t('prelock_sent_btn') : t('prelock_send_btn')}
        </button>
        ${item.validPhone ? '' : `<p class="prelock-row-note">${t('prelock_invalid_phone')}</p>`}
      </div>
    `;
  };

  const render = () => {
    const variant = langSelect?.value === 'urdu' ? 'urdu' : 'roman';
    const data = buildPrelockNoticeQueue(readState(), {
      todayString: formatDateYmd(new Date()),
      variant
    });
    currentQueue = data.queue;
    // Sent marks only survive for customers still in the rebuilt queue.
    const liveIds = new Set(currentQueue.map(item => String(item.customerId)));
    for (const id of [...sentIds]) {
      if (!liveIds.has(id)) sentIds.delete(id);
    }
    if (summaryEl) {
      summaryEl.textContent = t('prelock_summary', null, {
        count: data.totalCount,
        total: formatPKR(data.totalDuesPkr)
      });
    }
    if (emptyEl) emptyEl.hidden = data.totalCount > 0;
    if (listEl) listEl.innerHTML = currentQueue.map(rowHtml).join('');
    syncProgress();
  };

  const open = () => {
    render();
    if (dialog.open) return;
    if (dialog.showModal) dialog.showModal();
    else dialog.hidden = false;
  };
  const close = () => {
    if (dialog.close) dialog.close();
    else dialog.hidden = true;
  };

  if (openBtn) openBtn.addEventListener('click', open);
  if (closeBtn) closeBtn.addEventListener('click', close);
  if (closeBtn2) closeBtn2.addEventListener('click', close);
  if (langSelect) langSelect.addEventListener('change', render);

  if (listEl) {
    listEl.addEventListener('click', (e) => {
      const sendBtn = e.target.closest('.prelock-send-btn');
      if (!sendBtn || sendBtn.disabled) return;
      const custId = sendBtn.dataset.custId;
      const item = currentQueue.find(q => String(q.customerId) === String(custId));
      if (!item) return;
      if (!item.validPhone || !item.whatsappUrl) {
        if (typeof onToast === 'function') onToast(t('prelock_invalid_phone'));
        return;
      }
      // Audit first (house pattern: the send handlers in the reminder
      // modal and the campaign flow record, then open the draft).
      recordReminderDispatched({
        customer: item.customer,
        stage: PRELOCK_NOTICE_STAGE,
        templateType: 'disconnection',
        dueAmount: item.balance,
        month: formatDateYmd(new Date()).slice(0, 7),
        customNote: 'SISP-180 final 24h pre-suspension notice'
      });
      window.open(item.whatsappUrl, '_blank', 'noopener,noreferrer');
      sentIds.add(String(item.customerId));
      render();
    });
  }

  return { open, close, refresh: render };
}
