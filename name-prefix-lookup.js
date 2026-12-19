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
  return String(value ?? '').replace(/[\u200b\u200c\u200d\ufeff\u00ad\u2060]/g, '');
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
  if (/^(n\/a|na|null|undefined|none|unknown)$/i.test(clean)) return true;
  return /^[\s\p{P}\p{S}]+$/u.test(clean);
}
function isArchivedFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') return ['true', 'yes', 'archived', '1'].includes(cleanText(value).toLowerCase());
  return false;
}

function normalizeName(value) {
  return foldDigits(stripInvisible(value)).normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

// The mohalla shown beside a name: the record's own mohalla first,
// the legacy area field second, and the app's established placeholder
// when neither is recorded — never a guessed mohalla.
export function namePrefixLookupMohalla(customer) {
  const mohalla = cleanText(customer?.mohalla);
  if (mohalla && !isPlaceholderText(mohalla)) return mohalla;
  const area = cleanText(customer?.area);
  if (area && !isPlaceholderText(area)) return area;
  return NAME_PREFIX_LOOKUP_UNASSIGNED_TEXT;
}

function customerNumberOrZero(customer) {
  const raw = customer?.customerNumber;
  if (typeof raw === 'number') return Number.isSafeInteger(raw) ? raw : 0;
  if (typeof raw === 'string') {
    const folded = foldDigits(cleanText(raw));
    if (/^\d+$/.test(folded)) {
      const number = Number(folded);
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
  if (needle.length < NAME_PREFIX_LOOKUP_MIN_LETTERS) return [];
  const tokens = needle.split(' ');
  const matches = [];
  const seenIds = new Set();
  for (const customer of (Array.isArray(customers) ? customers : [])) {
    if (!customer || typeof customer !== 'object' || isArchivedFlag(customer.archived)) continue;
    const id = cleanText(customer.id);
    const name = cleanText(customer.name);
    if (!id || !name || isPlaceholderText(id) || isPlaceholderText(name)) continue;
    const idKey = id.toLowerCase();
    if (seenIds.has(idKey)) continue;
    seenIds.add(idKey);
    const words = normalizeName(name).split(' ');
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
export function namePrefixLookupLineText(match) {
  const name = cleanText(match?.name);
  const mohalla = cleanText(match?.mohalla);
  return `${name} — ${mohalla && !isPlaceholderText(mohalla) ? mohalla : NAME_PREFIX_LOOKUP_UNASSIGNED_TEXT}`;
}

// Plan 488: the dues-and-status text for one row, when the caller
// supplies it (a Map or a plain object keyed by customer id). The
// caller computes it from the customer's own records; this module
// only renders it, escaped, beside the mohalla. Without it the row
// renders exactly as before.
function namePrefixLookupDuesText(match, duesTextById) {
  if (!duesTextById || typeof duesTextById !== 'object') return '';
  const id = String(match?.id ?? '').trim();
  if (!id) return '';
  const text = typeof duesTextById.get === 'function' ? duesTextById.get(id) : duesTextById[id];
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
  const id = String(match?.id ?? '').trim();
  if (!id) return [];
  const labels = typeof statusLabelsById.get === 'function' ? statusLabelsById.get(id) : statusLabelsById[id];
  const list = Array.isArray(labels) ? labels : (typeof labels === 'string' ? [labels] : []);
  return list
    .map((label) => cleanText(label).toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' '))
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
export function namePrefixLookupHtml(matches, duesTextById, statusLabelsById) {
  if (!Array.isArray(matches) || matches.length === 0) return '';
  const seenIds = new Set();
  const rows = [];
  for (const raw of matches) {
    if (!raw || typeof raw !== 'object') continue;
    const id = cleanText(raw.id);
    const name = cleanText(raw.name);
    if (!id || !name || isPlaceholderText(id) || isPlaceholderText(name)) continue;
    const idKey = id.toLowerCase();
    if (seenIds.has(idKey)) continue;
    seenIds.add(idKey);
    const mohalla = cleanText(raw.mohalla);
    rows.push({ ...raw, id, name, mohalla: mohalla && !isPlaceholderText(mohalla) ? mohalla : NAME_PREFIX_LOOKUP_UNASSIGNED_TEXT });
  }
  return rows.map((match) => {
    const duesText = namePrefixLookupDuesText(match, duesTextById);
    const labels = namePrefixLookupStatusLabels(match, statusLabelsById);
    const isOverdue = labels.includes('overdue');
    const isPaidUp = labels.includes('paid up');
    const label = duesText ? `${namePrefixLookupLineText(match)} · ${duesText}` : namePrefixLookupLineText(match);
    return `\n      <button type="button"\n              class="qc-customer-card npl-row"\n              data-customer-id="${escapeHtml(match.id)}"\n              aria-label="Pick ${escapeHtml(label)}">\n        <div class="qc-card-left">\n          <div class="qc-cust-info">\n            <span class="qc-cust-name${isPaidUp ? ' qc-name-paid-up' : ''}">${escapeHtml(match.name)}</span>\n            <span class="qc-cust-meta qc-mohalla">${escapeHtml(match.mohalla)}</span>${duesText ? `\n            <span class="qc-cust-meta${isOverdue ? ' qc-dues-overdue' : ''}">${escapeHtml(duesText)}</span>` : ''}\n          </div>\n        </div>\n      </button>\n    `;
  }).join('');
}
