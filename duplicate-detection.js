function normalizeText(value) {
  return String(value ?? '')
    // Zero-width/bidi characters join, never split: "Fake\u200BPerson"
    // is the same name as "FakePerson", not a different customer.
    .replace(/[\u0640\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .normalize('NFKC')
    // Arabic-keyboard spellings are the same Urdu name: ي/ى -> ی, ك -> ک.
    .replace(/\u064A|\u0649/g, '\u06CC').replace(/\u0643/g, '\u06A9')
    // Latin accents fold (pattern-fake accented spelling is the same
    // name); Urdu letters carry no Latin combining marks to lose.
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    // House/mohalla numbers: a leading-zero run is the same number.
    .replace(/\d+/g, run => run.replace(/^0+(?=\d)/, ''))
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizePhone(value) {
  const normalized = String(value ?? '').normalize('NFKC')
    .replace(/[٠-٩۰-۹]/g, digit => {
      const code = digit.codePointAt(0);
      return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
    });
  return normalized.replace(/\D/g, '');
}

function normalizeCnic(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[٠-٩۰-۹]/g, digit => {
      const code = digit.codePointAt(0);
      return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
    }).replace(/\D/g, '');
}

const PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'nil', 'notset', 'notrecorded', 'undefined', 'unassigned', 'unknown', 'نامعلوم']);
const PLACEHOLDER_TOKENS = new Set(['n', 'a', 'na', 'null', 'none', 'nil', 'not', 'set', 'recorded', 'undefined', 'unassigned', 'unknown', 'نامعلوم']);
function isPlaceholderText(normalized) {
  if (PLACEHOLDER_KEYS.has(normalized.replace(/[\s./_-]+/g, ''))) return true;
  // Compound placeholder: every word is placeholder filler, so the
  // joined shape is still no name/address/mohalla at all. A real
  // compound name keeps a real word and is never caught here.
  const tokens = normalized.split(' ').filter(Boolean);
  return tokens.length > 1 && tokens.every(token => PLACEHOLDER_TOKENS.has(token));
}
function normalizeId(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[\u0640\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/[٠-٩۰-۹]/g, digit => {
      const code = digit.codePointAt(0);
      return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
    }).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
    .replace(/\d+/g, run => run.replace(/^0+(?=\d)/, ''));
}
function isPlaceholderId(value) {
  const key = normalizeId(value);
  return isPlaceholderText(normalizeText(value)) || !key || key === '0';
}
function isGoneRecord(customer) {
  const flag = customer.deleted;
  if (flag === true || flag === 1) return true;
  if (typeof flag === 'string' && ['true', 'yes', 'deleted', 'removed', 'trashed'].includes(normalizeId(flag))) return true;
  return ['deleted', 'merged', 'removed', 'trashed', 'void', 'cancelled', 'canceled'].includes(normalizeId(customer.status));
}

function valuesOf(record, fields, normalizer) {
  const values = [];
  for (const field of fields) {
    try { const v = normalizer(record?.[field]); if (v) values.push(v); } catch { /* damaged field skipped */ }
  }
  return [...new Set(values)];
}
function safeField(record, field) {
  try { return record?.[field]; } catch { return undefined; }
}

function partialNameMatch(left, right) {
  if (!left || !right || left === right) return false;
  const leftParts = left.split(' ');
  const rightParts = right.split(' ');
  const shorter = leftParts.length <= rightParts.length ? leftParts : rightParts;
  const longer = shorter === leftParts ? rightParts : leftParts;
  if (!shorter.some(part => part.length >= 4)) return false;
  return shorter.every(part => longer.includes(part));
}

function partialAddressMatch(left, right) {
  if (!left || !right || left === right) return false;
  const shorter = left.length <= right.length ? left : right;
  const longer = shorter === left ? right : left;
  if (shorter.length < 10) return false;
  // Whole words only: "pattern street 1" is not part of
  // "pattern street 10" just because the digits share a prefix.
  return ` ${longer} `.includes(` ${shorter} `);
}

/**
 * Return advisory matches only. This function does not mutate customer records,
 * persist data, or infer missing identifiers such as country codes.
 */
export function findPossibleDuplicateCustomers(customers, draft = {}) {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) draft = {};
  const draftNames = valuesOf(draft, ['name', 'nameUrdu', 'customerName'], normalizeText);
  const phone = normalizePhone(safeField(draft, 'phone'));
  const cnic = normalizeCnic(safeField(draft, 'cnic'));
  const address = normalizeText(safeField(draft, 'address'));
  const mohallaRaw = normalizeText(safeField(draft, 'mohalla')) || normalizeText(safeField(draft, 'area'));
  const mohalla = mohallaRaw && !isPlaceholderText(mohallaRaw) ? mohallaRaw : '';
  const zoneRaw = normalizeText(safeField(draft, 'zone'));
  const zone = zoneRaw && !isPlaceholderText(zoneRaw) ? zoneRaw : '';
  const draftCustomerId = safeField(draft, 'customerId');
  const excludeRaw = !isPlaceholderId(draftCustomerId) ? draftCustomerId : safeField(draft, 'id');
  const excludeId = isPlaceholderId(excludeRaw) ? '' : normalizeId(excludeRaw);
  const sameDigit = value => /^(\d)\1+$/.test(value);
  const usablePhone = phone.length >= 7 && !sameDigit(phone) ? phone : '';
  const usableCnic = cnic.length === 13 && !sameDigit(cnic) ? cnic : '';
  const usableNames = draftNames.filter(name => !isPlaceholderText(name));
  const usableAddress = address && !isPlaceholderText(address) && (address.length >= 10 || address.includes(' ')) ? address : '';
  if (!usableNames.length && !usablePhone && !usableCnic && !usableAddress) return [];

  const matches = [];
  const seenIds = new Set();
  const seenFingerprints = new Set();
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    // A deleted or merged-away record is not a duplicate to warn
    // against; an archived record still is (it can come back).
    let customerKey;
    try {
      if (isGoneRecord(customer)) continue;
      customerKey = isPlaceholderId(customer.id) ? '' : normalizeId(customer.id);
    } catch { continue; }
    if (excludeId && customerKey && customerKey === excludeId) continue;
    if (customerKey) {
      if (seenIds.has(customerKey)) continue;
      seenIds.add(customerKey);
    }
    const reasons = [];
    const savedNames = valuesOf(customer, ['name', 'nameUrdu', 'customerName'], normalizeText);
    const savedPhones = valuesOf(customer, ['phone', 'customerPhone'], normalizePhone);
    const savedCnics = valuesOf(customer, ['cnic', 'customerCnic'], normalizeCnic);
    const savedAddresses = valuesOf(customer, ['address', 'customerAddress'], normalizeText);
    const savedMohallas = valuesOf(customer, ['mohalla', 'area'], normalizeText).filter(v => !isPlaceholderText(v));
    const savedZones = valuesOf(customer, ['zone'], normalizeText).filter(v => !isPlaceholderText(v));
    // A row with no usable id repeated exactly (same name plus the
    // same phone/CNIC/address) is one warning, not two; a same-name
    // row with a different phone stays a separate warning.
    if (!customerKey && (savedPhones.length || savedCnics.length || savedAddresses.length)) {
      const fingerprint = [savedNames.join('|'), savedPhones.join('|'), savedCnics.join('|'), savedAddresses.join('|')].join('::');
      if (seenFingerprints.has(fingerprint)) continue;
      seenFingerprints.add(fingerprint);
    }

    if (usableCnic && savedCnics.includes(usableCnic)) {
      reasons.push({ field: 'cnic', type: 'exact', label: 'CNIC / National Identity Card matches an existing customer.' });
    }
    if (usablePhone && savedPhones.includes(usablePhone)) {
      reasons.push({ field: 'phone', type: 'exact', label: 'Phone number matches after removing formatting.' });
    }
    if (usableNames.some(draftName => savedNames.includes(draftName))) {
      reasons.push({ field: 'name', type: 'exact', label: 'Name matches after normalizing case, spacing, and punctuation.' });
    } else if (usableNames.some(draftName => savedNames.some(savedName => partialNameMatch(draftName, savedName)))) {
      reasons.push({ field: 'name', type: 'partial', label: 'Name partly matches; this may be a different person with a similar name.' });
    }
    if (usableAddress && savedAddresses.includes(usableAddress)) {
      reasons.push({ field: 'address', type: 'exact', label: 'Address matches after normalizing case, spacing, and punctuation; people at the same address may be separate customers.' });
    } else if (usableAddress && savedAddresses.some(savedAddress => partialAddressMatch(usableAddress, savedAddress))) {
      reasons.push({ field: 'address', type: 'partial', label: 'Address partly matches; people at the same address may be separate customers.' });
    }

    // Area and zone are useful context, but are too common to trigger a match by themselves.
    if (reasons.length && mohalla && savedMohallas.includes(mohalla)) {
      reasons.push({ field: 'mohalla', type: 'context', label: 'Same saved Mohalla / area.' });
    }
    if (reasons.length && zone && savedZones.includes(zone)) {
      reasons.push({ field: 'zone', type: 'context', label: 'Same saved zone.' });
    }
    if (reasons.length) matches.push({ customer, reasons });
  }

  return matches.sort((left, right) => {
    const weight = match => match.reasons.reduce((sum, reason) => sum + ({ exact: 10, partial: 4, context: 1 }[reason.type] ?? 0), 0);
    const numberOf = match => {
      // Decorated numbers keep their number for ordering only; the
      // stored customerNumber is never rewritten.
      const digits = normalizeId(safeField(match.customer, 'customerNumber')).match(/\d+/);
      const value = digits ? Number(digits[0]) : 0;
      return Number.isFinite(value) ? value : 0;
    };
    return weight(right) - weight(left) || numberOf(left) - numberOf(right);
  });
}
