// Household link note (Plan 356): one note joining two customer records
// by reference only (customer A, customer B, relationship in plain
// words, date noted). It merges no records, moves no dues, and changes
// no bill; each linked profile shows the other household member's name
// and relationship, and removing the link removes only the note.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const HOUSEHOLD_LINK_STORE_KEY = 'shahdara_hhl_links_v1';
export const HOUSEHOLD_LINK_RELATIONSHIP_MAX_LENGTH = 80;

const HOUSEHOLD_LINK_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function cleanHouseholdLinkText(value) {
  // Bidi overrides, zero-width marks and newlines pasted from a
  // chat app must never forge a second line or split a name.
  return typeof value === 'string'
    ? value.replace(/[\u00ad\u0640]/g, '')
      .replace(/[\u0000-\u001f\u007f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ')
      .replace(/\s+/g, ' ').trim()
    : '';
}

const HOUSEHOLD_LINK_PLACEHOLDERS = new Set(['', 'na', 'null', 'none', 'nil',
  'notset', 'unknown', 'false', 'undefined', 'nan', 'todo', 'tbd', 'pending',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function isHouseholdLinkPlaceholder(value) {
  // Punctuated placeholders ('(none)', 'unknown!', 'tbd:') are the
  // same non-identity as the bare word.
  const bare = cleanHouseholdLinkText(value).toLowerCase()
    .replace(/^[\s()\[\]{}<>"'.,;:!?]+|[\s()\[\]{}<>"'.,;:!?]+$/g, '')
    .replace(/[\s./_-]+/g, '');
  return HOUSEHOLD_LINK_PLACEHOLDERS.has(bare);
}

function cleanHouseholdLinkKey(value) {
  // Matching key only (stored spelling untouched): 'CUST-01',
  // 'cust 01' and 'CUST-001' are one customer, not three.
  return foldHouseholdLinkDigits(cleanHouseholdLinkId(value)).toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '')
    .replace(/([a-z])0+(?=\d)/g, '$1');
}

// Ids only: zero-width joiners/marks pasted from a phone must not
// forge a second identity for the same customer or link.
function cleanHouseholdLinkId(value) {
  // A numeric customer id is the same customer as its string form.
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  // Invisible marks are removed, not spaced: a zero-width mark must
  // never forge a second id or dodge the self-link check.
  if (typeof value === 'string') {
    value = value.replace(/[\u0000-\u001f\u007f\u00ad\u061c\u0640\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
      // Fullwidth spellings are the same id, not a second customer.
      .replace(/[\uff01-\uff5e]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .replace(/\u3000/g, ' ');
  }
  return cleanHouseholdLinkText(value);
}

function foldHouseholdLinkDigits(value) {
  return String(value)
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, ch =>
      String(ch.charCodeAt(0) - (ch.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)))
    .replace(/[\uff10-\uff19]/g, ch => String(ch.charCodeAt(0) - 0xff10));
}

function householdLinkFlagKey(value) {
  return cleanHouseholdLinkText(value).toLowerCase()
    .replace(/^[\s()\[\]{}<>"'.,;:!?]+|[\s()\[\]{}<>"'.,;:!?]+$/g, '');
}
function isHouseholdLinkArchived(customer) {
  if (!customer || typeof customer !== 'object') return false;
  try {
    const flag = (v) => v === true || v === 1
      || (typeof v === 'string'
        && ['true', 'yes', '1', 'archived', 'deleted', 'removed', 'gone'].includes(householdLinkFlagKey(v)));
    if (flag(customer.archived) || flag(customer.deleted)) return true;
    const status = householdLinkFlagKey(customer.status);
    // 'inactive'/'closed' stay linkable: only a gone record leaves.
    return status === 'archived' || status === 'deleted' || status === 'removed' || status === 'gone';
  } catch { return false; }
}

function firstHouseholdLinkText(...values) {
  // A placeholder first alias must not block a real second alias.
  for (const v of values) {
    let t = '';
    try { t = cleanHouseholdLinkText(v); } catch { continue; }
    if (t && !isHouseholdLinkPlaceholder(t)) return t;
  }
  return '';
}

function isHouseholdLinkLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function isStrictHouseholdLinkDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldHouseholdLinkDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 2000 || year > 2100) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  let limit = HOUSEHOLD_LINK_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isHouseholdLinkLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function escapeHouseholdLinkHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function householdLinkPairKey(customerA, customerB) {
  const a = cleanHouseholdLinkKey(customerA);
  const b = cleanHouseholdLinkKey(customerB);
  // JSON pair: a '|' inside an id must not forge another pair's key.
  return JSON.stringify(a < b ? [a, b] : [b, a]);
}

export function normalizeHouseholdLink(raw) {
  try { return normalizeHouseholdLinkInner(raw); } catch { return null; }
}
function normalizeHouseholdLinkInner(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = cleanHouseholdLinkId(raw.id);
  const customerA = cleanHouseholdLinkId(raw.customerA);
  const customerB = cleanHouseholdLinkId(raw.customerB);
  // Code-point slice: a plain slice can split an emoji surrogate pair.
  const relationship = [...cleanHouseholdLinkText(raw.relationship)]
    .slice(0, HOUSEHOLD_LINK_RELATIONSHIP_MAX_LENGTH).join('');
  // Slash/dot spellings fold to ISO at read time; the exported
  // strict validator itself stays ISO-only.
  const dateNoted = foldHouseholdLinkDigits(cleanHouseholdLinkText(raw.dateNoted))
    .replace(/^(\d{4})[/.](\d{2})[/.](\d{2})$/, '$1-$2-$3');
  if (!id || !customerA || !customerB) return null;
  // Placeholder spellings are not a link, a customer, or a
  // relationship in plain words.
  if (isHouseholdLinkPlaceholder(id) || isHouseholdLinkPlaceholder(customerA)
    || isHouseholdLinkPlaceholder(customerB)) return null;
  if (cleanHouseholdLinkKey(customerA) === cleanHouseholdLinkKey(customerB)) return null;
  if (!relationship || isHouseholdLinkPlaceholder(relationship)) return null;
  if (!isStrictHouseholdLinkDate(dateNoted)) return null;
  return { id, customerA, customerB, relationship, dateNoted };
}

export function normalizeHouseholdLinkList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenPairs = new Set();
  const out = [];
  for (const raw of list) {
    const link = normalizeHouseholdLink(raw);
    if (!link) continue;
    const idKey = cleanHouseholdLinkKey(link.id);
    const pairKey = householdLinkPairKey(link.customerA, link.customerB);
    if (seenIds.has(idKey) || seenPairs.has(pairKey)) continue;
    seenIds.add(idKey);
    seenPairs.add(pairKey);
    out.push(link);
  }
  return out;
}

export function recordHouseholdLink(list, link) {
  const normalized = normalizeHouseholdLinkList(list);
  const fresh = normalizeHouseholdLink(link);
  if (!fresh) return normalized;
  const pairKey = householdLinkPairKey(fresh.customerA, fresh.customerB);
  if (normalized.some(existing => cleanHouseholdLinkKey(existing.id) === cleanHouseholdLinkKey(fresh.id))) return normalized;
  if (normalized.some(existing => householdLinkPairKey(existing.customerA, existing.customerB) === pairKey)) return normalized;
  return [...normalized, fresh];
}

export function removeHouseholdLink(list, id) {
  const idKey = cleanHouseholdLinkKey(id);
  return normalizeHouseholdLinkList(list)
    .filter(link => cleanHouseholdLinkKey(link.id) !== idKey);
}

export function householdLinksForCustomer(list, customerId) {
  const key = cleanHouseholdLinkKey(customerId);
  if (!key) return [];
  return normalizeHouseholdLinkList(list).filter(link =>
    cleanHouseholdLinkKey(link.customerA) === key ||
    cleanHouseholdLinkKey(link.customerB) === key);
}

export function householdLinkOtherId(link, customerId) {
  try { return householdLinkOtherIdInner(link, customerId); } catch { return ''; }
}
function householdLinkOtherIdInner(link, customerId) {
  if (!link || typeof link !== 'object') return '';
  const key = cleanHouseholdLinkKey(customerId);
  if (!key) return '';
  if (cleanHouseholdLinkKey(link.customerA) === key) return cleanHouseholdLinkId(link.customerB);
  if (cleanHouseholdLinkKey(link.customerB) === key) return cleanHouseholdLinkId(link.customerA);
  return '';
}

export function householdLinkCandidates(customers, customerId) {
  if (!Array.isArray(customers)) return [];
  const selfKey = cleanHouseholdLinkKey(customerId);
  const seen = new Set();
  const out = [];
  for (const customer of customers) {
    if (!customer || typeof customer !== 'object') continue;
    let id;
    try { id = cleanHouseholdLinkId(customer.id); } catch { continue; }
    const key = cleanHouseholdLinkKey(id);
    if (!id || isHouseholdLinkPlaceholder(id) || key === selfKey || seen.has(key)) continue;
    if (isHouseholdLinkArchived(customer)) continue;
    seen.add(key);
    let name = ''; let mohalla = 'Unassigned';
    try { name = firstHouseholdLinkText(customer.name, customer.customerName); } catch { name = ''; }
    try { mohalla = firstHouseholdLinkText(customer.mohalla, customer.area) || 'Unassigned'; } catch { mohalla = 'Unassigned'; }
    out.push({ id, name, mohalla });
  }
  out.sort((a, b) => {
    const byName = cleanHouseholdLinkKey(a.name).localeCompare(cleanHouseholdLinkKey(b.name));
    if (byName !== 0) return byName;
    return cleanHouseholdLinkKey(a.id).localeCompare(cleanHouseholdLinkKey(b.id));
  });
  return out;
}

export function householdLinkRows(links, customerId, customers) {
  const mine = householdLinksForCustomer(links, customerId);
  const byId = new Map();
  if (Array.isArray(customers)) {
    for (const customer of customers) {
      try {
      if (customer && typeof customer === 'object' && !isHouseholdLinkArchived(customer)) {
        const key = cleanHouseholdLinkKey(customer.id);
        // First record wins, matching candidates; a later duplicate
        // must not silently rename the linked household member.
        if (key && !byId.has(key)) byId.set(key, customer);
      }
      } catch { continue; }
    }
  }
  return mine.map(link => {
    const otherId = householdLinkOtherId(link, customerId);
    const other = byId.get(cleanHouseholdLinkKey(otherId));
    let otherName = ''; let otherMohalla = '';
    if (other) {
      try { otherName = firstHouseholdLinkText(other.name, other.customerName); } catch { otherName = ''; }
      try { otherMohalla = firstHouseholdLinkText(other.mohalla, other.area) || 'Unassigned'; } catch { otherMohalla = 'Unassigned'; }
    }
    return {
      id: link.id,
      otherId,
      otherName,
      otherMohalla,
      otherFound: Boolean(other),
      relationship: link.relationship,
      dateNoted: link.dateNoted,
    };
  });
}

export function householdLinkRowText(row) {
  try { return householdLinkRowTextInner(row); } catch { return ''; }
}
function householdLinkRowTextInner(row) {
  if (!row || typeof row !== 'object') return '';
  const who = row.otherFound === true
    ? (cleanHouseholdLinkText(row.otherName) || 'Unnamed customer')
    : 'Customer record not found';
  const relationship = isHouseholdLinkPlaceholder(row.relationship)
    ? '' : cleanHouseholdLinkText(row.relationship);
  const dateNoted = cleanHouseholdLinkText(row.dateNoted);
  const noted = isStrictHouseholdLinkDate(dateNoted) ? ` — noted ${dateNoted}` : '';
  return relationship ? `${who} — ${relationship}${noted}` : `${who}${noted}`;
}

export function householdLinkSummaryText(rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) return 'No household link yet.';
  if (list.length === 1) return '1 household link.';
  return `${list.length} household links.`;
}

export function householdLinkOptionsHtml(candidates) {
  const list = Array.isArray(candidates) ? candidates : [];
  const seen = new Set();
  const options = list.filter(candidate => {
    try {
      if (!candidate || typeof candidate !== 'object') return false;
      const key = cleanHouseholdLinkKey(candidate.id);
      if (!key || isHouseholdLinkPlaceholder(candidate.id) || seen.has(key)) return false;
      seen.add(key);
      return true;
    } catch { return false; }
  }).map(candidate => {
    try {
      return `<option value="${escapeHouseholdLinkHtml(cleanHouseholdLinkId(candidate.id))}">${escapeHouseholdLinkHtml(firstHouseholdLinkText(candidate.name, candidate.customerName) || 'Unnamed customer')} — ${escapeHouseholdLinkHtml(firstHouseholdLinkText(candidate.mohalla, candidate.area) || 'Unassigned')}</option>`;
    } catch { return ''; }
  }).join('');
  return `<option value="" disabled selected>Choose another customer</option>${options}`;
}

export function householdLinkSectionHtml(customer, links, customers) {
  if (!customer || typeof customer !== 'object') return '';
  let selfId = '';
  try { selfId = customer.id; } catch { selfId = ''; }
  const rows = householdLinkRows(links, selfId, customers);
  const candidates = householdLinkCandidates(customers, selfId);
  const listHtml = rows.length
    ? `<ul class="hhl-list">${rows.map(row => {
      const who = row.otherFound
        ? `<button type="button" class="hhl-open" data-household-link-open="${escapeHouseholdLinkHtml(row.otherId)}">${escapeHouseholdLinkHtml(row.otherName || 'Unnamed customer')}</button>`
        : '<span class="hhl-name">Customer record not found</span>';
      return `<li>${who}<span class="hhl-relationship">${escapeHouseholdLinkHtml(row.relationship)}</span><span class="hhl-date">noted ${escapeHouseholdLinkHtml(row.dateNoted)}</span><button type="button" class="secondary-button hhl-remove" data-household-link-remove="${escapeHouseholdLinkHtml(row.id)}">Remove link</button></li>`;
    }).join('')}</ul>`
    : '<p class="hhl-none">No household link yet.</p>';
  const formHtml = candidates.length
    ? `<form class="hhl-form" id="hhlForm"><label for="hhlOther">Link with another customer<span class="required-star" aria-hidden="true">*</span> <select id="hhlOther" required>${householdLinkOptionsHtml(candidates)}</select></label><label for="hhlRelationship">Relationship<span class="required-star" aria-hidden="true">*</span> <input id="hhlRelationship" type="text" maxlength="80" placeholder="e.g. father and son" required></label><label for="hhlDate">Date noted<span class="required-star" aria-hidden="true">*</span> <input id="hhlDate" type="date" required></label><button type="submit" class="primary-button" id="hhlSaveBtn">Add household link</button></form>`
    : '<p class="hhl-none">No other customer to link yet.</p>';
  return `<section class="profile-custody-section profile-household-link" aria-label="Household link"><h4>Household link</h4><p>Two records in one house — for example father and son, or house and shop — can be linked here so a payment for the household is noted against the other record. A link joins the two records by reference only: it merges nothing, moves no dues, and changes no bill.</p><p class="hhl-summary">${escapeHouseholdLinkHtml(householdLinkSummaryText(rows))}</p>${listHtml}${formHtml}</section>`;
}
