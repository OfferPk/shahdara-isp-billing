// Recently viewed customers (Plan 354): one on-device list of the
// profiles the operator just opened, latest first, with name, mohalla,
// and dues — so the operator returns to the customer just seen with
// one tap instead of searching again during a busy round.
//
// The list itself already exists: the fast search sheet keeps an
// on-device recents cache, deduplicated, newest first, capped at
// twelve, and cleared by the operator. This module is the missing
// piece, not a second list: it shares that same store key, adds
// recording on every profile opening (the sheet only records picks
// made inside the sheet), and carries the mohalla and the dues on
// each entry, which the cache never stored. The stored shape of the
// cache is still accepted, so entries written by the sheet keep
// working: a missing mohalla falls back to the live customer record,
// and a missing dues figure reads as not recorded.
//
// The list records viewing only. It never changes any customer, bill,
// or payment record, and it never sends anything. Inputs are never
// mutated, and the module never reads storage, the clock, the network,
// or the page.

export const RECENTLY_VIEWED_STORE_KEY = 'shahdara_recent_customers_v1';
export const RECENTLY_VIEWED_MAX = 12;

const RECENTLY_VIEWED_INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;
function foldRecentlyViewedDigits(value) {
  return String(value ?? '')
    .replace(/[\u06F0-\u06F9]/gu, (d) => String(d.codePointAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/gu, (d) => String(d.codePointAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/gu, (d) => String(d.codePointAt(0) - 0xFF10));
}
function cleanRecentlyViewedText(value) {
  const text = typeof value === 'string'
    ? value.replace(RECENTLY_VIEWED_INVISIBLE, '')
      .replace(/[\u0000-\u001F\u007F]/gu, ' ').replace(/\s+/gu, ' ').trim() : '';
  const folded = text.normalize('NFKC').replace(/[.!\u06D4]+$/u, '').trim();
  return /^(unknown|unnamed|no name|none|n\/a|na|-|null|undefined|نامعلوم)$/i.test(folded) ? '' : text;
}
function recentlyViewedFlagOn(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  const text = foldRecentlyViewedDigits(value.replace(RECENTLY_VIEWED_INVISIBLE, ''))
    .normalize('NFKC').trim().toLowerCase().replace(/[.!]+$/u, '').trim();
  return ['true', 'yes', 'on', '1', 'archived', 'deleted'].includes(text);
}

function foldRecentlyViewedMohalla(entry) {
  if (!entry || typeof entry !== 'object') return 'Unassigned';
  const mohalla = cleanRecentlyViewedText(entry.mohalla);
  if (mohalla) return mohalla;
  const area = cleanRecentlyViewedText(entry.area);
  if (area) return area;
  return 'Unassigned';
}

function cleanRecentlyViewedId(value) {
  // A float or unsafe-integer id cannot name one customer exactly.
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? String(value) : '';
  const text = foldRecentlyViewedDigits(cleanRecentlyViewedText(value)).normalize('NFKC')
    .trim().replace(/^#+/u, '').trim();
  if (!text || /^0+$/.test(text) || /^-[0-9]/.test(text)) return '';
  // '007' and the Urdu-digit spelling name the same customer as 7.
  return /^\d+$/.test(text) ? text.replace(/^0+(?=\d)/u, '') : text;
}

function foldRecentlyViewedDuesCents(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  const cents = Math.round(value);
  return Number.isSafeInteger(cents) ? cents : null;
}

function validRecentlyViewedRows(rows) {
  const seen = new Set();
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
    const key = cleanRecentlyViewedId(row.id).toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function formatRecentlyViewedPkr(duesCents) {
  return Number(duesCents / 100).toLocaleString('en-PK');
}

function escapeRecentlyViewedHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function csvRecentlyViewedCell(value) {
  const raw = (typeof value === 'string' || typeof value === 'number')
    ? String(value).replace(RECENTLY_VIEWED_INVISIBLE, '') : '';
  const text = /^\s*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function validRecentlyViewedAt(value) {
  if (typeof value !== 'string') return '';
  // An imported Urdu-digit date stamp names the same day.
  const text = foldRecentlyViewedDigits(cleanRecentlyViewedText(value)).normalize('NFKC');
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(text);
  if (!m || Number.isNaN(Date.parse(text))) return '';
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return month >= 1 && month <= 12 && day >= 1 && day <= days ? text : '';
}

export function normalizeRecentlyViewed(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = cleanRecentlyViewedId(raw.id);
  if (!id) return null;
  return {
    id,
    name: cleanRecentlyViewedText(raw.name),
    mohalla: foldRecentlyViewedMohalla(raw),
    duesCents: foldRecentlyViewedDuesCents(raw.duesCents),
    viewedAt: validRecentlyViewedAt(raw.viewedAt),
  };
}

export function normalizeRecentlyViewedList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeRecentlyViewed(raw);
    if (!entry) continue;
    const key = entry.id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
    if (out.length >= RECENTLY_VIEWED_MAX) break;
  }
  return out;
}

export function recentlyViewedEntry(customer, duesCents, viewedAt) {
  if (!customer || typeof customer !== 'object') return null;
  if (recentlyViewedFlagOn(customer.archived) || recentlyViewedFlagOn(customer.deleted)) return null;
  return normalizeRecentlyViewed({
    id: customer.id,
    name: customer.name,
    mohalla: customer.mohalla,
    area: customer.area,
    duesCents,
    viewedAt,
  });
}

export function recordRecentlyViewed(list, entry) {
  const normalized = normalizeRecentlyViewedList(list);
  const fresh = normalizeRecentlyViewed(entry);
  if (!fresh) return normalized;
  return normalizeRecentlyViewedList([fresh, ...normalized]);
}

export function recentlyViewedRows(list, customers, duesById) {
  const normalized = normalizeRecentlyViewedList(list);
  if (!Array.isArray(customers)) return [];
  const live = new Map();
  const archivedIds = new Set();
  for (const customer of customers) {
    if (!customer || typeof customer !== 'object') continue;
    const customerId = cleanRecentlyViewedId(customer.id);
    if (!customerId) continue;
    const key = customerId.toLowerCase();
    const statusText = foldRecentlyViewedDigits(
      cleanRecentlyViewedText(customer.status ?? customer.serviceStatus))
      .normalize('NFKC').trim().toLowerCase().replace(/[.!]+$/u, '')
      .replace(/[\s_]+/gu, '-').trim();
    const mergedInto = cleanRecentlyViewedId(customer.mergedInto);
    const archived = recentlyViewedFlagOn(customer.deleted) || recentlyViewedFlagOn(customer.archived)
      || recentlyViewedFlagOn(customer.merged)
      || ['archived', 'deleted', 'merged', 'cancelled', 'canceled', 'opted-out', 'optedout'].includes(statusText)
      || mergedInto !== '';
    if (archived) { archivedIds.add(key); live.delete(key); continue; }
    if (!archivedIds.has(key) && !live.has(key)) live.set(key, customer);
  }
  const dues = new Map();
  if (duesById instanceof Map) {
    for (const [key, value] of duesById) dues.set(String(key).toLowerCase(), value);
  } else if (duesById && typeof duesById === 'object') {
    for (const [key, value] of Object.entries(duesById)) dues.set(key.toLowerCase(), value);
  }
  const rows = [];
  for (const entry of normalized) {
    const current = live.get(entry.id.toLowerCase());
    if (!current) continue;
    const liveDues = foldRecentlyViewedDuesCents(dues.get(entry.id.toLowerCase()));
    rows.push({
      id: entry.id,
      name: cleanRecentlyViewedText(current.name) || entry.name,
      mohalla: foldRecentlyViewedMohalla(current) !== 'Unassigned'
        ? foldRecentlyViewedMohalla(current) : entry.mohalla,
      duesCents: liveDues !== null ? liveDues : entry.duesCents,
      viewedAt: entry.viewedAt,
    });
  }
  return rows;
}

export function recentlyViewedDuesText(row) {
  if (!row || typeof row !== 'object') return 'Dues not recorded';
  const duesCents = foldRecentlyViewedDuesCents(row.duesCents);
  if (duesCents === null) return 'Dues not recorded';
  if (duesCents > 0) return `PKR ${formatRecentlyViewedPkr(duesCents)} due`;
  return 'No amount due';
}

export function recentlyViewedRowText(row) {
  if (!row || typeof row !== 'object') return '';
  const name = cleanRecentlyViewedText(row.name) || 'Unnamed customer';
  const mohalla = cleanRecentlyViewedText(row.mohalla) || 'Unassigned';
  return `${name} — ${mohalla} — ${recentlyViewedDuesText(row)}`;
}

export function recentlyViewedSummaryText(rows) {
  const list = validRecentlyViewedRows(rows);
  if (list.length === 0) return 'No recently viewed customers yet.';
  if (list.length === 1) return '1 recently viewed customer.';
  return `${list.length} recently viewed customers.`;
}

export function recentlyViewedHtml(rows) {
  const list = validRecentlyViewedRows(rows);
  if (list.length === 0) return '<p>No recently viewed customers yet.</p>';
  const items = list.map(row => `<li><button type="button" class="rvc-row" data-rvc-customer-id="${escapeRecentlyViewedHtml(cleanRecentlyViewedId(row.id))}"><span class="rvc-name">${escapeRecentlyViewedHtml(cleanRecentlyViewedText(row.name) || 'Unnamed customer')}</span><span class="rvc-mohalla">${escapeRecentlyViewedHtml(cleanRecentlyViewedText(row.mohalla) || 'Unassigned')}</span><span class="rvc-dues">${escapeRecentlyViewedHtml(recentlyViewedDuesText(row))}</span></button></li>`).join('');
  return `<ul class="rvc-list">${items}</ul>`;
}

export function recentlyViewedCsv(rows) {
  const list = validRecentlyViewedRows(rows);
  const lines = ['id,name,mohalla,dues_pkr'];
  for (const row of list) {
    const duesCents = foldRecentlyViewedDuesCents(row.duesCents);
    const dues = duesCents === null ? '' : String(duesCents / 100);
    lines.push([cleanRecentlyViewedId(row.id), row.name, row.mohalla, dues].map(csvRecentlyViewedCell).join(','));
  }
  return lines.join('\n');
}

export function recentlyViewedFilename() {
  return 'recently-viewed-customers.csv';
}
