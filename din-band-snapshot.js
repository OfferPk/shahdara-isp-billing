// Chief Gemini HAAN No.7 (2027-01-02): Din-band collection
// snapshot — roz ki tareekh-wali tasveer. Hisaab naya nahi banta:
// cash/online/JazzCash/Easypaisa/shop (Hassan Shop samait) wohi
// calculateDailyClosingSummary wala canonical sach hai (voided
// bahar, reversal apni tareekh par net, archived Daily Closing
// policy), aur baqaya aggregate calculateMohallaBars ke
// totalDueCents se aata hai. Ye module sirf us din ki aggregate
// tasveer mehfooz karta hai: tareekh, cash kul, online kul
// (JazzCash/Easypaisa alag), baqaya kul, payment ginti, customer
// ginti (sirf ginti). Zaati customer naam/raqam/number snapshot
// mein kabhi nahi — shop naam sirf aggregate channel hai.
// Din dobara band karne par purani tasveer chupke se nahi badalti:
// pehle 'exists' jawab, confirm ke baad hi update aur revision
// barhta hai, taake tabdeeli imaandari se nazar aaye. Data phone
// mein local hai; backup/export sections isi list ko lete hain.
export const DIN_BAND_SNAPSHOTS_KEY = 'shahdara_din_band_snapshots_v1';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function validDinBandDate(value) {
  if (typeof value !== 'string') return false;
  const m = DATE_RE.exec(value.trim());
  if (!m || Number(m[1]) < 1) return false;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const days = [31, isLeapYear(Number(m[1])) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= days;
}

const text = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
// Signed integer cents ya null. Boolean/array/object paisa nahi;
// reversal-only din ka cash manfi ho sakta hai, is liye signed.
function signedCents(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Number.isSafeInteger(Math.round(value)) && Math.abs(value - Math.round(value)) < 1e-9
      ? Math.round(value) : null;
  }
  if (typeof value !== 'string') return null;
  const raw = value.trim().replace(/,/g, '');
  if (!/^-?\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}
const countOf = (value) => {
  const n = signedCents(value);
  return n === null || n < 0 ? null : n;
};
const rupeesToCents = (value) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const cents = Math.round(value * 100);
  return Number.isSafeInteger(cents) ? cents : null;
};

function normalizeShops(raw) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) return null;
  const byName = new Map();
  for (const row of raw) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
    const name = text(row.name);
    const amountCents = signedCents(row.amountCents);
    const count = countOf(row.count ?? 0);
    if (!name || amountCents === null || count === null) return null;
    const prev = byName.get(name.toLowerCase());
    if (prev) { prev.amountCents += amountCents; prev.count += count; }
    else byName.set(name.toLowerCase(), { name, amountCents, count });
  }
  return [...byName.values()].sort((a, b) => b.amountCents - a.amountCents || a.name.localeCompare(b.name));
}

/** Ek snapshot saaf shakal mein, ya null agar adhoora/kharab hai. */
export function normalizeDinBandSnapshot(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const date = text(raw.date);
  if (!validDinBandDate(date)) return null;
  const cashCents = signedCents(raw.cashCents);
  const jazzCashCents = signedCents(raw.jazzCashCents ?? 0);
  const easypaisaCents = signedCents(raw.easypaisaCents ?? 0);
  const otherOnlineCents = signedCents(raw.otherOnlineCents ?? 0);
  const baqayaCents = signedCents(raw.baqayaCents);
  const expensesCents = signedCents(raw.expensesCents ?? 0);
  const paymentCount = countOf(raw.paymentCount);
  const customerCount = countOf(raw.customerCount);
  const revision = countOf(raw.revision ?? 1);
  const shops = normalizeShops(raw.shops);
  if ([cashCents, jazzCashCents, easypaisaCents, otherOnlineCents, baqayaCents, expensesCents]
    .some((v) => v === null) || baqayaCents < 0 || expensesCents < 0
    || paymentCount === null || customerCount === null || revision === null || revision < 1
    || shops === null) return null;
  const onlineCents = jazzCashCents + easypaisaCents + otherOnlineCents;
  // Kul hamesha hisson se dobara banta hai, caller ka kul kabhi
  // andhay bharosay par nahi — tasveer apne hisson se milti rahe.
  if (raw.onlineCents !== undefined && signedCents(raw.onlineCents) !== onlineCents) return null;
  if (raw.totalCents !== undefined && signedCents(raw.totalCents) !== cashCents + onlineCents) return null;
  const closedAt = text(raw.closedAt);
  return {
    date,
    closedAt: closedAt && !Number.isNaN(Date.parse(closedAt)) ? closedAt : '',
    revision,
    cashCents, jazzCashCents, easypaisaCents, otherOnlineCents, onlineCents,
    totalCents: cashCents + onlineCents,
    baqayaCents, expensesCents,
    netCashCents: cashCents - expensesCents,
    paymentCount, customerCount, shops,
  };
}

/** List saaf, ek tareekh ek snapshot, nayi tareekh pehle. */
export function normalizeDinBandList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const rows = [];
  for (const raw of list) {
    const row = normalizeDinBandSnapshot(raw);
    if (!row || seen.has(row.date)) continue;
    seen.add(row.date);
    rows.push(row);
  }
  return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function findDinBandSnapshot(list, date) {
  if (!validDinBandDate(text(date))) return null;
  return normalizeDinBandList(list).find((row) => row.date === text(date)) ?? null;
}

/**
 * Canonical Daily Closing summary + baqaya aggregate se snapshot.
 * Summary ke receipts se sirf distinct customer GINTI niklti hai,
 * naam/raqam snapshot mein nahi jati.
 */
export function buildDinBandSnapshot({ summary, baqayaCents, closedAt = '' } = {}) {
  if (!summary || typeof summary !== 'object') return null;
  const date = text(summary.todayStr);
  if (!validDinBandDate(date)) return null;
  const cashCents = rupeesToCents(summary.cashCollected);
  const digitalCents = rupeesToCents(summary.digitalCollected);
  const expensesCents = rupeesToCents(summary.todayExpenses ?? 0);
  const baqaya = signedCents(baqayaCents);
  if (cashCents === null || digitalCents === null || expensesCents === null || baqaya === null || baqaya < 0) return null;
  let jazzCashCents = 0;
  let easypaisaCents = 0;
  for (const row of Array.isArray(summary.methods) ? summary.methods : []) {
    const cents = rupeesToCents(row?.amount);
    if (cents === null) return null;
    const name = text(row?.method).toLowerCase();
    if (name === 'jazzcash') jazzCashCents += cents;
    else if (name === 'easypaisa') easypaisaCents += cents;
  }
  const shops = [];
  for (const row of Array.isArray(summary.shops) ? summary.shops : []) {
    const cents = rupeesToCents(row?.amount);
    if (cents === null || !text(row?.name)) return null;
    shops.push({ name: text(row.name), amountCents: cents, count: countOf(row.count ?? 0) ?? 0 });
  }
  const customers = new Set();
  for (const receipt of Array.isArray(summary.receipts) ? summary.receipts : []) {
    if (!receipt || typeof receipt !== 'object' || !(Number(receipt.amount) > 0)) continue;
    const id = receipt.customerId ?? receipt.customerNumber;
    if (id !== undefined && id !== null && String(id).trim()) customers.add(String(id).trim());
  }
  return normalizeDinBandSnapshot({
    date, closedAt, revision: 1,
    cashCents, jazzCashCents, easypaisaCents,
    otherOnlineCents: digitalCents - jazzCashCents - easypaisaCents,
    baqayaCents: baqaya, expensesCents,
    paymentCount: countOf(summary.todayCount) ?? 0,
    customerCount: customers.size,
    shops,
  });
}

/**
 * Din band karein. Mojooda tareekh baghair confirm ke kabhi
 * overwrite nahi hoti: status 'exists' aur purani tasveer wapas.
 * Confirm par update + revision+1, previous bhi wapas taake UI
 * purana banam naya imaandari se dikha sakay.
 */
export function closeDinBandDay(list, snapshot, { confirmUpdate = false } = {}) {
  const base = normalizeDinBandList(list);
  const next = normalizeDinBandSnapshot(snapshot);
  if (!next) return { list: base, status: 'invalid', snapshot: null, previous: null };
  const previous = base.find((row) => row.date === next.date) ?? null;
  if (previous && !confirmUpdate) {
    return { list: base, status: 'exists', snapshot: previous, previous };
  }
  const stored = previous ? { ...next, revision: previous.revision + 1 } : next;
  return {
    list: normalizeDinBandList([...base.filter((row) => row.date !== next.date), stored]),
    status: previous ? 'updated' : 'created',
    snapshot: stored,
    previous,
  };
}

/** Pichlay mehfooz din se farq (aggregate), ya null. */
export function dinBandDelta(list, date) {
  const rows = normalizeDinBandList(list);
  const index = rows.findIndex((row) => row.date === text(date));
  if (index < 0 || index + 1 >= rows.length) return null;
  const current = rows[index];
  const previous = rows[index + 1];
  return {
    previousDate: previous.date,
    totalDeltaCents: current.totalCents - previous.totalCents,
    cashDeltaCents: current.cashCents - previous.cashCents,
    onlineDeltaCents: current.onlineCents - previous.onlineCents,
    baqayaDeltaCents: current.baqayaCents - previous.baqayaCents,
  };
}

const escapeHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
export const dinBandMoney = (cents) => {
  const n = signedCents(cents);
  if (n === null) return '—';
  const sign = n < 0 ? '−' : '';
  const abs = Math.abs(n);
  const rupees = Math.floor(abs / 100).toLocaleString('en-US');
  const paisa = abs % 100;
  return `${sign}PKR ${rupees}${paisa ? `.${String(paisa).padStart(2, '0')}` : ''}`;
};
const signedMoney = (cents) => (cents > 0 ? `+${dinBandMoney(cents)}` : dinBandMoney(cents));

export function dinBandSnapshotStyle() {
  return `.din-band-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:8px 0}`
    + `.din-band-grid dt{font-size:11px;color:var(--muted,#5b6b7a)}`
    + `.din-band-grid dd{margin:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}`
    + `.din-band-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:8px 0}`
    + `.din-band-controls label{display:grid;gap:4px;font-size:12px;flex:1 1 140px;min-width:0}`
    + `.din-band-controls input,.din-band-controls select{width:100%;min-height:44px;box-sizing:border-box}`
    + `.din-band-controls button{min-height:44px}`
    + `.din-band-history{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}`
    + `.din-band-history button{min-height:44px}`;
}

/** Ek mehfooz din ki aggregate tafseel. Zaati data yahan nahi. */
export function dinBandSnapshotHtml(snapshot, labels = {}, delta = null) {
  const snap = normalizeDinBandSnapshot(snapshot);
  const label = (key, fallback) => text(labels?.[key]) || fallback;
  if (!snap) return `<p class="empty-state">${escapeHtml(label('empty', 'No day closed yet. Close today to save its picture.'))}</p>`;
  const cell = (key, fallback, value) => `<div><dt>${escapeHtml(label(key, fallback))}</dt><dd><bdi>${escapeHtml(value)}</bdi></dd></div>`;
  const shops = snap.shops.length
    ? `<p class="ds-note-text">${escapeHtml(label('shops', 'Channels'))}: ${snap.shops.map((s) => `${escapeHtml(s.name)} <bdi>${escapeHtml(dinBandMoney(s.amountCents))}</bdi> (${s.count})`).join(' · ')}</p>`
    : '';
  const deltaLine = delta
    ? `<p class="ds-note-text">${escapeHtml(label('previousDelta', 'Change from previous closed day'))} (${escapeHtml(delta.previousDate)}): <bdi>${escapeHtml(signedMoney(delta.totalDeltaCents))}</bdi> · ${escapeHtml(label('baqaya', 'Dues remaining'))} <bdi>${escapeHtml(signedMoney(delta.baqayaDeltaCents))}</bdi></p>`
    : '';
  return `<p class="ds-note-text"><strong><bdi>${escapeHtml(snap.date)}</bdi></strong>`
    + ` · ${escapeHtml(label('revision', 'Close number'))} ${snap.revision}`
    + (snap.closedAt ? ` · ${escapeHtml(label('closedAt', 'Closed at'))} <bdi>${escapeHtml(snap.closedAt.slice(0, 16).replace('T', ' '))}</bdi>` : '')
    + `</p><dl class="din-band-grid">`
    + cell('total', 'Total collected', dinBandMoney(snap.totalCents))
    + cell('cash', 'Cash', dinBandMoney(snap.cashCents))
    + cell('jazzCash', 'JazzCash', dinBandMoney(snap.jazzCashCents))
    + cell('easypaisa', 'Easypaisa', dinBandMoney(snap.easypaisaCents))
    + cell('otherOnline', 'Other online', dinBandMoney(snap.otherOnlineCents))
    + cell('online', 'Online total', dinBandMoney(snap.onlineCents))
    + cell('baqaya', 'Dues remaining', dinBandMoney(snap.baqayaCents))
    + cell('payments', 'Payments', String(snap.paymentCount))
    + cell('customers', 'Customers paid', String(snap.customerCount))
    + cell('expenses', 'Expenses', dinBandMoney(snap.expensesCents))
    + cell('netCash', 'Net cash in hand', dinBandMoney(snap.netCashCents))
    + `</dl>${shops}${deltaLine}`;
}

const csvCell = (value) => {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) && !/^-?\d+(\.\d+)?$/.test(raw) ? `'${raw}` : raw;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Aggregate CSV — ek satar har mehfooz din, zaati data nahi. */
export function dinBandCsv(list) {
  const header = ['date', 'closedAt', 'revision', 'cash', 'jazzCash', 'easypaisa', 'otherOnline', 'onlineTotal', 'totalCollected', 'baqaya', 'expenses', 'netCash', 'paymentCount', 'customerCount', 'channels'];
  const lines = [header.join(',')];
  for (const row of normalizeDinBandList(list)) {
    const rupees = (cents) => (cents / 100).toFixed(2);
    lines.push([
      row.date, row.closedAt, row.revision, rupees(row.cashCents), rupees(row.jazzCashCents),
      rupees(row.easypaisaCents), rupees(row.otherOnlineCents), rupees(row.onlineCents),
      rupees(row.totalCents), rupees(row.baqayaCents), rupees(row.expensesCents),
      rupees(row.netCashCents), row.paymentCount, row.customerCount,
      row.shops.map((s) => `${s.name}: ${(s.amountCents / 100).toFixed(2)} (${s.count})`).join('; '),
    ].map(csvCell).join(','));
  }
  return lines.join('\n');
}
export const dinBandFilename = () => 'din-band-snapshots.csv';
