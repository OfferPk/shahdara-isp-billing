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
  parsePakistanDateTime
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
      if (line.includes('\t')) {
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

    const txnId = kv['transactionid'] || kv['trxid'] || kv['txnid'] || kv['tid'] || '';
    if (!txnId) return null;
    const amount = parseEasypaisaAmount(kv['transferamount'] || kv['amount']);
    if (amount === null) return null;

    const senderNumber = normalizeEasypaisaPhone(
      kv['sendernumber'] || kv['sendermobile'] || kv['from'] || kv['senderaccount'] || '');
    const receiverNumber = normalizeEasypaisaPhone(
      kv['receivernumber'] || kv['recipientnumber'] || kv['to'] || kv['receiveraccount'] || '');
    const senderName = cleanName(kv['sendername'] || kv['sender'] || '');
    const receiverName = cleanName(kv['receivername'] || kv['recipientname'] || kv['receiver'] || '');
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

const TEMPLATES = [KeyValueTemplate, SmsTemplate];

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
