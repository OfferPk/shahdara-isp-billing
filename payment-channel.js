// Plan 40 (Plan 1-100) — Preferred payment channel with matching
// payment instructions.
//
// Payment drafts used to tell every customer to pay the same way,
// so a cash customer got wallet details they will not use and a
// wallet customer got told to wait for the collector. This module
// writes one choice down per customer — cash via the collector, or
// Easypaisa/wallet — and turns that choice into the instruction
// line that belongs at the end of that customer's own drafts
// (Plans 11, 12, 13 and 39: pre-due reminder, escalation ladder,
// payment confirmation, monthly statement).
//
// Scope fence, stated plainly:
//   - It is import-free: the caller supplies every customer and
//     every channel record, and the module never reads storage,
//     the clock, or the network, and never mutates an input.
//   - It stores NO wallet credential and NO wallet number. The
//     wallet instruction names the route and asks for a reference
//     note; it never carries an account number, because no such
//     number is recorded anywhere in this plan.
//   - Changing a channel never touches a payment, a Waada promise,
//     a balance, a bill, or any matching/reconciliation rule
//     (Plan V keeps wallet reconciliation). The record lives in
//     its own store apart from every money record.
//   - A customer with no recorded channel gets the neutral
//     default instructions (both routes named), never a guessed
//     channel.
//   - Mohalla broadcasts (Plan 14) are NOT tailored here, on
//     purpose: one announcement text goes to a whole mohalla with
//     mixed channels, and the operator picks recipients by hand
//     (the same reason Plan 15 never splits a broadcast draft by
//     language). Tailoring applies to per-customer drafts only,
//     where one customer means one channel.

export const PAYMENT_CHANNELS = Object.freeze({
  CASH: 'cash',
  WALLET: 'wallet',
});

// Plan 601 — labels object: the app passes t('prv_pch_*') values; every
// entry defaults to the exact English string this module used to
// hardcode, so existing callers are unchanged. The module never
// imports t(). `cash` / `wallet` are shared with the profile template's
// option labels, so the two surfaces can never drift apart.
const DEFAULT_LABELS = {
  noChannelCustomer: 'No preferred payment channel recorded for this customer.',
  preferredLabel: 'Preferred payment channel: ',
  noChannelYet: 'No preferred payment channel recorded yet.',
  summaryOne: '{count} customer with a recorded channel: {cash} cash via collector, {wallet} Easypaisa/wallet.',
  summaryMany: '{count} customers with a recorded channel: {cash} cash via collector, {wallet} Easypaisa/wallet.',
  cash: 'Cash via collector',
  wallet: 'Easypaisa/wallet',
};

const fill = (template, params = {}) =>
  String(template ?? '').replaceAll(
    /\{(\w+)\}/g,
    (match, name) => (params[name] ?? match),
  );

const PLACEHOLDER_TEXT = new Set(['null', 'undefined', 'none', 'n/a', 'na', '-', '--', '.', '?', 'unknown', 'missing']);
function isPlaceholderText(value) {
  return PLACEHOLDER_TEXT.has(clean(value).toLowerCase());
}

function resolveLabels(labels) {
  const out = { ...DEFAULT_LABELS };
  if (labels && typeof labels === 'object' && !Array.isArray(labels)) {
    for (const key of Object.keys(DEFAULT_LABELS)) {
      try {
        // A label is one line of operator text: newline/bidi marks are a
        // forgery seam, and a placeholder label ('null') is no label at
        // all — both keep the safe default instead of reaching a draft.
        const value = typeof labels[key] === 'string' ? clean(labels[key]) : '';
        if (value && !isPlaceholderText(value)) {
          out[key] = key === 'preferredLabel' && !value.endsWith(' ') ? `${value} ` : value;
        }
      } catch { /* a damaged label keeps its default */ }
    }
  }
  return out;
}

export const PAYMENT_CHANNEL_VARIANTS = Object.freeze({
  ROMAN: 'roman',
  URDU: 'urdu',
});

const CASH_ALIASES = new Set(['cash', 'collector', 'cash via collector', 'cashcollector', 'نقد', 'کلیکٹر']);
const WALLET_ALIASES = new Set(['wallet', 'easypaisa', 'easypaisa wallet', 'mobile wallet', 'jazzcash', 'jazz cash', 'ایزی پیسہ', 'ایزیپیسہ', 'والیٹ']);

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// One-line fields (ids, names, notes): a newline or bidi/zero-width
// mark in stored data is a forgery seam, never part of the value.
function clean(value) {
  return text(value)
    // Tatweel, variation selectors and soft hyphens join letters; they
    // vanish rather than splitting a word in two.
    .replace(/[\u0640\u00ad\u061c\u180e\ufe00-\ufe0f]/g, '')
    .replace(/[\r\n\u2028\u2029\u202a-\u202e\u2066-\u2069\u200b-\u200f\ufeff]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// One comparison key for a typed channel/variant: fullwidth and
// accented spellings, chat-pasted lookalike letters, Arabic-script
// variants of Urdu letters and Urdu vowel marks are spelling, not a
// different choice.
const LOOKALIKES = { 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'і': 'i', 'ј': 'j', 'ѕ': 's', 'һ': 'h', 'к': 'k', 'м': 'm', 'н': 'h', 'т': 't', 'в': 'b', 'α': 'a', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ο': 'o', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x' };
function foldKey(value) {
  return clean(value)
    .normalize('NFKC')
    .replace(/[\u064b-\u0652\u0670]/g, '')
    .replace(/ك/g, 'ک').replace(/ي/g, 'ی').replace(/ه/g, 'ہ')
    .replace(/[أإآ]/g, 'ا')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[аеорсухіјѕһкмнтвαειικορτυχ]/g, (ch) => LOOKALIKES[ch] ?? ch)
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  let str = clean(value);
  // A leading =/+/-/@ would run as a spreadsheet formula on open.
  if (/^[=+\-@]/.test(str)) str = `'${str}`;
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// Normalise one channel value: 'cash', 'wallet', or null for
// "no recorded channel". Unknown values are never coerced into a
// channel the customer did not pick.
export function normalizePaymentChannel(value) {
  // Separators are spelling, not a different channel: cash_via_collector,
  // Cash Via Collector and cash-via-collector are one choice. A wrapped
  // or punctuated paste ('(Cash).') is the same choice; digit junk
  // ('cash2') and an ambiguous 'cash wallet' are still refused.
  let key = foldKey(value);
  for (let i = 0; i < 3; i += 1) {
    const stripped = key.replace(/^[([{"'\u201c\u2018]+/, '').replace(/[)\]}"'\u201d\u2019.,;:!?]+$/, '').trim();
    if (stripped === key) break;
    key = stripped;
  }
  if (CASH_ALIASES.has(key)) return PAYMENT_CHANNELS.CASH;
  if (WALLET_ALIASES.has(key)) return PAYMENT_CHANNELS.WALLET;
  return null;
}

export function normalizePaymentChannelVariant(value) {
  const key = foldKey(value);
  return ['urdu', 'ur', 'اردو', 'urdu script'].includes(key)
    ? PAYMENT_CHANNEL_VARIANTS.URDU
    : PAYMENT_CHANNEL_VARIANTS.ROMAN;
}

// One normalised channel record, or null when the row carries no
// customer to attach it to. A record with an unknown channel value
// is null too: an unknown channel is stored as "no channel", never
// as a guessed one.
export function normalizePaymentChannelRecord(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  try {
    const customerId = clean(raw.customerId ?? raw.id);
    // A placeholder id ('null', '-', 'n/a') names nobody; a channel
    // pinned to it would silently belong to no customer at all.
    if (!customerId || isPlaceholderText(customerId)) return null;
    const channel = normalizePaymentChannel(raw.channel);
    if (!channel) return null;
    return {
      customerId,
      customerName: clean(raw.customerName ?? raw.name),
      channel,
      note: clean(raw.note),
    };
  } catch {
    return null; // one damaged row drops alone, never the list
  }
}

export function normalizePaymentChannelRecords(list) {
  const byCustomer = new Map();
  for (const raw of Array.isArray(list) ? list : []) {
    const record = normalizePaymentChannelRecord(raw);
    if (record) byCustomer.set(record.customerId, record);
  }
  return [...byCustomer.values()];
}

export function findPaymentChannel(list, customerId) {
  return findPaymentChannelRecord(list, customerId)?.channel ?? null;
}

export function findPaymentChannelRecord(list, customerId) {
  const id = clean(customerId);
  if (!id || !Array.isArray(list)) return null;
  // Last record wins — the same rule normalizePaymentChannelRecords and
  // upsert apply, so a lookup can never disagree with the summary.
  let found = null;
  for (const raw of list) {
    const record = normalizePaymentChannelRecord(raw);
    if (record && record.customerId === id) found = record;
  }
  return found;
}

// Insert or replace one customer's channel. Returns a NEW array;
// an invalid row leaves the list unchanged (as a copy).
export function upsertPaymentChannel(list, raw) {
  const current = normalizePaymentChannelRecords(list);
  const record = normalizePaymentChannelRecord(raw);
  if (!record) return current;
  const index = current.findIndex((r) => r.customerId === record.customerId);
  if (index >= 0) current[index] = record;
  else current.push(record);
  return current;
}

export function removePaymentChannel(list, customerId) {
  const id = clean(customerId);
  return normalizePaymentChannelRecords(list).filter((r) => r.customerId !== id);
}

// The instruction line for one channel, in one variant. The wallet
// line names the route and asks for a reference note; it carries
// no account number, because none is recorded.
export function paymentChannelInstructions(channel, variant = PAYMENT_CHANNEL_VARIANTS.ROMAN) {
  const resolved = normalizePaymentChannel(channel);
  const useVariant = normalizePaymentChannelVariant(variant);
  if (useVariant === PAYMENT_CHANNEL_VARIANTS.URDU) {
    if (resolved === PAYMENT_CHANNELS.CASH) {
      return { channel: PAYMENT_CHANNELS.CASH, variant: useVariant, text: 'ادائیگی کا طریقہ: نقد — کلیکٹر سے ادائیگی کریں، وہ رسید دیں گے۔' };
    }
    if (resolved === PAYMENT_CHANNELS.WALLET) {
      return { channel: PAYMENT_CHANNELS.WALLET, variant: useVariant, text: 'ادائیگی کا طریقہ: ایزی پیسہ/والیٹ — ادائیگی کریں اور اپنا نام بطور ریفرنس نوٹ کریں۔' };
    }
    return { channel: null, variant: useVariant, text: 'ادائیگی کا طریقہ: نقد کلیکٹر کے ذریعے یا ایزی پیسہ/والیٹ سے ادائیگی کی جا سکتی ہے۔' };
  }
  if (resolved === PAYMENT_CHANNELS.CASH) {
    return { channel: PAYMENT_CHANNELS.CASH, variant: useVariant, text: 'Payment method: Cash — pay the collector, who will give you a receipt.' };
  }
  if (resolved === PAYMENT_CHANNELS.WALLET) {
    return { channel: PAYMENT_CHANNELS.WALLET, variant: useVariant, text: 'Payment method: Easypaisa/wallet — please pay by wallet and note your name as the payment reference.' };
  }
  return { channel: null, variant: useVariant, text: 'Payment method: you can pay in cash through the collector or by Easypaisa/wallet.' };
}

// Append the matching instruction line to one customer's draft
// text. The original draft text is never rewritten — the line is
// added at the end, and a blank draft becomes just the instruction
// line. A customer with no recorded channel gets the neutral
// default line, never a guessed channel.
export function withPaymentInstructions(draftText, channel, variant = PAYMENT_CHANNEL_VARIANTS.ROMAN) {
  const line = paymentChannelInstructions(channel, variant).text;
  // Re-tailoring replaces any instruction line already on the draft —
  // the same one (never stacked twice, trailing spaces or not) and a
  // different channel's or variant's, which would otherwise contradict
  // the new line in the same message.
  const known = new Set();
  for (const c of [PAYMENT_CHANNELS.CASH, PAYMENT_CHANNELS.WALLET, null]) {
    for (const v of [PAYMENT_CHANNEL_VARIANTS.ROMAN, PAYMENT_CHANNEL_VARIANTS.URDU]) {
      known.add(paymentChannelInstructions(c, v).text);
    }
  }
  const base = text(draftText)
    .split('\n')
    .filter((row) => !known.has(row.trim()))
    .join('\n')
    .trim();
  if (!base) return line;
  return `${base}\n${line}`;
}

// Tailor one per-customer draft object ({ text, variant }) for
// one customer: look the channel up in the caller's list and
// append its instruction line. Returns a NEW object; the input
// draft is never mutated. A draft without text still gets the
// instruction line, so the operator never sends a draft that
// tells the customer nothing about how to pay.
export function tailorDraftWithPaymentChannel(draft, list, customerId) {
  const channel = findPaymentChannel(list, customerId);
  let variant = PAYMENT_CHANNEL_VARIANTS.ROMAN;
  let base = '';
  try { variant = normalizePaymentChannelVariant(draft?.variant); } catch { /* keep roman */ }
  try { base = text(draft?.text); } catch { /* a damaged draft still gets its instruction line */ }
  // Copy field by field: one throwing getter on a damaged draft must
  // not take the whole tailored message down with it.
  const carried = {};
  if (draft && typeof draft === 'object' && !Array.isArray(draft)) {
    for (const key of Object.keys(draft)) {
      try { carried[key] = draft[key]; } catch { /* drop the damaged field alone */ }
    }
  }
  return {
    ...carried,
    variant,
    channel,
    text: withPaymentInstructions(base, channel, variant),
  };
}

export function paymentChannelSummaryText(list, labels) {
  const L = resolveLabels(labels);
  const records = normalizePaymentChannelRecords(list);
  if (records.length === 0) return L.noChannelYet;
  const cash = records.filter((r) => r.channel === PAYMENT_CHANNELS.CASH).length;
  const wallet = records.length - cash;
  return fill(records.length === 1 ? L.summaryOne : L.summaryMany, {
    count: records.length, cash, wallet,
  });
}

export function paymentChannelHtml(record, labels) {
  const L = resolveLabels(labels);
  // A damaged/unknown channel is "no channel recorded", never silently
  // rendered as wallet (the old else-branch mislabel).
  const normalized = normalizePaymentChannelRecord(record);
  if (!normalized) return `<p class="empty-state">${escapeHtml(L.noChannelCustomer)}</p>`;
  const label = normalized.channel === PAYMENT_CHANNELS.CASH ? L.cash : L.wallet;
  return `<p>${escapeHtml(L.preferredLabel)}<strong>${escapeHtml(label)}</strong>${normalized.note ? ` — ${escapeHtml(normalized.note)}` : ''}</p>`;
}

export function paymentChannelCsv(list) {
  const lines = ['Customer, Customer name, Preferred channel, Note'];
  for (const record of normalizePaymentChannelRecords(list)) {
    lines.push([
      csvCell(record.customerId),
      csvCell(record.customerName),
      csvCell(record.channel),
      csvCell(record.note),
    ].join(','));
  }
  return lines.join('\n');
}

export function paymentChannelFilename() {
  return 'payment-channels.csv';
}
