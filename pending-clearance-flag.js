// Plan 444 — Quick Collect pending clearance flag: one plain line on
// the Quick Collect screen while the chosen method is a bank
// transfer, saying the bill settles only when the money clears. A
// transfer taken at the counter looks settled on the entry screen,
// but it is only pending until it clears (Plan 123), so the
// customer can leave believing they are fully paid. This plan adds
// only the missing piece: the flag itself, shown before the save on
// the entry form and after the save on the success screen.
//
// Plan 535 — the entry form's half changed: the app offers no Cheque
// method (PAYMENT_METHODS carries none, and validatePayment rejects
// it), so the entry form flags a Bank Transfer only and its text
// names the transfer. The success screen keeps the old rule — a
// transfer or a legacy cheque still flags there — because a cheque
// recorded in an older or imported record can still arrive.
//
// What this module NEVER does, stated plainly:
//   - it never clears anything: the flag is a reading of the chosen
//     method only, and the payment still records normally as pending;
//   - it never changes a bill, a payment, a clearance status, or a
//     customer record — there is no store, no save, and no edit here;
//   - it never invents a method: the entry form flags a Bank Transfer
//     only, and the receipt flag flags only a transfer or a legacy
//     cheque; every other method — cash, wallet, Raast, a shop
//     method — shows nothing, and a damaged value flags nothing
//     either;
//   - it never reads storage, the clock, or the page, takes no other
//     module, and never mutates an input.
//
// Method spellings: the counter records methods as plain words
// ("Bank Transfer"), while the clearance record behind Plan 123
// keeps the same methods as codes ("bank_transfer", "cheque").
// Both spellings flag, so neither flag can miss a transfer
// whichever form the caller hands over. Raast is instant
// and never waits for clearance, so it never flags.

export const PENDING_CLEARANCE_FLAG_TEXT = 'pending clearance — bill settles when cleared';

const PENDING_CLEARANCE_METHOD_KEYS = Object.freeze(['bank transfer', 'cheque']);

// One spelling for a method: trimmed, lowercased, underscores read
// as spaces, runs of spaces collapsed. Anything that is not a
// string has no spelling, never a guessed one.
function pendingClearanceFlagMethodKey(method) {
  if (typeof method !== 'string') return '';
  const key = method.normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f\u00ad\u0640\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .trim().toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ')
    .replace(/^[([\s]+/, '').replace(/[)\].,;:]+$/, '').trim();
  // Imported/legacy spellings of the same two methods.
  if (key === 'بینک ٹرانسفر') return 'bank transfer';
  if (key === 'چیک' || key === 'check' || key === 'bank check' || key === 'bank cheque') return 'cheque';
  return key;
}

// The flag text for one chosen method, or '' when the method needs
// no flag: only a bank transfer or a cheque flags, and a blank,
// damaged, or unknown method flags nothing.
export function pendingClearanceFlagForMethod(method) {
  return PENDING_CLEARANCE_METHOD_KEYS.includes(pendingClearanceFlagMethodKey(method))
    ? PENDING_CLEARANCE_FLAG_TEXT
    : '';
}

// Plan 535 — the entry form's flag text: it names the Bank Transfer —
// the only clearable method the app offers. The entry form never
// promises another method; the receipt-side flag below keeps the
// old rule for older records.
export const PENDING_CLEARANCE_ENTRY_FLAG_TEXT = 'Bank transfer — bill settles when cleared';

// The entry form's rule: only a Bank Transfer flags. Every other
// method — cash, wallet, Raast, a shop method — flags nothing on
// the entry form, never a guess.
export function pendingClearanceEntryFlagForMethod(method) {
  return pendingClearanceFlagMethodKey(method) === 'bank transfer'
    ? PENDING_CLEARANCE_ENTRY_FLAG_TEXT
    : '';
}

// The flag text for a saved receipt, or '' when no flag is owed:
// the receipt's own method, or — for a split collection, whose
// combined method names both legs at once — any one leg's method.
// A receipt with no usable method flags nothing, never a guess.
// A voided/cancelled record, or a leg carrying no money, owes no
// clearance wait, so it never flags.
function pendingFlagRead(record, field) {
  try { return record[field]; } catch { return undefined; }
}
function pendingFlagYes(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string' && ['true', 'yes', '1', 'on'].includes(value.normalize('NFKC').replace(/\u0640/g, '').trim().toLowerCase());
}
function pendingFlagVoided(record) {
  for (const field of ['voided', 'cancelled', 'canceled', 'reversed']) {
    if (pendingFlagYes(pendingFlagRead(record, field))) return true;
  }
  const status = pendingFlagRead(record, 'status') ?? pendingFlagRead(record, 'state');
  return typeof status === 'string'
    && ['void', 'voided', 'cancelled', 'canceled', 'reversed', 'deleted', 'archived', 'inactive', 'refunded', 'bounced', 'failed', 'returned'].includes(status.normalize('NFKC').replace(/\u0640/g, '').trim().toLowerCase());
}
function pendingFlagNoMoney(record) {
  let amount = pendingFlagRead(record, 'amount');
  if (amount === undefined || amount === null || amount === '') amount = pendingFlagRead(record, 'amountPaid');
  if (amount === undefined || amount === null || amount === '') return false;
  if (typeof amount === 'string') {
    amount = Number(amount.normalize('NFKC')
      .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/\u066b/g, '.').replace(/^\s*pkr\s*/i, '').replace(/,/g, '').trim());
  }
  // Sub-paisa is no money either: it never settles a bill.
  return typeof amount === 'number' && Number.isFinite(amount) && amount < 0.01;
}
function pendingFlagMethodOf(record) {
  for (const field of ['method', 'paymentMethod', 'methodCode', 'payment_method']) {
    const value = pendingFlagRead(record, field);
    if (typeof value === 'string' && value.trim()) return value;
    if (Array.isArray(value)) {
      const joined = value.filter((v) => typeof v === 'string' && v.trim()).join(' + ');
      if (joined) return joined;
    }
  }
  return '';
}
function pendingFlagLegsOf(receipt) {
  const split = pendingFlagRead(receipt, 'splitTender');
  const candidates = [
    Array.isArray(split) ? split : null,
    split && typeof split === 'object' ? pendingFlagRead(split, 'legs') : null,
    pendingFlagRead(receipt, 'legs'),
    pendingFlagRead(receipt, 'splitLegs'),
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length) return candidate;
    if (candidate && typeof candidate === 'object') {
      const values = Object.values(candidate);
      if (values.length) return values;
    }
  }
  return [];
}
export function pendingClearanceFlagForReceipt(receipt) {
  try {
    if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) return '';
    if (pendingFlagVoided(receipt) || pendingFlagNoMoney(receipt)) return '';
    const method = pendingFlagMethodOf(receipt);
    if (pendingClearanceFlagForMethod(method)) return PENDING_CLEARANCE_FLAG_TEXT;
    const legs = pendingFlagLegsOf(receipt)
      .filter((leg) => leg && typeof leg === 'object' && !Array.isArray(leg));
    if (legs.length) {
      for (const leg of legs) {
        if (pendingFlagVoided(leg) || pendingFlagNoMoney(leg)) continue;
        if (pendingClearanceFlagForMethod(pendingFlagMethodOf(leg))) {
          return PENDING_CLEARANCE_FLAG_TEXT;
        }
      }
      return '';
    }
    // No leg list survives: a combined method is the only evidence
    // left, so its named parts decide. With legs present (above)
    // the legs alone decide, never the joined words.
    if (/[+&,/|]/.test(method) || /\band\b/i.test(method)) {
      for (const part of method.split(/[+&,/|]|\band\b/i)) {
        if (pendingClearanceFlagForMethod(part)) return PENDING_CLEARANCE_FLAG_TEXT;
      }
    }
    return '';
  } catch {
    return '';
  }
}
