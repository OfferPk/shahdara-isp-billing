/**
 * wallet-reconciliation.js — SISP-21: EasyPaisa / JazzCash / NayaPay TID
 * Duplicate Guard & Digital Wallet Reconciliation.
 *
 * Pure module: no imports, no DOM, no ledger writes. It only reads plain
 * customer/settlement data and returns a reconciliation report.
 *
 * TID NORMALIZATION (the one rule, shared with core.js's duplicate guard):
 * a TID is compared after removing every non-alphanumeric character
 * and lowercasing it. Wallet TIDs arrive from screenshots and WhatsApp
 * messages with stray spaces ("1234 5678 901"), separators ("1234-5678")
 * and mixed case ("txn-AB12"); without this rule the same screenshot
 * could be logged twice under two spellings. Two TIDs that differ only
 * by separators, whitespace, or case are the SAME TID. (QC-7: separators
 * used to slip past the duplicate guard — the old rule stripped
 * whitespace/case only, so "1234-5678" and "12345678" read as different
 * TIDs. The shared normaliser now strips all non-alphanumerics.)
 *
 * Wallet verification status lives on the payment itself:
 *   walletVerified === true  → "Verified in Statement"
 *   anything else (absent/false) → "Pending Screenshot Verification"
 * A payment with no wallet verification is never treated as verified.
 */


// Damaged-data guards (QC wallet batch): Urdu/Arabic/fullwidth digits fold
// to ASCII, placeholder text reads as empty, money is strict (bool/array/
// hex/exponent/negative never become rupees), dates must be real calendar
// days. Measured zero stays valid; missing/invalid never counts.
function foldDigits(value) {
  return String(value ?? '').replace(/[\u0660-\u0669\u06F0-\u06F9\uff10-\uff19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    const zero = code >= 0xff10 ? 0xff10 : code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - zero);
  }).replace(/[\uff21-\uff3a\uff41-\uff5a]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function cleanText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const text = foldDigits(value)
    .replace(/[\u0000-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  return /^(null|undefined|n\/a|na|none|nil|-+)$/i.test(text) ? '' : text;
}
function strictMoney(value) {
  let n = null;
  if (typeof value === 'number') n = value;
  else if (typeof value === 'string') {
    const text = foldDigits(value).trim().replace(/,/g, '');
    if (/^\d+(\.\d{1,2})?$/.test(text)) n = Number(text);
  }
  if (n === null || !Number.isFinite(n) || n < 0 || n > 999999999) return null;
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-9) return null;
  return Math.round(n * 100) / 100;
}
function validDateKey(value) {
  const text = cleanText(value);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return '';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? text : '';
}
function validMonthKey(value) {
  const text = cleanText(value);
  const m = /^(\d{4})-(\d{2})$/.exec(text);
  return m && Number(m[1]) >= 1 && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? text : '';
}
function flagTrue(value) {
  return value === true || value === 1 || (typeof value === 'string' && /^(true|yes)$/i.test(value.trim()));
}
function tidText(value) {
  return (typeof value === 'string' || typeof value === 'number') ? cleanText(value) : '';
}

export const WALLET_METHODS = Object.freeze(['Easypaisa', 'JazzCash', 'NayaPay', 'Bank Transfer']);

/** Digital wallet methods shown as their own breakdown lines (Raast included). */
export const DIGITAL_BREAKDOWN_METHODS = Object.freeze(['Easypaisa', 'JazzCash', 'NayaPay', 'Bank Transfer', 'Raast']);

export function normalizeTid(tid) {
  const text = tidText(tid);
  return text ? text.replace(/[^a-z0-9]/gi, '').toLowerCase() : '';
}

/**
 * SISP-63: sender proof metadata readers — the SAME sanitization rule
 * as core.js's paymentSenderTitle / paymentSenderDigits /
 * paymentSenderLabel, mirrored here because this module stays
 * import-free (core.js imports normalizeTid FROM here). Keep the two
 * copies in lockstep: single-line title capped at 100 chars, digits
 * reduced to the last 4, label "Hamza · Account last 4 digit: 3310"
 * / "Hamza" / "Account last 4 digit: 3310" / '' (Chief 2027-01-01).
 */
export function senderTitleOf(payment) {
  const title = cleanText(payment?.senderTitle);
  return [...title].slice(0, 100).join('');
}
export function senderDigitsOf(payment) {
  const raw = payment?.senderDigits;
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  return foldDigits(raw).replace(/\D/g, '').slice(-4);
}
export function senderLabelOf(payment) {
  const title = senderTitleOf(payment);
  const digits = senderDigitsOf(payment);
  if (title && digits) return `${title} · Account last 4 digit: ${digits}`;
  return title || (digits ? `Account last 4 digit: ${digits}` : '');
}

function methodKey(method) {
  return cleanText(method).toLowerCase().replace(/[^a-z0-9]+/g, '');
}
function methodWords(method) {
  return cleanText(method).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** True for the four spec wallet methods (case/separator-insensitive). */
export function isWalletMethod(method) {
  const m = methodKey(method);
  return m === 'easypaisa' || m === 'jazzcash' || m === 'nayapay' || m === 'banktransfer' || m === 'bank';
}

/** True for any digital wallet method, including Raast. */
export function isDigitalWalletMethod(method) {
  return isWalletMethod(method) || methodKey(method) === 'raast';
}

/** True for shop-counter cash methods ("Cash at <shop> shop"). */
export function isShopHandoverMethod(method) {
  return /^cash at .+/.test(methodWords(method));
}

export function walletVerificationLabel(payment) {
  return payment && payment.walletVerified === true ? 'Verified in Statement' : 'Pending Screenshot Verification';
}

function emptyMethodLine() {
  return { amount: 0, count: 0, verifiedAmount: 0, verifiedCount: 0, pendingAmount: 0, pendingCount: 0 };
}

/** Canonical display label for a wallet method (SISP-51 reuses these labels
 * for the Owner Khata collection-channel split). */
export function canonicalWalletLabel(method) {
  const m = methodKey(method);
  if (m === 'easypaisa') return 'Easypaisa';
  if (m === 'jazzcash') return 'JazzCash';
  if (m === 'nayapay') return 'NayaPay';
  if (m === 'banktransfer' || m === 'bank') return 'Bank Transfer';
  if (m === 'raast') return 'Raast';
  if (m === 'cash') return 'Cash';
  return cleanText(method);
}

/**
 * Build the monthly wallet reconciliation for one YYYY-MM month.
 *
 * @param {Array} customers - state.customers (plain objects).
 * @param {string} month - 'YYYY-MM'. Payments are matched by payment DATE
 *   (same basis as the partner-share revenue: receipts by payment date).
 * @param {Array} settlements - SISP-1 shop settlement records
 *   ({ shop, amount, date }) for the shop-handover line.
 * @returns {object} breakdown + duplicate groups + pending-verification list
 *   + the flat digital payment list the ledger modal renders.
 */
export function buildWalletReconciliation(customers, monthInput, settlements = []) {
  const month = validMonthKey(monthInput);
  const byWallet = {};
  for (const label of DIGITAL_BREAKDOWN_METHODS) byWallet[label] = emptyMethodLine();
  const cash = { amount: 0, count: 0 };
  const shopPayments = { amount: 0, count: 0 };
  const payments = [];
  const tidGroups = new Map();
  const seenPayments = new Set();

  for (const customer of (Array.isArray(customers) ? customers : [])) {
    if (!customer || typeof customer !== 'object') continue;
    for (const bill of (Array.isArray(customer.bills) ? customer.bills : [])) {
      if (!bill || typeof bill !== 'object') continue;
      for (const payment of (Array.isArray(bill.payments) ? bill.payments : [])) {
        if (!payment || typeof payment !== 'object') continue;
        const date = validDateKey(payment.date);
        if (!month || !date || date.slice(0, 7) !== month) continue;
        const amount = strictMoney(payment.amount);
        if (amount === null) continue;
        const paymentKey = (typeof payment.id === 'string' || typeof payment.id === 'number') && cleanText(payment.id)
          ? `${cleanText(customer.id)}|${cleanText(bill.month)}|${cleanText(payment.id)}` : '';
        if (paymentKey && seenPayments.has(paymentKey)) continue;
        if (paymentKey) seenPayments.add(paymentKey);
        const method = cleanText(payment.method) || 'Cash';
        if (methodKey(method) === 'cash') {
          cash.amount += amount;
          cash.count += 1;
          continue;
        }
        if (isShopHandoverMethod(method)) {
          shopPayments.amount += amount;
          shopPayments.count += 1;
          continue;
        }
        if (!isDigitalWalletMethod(method)) continue;
        const label = canonicalWalletLabel(method);
        if (!byWallet[label]) byWallet[label] = emptyMethodLine();
        const line = byWallet[label];
        line.amount += amount;
        line.count += 1;
        if (payment.walletVerified === true) {
          line.verifiedAmount += amount;
          line.verifiedCount += 1;
        } else {
          line.pendingAmount += amount;
          line.pendingCount += 1;
        }
        const entry = {
          customerId: customer.id,
          customerNumber: customer.customerNumber,
          customerName: cleanText(customer.name),
          billMonth: validMonthKey(bill.month) || cleanText(bill.month),
          paymentId: payment.id,
          date,
          amount,
          method: canonicalWalletLabel(method),
          transactionId: tidText(payment.transactionId) || tidText(payment.reference),
          // SISP-63: sender proof metadata rides the wallet entry so
          // the reconciliation ledger can show WHO sent each payment
          // next to its TID.
          senderTitle: senderTitleOf(payment),
          senderDigits: senderDigitsOf(payment),
          senderLabel: senderLabelOf(payment),
          walletVerified: payment.walletVerified === true
        };
        payments.push(entry);
        const normalized = normalizeTid(entry.transactionId);
        if (normalized) {
          if (!tidGroups.has(normalized)) tidGroups.set(normalized, []);
          tidGroups.get(normalized).push(entry);
        }
      }
    }
  }

  const duplicateGroups = [];
  for (const [normalized, group] of tidGroups) {
    if (group.length < 2) continue;
    duplicateGroups.push({
      normalizedTid: normalized,
      displayTid: group[0].transactionId,
      payments: [...group].sort((a, b) => String(a.date).localeCompare(String(b.date)))
    });
  }
  duplicateGroups.sort((a, b) => String(a.payments[0].date).localeCompare(String(b.payments[0].date)));

  const shopHandovers = { amount: 0, count: 0, deduction: 0, perShop: {} };
  const perShopMap = new Map();
  for (const settlement of (Array.isArray(settlements) ? settlements : [])) {
    if (!settlement || typeof settlement !== 'object') continue;
    const settlementDate = validDateKey(settlement.date);
    if (!month || !settlementDate || settlementDate.slice(0, 7) !== month) continue;
    // SISP-149: a split handover delivered only its NET cash to the
    // owner, so the handovers total counts the net and reports the
    // deduction separately — never the gross as received cash. This
    // mirrors shop-settlement.js settlementNetCash; this module is
    // import-free by design, so the split pair is re-checked inline.
    const gross = strictMoney(settlement.amount);
    if (gross === null) continue;
    const splitDeduction = strictMoney(settlement.deduction);
    const splitNetCash = strictMoney(settlement.netCash);
    const deduction = splitDeduction !== null && splitNetCash !== null
      && splitDeduction > 0
      && Math.round((splitNetCash + splitDeduction) * 100) === Math.round(gross * 100)
      ? splitDeduction
      : 0;
    const amount = gross - deduction;
    shopHandovers.amount += amount;
    shopHandovers.deduction += deduction;
    shopHandovers.count += 1;
    const shop = cleanText(settlement.shop) || 'Shop';
    if (!perShopMap.has(shop)) perShopMap.set(shop, { amount: 0, count: 0, deduction: 0 });
    const shopLine = perShopMap.get(shop);
    shopLine.amount += amount;
    shopLine.deduction += deduction;
    shopLine.count += 1;
  }
  shopHandovers.perShop = Object.fromEntries(perShopMap);

  const digitalTotal = Object.values(byWallet).reduce((sum, line) => sum + line.amount, 0);
  const digitalCount = Object.values(byWallet).reduce((sum, line) => sum + line.count, 0);
  payments.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  return {
    month,
    byWallet,
    cash,
    shopPayments,
    shopHandovers,
    digitalTotal,
    digitalCount,
    total: digitalTotal + cash.amount + shopPayments.amount,
    duplicateGroups,
    pendingVerification: payments.filter((p) => !p.walletVerified),
    payments
  };
}

/**
 * SISP-37: every recorded customer payment whose TID matches `tid`
 * under the normalizeTid rule above. The Suspense Payment Register
 * (suspense-payments.js) uses this before claiming an unidentified
 * transfer: if the TID is already a recorded payment, claiming it again
 * would count the same money twice, so the claim is refused. An empty
 * or whitespace-only TID matches nothing.
 */
export function findPaymentsByTid(customers, tid) {
  const normalized = normalizeTid(tid);
  if (!normalized) return [];
  const matches = [];
  const seenMatches = new Set();
  for (const customer of (Array.isArray(customers) ? customers : [])) {
    if (!customer || typeof customer !== 'object') continue;
    for (const bill of (Array.isArray(customer.bills) ? customer.bills : [])) {
      if (!bill || typeof bill !== 'object') continue;
      for (const payment of (Array.isArray(bill.payments) ? bill.payments : [])) {
        if (!payment || typeof payment !== 'object') continue;
        if (flagTrue(payment.voided)) continue;
        const paymentTid = tidText(payment.transactionId) || tidText(payment.reference);
        if (!paymentTid || normalizeTid(paymentTid) !== normalized) continue;
        const matchKey = (typeof payment.id === 'string' || typeof payment.id === 'number') && cleanText(payment.id)
          ? `${cleanText(customer.id)}|${cleanText(bill.month)}|${cleanText(payment.id)}` : '';
        if (matchKey && seenMatches.has(matchKey)) continue;
        if (matchKey) seenMatches.add(matchKey);
        matches.push({
          customerId: customer.id,
          customerNumber: customer.customerNumber,
          customerName: cleanText(customer.name),
          billMonth: validMonthKey(bill.month) || cleanText(bill.month),
          paymentId: payment.id,
          date: validDateKey(payment.date),
          amount: strictMoney(payment.amount) ?? 0,
          method: canonicalWalletLabel(cleanText(payment.method) || 'Cash'),
          transactionId: paymentTid
        });
      }
    }
  }
  matches.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return matches;
}

/** One-line Roman Urdu / English summary for copy/share. */
export function walletReconciliationSummaryText(report) {
  const safe = report && typeof report === 'object' ? report : {};
  const lines = [`Digital Wallet Ledger — ${validMonthKey(safe.month) || cleanText(safe.month)}`];
  const byWallet = safe.byWallet && typeof safe.byWallet === 'object' ? safe.byWallet : {};
  for (const label of DIGITAL_BREAKDOWN_METHODS) {
    const line = byWallet[label];
    if (line && typeof line === 'object' && line.count > 0) lines.push(`${label}: PKR ${Math.round(strictMoney(line.amount) ?? 0)} (${line.count} payments, ${line.verifiedCount || 0} verified)`);
  }
  const cashLine = safe.cash && typeof safe.cash === 'object' ? safe.cash : {};
  const shopLine = safe.shopHandovers && typeof safe.shopHandovers === 'object' ? safe.shopHandovers : {};
  lines.push(`Cash: PKR ${Math.round(strictMoney(cashLine.amount) ?? 0)} (${cashLine.count || 0})`);
  lines.push(`Shop handovers: PKR ${Math.round(strictMoney(shopLine.amount) ?? 0)} (${shopLine.count || 0})`);
  if (Array.isArray(safe.duplicateGroups) && safe.duplicateGroups.length > 0) {
    lines.push(`Duplicate TIDs: ${safe.duplicateGroups.length} (check before re-logging!)`);
  }
  if (Array.isArray(safe.pendingVerification) && safe.pendingVerification.length > 0) {
    lines.push(`Pending screenshot verification: ${safe.pendingVerification.length} payments`);
  }
  return lines.join('\n');
}
