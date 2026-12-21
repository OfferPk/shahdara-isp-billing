// Plan 441 — Quick Collect search by last four digits of phone:
// at a busy counter the customer remembers only the last four
// digits of their number, so four typed digits list every customer
// whose number ends with them, in name order, with name and
// mohalla. The search looks up only: it takes the customer list
// and the typed query from the caller and returns the matching
// records. It never changes any bill, payment, or customer record,
// adds no new field, and keeps no store. Anything other than
// exactly four digits is not a lookup at all — it returns no
// matches, so a shorter fragment or a full number can never drag
// in a list the operator did not ask for. Clearing the field
// clears the list.
export const LAST_FOUR_DIGITS_COUNT = 4;

export const LAST_FOUR_DIGITS_UNASSIGNED_TEXT = 'Unassigned';

// Only real text (or a finite number) is a value here: a boolean,
// list or object field must never print as "true" or "[object
// Object]", and never join into digits nobody typed or stored.
function textValue(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

// Archived as stored by older forms: "false"/"no"/0 is a live
// record, "true"/"yes"/1 is archived; any other truthy mark keeps
// the old hidden behaviour.
function archivedFlag(value) {
  if (typeof value === 'string') {
    // Fullwidth spellings, an Urdu-digit zero and a trailing full
    // stop are the same live mark older forms stored.
    const word = value.normalize('NFKC').trim().toLowerCase()
      .replace(/[\u0660\u06F0]/g, '0').replace(/[.\u06D4!]+$/, '');
    if (['', 'false', 'no', 'n', '0'].includes(word)) return false;
    if (/^[+-]?0+(\.0+)?$/.test(word)) return false;
    if (['true', 'yes', 'y', '1', 'archived'].includes(word)) return true;
    return true;
  }
  return Boolean(value);
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Digits only — separators, spaces and "+" are stripped, and
 *  Arabic-Indic digits fold to ASCII, so the typed and stored
 *  forms compare as the same digits. */
export function lastFourDigitsOf(value) {
  const folded = textValue(value).normalize('NFKC').replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.codePointAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
  return folded.replace(/\D/g, '');
}

/**
 * The four digits of the typed query, or '' when the query does
 * not carry exactly four digits — a shorter fragment, a longer
 * number, or no digits at all is never a last-four search.
 */
export function lastFourDigitsQuery(query) {
  const digits = lastFourDigitsOf(query);
  return digits.length === LAST_FOUR_DIGITS_COUNT ? digits : '';
}

function normalizeName(value) {
  return String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

// The mohalla shown beside a name: the record's own mohalla first,
// the legacy area field second, and the app's established placeholder
// when neither is recorded — never a guessed mohalla.
function isPlaceholderText(value) {
  const word = textValue(value).normalize('NFKC').trim().toLowerCase()
    .replace(/[.!?\u061F\u06D4,;:]+$/, '');
  return ['-', '--', '\u2013', '\u2014', 'n/a', 'na', 'n.a', 'none', 'unknown', 'null', 'nil'].includes(word);
}

// A corrupt record whose field getter throws reads as absent.
function safeField(customer, key) {
  try { return customer?.[key]; } catch { return undefined; }
}

export function lastFourDigitsMohalla(customer) {
  const mohalla = textValue(safeField(customer, 'mohalla')).trim();
  if (mohalla && !isPlaceholderText(mohalla)) return mohalla;
  const area = textValue(safeField(customer, 'area')).trim();
  if (area && !isPlaceholderText(area)) return area;
  return LAST_FOUR_DIGITS_UNASSIGNED_TEXT;
}

function customerNumberOrZero(customer) {
  const raw = safeField(customer, 'customerNumber');
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (typeof raw !== 'string') return 0;
  // Grouped and Urdu-digit forms are the same number; a hex or
  // exponent spelling is not a customer number at all.
  const folded = raw.normalize('NFKC').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => {
    const code = digit.codePointAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  }).replace(/\u066B/g, '.').replace(/[,\u066C\s]/g, '')
    .replace(/^#+(?=[+-]?\d)/, '').replace(/\.$/, '');
  return /^[+-]?\d+(\.\d+)?$/.test(folded) ? Number(folded) : 0;
}

/**
 * True when the typed query carries exactly four digits and the
 * customer's own number ends with them. Both of the number's field
 * names are checked; a missing number never matches, and a number
 * shorter than four digits can only match when it is exactly the
 * four typed digits.
 */
export function lastFourDigitsMatches(customer, query) {
  const digits = lastFourDigitsQuery(query);
  if (!digits) return false;
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return false;
  for (const value of [safeField(customer, 'phone'), safeField(customer, 'customerPhone')]) {
    const stored = lastFourDigitsOf(value);
    if (stored && stored.endsWith(digits)) return true;
  }
  return false;
}

// Every customer whose number ends with the typed four digits, in
// name order (same name twice lists both, the lower customer number
// first). Archived customers never appear, and entries without a
// usable id or name are skipped, never guessed. The input list is
// never mutated: every returned entry is a fresh object.
export function findCustomersByLastFourDigits(customers, query) {
  const digits = lastFourDigitsQuery(query);
  if (!digits) return [];
  const matches = [];
  const seenIds = new Set();
  for (const customer of (Array.isArray(customers) ? customers : [])) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    if (archivedFlag(safeField(customer, 'archived'))) continue;
    const id = textValue(safeField(customer, 'id')).trim();
    const name = textValue(safeField(customer, 'name')).trim();
    if (!id || !name || isPlaceholderText(name) || seenIds.has(canonicalIdKey(id))) continue;
    if (!lastFourDigitsMatches(customer, query)) continue;
    // Only a listed match claims the id: an earlier duplicate row
    // whose number does not match must not hide the matching row.
    seenIds.add(canonicalIdKey(id));
    matches.push({
      id,
      name,
      mohalla: lastFourDigitsMohalla(customer),
      customerNumber: customerNumberOrZero(customer),
    });
  }
  matches.sort((a, b) => {
    const byName = normalizeName(a.name).localeCompare(normalizeName(b.name), 'en');
    if (byName !== 0) return byName;
    if (a.customerNumber !== b.customerNumber) return a.customerNumber - b.customerNumber;
    return a.id.localeCompare(b.id, 'en', { numeric: true });
  });
  return matches;
}

// One plain-words line for a match: name, then mohalla.
export function lastFourDigitsLineText(match) {
  const mohalla = textValue(safeField(match, 'mohalla')).trim();
  const shown = mohalla && !isPlaceholderText(mohalla) ? mohalla : LAST_FOUR_DIGITS_UNASSIGNED_TEXT;
  return `${textValue(safeField(match, 'name')).trim()} \u2014 ${shown}`;
}

// Plain-words summary of a last-four search, for the caller to
// show when a search finds nobody — or when the query is not four
// digits at all.
export function lastFourDigitsSummaryText(matches, query) {
  const digits = lastFourDigitsQuery(query);
  if (!digits) return 'Type the last 4 digits of the phone number.';
  const count = Array.isArray(matches) ? matches.length : 0;
  if (count === 0) return `No customer phone ends with ${digits}.`;
  if (count === 1) return `1 customer phone ends with ${digits}.`;
  return `${count} customer phones end with ${digits}.`;
}

// Plan 488: the dues-and-status text for one row, when the caller
// supplies it (a Map or a plain object keyed by customer id). The
// caller computes it from the customer's own records; this module
// only renders it, escaped, beside the mohalla. Without it the row
// renders exactly as before.
// The same record under a hash-prefixed or zero-padded numeric id
// is one customer, never two rows.
function canonicalIdKey(value) {
  const id = textValue(value).trim().replace(/^#+\s*/, '')
    .replace(/^\+(?=\d)/, '').replace(/[.\s]+$/, '');
  const numeric = /^0*(\d+)$/.exec(id.replace(/\s+/g, ''));
  return numeric ? numeric[1] : id;
}

function lookupById(match, byId) {
  if (!byId || typeof byId !== 'object') return undefined;
  const id = textValue(safeField(match, 'id')).trim();
  if (!id) return undefined;
  const canonical = canonicalIdKey(id);
  if (typeof byId.get !== 'function') {
    if (byId[id] !== undefined) return byId[id];
    if (byId[canonical] !== undefined) return byId[canonical];
    // A key stored as "#001" or "001" is the same id as "1".
    for (const [key, value] of Object.entries(byId)) {
      if (canonicalIdKey(key) === canonical) return value;
    }
    return undefined;
  }
  const hit = byId.get(id) !== undefined ? byId.get(id) : byId.get(canonical);
  // A caller keying its map by a numeric id still finds the row,
  // even when the row id is hash-prefixed or zero-padded.
  if (hit !== undefined) return hit;
  if (/^\d+$/.test(canonical) && byId.get(Number(canonical)) !== undefined) {
    return byId.get(Number(canonical));
  }
  if (typeof byId.entries === 'function') {
    for (const [key, value] of byId.entries()) {
      if (canonicalIdKey(key) === canonical) return value;
    }
  }
  return undefined;
}

function lastFourDigitsDuesText(match, duesTextById) {
  const dues = textValue(lookupById(match, duesTextById)).trim();
  return dues && !isPlaceholderText(dues) ? dues : '';
}

// QC search + colours (user instruction 2026-12-08): the status
// labels for one row, when the caller supplies them (a Map or a
// plain object keyed by customer id, built by the picker-dues
// module from the same enrichment as the dues text). The renderer
// only reads them to colour the row — overdue dues amber, paid-up
// name green — and never changes a record. Without the map the
// row renders exactly as before.
function lastFourDigitsStatusLabels(match, statusLabelsById) {
  const labels = lookupById(match, statusLabelsById);
  const list = Array.isArray(labels) ? labels : [labels];
  return list.map((label) => textValue(label).normalize('NFKC').trim().toLowerCase()
    .replace(/[-_]+/g, ' ').replace(/[.\u06D4!]+$/, '').replace(/\s+/g, ' ')).filter(Boolean);
}

// The live list markup: one row per match, each row carrying the
// customer id so the caller can pick it exactly the way a picker
// card is picked. Four typed digits with no match render the plain
// no-match line; anything other than four digits renders nothing
// at all. Plan 488: when the caller passes the dues-and-status text
// per customer id, each row shows it beside the mohalla, in the
// row's own meta styling; without it the row renders exactly as
// before. QC search + colours (user instruction 2026-12-08): when
// the caller also passes the status labels, the row colours itself
// by state — the mohalla rides the modal's blue, an overdue dues
// line rides amber, and a paid-up name rides green. The base
// classes never change, so the row keeps its shape and ellipsis in
// both themes.
export function lastFourDigitsHtml(matches, query, duesTextById, statusLabelsById) {
  const digits = lastFourDigitsQuery(query);
  if (!digits) return '';
  // Junk rows (no usable id or name) never render as pickable
  // buttons; a list of only junk says so plainly, like no match.
  const seenRowIds = new Set();
  const usable = (Array.isArray(matches) ? matches : [])
    .filter((match) => {
      if (!match || typeof match !== 'object' || Array.isArray(match)) return false;
      const name = textValue(safeField(match, 'name')).trim();
      if (!textValue(safeField(match, 'id')).trim() || !name || isPlaceholderText(name)) return false;
      const key = canonicalIdKey(safeField(match, 'id'));
      if (seenRowIds.has(key)) return false;
      seenRowIds.add(key);
      return true;
    })
    .map((match) => {
      const mohalla = textValue(safeField(match, 'mohalla')).trim();
      return {
        id: textValue(safeField(match, 'id')).trim(),
        name: textValue(safeField(match, 'name')).trim(),
        mohalla: mohalla && !isPlaceholderText(mohalla) ? mohalla : LAST_FOUR_DIGITS_UNASSIGNED_TEXT,
      };
    });
  if (usable.length === 0) {
    return `\n      <p class="lfd-empty">${escapeHtml(lastFourDigitsSummaryText(usable, query))}</p>\n    `;
  }
  return usable.map((match) => {
    const duesText = lastFourDigitsDuesText(match, duesTextById);
    const labels = lastFourDigitsStatusLabels(match, statusLabelsById);
    const joinedLabels = labels.map((label) => label.replace(/\s+/g, ''));
    const isOverdue = joinedLabels.includes('overdue');
    const isPaidUp = joinedLabels.includes('paidup');
    const label = duesText ? `${lastFourDigitsLineText(match)} · ${duesText}` : lastFourDigitsLineText(match);
    return `\n      <button type="button"\n              class="qc-customer-card lfd-row"\n              data-customer-id="${escapeHtml(match.id)}"\n              aria-label="Pick ${escapeHtml(label)}">\n        <div class="qc-card-left">\n          <div class="qc-cust-info">\n            <span class="qc-cust-name${isPaidUp ? ' qc-name-paid-up' : ''}">${escapeHtml(match.name)}</span>\n            <span class="qc-cust-meta qc-mohalla">${escapeHtml(match.mohalla)}</span>${duesText ? `\n            <span class="qc-cust-meta${isOverdue ? ' qc-dues-overdue' : ''}">${escapeHtml(duesText)}</span>` : ''}\n          </div>\n        </div>\n      </button>\n    `;
  }).join('');
}
