/**
 * #298 Payments list polish (Transactions screen).
 * - Compact rows (~64–72 px): name #id · PKR amount · method chip · date · Paid/Partial chip. Tapping the
 *   row expands its details and every action (WhatsApp receipt, Print, 80mm / 58mm slip, Edit, Delete).
 * - Day groups with a daily subtotal: "Today · 3 payments · PKR 3,000 (Cash 3,000)".
 * - Payment-deletion audit log kept on this device (with the optional reason the owner typed).
 * Pure helpers are exported for unit tests; setupPaymentsList() wires the expand / collapse behaviour.
 */


// Damaged-data guards (QC wallet batch): digit fold, placeholder-as-empty,
// strict money/counts, real-calendar dates, flag variants. Measured zero
// stays valid; bool/array/hex never become money.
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
function strictCount(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value;
  if (typeof value === 'string' && /^\d+$/.test(foldDigits(value).trim())) return Number(foldDigits(value).trim());
  return 0;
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
function dateKeyOf(value) {
  const text = cleanText(value);
  const direct = validDateKey(text);
  if (direct) return direct;
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(Z|[+-]\d{2}:?\d{2})?$/.exec(text);
  if (!m || !validDateKey(m[1])) return '';
  if (!m[3]) return m[1];
  const parsed = new Date(text.replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) return '';
  return new Date(parsed.getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

const LOG_KEY = 'shahdara_payment_deletion_log';
const LOG_MAX = 300;

export function pktDateKey(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

export function paymentDayLabel(date, today = pktDateKey()) {
  const key = dateKeyOf(date);
  const todayKey = dateKeyOf(today);
  if (!key) return 'No date';
  if (key === todayKey) return 'Today';
  if (todayKey) {
    const t = new Date(`${todayKey}T00:00:00Z`);
    t.setUTCDate(t.getUTCDate() - 1);
    if (key === t.toISOString().slice(0, 10)) return 'Yesterday';
  }
  const d = new Date(`${key}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const pkr = n => `PKR ${Math.round(strictMoney(n) ?? 0).toLocaleString('en-PK')}`;
const CANONICAL_METHODS = { cash: 'Cash', easypaisa: 'Easypaisa', jazzcash: 'JazzCash', nayapay: 'NayaPay', banktransfer: 'Bank Transfer', bank: 'Bank Transfer', raast: 'Raast' };
function canonicalMethod(method) {
  const text = cleanText(method);
  if (!text) return 'Other';
  return CANONICAL_METHODS[text.toLowerCase().replace(/[^a-z0-9]+/g, '')] || text;
}

/** Totals for one day: count, total, and a per-method split (largest first). */
export function summarizeDay(transactions = []) {
  const byMethod = new Map();
  let total = 0;
  let count = 0;
  for (const tx of (Array.isArray(transactions) ? transactions : [])) {
    if (!tx || typeof tx !== 'object') continue;
    const amount = strictMoney(tx.amount);
    if (amount === null) continue;
    count += 1;
    total += amount;
    const method = canonicalMethod(tx.method);
    byMethod.set(method, (byMethod.get(method) || 0) + amount);
  }
  return { count, total, byMethod: [...byMethod.entries()].sort((a, b) => b[1] - a[1]) };
}

export function dayHeaderText(date, transactions, today = pktDateKey()) {
  const s = summarizeDay(transactions);
  const split = s.byMethod.map(([m, v]) => `${m} ${Math.round(v).toLocaleString('en-PK')}`).join(', ');
  return `${paymentDayLabel(date, today)} · ${s.count} ${s.count === 1 ? 'payment' : 'payments'} · ${pkr(s.total)}${split ? ` (${split})` : ''}`;
}

/** Group date-sorted transactions into days. Returns a Map(date -> transactions[]) in list order. */
export function groupByDay(transactions = []) {
  const groups = new Map();
  for (const tx of (Array.isArray(transactions) ? transactions : [])) {
    if (!tx || typeof tx !== 'object') continue;
    const key = dateKeyOf(tx.date);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(tx);
  }
  return groups;
}

/** The "Selected bill month" line only adds information when it differs from the payment's month. */
export function billMonthDiffers(tx) {
  const month = validMonthKey(tx?.month);
  const date = dateKeyOf(tx?.date);
  return Boolean(month && date && date.slice(0, 7) !== month);
}

export function methodSlug(method = '') {
  return cleanText(method).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'other';
}

/* ------------------------------ deletion audit log ------------------------------ */

export function readPaymentDeletionLog(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(LOG_KEY) || '[]');
    return Array.isArray(list) ? list.filter((item) => item && typeof item === 'object' && !Array.isArray(item)) : [];
  } catch { return []; }
}

export function recordPaymentDeletion(entry, storage = globalThis.localStorage) {
  const safe = entry && typeof entry === 'object' ? entry : {};
  const item = {
    at: new Date().toISOString(),
    paymentId: cleanText(safe.paymentId),
    customerId: cleanText(safe.customerId),
    customerNumber: cleanText(safe.customerNumber) ? safe.customerNumber : null,
    customerName: cleanText(safe.customerName),
    month: validMonthKey(safe.month),
    date: dateKeyOf(safe.date),
    amount: strictMoney(safe.amount) ?? 0,
    method: cleanText(safe.method),
    reason: [...cleanText(safe.reason)].slice(0, 200).join(''),
    undone: false
  };
  const list = readPaymentDeletionLog(storage);
  list.push(item);
  try { storage?.setItem(LOG_KEY, JSON.stringify(list.slice(-LOG_MAX))); } catch { /* storage full: the delete still works */ }
  return item;
}

export function markPaymentDeletionUndone(paymentId, storage = globalThis.localStorage) {
  const list = readPaymentDeletionLog(storage);
  const wanted = cleanText(paymentId);
  for (let i = list.length - 1; i >= 0; i--) if (wanted && cleanText(list[i].paymentId) === wanted && !flagTrue(list[i].undone)) { list[i].undone = true; list[i].undoneAt = new Date().toISOString(); break; }
  try { storage?.setItem(LOG_KEY, JSON.stringify(list)); } catch {}
}

/* ------------------------------ expand / collapse ------------------------------ */

export function setupPaymentsList(doc = document, win = window) {
  const list = doc.getElementById('transactionsList');
  if (!list) return null;
  const expanded = new Set();
  const apply = () => {
    list.querySelectorAll('.transaction-card[data-payment-row]').forEach(li => {
      const open = expanded.has(li.dataset.paymentRow);
      const btn = li.querySelector('.tx-row');
      const details = li.querySelector('.tx-details');
      if (!btn || !details) return;
      btn.setAttribute('aria-expanded', String(open));
      details.hidden = !open;
      li.classList.toggle('is-expanded', open);
    });
  };
  list.addEventListener('click', e => {
    const btn = e.target.closest?.('.tx-row');
    if (!btn || !list.contains(btn)) return;
    const id = btn.closest('[data-payment-row]')?.dataset.paymentRow;
    if (!id) return;
    if (expanded.has(id)) expanded.delete(id); else expanded.add(id);
    apply();
  });
  // Keep rows open across re-renders (filters, saves).
  if (typeof win.MutationObserver === 'function') new win.MutationObserver(apply).observe(list, { childList: true });
  // The long filter explanation moves behind a small ⓘ.
  const help = doc.getElementById('transactionFilterHelp');
  if (help && !help.closest('details')) {
    const tip = doc.createElement('details');
    tip.className = 'help-tip tx-filter-help-tip';
    tip.innerHTML = '<summary class="help-icon" aria-label="How the payment filters work">i</summary>';
    help.replaceWith(tip);
    tip.appendChild(help);
  }
  return { expand: id => { expanded.add(id); apply(); }, collapseAll: () => { expanded.clear(); apply(); }, isExpanded: id => expanded.has(id) };
}
