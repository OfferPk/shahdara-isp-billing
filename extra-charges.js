// Chief seedha hukm 2027-01-02 11:45 PKT: Extra Charges / Extra
// Device category, Installation Charges ki tarah alag section.
// Charger jal jaye (WAPDA) to foran: customer, item, quantity,
// default price (Charger Rs 300) bhara hua, kul khud, payment
// tareeqa, Payment Add dabate hi record save aur agla khaali form.
// Price manually badlein to nayi price agli baar ke liye yaad
// rehti hai (isi store mein, backup/export mein bhi).
//
// Paisa raasta (research faisla): paid extra apni ledger entry hai,
// bill payment kabhi nahi banti — installation fee ki tarah
// (connectionFeeCollected precedent), taake bill allocation/advance
// hisaab kabhi na bigray. Paisa usi waqt na milay to raqam
// customer ke manualBaqaya khaatay mein jati hai (core
// addManualBaqayaEntry): Dues List/QC/profile mein wohi ek sach,
// wasooli par QC settlement stamp se band, duplicate hisaab nahi.
// Entry par manualBaqayaEntryId link rehta hai; baqaya remaining
// hamesha customer record se derived hai, yahan copy nahi.
//
// Ghalti theek karna: edit/void confirm pop-up ke baad, record
// ghayab kabhi nahi — status void + history audit nishan har
// tabdeeli ka. Board aggregate sirf (aaj/mahina wasooli, baqaya
// raqam, item ginti), zaati naam board par nahi.
export const EXTRA_CHARGES_KEY = 'shahdara_extra_charges_v1';

export const EXTRA_CHARGE_ITEMS = [
  { key: 'charger', defaultPriceCents: 30000 },
  { key: 'device', defaultPriceCents: 100000 },
  { key: 'cable', defaultPriceCents: 10000 },
  { key: 'connector', defaultPriceCents: 5000 },
  { key: 'onu', defaultPriceCents: 250000 },
  { key: 'router', defaultPriceCents: 300000 },
  { key: 'service', defaultPriceCents: 50000 },
];
export const EXTRA_CHARGE_METHODS = ['cash', 'easypaisa', 'jazzcash'];
const ITEM_KEYS = new Set(EXTRA_CHARGE_ITEMS.map((item) => item.key));
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function validExtraChargeDate(value) {
  if (typeof value !== 'string') return false;
  const m = DATE_RE.exec(value.trim());
  if (!m || Number(m[1]) < 1) return false;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const days = [31, isLeapYear(Number(m[1])) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= days;
}

const text = (v, max = 120) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
function centsOf(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value - Math.round(value)) < 1e-9 ? Math.round(value) : null;
  }
  if (typeof value !== 'string') return null;
  const raw = value.trim().replace(/,/g, '');
  if (!/^-?\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}
const escapeHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const extraChargeMoney = (cents) => {
  const n = centsOf(cents);
  if (n === null) return '—';
  const sign = n < 0 ? '−' : '';
  const abs = Math.abs(n);
  const rupees = Math.floor(abs / 100).toLocaleString('en-US');
  const paisa = abs % 100;
  return `${sign}PKR ${rupees}${paisa ? `.${String(paisa).padStart(2, '0')}` : ''}`;
};

/** Yaad rakhi hui price, warna item ki default price. */
export function extraChargePriceCents(store, itemKey) {
  const remembered = centsOf(store?.prices?.[itemKey]);
  if (remembered !== null && remembered > 0) return remembered;
  return EXTRA_CHARGE_ITEMS.find((item) => item.key === itemKey)?.defaultPriceCents ?? 0;
}

function normalizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const rows = [];
  for (const row of raw.slice(0, 50)) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const action = text(row.action, 40);
    if (!action) continue;
    rows.push({
      action,
      at: text(row.at, 40),
      detail: text(row.detail, 300),
    });
  }
  return rows;
}

/** Ek entry saaf shakal mein, ya null agar adhoori/kharab hai. */
export function normalizeExtraChargeEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = text(raw.id, 40);
  const date = text(raw.date, 10);
  const customerId = text(raw.customerId, 80);
  const itemKey = text(raw.itemKey, 40);
  const qty = centsOf(raw.qty);
  const unitPriceCents = centsOf(raw.unitPriceCents);
  const method = text(raw.method, 20);
  const status = text(raw.status, 20);
  if (!/^XC-\d+$/.test(id) || !validExtraChargeDate(date) || !customerId
    || !ITEM_KEYS.has(itemKey) || qty === null || qty < 1 || qty > 999
    || unitPriceCents === null || unitPriceCents <= 0
    || !['paid', 'baqaya', 'void'].includes(status)) return null;
  if (status === 'paid' && !EXTRA_CHARGE_METHODS.includes(method)) return null;
  if (status === 'baqaya' && method !== 'baqaya') return null;
  if (status === 'void' && method !== 'baqaya' && !EXTRA_CHARGE_METHODS.includes(method)) return null;
  const manualBaqayaEntryId = text(raw.manualBaqayaEntryId, 40);
  if (status === 'baqaya' && !/^MBQ-\d+$/.test(manualBaqayaEntryId)) return null;
  return {
    id,
    date,
    customerId,
    customerNumber: centsOf(raw.customerNumber) ?? null,
    customerName: text(raw.customerName, 120),
    itemKey,
    itemLabel: text(raw.itemLabel, 80),
    qty,
    unitPriceCents,
    // Kul hamesha qty x price se dobara banta hai, caller ka kul
    // andhay bharosay par kabhi nahi.
    totalCents: qty * unitPriceCents,
    method,
    status,
    ...(manualBaqayaEntryId ? { manualBaqayaEntryId } : {}),
    note: text(raw.note, 200),
    createdAt: text(raw.createdAt, 40) || date,
    history: normalizeHistory(raw.history),
  };
}

/** Poora store saaf: yaad prices + entries (nayi pehle). */
export function normalizeExtraChargeStore(raw) {
  const prices = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)
    && raw.prices && typeof raw.prices === 'object' && !Array.isArray(raw.prices)) {
    for (const item of EXTRA_CHARGE_ITEMS) {
      const cents = centsOf(raw.prices[item.key]);
      if (cents !== null && cents > 0) prices[item.key] = cents;
    }
  }
  const seen = new Set();
  const entries = [];
  for (const row of Array.isArray(raw?.entries) ? raw.entries : []) {
    const entry = normalizeExtraChargeEntry(row);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    entries.push(entry);
  }
  entries.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1
    : String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id)));
  return { prices, entries };
}

function nextExtraChargeId(entries) {
  let highest = 100;
  for (const entry of entries) {
    const suffix = Number(entry.id.slice(3));
    if (Number.isSafeInteger(suffix) && suffix > highest) highest = suffix;
  }
  return `XC-${highest + 1}`;
}

/**
 * Nayi entry jodein. Price jo form mein thi wohi agli baar ki
 * yaad price ban jati hai. Ghalat input par status 'invalid',
 * store achhoota.
 */
export function addExtraChargeEntry(store, fields = {}) {
  const base = normalizeExtraChargeStore(store);
  const entry = normalizeExtraChargeEntry({
    id: nextExtraChargeId(base.entries),
    date: fields.date,
    customerId: fields.customerId,
    customerNumber: fields.customerNumber,
    customerName: fields.customerName,
    itemKey: fields.itemKey,
    itemLabel: fields.itemLabel,
    qty: fields.qty,
    unitPriceCents: fields.unitPriceCents,
    method: fields.method,
    status: fields.method === 'baqaya' ? 'baqaya' : 'paid',
    manualBaqayaEntryId: fields.manualBaqayaEntryId,
    note: fields.note,
    createdAt: fields.createdAt,
    history: [{ action: 'created', at: text(fields.createdAt, 40), detail: '' }],
  });
  if (!entry) return { store: base, status: 'invalid', entry: null };
  const next = normalizeExtraChargeStore({
    prices: { ...base.prices, [entry.itemKey]: entry.unitPriceCents },
    entries: [entry, ...base.entries],
  });
  return { store: next, status: 'created', entry };
}

/**
 * Entry theek karein (confirm pop-up host ka kaam hai). Void entry
 * edit nahi hoti. Purani shakal history mein nishan ban kar rehti
 * hai, record ghayab nahi hota. Baqaya entry ki raqam badlay to
 * host ko linked manualBaqaya bhi wohi raqam karni hai — is liye
 * previous wapas milta hai.
 */
export function editExtraChargeEntry(store, entryId, fields = {}) {
  const base = normalizeExtraChargeStore(store);
  const previous = base.entries.find((entry) => entry.id === entryId) ?? null;
  if (!previous || previous.status === 'void') return { store: base, status: 'invalid', entry: null, previous };
  const edited = normalizeExtraChargeEntry({
    ...previous,
    date: fields.date ?? previous.date,
    customerId: fields.customerId ?? previous.customerId,
    customerNumber: fields.customerNumber ?? previous.customerNumber,
    customerName: fields.customerName ?? previous.customerName,
    itemKey: fields.itemKey ?? previous.itemKey,
    itemLabel: fields.itemLabel ?? previous.itemLabel,
    qty: fields.qty ?? previous.qty,
    unitPriceCents: fields.unitPriceCents ?? previous.unitPriceCents,
    note: fields.note ?? previous.note,
    history: [...previous.history, {
      action: 'edited',
      at: text(fields.editedAt, 40),
      detail: `${previous.itemKey} x${previous.qty} @ ${previous.unitPriceCents} = ${previous.totalCents}`,
    }],
  });
  if (!edited) return { store: base, status: 'invalid', entry: null, previous };
  const next = normalizeExtraChargeStore({
    prices: { ...base.prices, [edited.itemKey]: edited.unitPriceCents },
    entries: base.entries.map((entry) => (entry.id === entryId ? edited : entry)),
  });
  return { store: next, status: 'edited', entry: edited, previous };
}

/** Delete = void: record + audit nishan rehta hai, hisaab se bahar. */
export function voidExtraChargeEntry(store, entryId, { voidedAt = '', reason = '' } = {}) {
  const base = normalizeExtraChargeStore(store);
  const previous = base.entries.find((entry) => entry.id === entryId) ?? null;
  if (!previous || previous.status === 'void') return { store: base, status: 'invalid', entry: null, previous };
  const voided = {
    ...previous,
    status: 'void',
    history: [...previous.history, { action: 'voided', at: text(voidedAt, 40), detail: text(reason, 300) }],
  };
  const next = normalizeExtraChargeStore({
    prices: base.prices,
    entries: base.entries.map((entry) => (entry.id === entryId ? voided : entry)),
  });
  return { store: next, status: 'voided', entry: voided, previous };
}

/**
 * Board aggregate sirf. Baqaya remaining host customer record se
 * derived karke deta hai (remainingByEntryId: XC id -> cents);
 * remaining 0 wali baqaya entry wasool shuda ginni jati hai usi
 * tareekh par jis din entry bani thi — alag wasooli tareekh yahan
 * copy nahi hoti, asal settlement stamp payment par hai.
 */
export function extraChargeAggregate(store, { today = '', month = '', remainingByEntryId = null } = {}) {
  const { entries } = normalizeExtraChargeStore(store);
  const remainingOf = (entry) => {
    const value = remainingByEntryId && typeof remainingByEntryId === 'object'
      ? centsOf(remainingByEntryId[entry.id]) : null;
    return value === null ? entry.totalCents : Math.max(0, Math.min(entry.totalCents, value));
  };
  let todayCollectedCents = 0;
  let monthCollectedCents = 0;
  let baqayaCents = 0;
  let baqayaCount = 0;
  const itemCounts = {};
  for (const item of EXTRA_CHARGE_ITEMS) itemCounts[item.key] = 0;
  for (const entry of entries) {
    if (entry.status === 'void') continue;
    itemCounts[entry.itemKey] += entry.qty;
    let collectedCents = 0;
    if (entry.status === 'paid') collectedCents = entry.totalCents;
    else {
      const remaining = remainingOf(entry);
      collectedCents = entry.totalCents - remaining;
      if (remaining > 0) { baqayaCents += remaining; baqayaCount += 1; }
    }
    if (entry.date === today) todayCollectedCents += collectedCents;
    if (month && entry.date.startsWith(month)) monthCollectedCents += collectedCents;
  }
  return { todayCollectedCents, monthCollectedCents, baqayaCents, baqayaCount, itemCounts };
}

/**
 * Receipt / WhatsApp matan asal record se. Khaali khana (note,
 * number) satar hi nahi banta. Saad ke dono number host deta hai
 * (receipt-terms ek hi source), har number alag satar.
 */
export function extraChargeReceiptText(entry, labels = {}, { customerName = '', saadNumbers = [] } = {}) {
  const row = normalizeExtraChargeEntry(entry);
  if (!row) return '';
  const label = (key, fallback) => text(labels?.[key], 80) || fallback;
  const lines = [
    label('title', 'Extra Charges / Extra Device'),
    `${label('date', 'Date')}: ${row.date}`,
  ];
  const name = text(customerName, 120) || row.customerName;
  if (name) lines.push(`${label('customer', 'Customer')}: ${name}${row.customerNumber ? ` (#${row.customerNumber})` : ''}`);
  lines.push(`${label('item', 'Item')}: ${row.itemLabel || row.itemKey} x ${row.qty}`);
  lines.push(`${label('price', 'Price')}: ${extraChargeMoney(row.unitPriceCents)}`);
  lines.push(`${label('total', 'Total')}: ${extraChargeMoney(row.totalCents)}`);
  lines.push(row.status === 'baqaya'
    ? `${label('status', 'Status')}: ${label('baqaya', 'Added to dues (baqaya)')}`
    : `${label('method', 'Payment method')}: ${label(row.method, row.method)}`);
  if (row.note) lines.push(`${label('note', 'Note')}: ${row.note}`);
  const numbers = (Array.isArray(saadNumbers) ? saadNumbers : []).map((n) => text(n, 30)).filter(Boolean);
  if (numbers.length) {
    lines.push(label('support', 'Internet fault? Contact Saad:'));
    for (const number of numbers) lines.push(`💬 ${number}`);
  }
  lines.push(`${label('thanks', 'Shukriya')} ❤`);
  return lines.join('\n');
}

export function extraChargeStyle() {
  return `.extra-charges-board{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:8px 0}`
    + `.extra-charges-board dt{font-size:11px;color:var(--muted,#5b6b7a)}`
    + `.extra-charges-board dd{margin:0;font-size:15px;font-weight:700;overflow-wrap:anywhere}`
    + `.extra-charges-form{display:grid;gap:10px;margin:10px 0}`
    + `.extra-charges-form label{display:grid;gap:4px;font-size:12px;min-width:0}`
    + `.extra-charges-form input,.extra-charges-form select{width:100%;min-height:48px;box-sizing:border-box;font-size:16px}`
    + `.extra-charges-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}`
    + `.extra-charges-items{display:flex;flex-wrap:wrap;gap:6px}`
    + `.extra-charges-items button{min-height:44px;padding:6px 12px;border-radius:999px}`
    + `.extra-charges-items button[aria-pressed="true"]{outline:2px solid var(--accent,#0f766e);font-weight:700}`
    + `.extra-charges-total{font-size:20px;font-weight:800}`
    + `.extra-charges-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}`
    + `.extra-charges-actions button{min-height:52px;font-size:16px;font-weight:700}`
    + `.extra-charges-entry{border-top:1px solid var(--border,#d7dee6);padding:8px 0}`
    + `.extra-charges-entry .xc-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}`
    + `.extra-charges-entry .xc-actions button,.extra-charges-entry .xc-actions a{min-height:44px;display:inline-flex;align-items:center;padding:4px 10px}`
    + `.extra-charges-void{opacity:.55;text-decoration:line-through}`;
}

/** Board ka HTML (aggregate sirf, zaati naam nahi). */
export function extraChargeBoardHtml(aggregate, labels = {}) {
  const label = (key, fallback) => text(labels?.[key], 80) || fallback;
  const cell = (key, fallback, value) => `<div><dt>${escapeHtml(label(key, fallback))}</dt><dd><bdi>${escapeHtml(value)}</bdi></dd></div>`;
  const items = EXTRA_CHARGE_ITEMS
    .filter((item) => (aggregate?.itemCounts?.[item.key] ?? 0) > 0)
    .map((item) => `${escapeHtml(label(`item_${item.key}`, item.key))} ${aggregate.itemCounts[item.key]}`)
    .join(' · ');
  return `<dl class="extra-charges-board">`
    + cell('todayCollected', 'Collected today', extraChargeMoney(aggregate?.todayCollectedCents ?? 0))
    + cell('monthCollected', 'Collected this month', extraChargeMoney(aggregate?.monthCollectedCents ?? 0))
    + cell('baqayaTotal', 'Extra dues remaining', extraChargeMoney(aggregate?.baqayaCents ?? 0))
    + cell('baqayaCount', 'Dues entries', String(aggregate?.baqayaCount ?? 0))
    + `</dl>`
    + (items ? `<p class="ds-note-text">${escapeHtml(label('itemCounts', 'Items given'))}: ${items}</p>` : '');
}

const csvCell = (value) => {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) && !/^-?\d+(\.\d+)?$/.test(raw) ? `'${raw}` : raw;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Export CSV — har entry ek satar, void bhi nishan ke saath. */
export function extraChargeCsv(store) {
  const header = ['id', 'date', 'customerNumber', 'customerName', 'item', 'qty', 'unitPrice', 'total', 'method', 'status', 'manualBaqayaEntryId', 'note'];
  const lines = [header.join(',')];
  for (const row of normalizeExtraChargeStore(store).entries) {
    lines.push([
      row.id, row.date, row.customerNumber ?? '', row.customerName, row.itemLabel || row.itemKey,
      row.qty, (row.unitPriceCents / 100).toFixed(2), (row.totalCents / 100).toFixed(2),
      row.method, row.status, row.manualBaqayaEntryId ?? '', row.note,
    ].map(csvCell).join(','));
  }
  return lines.join('\n');
}
export const extraChargeFilename = () => 'extra-charges.csv';
