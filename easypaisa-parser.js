/**
 * easypaisa-parser.js - Easypaisa Email, SMS, and Statement Parser (#305).
 *
 * Pure JS parser with table-driven templates for Easypaisa notifications.
 * Extracts fields: type, txnId, datetime, datetimeIso, date, senderName, senderNumber,
 * receiverName, receiverNumber, amount, fee, total, direction ('Sent' | 'Received' | 'Unknown').
 * Unparsed or invalid inputs are flagged as 'Needs review' instead of throwing or dropping.
 *
 * Part of GitHub Issue #305 (OfferPk/shahdara-isp-billing).
 */

const MONTH_NAMES = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12'
};

/**
 * Normalizes Pakistani mobile phone numbers into standard 11-digit local format: 03XXXXXXXXX.
 * Strips formatting, handles +92 / 92 country codes, and Arabic/Urdu numerals.
 */
function foldUrduDigits(str) {
  return String(str).normalize('NFKC').replace(/[٠-٩۰-۹]/g, digit => {
    const code = digit.codePointAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
}

// One canonical fold for every Easypaisa identity field: fullwidth and
// Urdu/Arabic digits read as ASCII, and tatweel / bidi / zero-width
// respellings of a label, name or TID are the same text, never a second
// identity that dodges dedupe or drops the line.
const EP_INVISIBLE_RE = /[\u0640\u200B-\u200F\uFEFF\u00AD\u2060\u202A-\u202E\u2066-\u2069]/g;
function foldEpText(value) {
  return foldUrduDigits(String(value ?? '')).replace(EP_INVISIBLE_RE, '');
}
const EP_PLACEHOLDERS = new Set(['', '-', '—', '–', 'n/a', 'na', 'n.a.', 'null', 'undefined', 'unknown', 'none', 'nil', '.', '..']);
function isEpPlaceholder(value) {
  const key = foldEpText(value).trim().toLowerCase().replace(/\s+/g, ' ');
  if (EP_PLACEHOLDERS.has(key)) return true;
  const compact = key.replace(/[\s-]/g, '');
  return compact.length >= 4 && /^0+$/.test(compact);
}
function cleanEpName(value) {
  const folded = foldEpText(value).trim().replace(/\s+/g, ' ');
  return isEpPlaceholder(folded) ? '' : folded;
}
function safeOwnerNumber(options) {
  try { return options?.ownerNumber || ''; } catch { return ''; }
}
// The CSV guard's plausible-money ceiling, shared by every template: an
// absurd figure is a shifted column, never a transfer.
const EP_MAX_PLAUSIBLE_PKR = 100000000;

export function normalizeEasypaisaPhone(value) {
  if (!value) return '';
  // A masked number is absent, never its surviving digits glued together.
  if (String(value).includes('*')) return '';
  let digits = foldUrduDigits(value).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0092') && digits.length === 14) {
    digits = '0' + digits.slice(4);
  } else if (digits.startsWith('92') && digits.length === 12) {
    digits = '0' + digits.slice(2);
  } else if (digits.length === 10 && digits.startsWith('3')) {
    digits = '0' + digits;
  }
  // Only a real 11-digit 03 mobile is a phone; short/garbled digit
  // strings are absent so they can never match a customer by accident.
  return /^03\d{9}$/.test(digits) ? digits : '';
}

/**
 * Sharafat 58 (D1/D4): one shared content hash for synthetic inbox keys.
 * FNV-1a 32-bit over the text, rendered as 8 lowercase hex chars —
 * deterministic in the browser and in Node, so the same content mints
 * the same key on every import and re-imports dedupe instead of
 * duplicating (the old `Date.now()` keys) or collapsing (the old
 * row-index keys). The merge in payments-inbox.js builds its
 * `INBOX-REVIEW-<hash>` bucket keys from this same function.
 *
 * @param {string} text Content to hash (a CSV line, or a canonical
 *   date|amount|sender|rawText string).
 * @returns {string} 8-char hex hash.
 */
export function inboxContentHash(text) {
  const str = String(text ?? '');
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Parses numeric currency amount from formatted strings (e.g. "Rs. 5000.0", "PKR 12,500.50", "5000").
 * Returns a finite number or null if invalid.
 */
export function parseEasypaisaAmount(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) && val >= 0 && val <= EP_MAX_PLAUSIBLE_PKR ? val : null;
  const cleaned = foldEpText(val)
    .replace(/٬/g, '')
    .replace(/٫/g, '.')
    .replace(/(?:Rs\.?|PKR)\s*/gi, '')
    .replace(/,/g, '')
    .trim()
    .replace(/\/-$/, '')
    .trim();
  // Strict money shape only: parseFloat would happily read "5000abc"
  // and "1.2.3" as money, and a negative transfer amount is a shifted
  // column, not cash received.
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 && num <= EP_MAX_PLAUSIBLE_PKR ? num : null;
}

/**
 * Normalizes dates from Easypaisa notifications (e.g. "13-Oct-2026 14:20:38" or "13-10-2026")
 * into standard PKT representations:
 * - date: 'YYYY-MM-DD'
 * - time: 'HH:mm:ss'
 * - datetimeIso: 'YYYY-MM-DDTHH:mm:ss+05:00'
 */
export function parsePakistanDateTime(rawDateStr) {
  const empty = { date: '', time: '', datetimeIso: '' };
  if (!rawDateStr || typeof rawDateStr !== 'string') return empty;
  const clean = foldEpText(rawDateStr).trim().replace(/\bat\b/gi, ' ').replace(/,/g, ' ').replace(/\s+/g, ' ');
  const build = (year, month, day, hourRaw, minRaw, secRaw, ampm) => {
    const y = Number(year); const mo = Number(month); const d = Number(day);
    let h = hourRaw === undefined ? 0 : Number(hourRaw);
    const mi = minRaw === undefined ? 0 : Number(minRaw);
    const se = secRaw === undefined ? 0 : Number(secRaw);
    if (!(mo >= 1 && mo <= 12)) return empty;
    // A placeholder/absurd year (1970 epoch, 0001, 9999) is not a
    // transfer date; booking it would mint a month that never was.
    if (!(y >= 1990 && y <= 2100)) return empty;
    // Real calendar day only: 31-Feb / 99-Oct must not mint a date.
    const probe = new Date(Date.UTC(y, mo - 1, d));
    if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return empty;
    if (ampm) {
      if (!(h >= 1 && h <= 12)) return empty;
      if (/pm/i.test(ampm) && h !== 12) h += 12;
      if (/am/i.test(ampm) && h === 12) h = 0;
    } else if (!(h >= 0 && h <= 23)) return empty;
    if (!(mi >= 0 && mi <= 59 && se >= 0 && se <= 59)) return empty;
    const pad = (n) => String(n).padStart(2, '0');
    const date = `${y}-${pad(mo)}-${pad(d)}`;
    const time = `${pad(h)}:${pad(mi)}:${pad(se)}`;
    return { date, time, datetimeIso: `${date}T${time}+05:00` };
  };
  const timeTail = '(?:\\s+(\\d{1,2}):(\\d{2})(?::(\\d{2}))?\\s*(AM|PM)?)?';
  let m = clean.match(new RegExp(`^(\\d{1,2})[-/ ]([A-Za-z]{3,9})[-/ ](\\d{4})${timeTail}`, 'i'));
  if (m) {
    const month = MONTH_NAMES[m[2].toLowerCase()];
    // An unknown month word is not January.
    if (!month) return empty;
    return build(m[3], month, m[1], m[4], m[5], m[6], m[7]);
  }
  m = clean.match(new RegExp(`^(\\d{4})[-/](\\d{1,2})[-/](\\d{1,2})${timeTail}`, 'i'));
  if (m) return build(m[1], m[2], m[3], m[4], m[5], m[6], m[7]);
  m = clean.match(new RegExp(`^(\\d{1,2})[-/](\\d{1,2})[-/](\\d{4})${timeTail}`, 'i'));
  if (m) return build(m[3], m[2], m[1], m[4], m[5], m[6], m[7]);
  return empty;
}

/**
 * Helper to determine Sent vs Received direction based on sender/receiver and owner phone number.
 */
function resolveDirection(senderNum, receiverNum, defaultDirection, ownerNumber) {
  const normOwner = normalizeEasypaisaPhone(ownerNumber);
  const normSender = normalizeEasypaisaPhone(senderNum);
  const normReceiver = normalizeEasypaisaPhone(receiverNum);

  if (normOwner) {
    if (normSender && normSender === normOwner) return 'Sent';
    if (normReceiver && normReceiver === normOwner) return 'Received';
  }

  if (defaultDirection === 'Sent' || defaultDirection === 'Received') {
    return defaultDirection;
  }
  return 'Unknown';
}

/**
 * Receipt-label dictionary for the label-anchored split (Photo se
 * Hisaab advanced, 2026-12-01): longest first, so "total amount"
 * wins over "total" and "sender name" over "sender". App receipts
 * print label and value separated by a SINGLE space ("Transaction ID
 * #59444633759", "Amount Rs. 1000.00") — the old tab/colon/2+-space
 * split dropped every such line.
 */
const RECEIPT_LABELS = [
  'transaction id', 'trx id', 'txn id', 'transaction type',
  'date & time', 'date', 'time', 'funding source',
  'sender name', 'sender number', 'sender mobile', 'sender',
  'receiver name', 'receiver number', 'recipient name', 'recipient number', 'receiver',
  'account number', 'name',
  'transfer amount', 'total amount', 'amount', 'fee', 'total',
  'from', 'to', 'charges', 'paid via', 'type'
];

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const LABEL_VALUE_RE = new RegExp(
  // The separator is a colon/dash (with optional spaces) OR plain
  // spaces — never "spaces then colon": a multi-word label followed
  // directly by ':' ("Sender Name: …") must match its own label, not
  // fall through to the shorter prefix ("sender" + value "Name: …").
  `^(${RECEIPT_LABELS.map(escapeRegExp).join('|')})(?:\\s*[:\\-]\\s*|\\s+)(.+)$`, 'i'
);

/**
 * Label-anchored split of one OCR line: "Transaction ID #123" ->
 * { key: 'transaction id', value: '#123' }. Returns null when the
 * line does not start with a known label followed by a value.
 */
export function splitLabelValueLine(line) {
  if (!line || typeof line !== 'string') return null;
  const match = foldEpText(line).trim().match(LABEL_VALUE_RE);
  if (!match) return null;
  return { key: match[1].toLowerCase(), value: match[2].trim() };
}

/** Section headers of an app receipt: "Received by" / "Sent by" / "Charges". */
const SECTION_HEADERS = ['received by', 'sent by', 'charges'];

/**
 * Splits receipt text on line-anchored section headers. Everything
 * before the first header is the head (title, TID, date, funding
 * source); each section's lines belong to that section only — the
 * flat KV map cannot tell the two bare "Name" lines apart.
 */
export function splitReceiptSections(text) {
  const buffers = { head: [], received: [], sent: [], charges: [] };
  if (!text || typeof text !== 'string') return { head: '', received: '', sent: '', charges: '' };
  let current = 'head';
  for (const line of String(text).split(/\r?\n/)) {
    const trimmed = foldEpText(line).trim();
    const norm = trimmed.toLowerCase().replace(/[:\-]\s*$/, '');
    let header = null;
    for (const h of SECTION_HEADERS) {
      if (norm === h || norm.startsWith(h + ' ')) { header = h; break; }
    }
    if (header) {
      current = header === 'received by' ? 'received' : header === 'sent by' ? 'sent' : 'charges';
      const rest = trimmed.slice(header.length).replace(/^[:\-]?\s*/, '');
      if (rest) buffers[current].push(rest);
      continue;
    }
    buffers[current].push(line);
  }
  return {
    head: buffers.head.join('\n').trim(),
    received: buffers.received.join('\n').trim(),
    sent: buffers.sent.join('\n').trim(),
    charges: buffers.charges.join('\n').trim()
  };
}

/** Person names: strip digits + punctuation, collapse spaces, cap length. */
export function cleanReceiptName(value) {
  if (isEpPlaceholder(value)) return '';
  const cleaned = foldEpText(value)
    .replace(/[0-9]/g, '')
    .replace(/[.,;:()\[\]{}'"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  return isEpPlaceholder(cleaned) || /^n a$/i.test(cleaned) ? '' : cleaned;
}

/** The value after a bare "Name" label line inside a section, the bare
 * name line itself (the app receipt prints the name with no label),
 * or ''. Account-shaped tokens (digits, no space — an IBAN/account
 * number) and masked lines are never a name. */
export function sectionName(sectionText) {
  if (!sectionText) return '';
  const lines = String(sectionText).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i++) {
    const split = splitLabelValueLine(lines[i]);
    if (split && split.key === 'name' && split.value) return cleanReceiptName(split.value);
    if (/^name\s*[:\-]?\s*$/i.test(lines[i]) && lines[i + 1]) return cleanReceiptName(lines[i + 1]);
  }
  for (const line of lines) {
    if (looksLikePhone(line)) continue;
    if (/\*/.test(line)) continue;
    if (/\d/.test(line) && !/\s/.test(line)) continue;
    if (/^(easypaisa|jazzcash|account|wallet)$/i.test(line)) continue;
    const cleaned = cleanReceiptName(line);
    if (cleaned.length >= 2) return cleaned;
  }
  return '';
}

/** First 03XXXXXXXXX phone in a section, normalised — '' when none (masked accounts have none). */
export function sectionPhone(sectionText) {
  if (!sectionText) return '';
  // Digit boundaries on both sides: a phone-shaped substring inside a
  // longer account number is not a phone. +92/0092 forms normalise to
  // the printed 03 form (normalizeReceiptPhone itself stays strict).
  const match = foldEpText(sectionText).match(/(?<!\d)(?:\+92|0092|92|0)?3\d{9}(?!\d)/);
  return match ? normalizeEasypaisaPhone(match[0]) : '';
}

/** First Rs figure on the line whose label is `label`, or null. Phone-shaped values are skipped (a shifted column must never land in the ledger as money). */
export function sectionAmount(sectionText, label) {
  if (!sectionText) return null;
  const want = String(label).toLowerCase();
  for (const line of String(sectionText).split(/\r?\n/)) {
    const split = splitLabelValueLine(line);
    if (split && split.key === want) {
      if (looksLikePhone(split.value)) continue;
      const value = parseEasypaisaAmount(split.value);
      if (value !== null) return value;
    }
  }
  return null;
}

/**
 * Phone normalisation for receipt text: a masked value (any '*') is
 * absent, and any value whose digits are not exactly 11 starting 03
 * is absent — the OCR-garbled masked account must never be stored.
 * (Stricter than normalizeEasypaisaPhone on purpose: no 92-prefix
 * conversion — a receipt phone is printed as 03, anything else is
 * not a receipt phone.)
 */
export function normalizeReceiptPhone(value) {
  if (!value || typeof value !== 'string') return '';
  if (foldEpText(value).includes('*')) return '';
  const digits = foldEpText(value).replace(/\D/g, '');
  return /^03\d{9}$/.test(digits) ? digits : '';
}

/** TID normalisation: strip a leading '#' (app receipts print "#59444633759"), keep the printed characters otherwise. */
export function normalizeReceiptTid(value) {
  const folded = foldEpText(value).trim().replace(/^#+/, '').trim();
  // A placeholder TID is absent: stored as-is it would collapse every
  // damaged row onto one dedupe key.
  return isEpPlaceholder(folded) ? '' : folded;
}

/** True when the raw value's digits are an 11-digit 03 mobile number. */
export function looksLikePhone(value) {
  const digits = foldEpText(value).replace(/\D/g, '');
  return /^03\d{9}$/.test(digits);
}

/**
 * Finds a date anywhere in free text (not anchored): DD-MMM-YYYY,
 * YYYY-MM-DD or DD-MM-YYYY, each with an optional HH:mm[:ss] tail
 * (a comma before the time is tolerated — "01-Dec-2026, 6:43 PM"
 * yields the date, the time is dropped). Returns the
 * parsePakistanDateTime result or empty fields.
 */
export function findReceiptDate(text) {
  if (!text || typeof text !== 'string') return { date: '', time: '', datetimeIso: '' };
  text = foldEpText(text);
  const patterns = [
    /\d{1,2}[-/ ][A-Za-z]{3,9}[-/ ]\d{4}(?:,?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)?/i,
    /\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:,?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)?/i,
    /\d{1,2}[-/]\d{1,2}[-/]\d{4}(?:,?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)?/i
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

/**
 * App-receipt template (Photo se Hisaab advanced, 2026-12-01).
 * The Easypaisa app's "Transaction Successful" screenshot is NOT an
 * email: labels and values share one line with a single space, and
 * the fields live under section headers ("Received by" / "Sent by" /
 * "Charges") with bare "Name" / "Account Number" lines. The old
 * KeyValueTemplate dropped every line of it. This template splits
 * the sections first, then reads each section with free-text regexes
 * (JazzCash SmsTemplate style — no line-splitting at all).
 * Gated on the section headers, which emails do not have, so it
 * never fires on email text.
 */
const AppReceiptTemplate = {
  name: 'easypaisa_app_receipt',
  matches(text) {
    if (!text || typeof text !== 'string') return false;
    text = foldEpText(text);
    const lower = text.toLowerCase();
    const hasSection = lower.includes('received by') || lower.includes('sent by');
    const hasTid = /(?:transaction\s*id|trx\s*id|txn\s*id|tid)\s*[:#]?\s*#?\s*[A-Za-z0-9][A-Za-z0-9\-]{5,31}/i.test(text);
    return hasSection && hasTid
      && (lower.includes('easypaisa') || lower.includes('transaction successful'));
  },
  extract(rawText, options = {}) {
    const text = foldEpText(rawText);
    const sections = splitReceiptSections(text);
    const tidMatch = text.match(/(?:transaction\s*id|trx\s*id|txn\s*id|tid)\s*[:#]?\s*#?\s*([A-Za-z0-9][A-Za-z0-9\-]{5,31})/i);
    const txnId = tidMatch ? normalizeReceiptTid(tidMatch[1]) : '';
    if (!txnId) return null;

    // Amounts: the Charges "Amount" line is the money; "Total Amount"
    // is the cross-check. A phone-shaped value is never money.
    const amount = sectionAmount(sections.charges, 'amount')
      ?? sectionAmount(text, 'total amount')
      ?? sectionAmount(text, 'amount');
    if (amount === null || !Number.isFinite(amount) || amount <= 0) return null;
    const fee = sectionAmount(sections.charges, 'fee') ?? 0;
    let total = sectionAmount(sections.charges, 'total amount')
      ?? sectionAmount(text, 'total amount');
    if (total === null) total = amount + fee;
    const totalMismatch = Math.abs(total - (amount + fee)) > 0.01;

    const parsedDt = findReceiptDate(text);
    const senderName = sectionName(sections.sent);
    const senderNumber = sectionPhone(sections.sent);
    const senderAccountMasked = /\*/.test(sections.sent);
    const receiverName = sectionName(sections.received);
    const receiverNumber = sectionPhone(sections.received);

    // The app receipt's "You have received money." line is a Received
    // signal; the owner-number match in resolveDirection decides when
    // the operator's number is on either side.
    const defaultDir = /you have received money/i.test(text) ? 'Received' : 'Unknown';
    const direction = resolveDirection(senderNumber, receiverNumber, defaultDir, safeOwnerNumber(options));

    return {
      status: 'Parsed',
      parsed: true,
      template: this.name,
      type: 'Money Transfer to Easypaisa',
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
 * Standard Key-Value Email Template.
 * Matches official Easypaisa transaction emails formatted as key-value pairs
 * separated by tabs (\t), colons (:), multiple spaces, or newlines.
 */
const KeyValueTemplate = {
  name: 'easypaisa_key_value_email',
  matches(text) {
    if (!text || typeof text !== 'string') return false;
    const lower = foldEpText(text).toLowerCase();
    const hasTxn = lower.includes('transaction id') || lower.includes('trx id') || lower.includes('transaction #');
    const hasEasypaisa = lower.includes('easypaisa') || lower.includes('money transfer') || lower.includes('transaction successful');
    return hasTxn && hasEasypaisa;
  },
  extract(rawText, options = {}) {
    // Strip HTML markup if present
    const cleanText = foldEpText(rawText)
      .replace(/<\/(?:tr|div|p|li)>/gi, '\n')
      .replace(/<(?:br|\/td)\s*\/?>/gi, '\t')
      .replace(/<[^>]+>/g, ' ');

    const lines = cleanText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const kv = {};

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let key = '';
      let val = '';

      // Label-anchored split FIRST (Photo se Hisaab advanced): app
      // receipts print label + value on one line with a single space
      // ("Transaction ID #…", "Amount Rs. 1000.00") — no tab, no
      // colon, no double space. Longest label wins.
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
        // Check if current line is a known label without value on the same line
        const testKey = line.toLowerCase().replace(/[^a-z0-9]/g, '');
        const recognizedKeys = [
          'transactiontype', 'type', 'transactionid', 'trxid', 'datetime', 'dateandtime',
          'sendername', 'sendernumber', 'receivername', 'receivernumber', 'recipientname',
          'recipientnumber', 'transferamount', 'amount', 'fee', 'total'
        ];
        if (recognizedKeys.includes(testKey)) {
          key = line;
          val = lines[i + 1].trim();
          i++; // skip next line since consumed
        }
      }

      if (key) {
        const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (val) kv[normalizedKey] = val;
      }
    }

    // Extract core fields
    const txnId = normalizeReceiptTid(kv['transactionid'] || kv['trxid'] || kv['transactionno'] || kv['txnid'] || '');
    if (!txnId) return null;

    const rawType = kv['transactiontype'] || kv['type'] || 'Money Transfer to Easypaisa';
    const rawDatetime = kv['datetime'] || kv['dateandtime'] || kv['date'] || '';
    const parsedDt = parsePakistanDateTime(rawDatetime);

    const senderName = cleanEpName(kv['sendername'] || kv['sender'] || '');
    const senderNumber = normalizeEasypaisaPhone(kv['sendernumber'] || kv['sendermobile'] || kv['senderaccount'] || '');
    const receiverName = cleanEpName(kv['receivername'] || kv['recipientname'] || kv['receiver'] || '');
    const receiverNumber = normalizeEasypaisaPhone(kv['receivernumber'] || kv['recipientnumber'] || kv['receivermobile'] || kv['receiveraccount'] || '');

    const rawAmount = kv['transferamount'] || kv['amount'];
    let amount = parseEasypaisaAmount(rawAmount);

    const rawFee = kv['fee'] || kv['charges'] || kv['servicefee'];
    const fee = parseEasypaisaAmount(rawFee) ?? 0;

    let total = parseEasypaisaAmount(kv['total'] || kv['totalamount']);
    if (total === null && amount !== null) {
      total = amount + fee;
    }
    if (amount === null && total !== null) {
      amount = total - fee;
    }

    if (amount === null || !Number.isFinite(amount) || amount <= 0) {
      return null;
    }
    const totalMismatch = total !== null && Math.abs(total - (amount + fee)) > 0.01;

    // Default direction inferred from text if ownerNumber not matching
    let defaultDir = 'Unknown';
    if (/transfer to|sent/i.test(rawType) || /transfer.*to easypaisa was successful/i.test(foldEpText(rawText))) {
      defaultDir = 'Sent';
    } else if (/received|transfer from/i.test(rawType) || /received.*from/i.test(foldEpText(rawText))) {
      defaultDir = 'Received';
    }

    const direction = resolveDirection(senderNumber, receiverNumber, defaultDir, safeOwnerNumber(options));

    return {
      status: 'Parsed',
      parsed: true,
      template: this.name,
      type: rawType,
      txnId,
      datetime: rawDatetime,
      datetimeIso: parsedDt.datetimeIso,
      date: parsedDt.date,
      senderName,
      senderNumber,
      receiverName,
      receiverNumber,
      amount,
      fee,
      total,
      totalMismatch,
      direction,
      rawText
    };
  }
};

/**
 * Easypaisa SMS Notification Template.
 * Example: "You have received Rs. 2000.00 from JOHN DOE (03001234567) in your Easypaisa Account. Trx ID: 57255283609 on 13-Oct-2026 15:30:00"
 */
const SmsReceivedTemplate = {
  name: 'easypaisa_sms_received',
  matches(text) {
    if (!text || typeof text !== 'string') return false;
    const lower = foldEpText(text).toLowerCase();
    return (lower.includes('received rs') || lower.includes('received pkr')) &&
      (lower.includes('trx id') || lower.includes('transaction id'));
  },
  extract(rawText, options = {}) {
    const text = foldEpText(rawText);
    const rx = /received\s+(?:rs\.?|pkr)?\s*([\d,.]+)\s+from\s+(.*?)\s*\(((?:\+92|0092|92|0)?3\d{9})\)/i;
    const match = text.match(rx);
    const txnMatch = text.match(/(?:trx\s*id|transaction\s*id|txnid)\s*[:\s]\s*(\w+)/i);

    if (!match && !txnMatch) return null;

    const amount = match ? parseEasypaisaAmount(match[1]) : parseEasypaisaAmount(text.match(/rs\.?\s*([\d,.]+)/i)?.[1]);
    const txnId = txnMatch ? normalizeReceiptTid(txnMatch[1]) : '';
    if (!txnId || amount === null || amount <= 0) return null;

    const senderName = match ? cleanEpName(match[2]) : '';
    const senderNumber = match ? normalizeEasypaisaPhone(match[3]) : '';

    const dtMatch = text.match(/on\s+(\d{1,2}[-/ ][A-Za-z0-9]{3,9}[-/ ]\d{4}(?:\s+(?:at\s+)?\d{1,2}:\d{2}(?::\d{2})?)?)/i);
    const rawDatetime = dtMatch ? dtMatch[1].trim() : '';
    const parsedDt = parsePakistanDateTime(rawDatetime);

    const fee = 0;
    const total = amount;
    const direction = resolveDirection(senderNumber, '', 'Received', safeOwnerNumber(options));

    return {
      status: 'Parsed',
      parsed: true,
      template: this.name,
      type: 'Received Money from Easypaisa',
      txnId,
      datetime: rawDatetime,
      datetimeIso: parsedDt.datetimeIso,
      date: parsedDt.date,
      senderName,
      senderNumber,
      receiverName: '',
      receiverNumber: normalizeEasypaisaPhone(safeOwnerNumber(options)),
      amount,
      fee,
      total,
      direction,
      rawText
    };
  }
};

/**
 * Statement CSV / Tabular Row Template.
 * Example row: "57255283608, 13-Oct-2026 14:20:38, Money Transfer, 03055669955, 03335001667, 5000, 0, 5000"
 */
const CsvRowTemplate = {
  name: 'easypaisa_csv_row',
  matches(text) {
    if (!text || typeof text !== 'string') return false;
    const folded = foldEpText(text);
    return folded.includes(',') && /\b\d{10,12}\b/.test(folded);
  },
  extract(rawText, options = {}) {
    const cols = foldEpText(rawText).split(',').map(c => c.trim().replace(/^["']|["']$/g, ''));
    if (cols.length < 5) return null;

    // Search for a column that looks like a transaction ID (10-12 digits)
    const txnIdx = cols.findIndex(c => /^\d{10,12}$/.test(c));
    if (txnIdx === -1) return null;

    const txnId = cols[txnIdx];
    const dateIdx = cols.findIndex(c => parsePakistanDateTime(c).date !== '');
    const rawDatetime = dateIdx !== -1 ? cols[dateIdx] : '';
    const parsedDt = parsePakistanDateTime(rawDatetime);

    // Look for amounts — never the TID, the date column (its day
    // number parses as money) or a phone column.
    const numericCols = cols
      .map((c, i) => ({ idx: i, val: parseEasypaisaAmount(c) }))
      .filter(item => item.idx !== txnIdx && item.idx !== dateIdx
        && !looksLikePhone(cols[item.idx])
        && item.val !== null && item.val >= 0)
      .filter((item, i, arr) => item.val > 0 || i > 0);

    if (!numericCols.length) return null;
    const amount = numericCols[0].val;
    if (!(amount > 0)) return null;
    const fee = numericCols.length > 2 ? numericCols[1].val : 0;
    const total = numericCols.length > 2 ? numericCols[2].val : (amount + fee);

    // Look for phone numbers
    const phones = cols.map(c => normalizeEasypaisaPhone(c)).filter(p => /^03\d{9}$/.test(p));
    const senderNumber = phones[0] || '';
    const receiverNumber = phones[1] || '';

    const direction = resolveDirection(senderNumber, receiverNumber, 'Unknown', safeOwnerNumber(options));

    return {
      status: 'Parsed',
      parsed: true,
      template: this.name,
      type: 'Easypaisa Statement Transaction',
      txnId,
      datetime: rawDatetime,
      datetimeIso: parsedDt.datetimeIso,
      date: parsedDt.date,
      senderName: '',
      senderNumber,
      receiverName: '',
      receiverNumber,
      amount,
      fee,
      total,
      direction,
      rawText
    };
  }
};

/**
 * Table of registered templates in priority order.
 */
export const TEMPLATES = [
  AppReceiptTemplate,
  KeyValueTemplate,
  SmsReceivedTemplate,
  CsvRowTemplate
];

/**
 * Main entry point: Parses a single Easypaisa email, SMS, or text notification.
 *
 * @param {string} rawText The raw text of the email or message.
 * @param {Object} [options]
 * @param {string} [options.ownerNumber] Owner's Easypaisa mobile number to resolve Sent vs Received direction.
 * @returns {Object} Parsed transaction object with status 'Parsed' or 'Needs review'.
 */
export function parseEasypaisaEmail(rawText, options = {}) {
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    return {
      status: 'Needs review',
      parsed: false,
      reason: 'Empty or invalid email text',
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
    };
  }

  for (const template of TEMPLATES) {
    if (template.matches(rawText)) {
      try {
        const result = template.extract(rawText, options);
        if (result && result.txnId && result.amount !== null) {
          return result;
        }
      } catch {
        // Continue to next template if an error occurred during extraction
      }
    }
  }

  // Fallback: If no template produced a complete record, flag as Needs review
  return {
    status: 'Needs review',
    parsed: false,
    reason: 'Unrecognized transaction format or missing required transaction ID/amount',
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
    rawText
  };
}

/**
 * Parses multiple emails or messages (array of strings, or text with multiple records).
 *
 * @param {string[]|string} input An array of email strings or a single multi-record text.
 * @param {Object} [options]
 * @returns {Object[]} Array of parsed transaction objects.
 */
export function parseEasypaisaEmails(input, options = {}) {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input.map(item => parseEasypaisaEmail(item, options));
  }

  if (typeof input === 'string') {
    // If separated by standard Easypaisa delimiter or Transaction Successful headers
    const chunks = input.split(/(?=Transaction Successful|You have received Rs)/i).map(c => c.trim()).filter(Boolean);
    if (chunks.length > 1) {
      return chunks.map(chunk => parseEasypaisaEmail(chunk, options));
    }
    return [parseEasypaisaEmail(input, options)];
  }

  return [];
}

/**
 * Parses a single CSV line into an array of cell values according to RFC-4180 rules
 * (supports double quotes, escaped quotes, and commas inside quotes).
 *
 * @param {string} line
 * @returns {string[]}
 */
export function parseCsvLine(line) {
  if (line === null || line === undefined) return [];
  const str = String(line);
  const result = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '"') {
      if (inQuotes && str[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

/**
 * Parses full CSV content (from Google Sheets publish, CSV export, or tabular text).
 * Automatically detects column headers or falls back to column order.
 *
 * @param {string} csvText
 * @param {Object} [options]
 * @param {string} [options.ownerNumber]
 * @returns {Object[]} Array of parsed transaction objects.
 */
export function parseEasypaisaCsv(csvText, options = {}) {
  if (!csvText || typeof csvText !== 'string') return [];
  const rawLines = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const lines = rawLines.map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];

  // Determine headers
  const firstRow = parseCsvLine(lines[0]);
  const normHeaders = firstRow.map(h => foldEpText(h).toLowerCase().replace(/[^a-z0-9]/g, ''));

  const findCol = (...candidates) => {
    for (const cand of candidates) {
      const idx = normHeaders.indexOf(cand);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const txnCol = findCol('transactionid', 'txnid', 'trxid', 'transaction', 'ref', 'reference');
  const dateCol = findCol('datetimepkt', 'datetime', 'dateandtime', 'date', 'time');
  const typeCol = findCol('transactiontype', 'type');
  const senderNameCol = findCol('sendername', 'sender');
  const senderNumberCol = findCol('sendernumber', 'sendermobile', 'senderphone');
  const receiverNameCol = findCol('receivername', 'receiver', 'recipientname');
  const receiverNumberCol = findCol('receivernumber', 'receivermobile', 'receiverphone', 'recipientnumber');
  const amountCol = findCol('amountpkr', 'amount', 'transferamount');
  const feeCol = findCol('feepkr', 'fee');
  const totalCol = findCol('totalpkr', 'total');
  const directionCol = findCol('direction');
  const statusCol = findCol('status');

  const hasHeaders = txnCol !== -1 || dateCol !== -1 || amountCol !== -1;
  const startIdx = hasHeaders ? 1 : 0;
  const results = [];

  for (let i = startIdx; i < lines.length; i++) {
    const row = parseCsvLine(lines[i]);
    if (!row.length || (row.length === 1 && !row[0])) continue;

    // If single column containing full message text, run standard parser
    if (row.length === 1 && row[0].length > 40) {
      results.push(parseEasypaisaEmail(row[0], options));
      continue;
    }

    // Cell reader: header columns win when a header row was detected.
    // Without headers there are two positional layouts in the wild: the
    // Google Sheet layout written by integrations/gmail-easypaisa/Code.gs
    // (direction word at index 4, amount at 5, sender at 8/9) and the
    // generic statement layout (sender at 3/4, amount at 7, direction at
    // 10). The direction word is the reliable discriminator — guessing
    // the wrong layout silently turns phone numbers into money.
    const isSheetLayout = !hasHeaders && row.length >= 13 && /^(sent|received|unknown)$/i.test((row[4] || '').trim());
    const cell = (headerIdx, sheetIdx, legacyIdx) => {
      if (headerIdx !== -1 && row[headerIdx]) return row[headerIdx];
      const idx = isSheetLayout ? sheetIdx : legacyIdx;
      return idx >= 0 && row[idx] ? row[idx] : '';
    };

    // Sharafat 58 (D4): a blank TID cell mints a content-derived key
    // from the raw CSV line — the same transfer re-imported mints the
    // same key and dedupes. (The old `Date.now()` key changed on every
    // import, so re-imports duplicated the row.)
    let txnId = normalizeReceiptTid(cell(txnCol, 0, 0)) || `EP-CSV-${inboxContentHash(lines[i])}`;
    const rawDate = cell(dateCol, 1, 1);
    const type = cell(typeCol, 3, 2) || 'Money Transfer to Easypaisa';
    const senderName = cleanEpName(cell(senderNameCol, 8, 3));
    const senderNumber = normalizeEasypaisaPhone(cell(senderNumberCol, 9, 4));
    const receiverName = cleanEpName(cell(receiverNameCol, 10, 5));
    const receiverNumber = normalizeEasypaisaPhone(cell(receiverNumberCol, 11, 6));
    const rawAmount = cell(amountCol, 5, 7);
    const rawFee = cell(feeCol, 6, 8) || '0';
    const rawTotal = cell(totalCol, 7, 9);
    const rawDirection = cell(directionCol, 4, 10);
    const rawStatus = cell(statusCol, 12, -1);

    const amount = parseEasypaisaAmount(rawAmount);
    const fee = parseEasypaisaAmount(rawFee) ?? 0;
    const total = parseEasypaisaAmount(rawTotal) ?? ((amount !== null ? amount : 0) + fee);
    const parsedDt = parsePakistanDateTime(rawDate);

    let direction = 'Unknown';
    const foldedDirection = foldEpText(rawDirection).trim();
    if (/^sent$/i.test(foldedDirection)) direction = 'Sent';
    else if (/^received$/i.test(foldedDirection)) direction = 'Received';
    else direction = resolveDirection(senderNumber, receiverNumber, 'Unknown', safeOwnerNumber(options));

    // Hardening guards: a shifted column must land in "Needs review",
    // never in the ledger as if it were money.
    const digitsOnly = value => String(value ?? '').replace(/\D/g, '');
    const phoneShaped = value => /^03\d{9}$/.test(digitsOnly(value));
    const MAX_PLAUSIBLE_PKR = EP_MAX_PLAUSIBLE_PKR;
    let forceReview = false;
    if (phoneShaped(rawAmount) || (amount !== null && amount > MAX_PLAUSIBLE_PKR)) forceReview = true;
    if (phoneShaped(rawTotal) || total > MAX_PLAUSIBLE_PKR) forceReview = true;
    // Total must reconcile with amount + fee, a negative fee/amount is
    // a shifted column, and a present-but-impossible date (99-Oct)
    // must not book money into a month that does not exist.
    if (rawTotal && amount !== null && Math.abs(total - (amount + fee)) > 0.01) forceReview = true;
    // A present-but-unreadable money cell (absurd billions now parse
    // to null under the shared ceiling) is review, never silently
    // replaced by amount + fee and booked as Parsed.
    if (rawAmount && amount === null) forceReview = true;
    if (rawTotal && parseEasypaisaAmount(rawTotal) === null) forceReview = true;
    if (rawFee && rawFee !== '0' && parseEasypaisaAmount(rawFee) === null) forceReview = true;
    if (/^\s*-/.test(String(rawAmount)) || /^\s*-/.test(String(rawFee)) || /^\s*-/.test(String(rawTotal))) forceReview = true;
    if (rawDate && !parsedDt.date) forceReview = true;
    // A date is not a transaction id: using one as the dedupe key would
    // collapse unrelated rows and hide real duplicates.
    // Sharafat 58 (D4): the review key is content-derived from the raw
    // CSV line, not the row index — two different sheets whose rows land
    // on the same index no longer collapse into one row.
    if (/[-/ ]/.test(txnId) && parsePakistanDateTime(txnId).date) {
      txnId = `REVIEW-CSV-${inboxContentHash(lines[i])}`;
      forceReview = true;
    }

    const isParsed = !forceReview && amount !== null && amount > 0 && Boolean(txnId) && !txnId.startsWith('REVIEW-');
    const status = forceReview ? 'Needs review' : (rawStatus && isParsed ? rawStatus : (isParsed ? 'Parsed' : 'Needs review'));

    results.push({
      status,
      parsed: status === 'Parsed',
      template: 'easypaisa_csv_row',
      type,
      txnId,
      datetime: rawDate,
      datetimeIso: parsedDt.datetimeIso,
      date: parsedDt.date,
      senderName,
      senderNumber,
      receiverName,
      receiverNumber,
      amount,
      fee,
      total,
      direction,
      rawText: lines[i]
    });
  }

  return results;
}

// Global browser window export when loaded as standard script tag
if (typeof window !== 'undefined') {
  window.easypaisaParser = {
    parseEasypaisaEmail,
    parseEasypaisaEmails,
    parseEasypaisaCsv,
    parseCsvLine,
    normalizeEasypaisaPhone,
    parseEasypaisaAmount,
    parsePakistanDateTime,
    inboxContentHash,
    splitLabelValueLine,
    splitReceiptSections,
    cleanReceiptName,
    sectionName,
    sectionPhone,
    sectionAmount,
    normalizeReceiptPhone,
    normalizeReceiptTid,
    looksLikePhone,
    findReceiptDate,
    TEMPLATES
  };
}
