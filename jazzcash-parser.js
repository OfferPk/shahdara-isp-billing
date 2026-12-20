/**
 * jazzcash-parser.js - JazzCash SMS / app-receipt text parser.
 *
 * Mirrors easypaisa-parser.js (same result shape, same "Needs review"
 * fallback instead of throwing) so a JazzCash receipt photo that the
 * Photo se Hisaab scanner reads can flow through the exact same
 * record path as an Easypaisa one (matchCustomerByPhone ->
 * findCandidateBillMonth -> recordInboxPayment).
 *
 * JazzCash formats handled (all from the operator's own receipts):
 *  - Key-value app/email receipt: labelled lines (Trx ID, Amount, From,
 *    To, Date & Time) separated by colons, tabs or newlines.
 *  - SMS one-liner: "JazzCash: Rs 3,000 received from 03011234567.
 *    Trx ID: 987654321. ..."
 *
 * Pure JS, no DOM, no storage. Fake data only in tests — never a real
 * customer name, phone, amount or TID from a user screenshot.
 */

import {
  normalizeEasypaisaPhone,
  parsePakistanDateTime,
  splitLabelValueLine,
  splitReceiptSections,
  cleanReceiptName,
  sectionName,
  sectionPhone,
  sectionAmount,
  normalizeReceiptPhone,
  normalizeReceiptTid,
  looksLikePhone,
  findReceiptDate
} from './easypaisa-parser.js';

const NEEDS_REVIEW = (rawText, reason) => ({
  status: 'Needs review',
  parsed: false,
  reason,
  type: 'Unknown',
  txnId: '',
  datetime: '',
  datetimeIso: '',
  date: '',
  senderName: '',
  senderNumber: '',
  receiverName: '',
  receiverNumber: '',
  amount: null,
  fee: 0,
  total: null,
  direction: 'Unknown',
  rawText: typeof rawText === 'string' ? rawText : ''
});

// Urdu (\u06F0-\u06F9) and Arabic-Indic (\u0660-\u0669) digits fold to
// ASCII for parsing, with the Urdu thousands/decimal separators, so a
// receipt read in Urdu digits parses like the same receipt in English
// digits. The caller's rawText is kept untouched on the result.
function foldReceiptDigits(text) {
  return String(text)
    .replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/[\u0640\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\u066C/g, ',')
    .replace(/\u066B/g, '.');
}

const MAX_RECEIPT_AMOUNT = 100000000;
const PLACEHOLDER_NAMES = new Set(['unknown', 'na', 'null', 'none', 'نامعلوم', 'معلومنہیں']);
function placeholderName(value) {
  const name = String(value ?? '').trim();
  const key = name.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '');
  return PLACEHOLDER_NAMES.has(key) ? '' : name;
}

// A receipt amount is a plain figure: western (1,000,000) or lakh
// (10,00,000) grouping, at most two decimals, nothing trailing.
// Malformed grouping (3,,000), sub-cent figures (3,000.999), hex and
// trailing junk (3000abc) are not amounts and read as null.
function parseStrictReceiptAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) && Math.abs(value) <= MAX_RECEIPT_AMOUNT ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = foldReceiptDigits(value).trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/\/-$/, '')
    .trim();
  const match = /^(\d[\d,]*)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const groups = match[1].split(',');
  if (groups.length > 1) {
    const western = groups[0].length <= 3 && groups.slice(1).every(g => g.length === 3);
    const lakh = groups[0].length <= 2 && groups[groups.length - 1].length === 3
      && groups.slice(1, -1).every(g => g.length === 2);
    if (!western && !lakh) return null;
  }
  const num = Number(groups.join('') + (match[2] ? `.${match[2]}` : ''));
  return Number.isFinite(num) && num <= MAX_RECEIPT_AMOUNT ? num : null;
}

// A TID longer than any printed one is refused, never truncated into a
// different transaction's id; trailing hyphen punctuation is dropped.
function cleanReceiptTid(value) {
  const tid = normalizeReceiptTid(value).replace(/-+$/, '');
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{5,31}$/.test(tid)) return '';
  return tid;
}

const RECEIPT_MONTHS = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec',
  'january','february','march','april','june','july','august','september','october','november','december'];

// A parsed date must exist on the calendar with a real clock time:
// 31-02-2026, 13-Xyz-2026 and 25:99 are not receipt dates.
function isRealReceiptDateTime(parsed) {
  if (!parsed || !parsed.date) return false;
  const [year, month, day] = parsed.date.split('-').map(Number);
  if (!(year >= 1990 && year <= 2100) || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > limit) return false;
  if (parsed.time) {
    const [hh, mm, ss] = parsed.time.split(':').map(Number);
    if (hh > 23 || mm > 59 || (ss || 0) > 59) return false;
  }
  return true;
}

function validReceiptDateTime(parsed) {
  return isRealReceiptDateTime(parsed) ? parsed : { date: '', time: '', datetimeIso: '' };
}

/**
 * Finds a date anywhere in free text (not anchored): DD-MMM-YYYY,
 * YYYY-MM-DD or DD-MM-YYYY, each with an optional HH:mm[:ss] tail.
 * Returns the parsePakistanDateTime result or empty fields.
 */
export function findDateInText(text) {
  if (!text || typeof text !== 'string') return { date: '', time: '', datetimeIso: '' };
  const folded = foldReceiptDigits(text);
  const patterns = [
    /\d{1,2}[-/ ]([A-Za-z]{3,9})[-/ ]\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/g,
    /\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/g,
    /\d{1,2}[-/]\d{1,2}[-/]\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/g
  ];
  for (const pattern of patterns) {
    for (const match of folded.matchAll(pattern)) {
      // A word that is not a month ("43 from 0301" beside a phone) is
      // not a date, and neither is a day that does not exist.
      if (match[1] && !RECEIPT_MONTHS.includes(match[1].toLowerCase())) continue;
      const parsed = parsePakistanDateTime(match[0]);
      if (isRealReceiptDateTime(parsed)) return parsed;
    }
  }
  return { date: '', time: '', datetimeIso: '' };
}

const TID_PATTERN = /(?:trx\s*id|transaction\s*id|txn\s*id|tid)\s*[:#]?\s*#?\s*([A-Za-z0-9][A-Za-z0-9\-]{5,63})/i;
const AMOUNT_PATTERN = /(?:rs\.?|pkr)\s*(-?[\d,]+(?:\.\d+)?)/gi;

function cleanName(value) {
  return placeholderName(String(value ?? '')
    .replace(/[0-9]/g, '')
    .replace(/[.,;:()\[\]{}'"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100));
}

function resolveDirection(senderNum, receiverNum, rawText, ownerNumber) {
  const normOwner = normalizeEasypaisaPhone(ownerNumber);
  const normSender = normalizeEasypaisaPhone(senderNum);
  const normReceiver = normalizeEasypaisaPhone(receiverNum);
  if (normOwner) {
    if (normSender && normSender === normOwner) return 'Sent';
    if (normReceiver && normReceiver === normOwner) return 'Received';
  }
  if (/received\s+from|money\s+received|amount\s+received/i.test(rawText)) return 'Received';
  if (/sent\s+to|paid\s+to|transfer\s+to|money\s+sent/i.test(rawText)) return 'Sent';
  return 'Unknown';
}

/**
 * App-receipt template (Photo se Hisaab advanced, 2026-12-01) —
 * mirrors the Easypaisa one: section split first ("Received by" /
 * "Sent by" / "Charges"), then free-text reads per section. JazzCash
 * app receipts also print single "From" / "To" lines, which the
 * section reads fall back to when no Sent/Received section exists.
 * Gated on the section headers, which SMS text does not have.
 */
const AppReceiptTemplate = {
  name: 'jazzcash_app_receipt',
  matches(text) {
    if (!text || typeof text !== 'string') return false;
    const lower = text.toLowerCase();
    const hasSection = lower.includes('received by') || lower.includes('sent by');
    const hasTid = /(?:transaction\s*id|trx\s*id|txn\s*id|tid)\s*[:#]?\s*#?\s*[A-Za-z0-9][A-Za-z0-9\-]{5,63}/i.test(text);
    return hasSection && hasTid && lower.includes('jazzcash');
  },
  extract(rawText, options = {}) {
    const sections = splitReceiptSections(rawText);
    const tidMatch = rawText.match(TID_PATTERN);
    const txnId = tidMatch ? cleanReceiptTid(tidMatch[1]) : '';
    if (!txnId) return null;

    const amount = sectionAmount(sections.charges, 'amount')
      ?? sectionAmount(rawText, 'total amount')
      ?? sectionAmount(rawText, 'amount');
    if (amount === null || !Number.isFinite(amount) || amount <= 0 || amount > MAX_RECEIPT_AMOUNT) return null;
    const fee = sectionAmount(sections.charges, 'fee') ?? 0;
    if (!Number.isFinite(fee) || fee < 0 || fee > MAX_RECEIPT_AMOUNT) return null;
    let total = sectionAmount(sections.charges, 'total amount')
      ?? sectionAmount(rawText, 'total amount');
    if (total !== null && (!Number.isFinite(total) || total < 0 || total > MAX_RECEIPT_AMOUNT + MAX_RECEIPT_AMOUNT)) return null;
    if (total === null) total = amount + fee;
    const totalMismatch = Math.abs(total - (amount + fee)) > 0.01;

    const parsedDt = validReceiptDateTime(findReceiptDate(rawText));
    let senderName = placeholderName(sectionName(sections.sent));
    let senderNumber = sectionPhone(sections.sent);
    let receiverName = placeholderName(sectionName(sections.received));
    let receiverNumber = sectionPhone(sections.received);
    // From/To single-line fallback: "From: 03012345678" / "To: Name".
    // A phone-shaped value is a number; anything else is a name.
    const fromToValue = (key) => {
      for (const line of rawText.split(/\r?\n/)) {
        const split = splitLabelValueLine(line);
        if (split && split.key === key && split.value) return split.value;
      }
      return '';
    };
    if (!senderNumber || !senderName) {
      const fromValue = fromToValue('from');
      if (fromValue) {
        if (!senderNumber) senderNumber = normalizeReceiptPhone(fromValue);
        if (!senderName && !looksLikePhone(fromValue)) senderName = placeholderName(cleanReceiptName(fromValue));
      }
    }
    if (!receiverNumber || !receiverName) {
      const toValue = fromToValue('to');
      if (toValue) {
        if (!receiverNumber) receiverNumber = normalizeReceiptPhone(toValue);
        if (!receiverName && !looksLikePhone(toValue)) receiverName = placeholderName(cleanReceiptName(toValue));
      }
    }
    const senderAccountMasked = /\*/.test(sections.sent);

    const defaultDir = /you have received money|money\s+received/i.test(rawText) ? 'Received' : 'Unknown';
    const ownerDirection = resolveDirection(senderNumber, receiverNumber, rawText, options.ownerNumber);
    const direction = ownerDirection !== 'Unknown' ? ownerDirection : defaultDir;

    return {
      status: 'Parsed',
      parsed: true,
      reason: '',
      type: 'Money Transfer',
      txnId,
      datetime: parsedDt.datetimeIso || '',
      datetimeIso: parsedDt.datetimeIso || '',
      date: parsedDt.date || '',
      senderName,
      senderNumber,
      receiverName,
      receiverNumber,
      amount,
      fee,
      total,
      totalMismatch,
      senderAccountMasked,
      direction,
      rawText
    };
  }
};

/**
 * Key-value receipt template: labelled lines (Trx ID / Amount / From /
 * To / Date) separated by colons, tabs, multiple spaces or newlines.
 */
const KeyValueTemplate = {
  name: 'jazzcash_key_value_receipt',
  matches(text) {
    if (!text || typeof text !== 'string') return false;
    const lower = text.toLowerCase();
    return lower.includes('jazzcash')
      && (lower.includes('trx id') || lower.includes('transaction id') || lower.includes('txn id'));
  },
  extract(rawText, options = {}) {
    const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const kv = {};
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let key = '';
      let val = '';
      // Label-anchored split FIRST (Photo se Hisaab advanced): app
      // receipts print label + value on one line with a single space.
      const anchored = splitLabelValueLine(line);
      if (anchored) {
        key = anchored.key;
        val = anchored.value;
      } else if (line.includes('\t')) {
        const parts = line.split('\t');
        key = parts[0].trim();
        val = parts.slice(1).join('\t').trim();
      } else if (line.includes(':')) {
        const colonIdx = line.indexOf(':');
        key = line.slice(0, colonIdx).trim();
        val = line.slice(colonIdx + 1).trim();
      } else if (/\s{2,}/.test(line)) {
        const parts = line.split(/\s{2,}/);
        key = parts[0].trim();
        val = parts.slice(1).join(' ').trim();
      } else if (i + 1 < lines.length) {
        const testKey = line.toLowerCase().replace(/[^a-z0-9]/g, '');
        const recognizedKeys = [
          'transactiontype', 'type', 'transactionid', 'trxid', 'txnid', 'tid',
          'datetime', 'dateandtime', 'date', 'time',
          'sendername', 'sender', 'from', 'sendernumber', 'sendermobile',
          'receivername', 'receiver', 'to', 'recipientname', 'receivernumber',
          'transferamount', 'amount', 'fee', 'total'
        ];
        if (recognizedKeys.includes(testKey)) {
          key = line;
          val = lines[i + 1].trim();
          i++;
        }
      }
      if (key) {
        const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
        // First printed value wins: a later repeated label never
        // overwrites the amount or TID already read.
        if (val && !(normalizedKey in kv)) kv[normalizedKey] = val;
      }
    }

    const txnId = cleanReceiptTid(kv['transactionid'] || kv['trxid'] || kv['txnid'] || kv['tid'] || '');
    if (!txnId) return null;
    const amount = parseStrictReceiptAmount(kv['transferamount'] || kv['amount']);
    if (amount === null || amount <= 0) return null;

    // 'From' / 'To' carry a phone OR a name — route by shape, so a
    // name-valued line ("To: Test Receiver") is kept as the name
    // instead of vanishing into the number normaliser.
    const fromValue = kv['from'] || '';
    const toValue = kv['to'] || '';
    const senderNumber = normalizeEasypaisaPhone(
      kv['sendernumber'] || kv['sendermobile'] || kv['senderaccount'] || (looksLikePhone(fromValue) ? fromValue : ''));
    const receiverNumber = normalizeEasypaisaPhone(
      kv['receivernumber'] || kv['recipientnumber'] || kv['receiveraccount'] || (looksLikePhone(toValue) ? toValue : ''));
    const senderName = cleanName(kv['sendername'] || kv['sender'] || (!looksLikePhone(fromValue) ? fromValue : ''));
    const receiverName = cleanName(kv['receivername'] || kv['recipientname'] || kv['receiver'] || (!looksLikePhone(toValue) ? toValue : ''));
    const parsedDt = validReceiptDateTime(parsePakistanDateTime(kv['datetime'] || kv['dateandtime'] || kv['date'] || kv['time'] || ''));
    const feeRaw = kv['fee'] || kv['charges'];
    const fee = feeRaw ? parseStrictReceiptAmount(feeRaw) : 0;
    if (fee === null || fee < 0) return null;
    const totalRaw = kv['total'] || kv['totalamount'];
    let total = totalRaw ? parseStrictReceiptAmount(totalRaw) : null;
    if (totalRaw && (total === null || total < 0)) return null;
    if (total === null) total = amount + fee;
    const totalMismatch = Math.abs(total - (amount + fee)) > 0.01;

    return {
      status: 'Parsed',
      parsed: true,
      reason: '',
      type: placeholderName(String(kv['transactiontype'] || kv['type'] || '').replace(/<[^>]*>/g, ' ').replace(/[<>{}]/g, ' ').replace(/\s+/g, ' ').trim()) || 'Money Transfer',
      txnId,
      datetime: parsedDt.datetimeIso || '',
      datetimeIso: parsedDt.datetimeIso || '',
      date: parsedDt.date || '',
      senderName,
      senderNumber,
      receiverName,
      receiverNumber,
      amount,
      fee,
      total,
      totalMismatch,
      direction: resolveDirection(senderNumber, receiverNumber, rawText, options.ownerNumber),
      rawText
    };
  }
};

/**
 * SMS one-liner template: "JazzCash: Rs 3,000 received from
 * 03011234567. Trx ID: 987654321. ..." — everything is pulled out of
 * the single running text with small anchored patterns.
 */
const SmsTemplate = {
  name: 'jazzcash_sms',
  matches(text) {
    if (!text || typeof text !== 'string') return false;
    const lower = text.toLowerCase();
    return lower.includes('jazzcash')
      && (lower.includes('trx id') || lower.includes('transaction id') || lower.includes('tid'))
      && /(?:rs\.?|pkr)\s*[\d,]+/i.test(text);
  },
  extract(rawText, options = {}) {
    const tidMatch = rawText.match(TID_PATTERN);
    const txnId = tidMatch ? cleanReceiptTid(tidMatch[1]) : '';
    if (!txnId) return null;
    // The first Rs figure that is not a balance line is the transfer
    // amount; a malformed or non-positive figure refuses the receipt
    // instead of silently reading a different number.
    let amount = null;
    for (const amountMatch of rawText.matchAll(AMOUNT_PATTERN)) {
      const before = rawText.slice(Math.max(0, amountMatch.index - 32), amountMatch.index);
      if (/balance/i.test(before.split(/[.\n]/).pop())) continue;
      amount = parseStrictReceiptAmount(amountMatch[1]);
      break;
    }
    if (amount === null || amount <= 0) return null;

    // Whole phone numbers only: a 12-digit run is not truncated into
    // a phone, and digits inside the TID never pose as the other side.
    const tidStart = tidMatch.index;
    const tidEnd = tidStart + tidMatch[0].length;
    const phoneAt = (pattern) => {
      const m = rawText.match(pattern);
      return m ? normalizeEasypaisaPhone(m[1]) : '';
    };
    const PHONE = '((?:\\+92|92|0)?3\\d{9})(?![0-9])';
    const phones = [...rawText.matchAll(new RegExp(`(?<![0-9A-Za-z])${PHONE}`, 'g'))]
      .filter(m => m.index + m[0].length <= tidStart || m.index >= tidEnd)
      .map(m => normalizeEasypaisaPhone(m[1]))
      .filter((phone, index, all) => phone && all.indexOf(phone) === index);
    // "received from <phone>" / "sent to <phone>" anchor their side;
    // an explicit "from <phone>" / "to <phone>" anchors the other.
    const isReceived = /received\s+from/i.test(rawText);
    let senderNumber = phoneAt(new RegExp(`received\\s+from\\s+${PHONE}`, 'i'))
      || phoneAt(new RegExp(`\\bfrom\\s+${PHONE}`, 'i'));
    let receiverNumber = phoneAt(new RegExp(`(?:sent|paid|transfer(?:red)?)\\s+to\\s+${PHONE}`, 'i'))
      || phoneAt(new RegExp(`\\bto\\s+${PHONE}`, 'i'));
    if (!senderNumber && isReceived) senderNumber = phones[0] || '';
    if (!receiverNumber && !isReceived) receiverNumber = phones[0] || '';
    if (!receiverNumber) receiverNumber = phones.find(phone => phone !== senderNumber) || '';
    if (!senderNumber && !isReceived) senderNumber = phones.find(phone => phone !== receiverNumber) || '';

    let senderName = '';
    const fromName = rawText.match(/received\s+from\s+([A-Za-z][A-Za-z .'-]{1,60}?)(?:\s*(?:\+?92|0)?3\d{9}|\.|$)/i);
    if (fromName) senderName = cleanName(fromName[1]);
    if (!senderName) {
      const senderLabel = rawText.match(/sender\s*[:\-]\s*([A-Za-z][A-Za-z .'-]{1,60}?)(?:\s*(?:\+?92|0)?3\d{9}|\.|$)/i);
      if (senderLabel) senderName = cleanName(senderLabel[1]);
    }
    let receiverName = '';
    const toName = rawText.match(/sent\s+to\s+([A-Za-z][A-Za-z .'-]{1,60}?)(?:\s*(?:\+?92|0)?3\d{9}|\.|$)/i);
    if (toName) receiverName = cleanName(toName[1]);

    const parsedDt = findDateInText(rawText);
    return {
      status: 'Parsed',
      parsed: true,
      reason: '',
      type: 'Money Transfer',
      txnId,
      datetime: parsedDt.datetimeIso || '',
      datetimeIso: parsedDt.datetimeIso || '',
      date: parsedDt.date || '',
      senderName,
      senderNumber,
      receiverName,
      receiverNumber,
      amount,
      fee: 0,
      total: amount,
      direction: resolveDirection(senderNumber, receiverNumber, rawText, options.ownerNumber),
      rawText
    };
  }
};

const TEMPLATES = [AppReceiptTemplate, KeyValueTemplate, SmsTemplate];

/**
 * Parses one JazzCash SMS / app-receipt text into the same shape
 * parseEasypaisaEmail returns. Unparsed input is flagged
 * 'Needs review' instead of throwing.
 */
export function parseJazzCashText(rawText, options = {}) {
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    return NEEDS_REVIEW(rawText, 'Empty or invalid JazzCash text');
  }
  let ownerNumber = '';
  try { ownerNumber = options && typeof options === 'object' ? options.ownerNumber : ''; } catch { ownerNumber = ''; }
  const safeOptions = { ownerNumber };
  const folded = foldReceiptDigits(rawText);
  for (const template of TEMPLATES) {
    if (template.matches(folded)) {
      try {
        const result = template.extract(folded, safeOptions);
        if (result && result.txnId && result.amount !== null) {
          result.rawText = rawText;
          return result;
        }
      } catch {
        // Continue to the next template if extraction throws.
      }
    }
  }
  return NEEDS_REVIEW(rawText, 'Unrecognized JazzCash format or missing transaction ID/amount');
}

/**
 * Parses several JazzCash texts (array, or one string with several
 * "JazzCash:" records) into an array of parsed transaction objects.
 */
export function parseJazzCashTexts(input, options = {}) {
  if (!input) return [];
  let results;
  if (Array.isArray(input)) {
    results = input.map(item => parseJazzCashText(item, options));
  } else if (typeof input === 'string') {
    const chunks = input.split(/(?=JazzCash:)/i).map(c => c.trim()).filter(Boolean);
    results = chunks.length > 1
      ? chunks.map(chunk => parseJazzCashText(chunk, options))
      : [parseJazzCashText(input, options)];
  } else {
    return [];
  }
  // The same TID twice is one transaction, never two records.
  const seenTids = new Set();
  return results.filter(result => {
    if (!result.parsed || !result.txnId) return true;
    const tidKey = result.txnId.toLowerCase().replace(/-/g, '');
    if (seenTids.has(tidKey)) return false;
    seenTids.add(tidKey);
    return true;
  });
}
