// Plan 215 (Plan 203-350) — Payment Channel Failure Note (failed
// mobile-wallet attempt log).
//
// A failed Easypaisa or JazzCash attempt used to be told to the
// collector verbally and lost, so the same customer was later shown
// as simply not having paid, with no trace of the failed attempt.
// This module records one failure note per failed attempt: customer,
// channel, date, amount attempted, plain-words reason as reported,
// and a reference if one was given. A genuine failed wallet payment
// is then distinguishable from a customer who never tried, which
// keeps the conversation fair on the next visit.
//
// What this module is NOT, stated plainly:
//   - It is not a payment. Recording a failure creates no payment,
//     settles no bill, and never appears in collections.
//   - It never retries anything. A failed attempt stays failed;
//     the collector acts on it by hand.
//   - It is not the payment-channel record (Plan 40). That record
//     holds a customer's preferred channel and its instruction
//     line; this module holds failed attempts only and never reads
//     or writes any channel choice.
//   - It is not the pending-clearance record (Plan 123). That
//     record tracks cheque and bank-transfer payments waiting for
//     clearance; wallet attempts do not wait for clearance, and
//     this module never reads or writes any clearance record.
//   - It is not wallet reconciliation (Plan V). Reconciliation
//     matches money that moved; this module records attempts where
//     no money moved, and never reads or writes any
//     reconciliation record.
//   - Recording a failure never changes any bill, payment,
//     customer, or staff record by itself.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock, or
//     the network, and never mutates an input. Dates compare as
//     YYYY-MM-DD strings, so no Date object is ever used.
//   - A note with no id, no customer, no channel, no strict
//     date, or no positive amount attempted is refused outright.
//     Unknown fields are dropped, so a note can never grow a
//     bill, payment, settlement, or customer-status field.
//   - A duplicate id is never rewritten: a re-save with
//     different figures also leaves the list unchanged. There is
//     no edit function; only recording a failure and removal.
//   - The reason is stored exactly as reported, in plain words;
//     the module verifies format only, never the truth of it.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

// Urdu (۰-۹), Arabic-Indic (٠-٩) and fullwidth (０-９) digits read as
// the same date/amount the collector typed on an Urdu keyboard.
const DIGIT_BASES = [0x06f0, 0x0660, 0xff10, 0x0966, 0x09e6, 0x0a66, 0x0ae6];

function canonicalDigits(value) {
  return String(value).replace(/[۰-۹٠-٩０-９०-९০-৯੦-੯૦-૯]/g, (ch) => {
    const code = ch.codePointAt(0);
    for (const base of DIGIT_BASES) {
      if (code >= base && code <= base + 9) return String(code - base);
    }
    return ch;
  });
}

function parseFailureDate(value) {
  if (typeof value !== 'string') return null;
  const text = canonicalDigits(cleanText(value));
  const match = /^(\d{4})([-/.])(\d{2})\2(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[3]);
  const day = Number(match[4]);
  if (year < 1970 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  if (day < 1 || day > limit) return null;
  if (match[5] !== undefined) {
    const hour = Number(match[5]);
    const minute = Number(match[6]);
    const second = match[7] === undefined ? 0 : Number(match[7]);
    if (hour > 23 || minute > 59 || second > 59) return null;
  }
  return `${match[1]}-${match[3]}-${match[4]}`;
}

function isStrictDate(value) {
  return parseFailureDate(value) !== null;
}

function stripLoneSurrogates(text) {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) { out += text[i] + text[i + 1]; i += 1; }
    } else if (code < 0xdc00 || code > 0xdfff) {
      out += text[i];
    }
  }
  return out;
}

function cleanText(value) {
  // Only real strings are text: an object or array field is damaged
  // data, never "[object Object]" on a customer-facing note. Line
  // breaks and bidi marks collapse so a field cannot forge lines.
  // Control marks, variation selectors, word joiners, soft hyphens,
  // tatweel and lone surrogates are damage, not spelling; fullwidth
  // text canonicalises so the same words read the same everywhere.
  if (typeof value !== 'string') return '';
  return stripLoneSurrogates(value.normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u0640\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufe00-\ufe0f\ufeff]/g, ''))
    .replace(/\s+/g, ' ').trim();
}

function capText(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  return (last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut).trim();
}

const PLACEHOLDER_TOKENS = new Set([
  'n', 'a', 'na', 'null', 'nil', 'none', 'unknown', 'not', 'recorded',
  'given', 'no', 'reference', 'reason', 'tbd', 'missing', 'blank',
]);

function isPlaceholderText(text) {
  // Placeholder words are ASCII spellings only: Urdu-script text is
  // always real text, never a placeholder.
  if (!text) return true;
  if (/^[-–—_.\s]+$/.test(text)) return true;
  const tokens = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((token) => PLACEHOLDER_TOKENS.has(token));
}

function foldKey(value) {
  return cleanText(value).normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function cleanKey(value) {
  return foldKey(value).replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function idKey(value) {
  return foldKey(value).replace(/[^\p{L}\p{N}]+/gu, '');
}

const CHANNEL_ALIASES = { 'ایزیپیسہ': 'easypaisa', 'جازکیش': 'jazzcash' };

function channelKey(value) {
  const key = idKey(value);
  return CHANNEL_ALIASES[key] || key;
}

function safeField(record, key) {
  try { return record[key]; } catch { return undefined; }
}

function cleanIdField(value) {
  if (typeof value === 'number' || typeof value === 'bigint') {
    const num = Number(value);
    return Number.isSafeInteger(num) && num >= 0 ? String(num) : '';
  }
  return capText(cleanText(value), 64);
}

function cleanReferenceField(value) {
  const text = cleanIdField(value);
  return isPlaceholderText(text) ? '' : text;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  let text = String(value ?? '');
  // A leading = + - @ would run as a spreadsheet formula; quote it
  // off, including the fullwidth spelling a spreadsheet folds back.
  if (/^[=+\-@]/.test(text.normalize('NFKC').trimStart())) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function groupingIsSound(integerPart) {
  if (!integerPart.includes(',')) return true;
  const groups = integerPart.split(',');
  if (groups.some((group) => !/^\d+$/.test(group))) return false;
  const western = groups[0].length <= 3
    && groups.slice(1).every((group) => group.length === 3);
  const lakh = groups[groups.length - 1].length === 3
    && groups[0].length <= 2
    && groups.slice(1, -1).every((group) => group.length === 2);
  return western || lakh;
}

function cleanPositiveAmount(value) {
  // Strict rupees: a real number, or a digit string (Urdu and Indic
  // digits, sound grouping commas and the usual Rs/PKR spellings
  // included). Hex, exponent, boolean, array and valueOf tricks are
  // damaged data, not an amount attempted. The stored figure is
  // exact to the paisa.
  let amount = null;
  if (typeof value === 'number') {
    amount = value;
  } else if (typeof value === 'bigint') {
    if (value <= 0n || value > 90071992547409n) return null;
    amount = Number(value);
  } else if (typeof value === 'string') {
    let text = canonicalDigits(cleanText(value)).replace(/٬/g, ',');
    text = text.replace(/^(?:rs\.?|pkr)\s*/i, '')
      .replace(/\s*(?:rs\.?|pkr|\/-)$/i, '')
      .replace(/^\+/, '').replace(/\s+/g, '');
    if (!/^(\d[\d,]*(\.\d*)?|\.\d+)$/.test(text)) return null;
    if (!groupingIsSound(text.split('.')[0])) return null;
    amount = Number(text.replace(/,/g, ''));
  } else {
    return null;
  }
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents / 100;
}

export function normalizePaymentFailure(record) {
  try {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const id = cleanIdField(safeField(record, 'id'));
  const customer = capText(cleanText(safeField(record, 'customer')), 100);
  const channel = capText(cleanText(safeField(record, 'channel')), 64);
  const date = parseFailureDate(safeField(record, 'date'));
  if (isPlaceholderText(id) || isPlaceholderText(customer)
    || isPlaceholderText(channel) || !date) return null;
  const amountAttempted = cleanPositiveAmount(safeField(record, 'amountAttempted'));
  if (amountAttempted === null) return null;
  const reason = capText(cleanText(safeField(record, 'reason')), 500);
  return {
    id,
    customer,
    channel,
    date,
    amountAttempted,
    reason: isPlaceholderText(reason) ? '' : reason,
    reference: cleanReferenceField(safeField(record, 'reference')),
  };
  } catch {
    return null;
  }
}

export function normalizePaymentFailureList(list) {
  let isList = false;
  try { isList = Array.isArray(list); } catch { return []; }
  if (!isList) return [];
  const seen = new Set();
  const out = [];
  let length = 0;
  try { length = list.length; } catch { return []; }
  for (let i = 0; i < length; i += 1) {
    let item;
    try { item = list[i]; } catch { continue; }
    const record = normalizePaymentFailure(item);
    if (!record || seen.has(idKey(record.id))) continue;
    seen.add(idKey(record.id));
    out.push(record);
  }
  return out;
}

export function findPaymentFailure(list, id) {
  const wanted = idKey(cleanIdField(id));
  if (!wanted || isPlaceholderText(cleanIdField(id))) return null;
  return normalizePaymentFailureList(list)
    .find((record) => idKey(record.id) === wanted) || null;
}

export function recordPaymentFailure(list, record) {
  const base = normalizePaymentFailureList(list);
  const next = normalizePaymentFailure(record);
  if (!next) return base;
  if (base.some((record) => idKey(record.id) === idKey(next.id))) return base;
  return [...base, next];
}

export function removePaymentFailure(list, id) {
  const wanted = idKey(cleanIdField(id));
  if (!wanted || isPlaceholderText(cleanIdField(id))) {
    return normalizePaymentFailureList(list);
  }
  return normalizePaymentFailureList(list)
    .filter((record) => idKey(record.id) !== wanted);
}

function naturalIdCompare(a, b) {
  const chunksA = String(a).split(/(\d+)/);
  const chunksB = String(b).split(/(\d+)/);
  for (let i = 0; i < Math.max(chunksA.length, chunksB.length); i += 1) {
    const chunkA = chunksA[i] ?? '';
    const chunkB = chunksB[i] ?? '';
    if (chunkA === chunkB) continue;
    if (/^\d+$/.test(chunkA) && /^\d+$/.test(chunkB)) {
      return Number(chunkA) < Number(chunkB) ? -1 : 1;
    }
    return chunkA < chunkB ? -1 : 1;
  }
  return 0;
}

function byDateThenCustomer(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const customerA = cleanKey(a.customer);
  const customerB = cleanKey(b.customer);
  if (customerA !== customerB) return customerA < customerB ? -1 : 1;
  const natural = naturalIdCompare(a.id, b.id);
  if (natural !== 0) return natural;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function paymentFailuresSorted(list) {
  return normalizePaymentFailureList(list).sort(byDateThenCustomer);
}

export function paymentFailuresForCustomer(list, customerQuery) {
  const wanted = cleanKey(customerQuery);
  if (!wanted || isPlaceholderText(cleanText(customerQuery))) return [];
  return paymentFailuresSorted(list).filter((record) => cleanKey(record.customer).includes(wanted));
}

export function paymentFailuresForChannel(list, channel) {
  const wanted = channelKey(channel);
  if (!wanted || isPlaceholderText(cleanText(channel))) return [];
  return paymentFailuresSorted(list).filter((record) => channelKey(record.channel) === wanted);
}

export function paymentFailureCountsForCustomer(list, customerQuery) {
  const failures = paymentFailuresForCustomer(list, customerQuery);
  const counts = new Map();
  const casing = new Map();
  for (const failure of failures) {
    const key = channelKey(failure.channel);
    if (!casing.has(key)) casing.set(key, failure.channel);
    const label = casing.get(key);
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return { total: failures.length, byChannel: Object.fromEntries(counts) };
}

function formatAttempted(amount) {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

function reasonSentence(reason) {
  const trimmed = reason.replace(/[\s.]+$/, '');
  if (!trimmed) return 'No reason noted.';
  return /[!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

export function paymentFailureText(record) {
  const normalized = normalizePaymentFailure(record);
  if (!normalized) return '';
  const reference = normalized.reference ? ` Reference: ${normalized.reference}.` : ' No reference given.';
  return `${normalized.customer}: Rs ${formatAttempted(normalized.amountAttempted)} attempted via ${normalized.channel} on ${normalized.date} — failed. ${reasonSentence(normalized.reason)}${reference}`;
}

export function paymentFailureSummaryText(list) {
  const failures = normalizePaymentFailureList(list);
  if (!failures.length) return 'No failed payment attempts recorded.';
  return failures.length === 1
    ? '1 failed payment attempt recorded.'
    : `${failures.length} failed payment attempts recorded.`;
}

export function paymentFailureHtml(record) {
  const normalized = normalizePaymentFailure(record);
  if (!normalized) return '';
  const reference = normalized.reference ? ` Reference: ${escapeHtml(normalized.reference)}.` : ' No reference given.';
  return `<p><strong>${escapeHtml(normalized.customer)}</strong>: Rs ${formatAttempted(normalized.amountAttempted)} attempted via ${escapeHtml(normalized.channel)} on ${escapeHtml(normalized.date)} — failed. ${escapeHtml(reasonSentence(normalized.reason))}${reference}</p>`;
}

export function paymentFailureAllHtml(list) {
  return paymentFailuresSorted(list).map(paymentFailureHtml).join('');
}

export function paymentFailureCsv(list) {
  const rows = paymentFailuresSorted(list).map((record) => [
    record.id,
    record.customer,
    record.channel,
    record.date,
    record.amountAttempted,
    record.reason,
    record.reference,
  ].map(csvCell).join(','));
  return ['id,customer,channel,date,amount_attempted,reason,reference', ...rows].join('\n');
}

export function paymentFailureFilename() {
  return 'payment-failures.csv';
}
