function normalizeText(value) {
  return String(value ?? '')
    // Zero-width/bidi characters join, never split: "Fake\u200BPerson"
    // is the same name as "FakePerson", not a different customer.
    .replace(/[\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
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
  return String(value ?? '').replace(/\D/g, '');
}

const PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'nil', 'notset', 'unknown', 'نامعلوم']);
function isPlaceholderText(normalized) {
  return PLACEHOLDER_KEYS.has(normalized.replace(/[\s./_-]+/g, ''));
}
function normalizeId(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[٠-٩۰-۹]/g, digit => {
      const code = digit.codePointAt(0);
      return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
    }).trim().toLowerCase();
}

function valuesOf(record, fields, normalizer) {
  return [...new Set(fields.map(field => normalizer(record?.[field])).filter(Boolean))];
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
  const phone = normalizePhone(draft.phone);
  const cnic = normalizeCnic(draft.cnic);
  const address = normalizeText(draft.address);
  const mohalla = normalizeText(draft.mohalla) || normalizeText(draft.area);
  const zone = normalizeText(draft.zone);
  const excludeId = normalizeId(draft.customerId || draft.id);
  const usablePhone = phone.length >= 7 ? phone : '';
  const usableCnic = cnic.length === 13 ? cnic : '';
  const usableNames = draftNames.filter(name => !isPlaceholderText(name));
  const usableAddress = address && !isPlaceholderText(address) && (address.length >= 10 || address.includes(' ')) ? address : '';
  if (!usableNames.length && !usablePhone && !usableCnic && !usableAddress) return [];

  const matches = [];
  const seenIds = new Set();
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    // A deleted or merged-away record is not a duplicate to warn
    // against; an archived record still is (it can come back).
    if (customer.deleted === true || ['deleted', 'merged'].includes(String(customer.status ?? '').trim().toLowerCase())) continue;
    const customerKey = normalizeId(customer.id);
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
    const savedMohallas = valuesOf(customer, ['mohalla', 'area'], normalizeText);
    const savedZones = valuesOf(customer, ['zone'], normalizeText);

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
      const value = Number(normalizeId(match.customer.customerNumber));
      return Number.isFinite(value) ? value : 0;
    };
    return weight(right) - weight(left) || numberOf(left) - numberOf(right);
  });
}
