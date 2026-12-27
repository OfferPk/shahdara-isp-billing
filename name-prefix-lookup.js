// Plan 427 — live name-prefix lookup for the Quick Collect screen:
// as the operator types, customers whose name carries a word
// starting with the typed letters appear at once, in name order,
// with name and mohalla. A query matches the start of ANY word in
// the name — not only the first — so a second-word query (user
// instruction 2026-12-08: typing a later part of the name must
// find the customer) lists the customer, while a mid-word
// fragment still matches nothing. The lookup looks up only: it
// takes the customer list and the typed prefix from the caller and
// returns the matching records. It never changes any bill,
// payment, or customer record, adds no new field, and keeps no
// store. Fewer than two letters is not a lookup at all — it
// returns no matches, so a single letter can never drag in half
// the list. Clearing the field clears the list.
export const NAME_PREFIX_LOOKUP_MIN_LETTERS = 2;

export const NAME_PREFIX_LOOKUP_UNASSIGNED_TEXT = 'Unassigned';

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}


// Counter-entry guards (2026-12-19 QC batch): invisible-only or
// placeholder text is never a name, id, or mohalla; Urdu, Arabic,
// and fullwidth digits fold to plain digits before any compare.
function stripInvisible(value) {
  return String(value ?? '').replace(/[\u0640\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '');
}
function identityKey(value) {
  return foldDigits(stripInvisible(value).normalize('NFKC')).toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}
function foldDigits(value) {
  return String(value ?? '').replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    return String(code - 0xff10);
  });
}
function cleanText(value) {
  return stripInvisible(value).trim().replace(/\s+/g, ' ');
}
function isPlaceholderText(value) {
  const clean = cleanText(value);
  if (!clean) return true;
  const key = identityKey(clean);
  if (key === '0') return true;
  if (['na', 'null', 'undefined', 'none', 'nil', 'unknown', 'notset', 'notrecorded', 'unassigned', 'نامعلوم'].includes(key)) return true;
  // Compound placeholder: every word is placeholder filler. A real
  // compound name keeps a real word and is never caught here.
  const tokens = clean.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const filler = new Set(['n', 'a', 'na', 'null', 'none', 'nil', 'not', 'set', 'recorded', 'undefined', 'unassigned', 'unknown', 'نامعلوم']);
  if (tokens.length > 1 && tokens.every((token) => filler.has(token))) return true;
  return /^[\s\p{P}\p{S}]+$/u.test(clean);
}
function isArchivedFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') return ['true', 'yes', 'archived', '1'].includes(identityKey(value));
  return false;
}
function isGoneCustomer(customer) {
  if (isArchivedFlag(customer.archived)) return true;
  const flag = customer.deleted;
  if (flag === true || flag === 1) return true;
  if (typeof flag === 'string' && ['true', 'yes', 'deleted', 'removed', 'trashed'].includes(identityKey(flag))) return true;
  return ['archived', 'deleted', 'merged', 'removed', 'trashed', 'void', 'cancelled', 'canceled'].includes(identityKey(customer.status));
}

function normalizeName(value) {
  return foldDigits(stripInvisible(value)).normalize('NFKC')
    .replace(/\u064A|\u0649/g, '\u06CC').replace(/\u0643/g, '\u06A9')
    // Latin accents fold, and punctuation separates words: the second
    // part of a hyphenated name is a word start like any other.
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim().replace(/\s+/g, ' ');
}

// The mohalla shown beside a name: the record's own mohalla first,
// the legacy area field second, and the app's established placeholder
// when neither is recorded — never a guessed mohalla.
export function namePrefixLookupMohalla(customer) {
  try {
    const mohalla = cleanText(customer?.mohalla);
    if (mohalla && !isPlaceholderText(mohalla)) return mohalla;
    const area = cleanText(customer?.area);
    if (area && !isPlaceholderText(area)) return area;
  } catch { /* damaged record: no guessed mohalla */ }
  return NAME_PREFIX_LOOKUP_UNASSIGNED_TEXT;
}

function customerNumberOrZero(customer) {
  const raw = customer?.customerNumber;
  if (typeof raw === 'number') return Number.isSafeInteger(raw) && raw >= 0 ? raw : 0;
  if (typeof raw === 'string') {
    const folded = foldDigits(cleanText(raw));
    // Decorated numbers keep their number for ordering only; a
    // negative or fractional shape still falls back to 0.
    const decorated = /^[^0-9+-]*(\d[\d,]*)$/.exec(folded);
    if (decorated) {
      const number = Number(decorated[1].replace(/,/g, ''));
      return Number.isSafeInteger(number) ? number : 0;
    }
  }
  return 0;
}

// Every customer with a name word starting with every typed
// token, in name order (same name twice lists both, the lower
// customer number first). Archived customers never appear, and
// entries without a usable id or name are skipped, never guessed.
// The input list is never mutated: every returned entry is a
// fresh object.
export function namePrefixLookupMatches(customers, prefix) {
  const needle = normalizeName(prefix);
  if (needle.replace(/ /g, '').length < NAME_PREFIX_LOOKUP_MIN_LETTERS) return [];
  const tokens = needle.split(' ');
  const matches = [];
  const seenIds = new Set();
  for (const customer of (Array.isArray(customers) ? customers : [])) {
    if (!customer || typeof customer !== 'object') continue;
    let id; let name;
    try {
      if (isGoneCustomer(customer)) continue;
      id = cleanText(customer.id);
      name = cleanText(customer.name);
    } catch { continue; }
    if (!id || !name || isPlaceholderText(id) || isPlaceholderText(name)) continue;
    const idKey = identityKey(id);
    if (seenIds.has(idKey)) continue;
    seenIds.add(idKey);
    // Batch 9: the strip matches the main Quick Collect list — the
    // Urdu name, father/reference, guarantor and search aliases are
    // word sources too, so an Urdu or alias query finds the row here
    // exactly as it does in the list below. Display stays the name.
    const aliasWords = [];
    try {
      for (const field of [customer.nameUrdu, customer.fatherOrReferenceName, customer.landlordOrGuarantorName]) {
        const text = cleanText(field);
        if (text && !isPlaceholderText(text)) aliasWords.push(...normalizeName(text).split(' '));
      }
      if (Array.isArray(customer.searchAliases)) {
        for (const alias of customer.searchAliases) {
          if (typeof alias !== 'string') continue;
          const text = cleanText(alias);
          if (text && !isPlaceholderText(text)) aliasWords.push(...normalizeName(text).split(' '));
        }
      }
    } catch { /* damaged alias fields: the name alone still matches */ }
    const words = [...normalizeName(name).split(' '), ...aliasWords];
    if (!tokens.every((token) => words.some((word) => word.startsWith(token)))) continue;
    matches.push({
      id,
      name,
      mohalla: namePrefixLookupMohalla(customer),
      customerNumber: customerNumberOrZero(customer),
    });
  }
  matches.sort((a, b) => {
    const byName = normalizeName(a.name).localeCompare(normalizeName(b.name), 'en');
    if (byName !== 0) return byName;
    return a.customerNumber - b.customerNumber;
  });
  return matches;
}

// One plain-words line for a match: name, then mohalla.
export function namePrefixLookupLineText(match, labels = {}) {
  let name = ''; let mohalla = '';
  try { name = cleanText(match?.name); mohalla = cleanText(match?.mohalla); } catch { /* damaged match */ }
  if (!name || isPlaceholderText(name)) return '';
  return `${name} — ${mohalla && !isPlaceholderText(mohalla) ? mohalla : (labels.unassigned || NAME_PREFIX_LOOKUP_UNASSIGNED_TEXT)}`;
}

// Plan 488: the dues-and-status text for one row, when the caller
// supplies it (a Map or a plain object keyed by customer id). The
// caller computes it from the customer's own records; this module
// only renders it, escaped, beside the mohalla. Without it the row
// renders exactly as before.
function lookupByCanonicalId(map, id) {
  try {
    const direct = typeof map.get === 'function' ? map.get(id) : map[id];
    if (direct !== undefined) return direct;
    const key = identityKey(id);
    if (!key) return undefined;
    const entries = typeof map.entries === 'function' ? map.entries() : Object.entries(map);
    for (const [k, v] of entries) if (identityKey(k) === key) return v;
  } catch { /* damaged dues/status map: row renders without it */ }
  return undefined;
}
function namePrefixLookupDuesText(match, duesTextById) {
  if (!duesTextById || typeof duesTextById !== 'object') return '';
  let id;
  try { id = String(match?.id ?? '').trim(); } catch { return ''; }
  if (!id) return '';
  const text = lookupByCanonicalId(duesTextById, id);
  if (typeof text !== 'string') return '';
  const clean = cleanText(text);
  return clean && !isPlaceholderText(clean) ? clean : '';
}

// QC search + colours (user instruction 2026-12-08): the status
// labels for one row, when the caller supplies them (a Map or a
// plain object keyed by customer id, built by the picker-dues
// module from the same enrichment as the dues text). The renderer
// only reads them to colour the row — overdue dues amber, paid-up
// name green — and never changes a record. Without the map the
// row renders exactly as before.
function namePrefixLookupStatusLabels(match, statusLabelsById) {
  if (!statusLabelsById || typeof statusLabelsById !== 'object') return [];
  let id;
  try { id = String(match?.id ?? '').trim(); } catch { return []; }
  if (!id) return [];
  const labels = lookupByCanonicalId(statusLabelsById, id);
  const list = Array.isArray(labels) ? labels : (typeof labels === 'string' ? [labels] : []);
  return list
    .map((label) => cleanText(label).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

// The live list markup: one row per match, each row carrying the
// customer id so the caller can pick it exactly the way a picker
// card is picked. No matches renders nothing at all. Plan 488: when
// the caller passes the dues-and-status text per customer id, each
// row shows it beside the mohalla, in the row's own meta styling;
// without it the row renders exactly as before. QC search +
// colours (user instruction 2026-12-08): when the caller also
// passes the status labels, the row colours itself by state — the
// mohalla rides the modal's blue, an overdue dues line rides
// amber, and a paid-up name rides green. The base classes never
// change, so the row keeps its shape and ellipsis in both themes.
export function namePrefixLookupHtml(matches, duesTextById, statusLabelsById, limit = Infinity, labels = {}) {
  if (!Array.isArray(matches) || matches.length === 0) return '';
  const seenIds = new Set();
  const rows = [];
  for (const raw of matches) {
    if (!raw || typeof raw !== 'object') continue;
    let id; let name; let mohallaRaw;
    try {
      if (isGoneCustomer(raw)) continue;
      id = cleanText(raw.id);
      name = cleanText(raw.name);
      mohallaRaw = cleanText(raw.mohalla);
    } catch { continue; }
    if (!id || !name || isPlaceholderText(id) || isPlaceholderText(name)) continue;
    const idKey = identityKey(id);
    if (seenIds.has(idKey)) continue;
    seenIds.add(idKey);
    const mohalla = mohallaRaw;
    rows.push({ ...raw, id, name, mohalla: mohalla && !isPlaceholderText(mohalla) ? mohalla : (labels.unassigned || NAME_PREFIX_LOOKUP_UNASSIGNED_TEXT) });
  }
  // Batch6: render cap only — the matcher still returns every
  // match; the strip shows the first `limit` rows plus an honest
  // +N line so 150 same-name rows never flood the 360px screen.
  const shownRows = Number.isFinite(limit) ? rows.slice(0, Math.max(0, limit)) : rows;
  const moreLine = rows.length > shownRows.length
    ? `<p class="qc-cust-meta">${escapeHtml((labels.moreLetters || '+{count} more — type more letters').replace('{count}', rows.length - shownRows.length))}</p>` : '';
  return shownRows.map((match) => {
    const duesText = namePrefixLookupDuesText(match, duesTextById);
    const labels = namePrefixLookupStatusLabels(match, statusLabelsById);
    const isOverdue = labels.includes('overdue');
    const isPaidUp = labels.includes('paid up');
    const label = duesText ? `${namePrefixLookupLineText(match, labels)} · ${duesText}` : namePrefixLookupLineText(match, labels);
    return `\n      <button type="button"\n              class="qc-customer-card npl-row"\n              data-customer-id="${escapeHtml(match.id)}"\n              aria-label="${escapeHtml((labels.pickAria || 'Pick {label}').replace('{label}', label))}">\n        <div class="qc-card-left">\n          <div class="qc-cust-info">\n            <span class="qc-cust-name${isPaidUp ? ' qc-name-paid-up' : ''}">${escapeHtml(match.name)}</span>\n            <span class="qc-cust-meta qc-mohalla">${escapeHtml(match.mohalla)}</span>${duesText ? `\n            <span class="qc-cust-meta${isOverdue ? ' qc-dues-overdue' : ''}">${escapeHtml(duesText)}</span>` : ''}\n          </div>\n        </div>\n      </button>\n    `;
  }).join('') + moreLine;
}
