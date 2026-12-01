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
  parseEasypaisaAmount,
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
  rawText: rawText || ''
});

/**
 * Finds a date anywhere in free text (not anchored): DD-MMM-YYYY,
 * YYYY-MM-DD or DD-MM-YYYY, each with an optional HH:mm[:ss] tail.
 * Returns the parsePakistanDateTime result or empty fields.
 */
export function findDateInText(text) {
  if (!text || typeof text !== 'string') return { date: '', time: '', datetimeIso: '' };
  const patterns = [
    /\d{1,2}[-/ ][A-Za-z]{3,9}[-/ ]\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/,
    /\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/,
    /\d{1,2}[-/]\d{1,2}[-/]\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const parsed = parsePakistanDateTime(match[0]);
      if (parsed.date) return parsed;
    }
  }
  return { date: '', time: '', datetimeIso: '' };
}

const TID_PATTERN = /(?:trx\s*id|transaction\s*id|txn\s*id|tid)\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9\-]{5,31})/i;
const PHONE_PATTERN = /(?:\+?92|0)?3\d{9}/;
const AMOUNT_PATTERN = /(?:rs\.?|pkr)\s*([\d,]+(?:\.\d{1,2})?)/i;

function cleanName(value) {
  return String(value ?? '')
    .replace(/[0-9]/g, '')
    .replace(/[.,;:()\[\]{}'"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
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
    const hasTid = /(?:transaction\s*id|trx\s*id|txn\s*id|tid)\s*[:#]?\s*#?\s*[A-Za-z0-9][A-Za-z0-9\-]{5,31}/i.test(text);
    return hasSection && hasTid && lower.includes('jazzcash');
  },
  extract(rawText, options = {}) {
    const sections = splitReceiptSections(rawText);
    const tidMatch = rawText.match(/(?:transaction\s*id|trx\s*id|txn\s*id|tid)\s*[:#]?\s*#?\s*([A-Za-z0-9][A-Za-z0-9\-]{5,31})/i);
    const txnId = tidMatch ? normalizeReceiptTid(tidMatch[1]) : '';
    if (!txnId) return null;

    const amount = sectionAmount(sections.charges, 'amount')
      ?? sectionAmount(rawText, 'total amount')
      ?? sectionAmount(rawText, 'amount');
    if (amount === null || !Number.isFinite(amount)) return null;
    const fee = sectionAmount(sections.charges, 'fee') ?? 0;
    let total = sectionAmount(sections.charges, 'total amount')
      ?? sectionAmount(rawText, 'total amount');
    if (total === null) total = amount + fee;
    const totalMismatch = Math.abs(total - (amount + fee)) > 0.01;

    const parsedDt = findReceiptDate(rawText);
    let senderName = sectionName(sections.sent);
    let senderNumber = sectionPhone(sections.sent);
    let receiverName = sectionName(sections.received);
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
        if (!senderName && !looksLikePhone(fromValue)) senderName = cleanReceiptName(fromValue);
      }
    }
    if (!receiverNumber || !receiverName) {
      const toValue = fromToValue('to');
      if (toValue) {
        if (!receiverNumber) receiverNumber = normalizeReceiptPhone(toValue);
        if (!receiverName && !looksLikePhone(toValue)) receiverName = cleanReceiptName(toValue);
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
        if (val) kv[normalizedKey] = val;
      }
    }

    const txnId = normalizeReceiptTid(kv['transactionid'] || kv['trxid'] || kv['txnid'] || kv['tid'] || '');
    if (!txnId) return null;
    const amount = parseEasypaisaAmount(kv['transferamount'] || kv['amount']);
    if (amount === null) return null;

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
    const parsedDt = parsePakistanDateTime(kv['datetime'] || kv['dateandtime'] || kv['date'] || kv['time'] || '');
    const fee = parseEasypaisaAmount(kv['fee'] || kv['charges']) ?? 0;
    let total = parseEasypaisaAmount(kv['total'] || kv['totalamount']);
    if (total === null) total = amount + fee;

    return {
      status: 'Parsed',
      parsed: true,
      reason: '',
      type: kv['transactiontype'] || kv['type'] || 'Money Transfer',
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
    const txnId = tidMatch ? tidMatch[1] : '';
    if (!txnId) return null;
    const amountMatch = rawText.match(AMOUNT_PATTERN);
    const amount = amountMatch ? parseEasypaisaAmount(amountMatch[1]) : null;
    if (amount === null) return null;

    const phones = [...rawText.matchAll(/(\+?92|0)?3\d{9}/g)].map(m => normalizeEasypaisaPhone(m[0]));
    // "received from <phone>" puts the sender first; "sent to <phone>"
    // puts the receiver first. The other number, when present, is the
    // opposite side.
    const isReceived = /received\s+from/i.test(rawText);
    const senderNumber = isReceived ? (phones[0] || '') : '';
    const receiverNumber = isReceived ? (phones[1] || '') : (phones[0] || '');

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
  for (const template of TEMPLATES) {
    if (template.matches(rawText)) {
      try {
        const result = template.extract(rawText, options);
        if (result && result.txnId && result.amount !== null) return result;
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
  if (Array.isArray(input)) return input.map(item => parseJazzCashText(item, options));
  if (typeof input === 'string') {
    const chunks = input.split(/(?=JazzCash:)/i).map(c => c.trim()).filter(Boolean);
    if (chunks.length > 1) return chunks.map(chunk => parseJazzCashText(chunk, options));
    return [parseJazzCashText(input, options)];
  }
  return [];
}
