/**
 * home-today.js
 * Owner Daily Summary Card & WhatsApp Dispatch (#231 & #278)
 *
 * Implements:
 * - calculateHomeTodaySummary: computes collected today (cash vs digital),
 *   month progress (% collected vs billed), total dues, customers with dues,
 *   new customers connected this month, and top 3 overdue accounts.
 * - generateOwnerDailySummaryWhatsAppText: formatted executive bilingual summary text.
 * - renderHomeTodaySummary: updates the DOM card elements and renders top 3 overdue accounts.
 * - setupHomeTodaySection: binds WhatsApp dispatch button and live event listeners.
 */

import { formatPKR, calculateDashboard, calculatePaymentAllocations, whatsappPhoneFor, missingCurrentMonthBillDue } from './core.js';
import { canonicalMohalla } from './phase3.js';
import { totalOutstandingFigures } from './manual-baqaya.js';
import { displayCustomerName, currentAppLanguage } from './urdu-names.js';
import { pkrNoteChipsMarkup } from './pkr-notes.js';
import { calculateDailyClosingSummary } from './dashboard-daily-closing.js';
// Batch20 Dashboard: the Month % uses the KPI card's own display
// rate (99% cap while money remains). dashboard.js is already in
// the boot graph (app.js imports it statically), so this edge adds
// no first-load bytes and the KPI-first split is untouched.
import { buildMorningBriefing, buildMorningBriefingText, renderMorningBriefing } from './morning-briefing.js';
import { t } from './nav-language.js';

// Batch20: same display rule as dashboard.js monthCollectionDisplayRate
// (99% cap while money remains) — local copy, importing dashboard.js
// here split a new lazy chunk and broke the dist inventory pin.
const monthCollectionDisplayRate = (collected, billed) => {
  const billedNum = Number(billed) || 0;
  if (!(billedNum > 0)) return null;
  const collectedNum = Number(collected) || 0;
  const rounded = Math.round((collectedNum / billedNum) * 100);
  return collectedNum < billedNum ? Math.min(99, rounded) : rounded;
};

export const OWNER_WHATSAPP_PHONE_KEY = 'shahdara_owner_whatsapp_phone';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

// Type-strict money: a real number, or a plain digit string (Urdu/Arabic/
// fullwidth digits folded, comma groups allowed). Boolean/array/hex/
// scientific text is never a billed or collected figure.
function strictMoney(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const folded = value.trim()
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (d) => String(d.charCodeAt(0) - 0xff10))
    .replace(/,/g, '');
  return /^-?\d+(\.\d+)?$/.test(folded) ? Number(folded) : null;
}
function flagOn(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string' && ['true', 'yes', '1', 'on', 'void', 'voided'].includes(value.trim().toLowerCase());
}
function validDateKey(value) {
  if (typeof value !== 'string') return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return '';
  const y = Number(match[1]), m = Number(match[2]), d = Number(match[3]);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return '';
  const days = [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  return d <= days ? value.trim() : '';
}

/**
 * Normalizes phone numbers to international Pakistani WhatsApp format (e.g. 03001234567 -> 923001234567).
 * @param {string} phone
 * @returns {string}
 */
export function normalizeWhatsAppNumber(phone) {
  if (!phone) return '';
  const digits = String(phone)
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (d) => String(d.charCodeAt(0) - 0xff10))
    .replace(/\D/g, '');
  if (digits.startsWith('03') && digits.length === 11) {
    return '92' + digits.slice(1);
  }
  if (digits.startsWith('923') && digits.length === 12) {
    return digits;
  }
  if (digits.startsWith('3') && digits.length === 10) {
    return '92' + digits;
  }
  // Sharafat 23: an unmatched digit string is NOT a number for WhatsApp —
  // a dead wa.me/ link is worse than no link. Valid results are only the
  // three branches above, all 12-digit 923… (rule ^923\d{9}$); anything else
  // (short fragments, landlines, over-long strings) yields '' so both
  // callers fall back to their no-number state.
  return '';
}

/**
 * Calculates metrics for Home Today card (#231).
 *
 * @param {Object} state - Application state
 * @param {Date} [referenceDate=new Date()] - Reference date
 * @returns {Object} Comprehensive summary
 */
export function calculateHomeTodaySummary(state = {}, referenceDate = new Date()) {
  const dailySummary = calculateDailyClosingSummary(state, referenceDate);
  const dashboard = calculateDashboard(state, referenceDate);

  const currentMonth = dailySummary.currentMonth || (referenceDate instanceof Date ? referenceDate.toISOString().slice(0, 7) : String(referenceDate).slice(0, 7));

  let monthCollectedCents = 0;
  let monthBilledCents = 0;
  let newConnectionsThisMonth = 0;
  const overdueCustomers = [];

  // Sharafat 19 — one engine pass for the whole roster, shared by
  // every customer's outstanding figure below; totalOutstandingFigures
  // reuses it instead of running one pass per customer.
  const allocations = calculatePaymentAllocations(state);

  const seenCustomerIds = new Set();
  const seenPaymentIds = new Set();
  // Batch20 Dashboard: ONE dues definition for the amount/count
  // pair. totalDue is the dashboard KPI figure (all bills + manual
  // baqaya, FREE included, missing current bill excluded), so the
  // count beside it counts exactly the customers inside that
  // figure: non-archived, total outstanding (bill + baqaya) over
  // zero — the KPI card's own count rule. The old count was the
  // Top-3/Due-List pool length (FREE excluded, missing bill
  // included, whole-PKR rounded), so amount and count described
  // different sets on the card and in the owner WhatsApp line.
  // Top 3 keeps its Due-List definition (Batch9) untouched.
  let customersWithDuesCount = 0;
  for (const c of (Array.isArray(state?.customers) ? state.customers : [])) {
    if (!c || typeof c !== 'object') continue;
    if (flagOn(c.archived)) continue;
    const customerKey = typeof c.id === 'string' || typeof c.id === 'number' ? String(c.id).trim() : '';
    if (customerKey) {
      if (seenCustomerIds.has(customerKey)) continue; // one customer, counted once
      seenCustomerIds.add(customerKey);
    }

    // Check new connection in this month: the dashboard's own
    // new-connections rule, verbatim — an explicit connection date
    // first, then the added date when no connection date is set
    // (Plan 477). The old addedOn-first order counted a customer
    // in the month their profile was typed, not the month they
    // were connected, and disagreed with the KPI strip by one.
    const connDate = validDateKey(c.connectionDate) || validDateKey(c.addedOn) || validDateKey(c.createdAt);
    if (connDate && connDate.slice(0, 7) === currentMonth) {
      newConnectionsThisMonth++;
    }

    // Sharafat 19 — the overdue figure comes from the allocation
    // engine (the same source as the profile and the KPI strip), not
    // raw due−paid: applied credit/advance, concessions and manual
    // baqaya are all reflected in it, so Top 3 amounts equal the
    // profile outstanding for the same customers. A voided receipt is
    // history, never a payment: the engine ignores it too, so it
    // counts toward neither the overdue figure nor the month's
    // collections. The figure is already integer cents — use it
    // directly; do NOT re-derive rupees from per-bill rounding, or
    // Top 3 would disagree with the profile by paisa.
    const outstandingFig = totalOutstandingFigures(c, allocations);
    if (outstandingFig.totalCents > 0) customersWithDuesCount++;
    const custTotalDueCents = outstandingFig.totalCents;
    const bills = Array.isArray(c.bills) ? c.bills : [];
    for (const b of bills) {
      // Current month billed (stays raw: it reads the bill amount
      // directly and its pins expect that — not part of this item).
      if (b?.month === currentMonth) {
        const billed = strictMoney(b.dueAmount);
        if (billed !== null && billed > 0) monthBilledCents += Math.round(billed * 100);
      }

      // Current month collected (payments dated in current month)
      const payments = Array.isArray(b.payments) ? b.payments : [];
      for (const p of payments) {
        if (!p || typeof p !== 'object' || flagOn(p.voided)) continue;
        const paymentKey = typeof p.id === 'string' || typeof p.id === 'number' ? String(p.id).trim() : '';
        if (paymentKey) {
          if (seenPaymentIds.has(paymentKey)) continue; // one receipt, counted once
          seenPaymentIds.add(paymentKey);
        }
        const paidDate = validDateKey(p.date);
        const amount = strictMoney(p.amount);
        if (paidDate && paidDate.slice(0, 7) === currentMonth && amount !== null && amount > 0) {
          monthCollectedCents += Math.round(amount * 100);
        }
      }
    }

    // Batch 9 Dashboard: Top-3 follows the Due List definition —
    // FREE connections never owe (owner rule) and a missing current
    // bill at the known price is a real due, so neither the FREE
    // customer tops the list nor the missing-bill customer hides.
    // Rounding matches the Due List: bill+missing rounded, manual
    // baqaya rounded separately, then added.
    if (!c.isFreeConnection) {
      const missingCurrent = missingCurrentMonthBillDue(c, currentMonth, allocations);
      const missingCents = missingCurrent?.amountCents > 0 ? missingCurrent.amountCents : 0;
      const balanceDue = Math.round((outstandingFig.billDuesCents + missingCents) / 100)
        + Math.round(outstandingFig.manualBaqayaCents / 100);
      if (balanceDue > 0) {
        // Tie-break parity with the Due List: oldest overdue days.
        let maxOverdueDays = 0;
        const refMs = Date.parse(`${dailySummary.todayStr}T00:00:00Z`);
        for (const b of bills) {
          const alloc = allocations?.forMonth?.(c.id, b?.month);
          if (!(alloc?.balanceDueCents > 0)) continue;
          const dueYmd = validDateKey(b.dueDate) || (/^\d{4}-\d{2}$/.test(b?.month || '') ? `${b.month}-05` : '');
          if (dueYmd && Number.isFinite(refMs)) {
            maxOverdueDays = Math.max(maxOverdueDays, Math.floor((refMs - Date.parse(`${dueYmd}T00:00:00Z`)) / 86400000));
          }
        }
        if (missingCents > 0 && Number.isFinite(refMs)) {
          maxOverdueDays = Math.max(maxOverdueDays, Math.floor((refMs - Date.parse(`${currentMonth}-05T00:00:00Z`)) / 86400000));
        }
        overdueCustomers.push({
          id: c.id,
          customerNumber: c.customerNumber,
          name: c.name,
          nameUrdu: c.nameUrdu || ' ',
          // Batch3 Dashboard: dedicated WhatsApp number first, and the
          // mohalla in its canonical label like every other surface.
          phone: whatsappPhoneFor(c),
          mohalla: canonicalMohalla(c.mohalla || c.zone || '')?.label ?? (c.mohalla || c.zone || 'Shahdara'),
          balanceDue,
          maxOverdueDays
        });
      }
    }
  }

  // Sort descending by balanceDue
  overdueCustomers.sort((a, b) => (b.balanceDue - a.balanceDue)
    || ((b.maxOverdueDays || 0) - (a.maxOverdueDays || 0))
    || ((Number(a.customerNumber) || 0) - (Number(b.customerNumber) || 0)));
  // Home shows the top 3 overdue accounts only; the full list lives
  // on the Collect tab. (The field used to be named top5Overdue and
  // sliced five; the Home Dashboard overhaul cut the preview to 3.)
  const topOverdue = overdueCustomers.slice(0, 3);

  const monthBilled = Math.round(monthBilledCents / 100);
  const monthCollected = Math.round(monthCollectedCents / 100);
  // Batch20 Dashboard: same display rate as the Month KPI — while
  // any billed money remains uncollected the % caps at 99 (plain
  // rounding read 100% beside a still-to-collect remainder);
  // over-collection still reads over 100; nothing billed reads 0.
  const targetPct = monthCollectionDisplayRate(monthCollected, monthBilled) ?? 0;

  return {
    todayStr: dailySummary.todayStr,
    currentMonth,
    todayCollected: dailySummary.todayCollected,
    todayCount: dailySummary.todayCount,
    cashCollected: dailySummary.cashCollected,
    digitalCollected: dailySummary.digitalCollected,
    monthBilled,
    monthCollected,
    targetPct,
    totalDue: dashboard.totalDue,
    customersWithDuesCount,
    newCustomersThisMonth: newConnectionsThisMonth,
    topOverdue
  };
}

/**
 * Generates formatted executive WhatsApp summary for the owner.
 *
 * @param {Object} summary
 * @param {string} [ispName='Shahdara ISP']
 * @returns {string}
 */
export function generateOwnerDailySummaryWhatsAppText(summary, ispName = 'Shahdara ISP') {
  const s = summary && typeof summary === 'object' ? summary : {};
  const figure = (value) => { const n = strictMoney(value); return n === null ? 0 : n; };
  summary = {
    todayStr: validDateKey(s.todayStr) || '',
    todayCollected: figure(s.todayCollected), todayCount: figure(s.todayCount),
    cashCollected: figure(s.cashCollected), digitalCollected: figure(s.digitalCollected),
    targetPct: figure(s.targetPct), monthCollected: figure(s.monthCollected),
    monthBilled: figure(s.monthBilled), totalDue: figure(s.totalDue),
    customersWithDuesCount: figure(s.customersWithDuesCount),
    newCustomersThisMonth: figure(s.newCustomersThisMonth),
    topOverdue: (Array.isArray(s.topOverdue) ? s.topOverdue : [])
      .filter((c) => c && typeof c === 'object')
      .map((c) => ({ customerNumber: figure(c.customerNumber),
        name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : 'Customer',
        mohalla: typeof c.mohalla === 'string' && c.mohalla.trim() ? c.mohalla.trim() : 'Shahdara',
        balanceDue: figure(c.balanceDue) }))
  };
  ispName = typeof ispName === 'string' && ispName.trim() ? ispName.trim() : 'Shahdara ISP';
  const lines = [
    `*💰 ${ispName} — یومیہ خلاصہ برائے مالک*`,
    `*${ispName.toUpperCase()} — OWNER DAILY SUMMARY*`,
    `📅 تاریخ / Date: *${summary.todayStr} PKT*`,
    `━━━━━━━━━━━━━━━━━━━━━━`,
    `• آج کی کل وصولی / Collected Today: *${formatPKR(summary.todayCollected)}* (${summary.todayCount} رسیدیں / txs)`,
    `  - نقد کیش / Cash: ${formatPKR(summary.cashCollected)}`,
    `  - ڈیجیٹل و آن لائن / Digital: ${formatPKR(summary.digitalCollected)}`,
    ``,
    `• ماہانہ وصولی / Month Progress: *${summary.targetPct}%* (${formatPKR(summary.monthCollected)} / ${formatPKR(summary.monthBilled)} billed)`,
    `• کل واجب الادا رقم / Total Dues: *${formatPKR(summary.totalDue)}* (${summary.customersWithDuesCount} صارفین کے ذمہ)`,
    `• نئے کنکشنز / New Connections: *${summary.newCustomersThisMonth}*`
  ];

  if (summary.topOverdue && summary.topOverdue.length > 0) {
    lines.push(``, `*🚨 ٹاپ 3 بڑے نادہندگان / Top 3 Overdue:*`);
    summary.topOverdue.forEach((c, idx) => {
      lines.push(`${idx + 1}. #${c.customerNumber} ${c.name} (${c.mohalla}): *${formatPKR(c.balanceDue)}*`);
    });
  }

  lines.push(`━━━━━━━━━━━━━━━━━━━━━━`, `Verified Local Ledger · Shahdara ISP`);
  return lines.join('\n');
}

/**
 * Renders Today summary metrics into the DOM.
 *
 * @param {Document} doc
 * @param {Object} summary
 */
export function renderHomeTodaySummary(doc = document, summary) {
  if (!doc) return;

  const todayDateEl = doc.getElementById('homeTodayDateText');
  if (todayDateEl) {
    todayDateEl.textContent = `${summary.todayStr} · ${t('dash_today_live_suffix')}`;
  }

  const collectedEl = doc.getElementById('homeTodayCollected');
  if (collectedEl) {
    collectedEl.textContent = formatPKR(summary.todayCollected);
  }

  const cashVsDigitalEl = doc.getElementById('homeTodayCashVsDigital');
  if (cashVsDigitalEl) {
    cashVsDigitalEl.textContent = t('dash_today_cash_digital', null, { cash: formatPKR(summary.cashCollected), digital: formatPKR(summary.digitalCollected) });
  }

  const targetPctEl = doc.getElementById('homeTodayTargetPct');
  if (targetPctEl) {
    targetPctEl.textContent = `${summary.targetPct}%`;
  }

  const collectedVsBilledEl = doc.getElementById('homeTodayCollectedVsBilled');
  if (collectedVsBilledEl) {
    collectedVsBilledEl.textContent = t('dash_today_billed', null, { collected: formatPKR(summary.monthCollected), billed: formatPKR(summary.monthBilled) });
  }

  const totalDuesEl = doc.getElementById('homeTodayTotalDues');
  if (totalDuesEl) {
    totalDuesEl.textContent = formatPKR(summary.totalDue);
  }

  const duesCountEl = doc.getElementById('homeTodayDuesCount');
  if (duesCountEl) {
    duesCountEl.textContent = t('dash_today_dues_count', null, { count: summary.customersWithDuesCount });
  }

  const newCustEl = doc.getElementById('homeTodayNewCustomers');
  if (newCustEl) {
    newCustEl.textContent = String(summary.newCustomersThisMonth);
  }

  // Render Top 3 Overdue List
  const overdueListEl = doc.getElementById('homeTopOverdueList');
  if (overdueListEl) {
    if (!summary.topOverdue || summary.topOverdue.length === 0) {
      overdueListEl.innerHTML = `<li class="overdue-empty-item">${t('dash_today_no_overdue')}</li>`;
    } else {
      const overdueLang = currentAppLanguage();
      overdueListEl.innerHTML = summary.topOverdue.map(c => {
        const rawPhone = c.phone || '';
        const waPhone = normalizeWhatsAppNumber(rawPhone);
        const waLink = waPhone
          ? `https://wa.me/${waPhone}?text=${encodeURIComponent(`Salam ${c.name} sahib, Shahdara ISP reminder: aapka balance ${formatPKR(c.balanceDue)} due hai. Shukriya.`)}`
          : null;

        // Home Dashboard polish (A4, reading (a)): the amount AND the
        // note chips move INTO the sub-line — `Mohalla · PKR 3,000 ·
        // ₨1000 ×3` — and .overdue-amount-col is deleted from the
        // render. This SUPERSEDES the base §3 shape (amount stayed in
        // the right column): only the literal reading fixes the
        // 320px + WhatsApp-link corner, where the amount column kept
        // the row ~15px too wide. The amount keeps its 800 weight +
        // red via .overdue-item-amount, scoped to 11px in the sub.
        // CORRECTION to the delta prep: pkrNoteChipsMarkup returns a
        // <span>, not a <div>, so the sub stays a <span> — valid
        // nesting, no div needed.
        const subParts = [
          escapeHtml(c.mohalla),
          `<strong class="overdue-item-amount">${formatPKR(c.balanceDue)}</strong>`,
          pkrNoteChipsMarkup(c.balanceDue)
        ].filter(Boolean);
        return `
          <li class="home-overdue-item" data-customer-id="${escapeHtml(c.id)}">
            <div class="overdue-item-info">
              <span class="overdue-item-badge">#${escapeHtml(c.customerNumber)}</span>
              <div class="overdue-item-text">
                <button type="button" class="overdue-item-name overdue-item-name-btn" style="background:none;border:0;padding:0;font:inherit;color:inherit;text-align:start;cursor:pointer" dir="auto" data-top-overdue-profile="${escapeHtml(c.id)}">${escapeHtml(displayCustomerName(c, overdueLang))}</button>
                <span class="overdue-item-sub">${subParts.join(' · ')}</span>
              </div>
            </div>
            <div class="overdue-item-right">
              <div class="overdue-item-actions">
                ${waLink ? `<a href="${waLink}" target="_blank" rel="noopener noreferrer" class="overdue-wa-link" title="${t('dash_today_wa_title')}" aria-label="${t('dash_today_wa_link_aria', null, { name: escapeHtml(c.name) })}">💬 WhatsApp</a>` : ''}
                <a href="#quick-collect/${escapeHtml(c.id)}" class="overdue-collect-link" title="${t('dash_today_collect_title')}" aria-label="${t('dash_today_collect_aria', null, { name: escapeHtml(c.name) })}">${t('dash_today_collect_text')}</a>
              </div>
            </div>
          </li>
        `;
      }).join('');
    }
  }
  // Batch19 DASH3: date + Top-3 are real now — end the placeholder
  // busy state (static … in index.html until this first render).
  doc.getElementById('homeTodaySection')?.removeAttribute?.('aria-busy');
}

/**
 * Initializes and wires the Home Today section.
 *
 * @param {Object} options
 */
export function setupHomeTodaySection({ getState, getRefDate = () => new Date(), getBriefingExtras = null, onBriefingNavigate = null, onToast = null, onOpenCustomer = null, doc = document, win = window } = {}) {
  const computeBriefing = () => {
    const state = getState ? getState() : {};
    const refDate = getRefDate();
    const extras = typeof getBriefingExtras === 'function' ? (getBriefingExtras() || {}) : {};
    return buildMorningBriefing(state, refDate, { ...extras, now: refDate });
  };

  const update = () => {
    const state = getState ? getState() : {};
    const refDate = getRefDate();
    const summary = calculateHomeTodaySummary(state, refDate);
    renderHomeTodaySummary(doc, summary);
    // SISP-145: the Morning Briefing strip rides the same refresh cycle
    // (dashboard renders + language changes) as the Today card.
    renderMorningBriefing(doc, computeBriefing());
    return summary;
  };

  // SISP-145: pill taps route to the real surfaces through the host
  // (waada → recovery/defaulters, complaints → register modal, shops →
  // settlement modal, backup → the footer Backup & Restore controls).
  // Without a host handler the pills stay plain buttons that do nothing
  // on tap — never a fake route.
  const pillsEl = doc.getElementById('morningBriefingPills');
  if (pillsEl && !pillsEl._briefingWired) {
    pillsEl._briefingWired = true;
    pillsEl.addEventListener('click', (event) => {
      const pill = event.target?.closest?.('[data-brief-nav]');
      if (!pill) return;
      if (typeof onBriefingNavigate === 'function') onBriefingNavigate(pill.getAttribute('data-brief-nav'));
    });
  }

  // SISP-145: [📋 Copy Morning Briefing for WhatsApp] — clipboard first
  // (house pattern); when the clipboard is unavailable the text opens as
  // a recipient-less WhatsApp draft instead. Never auto-sent.
  const copyBtn = doc.getElementById('copyMorningBriefingBtn');
  if (copyBtn && !copyBtn._briefingWired) {
    copyBtn._briefingWired = true;
    copyBtn.addEventListener('click', async () => {
      const text = buildMorningBriefingText(computeBriefing());
      let copied = false;
      try {
        if (win.navigator?.clipboard?.writeText) {
          await win.navigator.clipboard.writeText(text);
          copied = true;
        } else if (doc.body && doc.createElement) {
          const ta = doc.createElement('textarea');
          ta.value = text;
          doc.body.appendChild(ta);
          ta.select();
          copied = doc.execCommand ? doc.execCommand('copy') : false;
          ta.remove();
        }
      } catch { copied = false; }
      if (copied) {
        if (typeof onToast === 'function') onToast(t('brief_copied'));
      } else if (win.open) {
        win.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
      } else if (typeof onToast === 'function') {
        onToast(t('brief_copy_failed'));
      }
    });
  }

  // Wire WhatsApp button
  const waBtn = doc.getElementById('sendDailySummaryWhatsAppBtn');
  if (waBtn && !waBtn._wired) {
    waBtn._wired = true;
    waBtn.addEventListener('click', () => {
      const state = getState ? getState() : {};
      const refDate = getRefDate();
      const summary = calculateHomeTodaySummary(state, refDate);
      const text = generateOwnerDailySummaryWhatsAppText(summary);

      // Check saved owner phone
      let ownerPhone = '';
      try {
        ownerPhone = win.localStorage.getItem(OWNER_WHATSAPP_PHONE_KEY) || '';
      } catch {}

      if (!ownerPhone) {
        // Check digital settings Raast ID if it is a phone
        const raastId = doc.getElementById('settingOwnerRaastId')?.value;
        if (raastId && /^03\d{9}$/.test(raastId.trim())) {
          ownerPhone = raastId.trim();
        }
      }

      if (!ownerPhone) {
        const input = win.prompt(
          'Enter owner WhatsApp number for daily summary (e.g. 03001234567):',
          '03001234567'
        );
        if (input && input.trim()) {
          ownerPhone = input.trim();
          try {
            win.localStorage.setItem(OWNER_WHATSAPP_PHONE_KEY, ownerPhone);
          } catch {}
        }
      }

      const normalized = normalizeWhatsAppNumber(ownerPhone);
      const url = normalized
        ? `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
        : `https://wa.me/?text=${encodeURIComponent(text)}`;

      win.open(url, '_blank', 'noopener,noreferrer');
    });
  }

  // Wire Top 5 Overdue "Collect" links: open Quick Collect through the
  // controller, preselected to the tapped customer, so the visit uses the
  // canonical #/collect route (#263) exactly like the bottom-bar Collect
  // button — and closing returns to Home. The href="#quick-collect/<id>"
  // remains as a deep-link fallback (no-JS / open in new tab); the screen
  // router treats it as the collect route too, so it can never strand the
  // user in a dialog that reopens itself on close.
  const overdueListEl2 = doc.getElementById('homeTopOverdueList');
  if (overdueListEl2 && !overdueListEl2._langWired) {
    overdueListEl2._langWired = true;
    if (typeof win.addEventListener === 'function') win.addEventListener('shahdara:language-change', update);
  }
  if (overdueListEl2 && !overdueListEl2._profileWired) {
    overdueListEl2._profileWired = true;
    overdueListEl2.addEventListener('click', (event) => {
      const btn = event.target?.closest?.('[data-top-overdue-profile]');
      if (!btn || typeof onOpenCustomer !== 'function') return;
      event.preventDefault();
      onOpenCustomer(btn.getAttribute('data-top-overdue-profile'));
    });
  }
  if (overdueListEl2 && !overdueListEl2._collectWired) {
    overdueListEl2._collectWired = true;
    overdueListEl2.addEventListener('click', (event) => {
      const link = event.target?.closest?.('.overdue-collect-link');
      if (!link) return;
      const rawId = (link.getAttribute('href') || '').match(/#quick-collect\/(.+)$/)?.[1];
      const ctl = win.quickCollectModalController;
      if (!rawId || typeof ctl?.open !== 'function') return; // let the deep link fallback run
      let customerId = rawId;
      try { customerId = decodeURIComponent(rawId); } catch { /* keep the raw id */ }
      event.preventDefault();
      ctl.open(customerId);
    });
  }

  // Initial render
  return update();
}
