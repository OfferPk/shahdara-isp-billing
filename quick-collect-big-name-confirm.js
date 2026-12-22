// Plan 447 — Quick Collect big name and mohalla confirmation before
// saving: one big line on the payment form naming the selected
// customer in large text, with mohalla and current dues, so the
// operator catches a wrong-customer pick by eye before tapping
// Save. At a busy counter the chosen customer is otherwise shown
// only in small text that is easy to miss when two customers share
// a similar name.
//
// What already exists, and what this plan does NOT rebuild: the
// confirm step (Plan 382) already shows a name + mohalla + amount
// summary when the operator confirms a save — but only at confirm
// time, after the form is already filled in. This module adds only
// the missing piece: the always-visible line on the sheet itself,
// refreshed the moment the customer changes, before anything is
// typed. It confirms only and it posts nothing: it never changes
// any bill, payment, or customer record, holds no store of its own,
// and reads no storage, clock, or network. Every figure comes from
// the caller: the customer record and the dues figure the picker
// already shows.
//
// The dues figure is the customer's DUES — every open bill's
// remaining balance plus unpaid manual baqaya, the same shared
// total the picker shows and the amount field defaults to — and
// deliberately NOT the payable remainder: the payable also folds
// in ticket and boost charges still pending, and those are not
// dues. A customer with no dues left reads "Dues PKR 0": the line
// never invents a bill, and never calls a customer fully paid on
// the strength of a figure it could not work out — when the dues
// figure is not a usable number, the dues part is left out
// entirely instead of guessed.

const BIG_NAME_CONFIRM_NAME_CAP = 100;
const BIG_NAME_CONFIRM_MOHALLA_CAP = 60;

export const BIG_NAME_CONFIRM_UNASSIGNED_MOHALLA = 'Unassigned';

const BIG_NAME_PLACEHOLDERS = new Set([
  '', 'n/a', 'na', 'unknown', 'tbd', '-', '--', 'none', 'null',
  'undefined', 'not set', 'not-set', 'unassigned', 'not recorded',
  'نامعلوم', 'کوئی نہیں', 'درج نہیں', 'خالی', 'معلوم نہیں',
]);
function isBigNamePlaceholder(text) {
  // Arabic kaf/yeh/heh spellings of an Urdu placeholder are the
  // same placeholder; a single-letter name/mohalla stays real.
  const folded = text.replace(/\u0643/g, '\u06A9').replace(/\u064A/g, '\u06CC')
    .replace(/\u0647/g, '\u06C1');
  const key = folded.toLowerCase().replace(/[.!؟?،,؛;:۔]+$/u, '').trim();
  if (BIG_NAME_PLACEHOLDERS.has(key)) return true;
  // A compound placeholder (نامعلوم / معلوم نہیں) names nobody either.
  const parts = key.split(/\s*\/\s*|\s*\|\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => BIG_NAME_PLACEHOLDERS.has(part));
}
function cleanBigNameConfirmText(value) {
  if (typeof value === 'string') {
    // NFKC folds fullwidth spellings; tatweel, isolates, the Arabic
    // letter mark and soft hyphens are ride-alongs, never letters, so
    // a disguised placeholder still reads as the placeholder it is.
    return value.normalize('NFKC')
      .replace(/[\u00AD\u061C\u0640\u180E\u2066-\u2069]/g, '')
      .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}
function foldBigNameDigits(text) {
  return text
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.codePointAt(0) % 16))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.codePointAt(0) - 0x0966))
    .replace(/[\u09E6-\u09EF]/g, (ch) => String(ch.codePointAt(0) - 0x09E6))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.codePointAt(0) - 0xFF10))
    .replace(/[\u20E3\uFE0F]/g, '');
}
function safeBigNameGet(object, key) {
  try { return { ok: true, value: object?.[key] }; } catch { return { ok: false, value: undefined }; }
}
function canonicalBigNameId(value) {
  const text = foldBigNameDigits(cleanBigNameConfirmText(value)).replace(/\s+/g, '').replace(/^#/, '');
  if (isBigNamePlaceholder(text)) return '';
  return /^\d+$/.test(text) ? (text.replace(/^0+(?=\d)/, '')) : text;
}
function bigNameFlagOn(value) {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    return ['true', 'yes', 'y', '1', 'archived', 'deleted', 'cancelled', 'canceled', 'inactive', 'gone', 'ہاں', 'منسوخ', 'حذف', 'ختم', 'بند']
      .includes(cleanBigNameConfirmText(value).toLowerCase().replace(/[.!؟?،,؛;:۔]+$/u, '').trim());
  }
  return false;
}
// True when the record is gone (archived/deleted, however disguised),
// false when it is plainly live, null when a field cannot be read —
// an unreadable gone-state is unknown, never guessed live.
function bigNameGone(customer) {
  for (const key of ['archived', 'deleted', 'cancelled', 'canceled', 'isArchived', 'isDeleted', 'voided', 'void', 'isVoided', 'isCancelled', 'isCanceled', 'inactive', 'isInactive', 'gone']) {
    const got = safeBigNameGet(customer, key);
    if (!got.ok) return null;
    if (bigNameFlagOn(got.value)) return true;
  }
  for (const key of ['status', 'state']) {
    const status = safeBigNameGet(customer, key);
    if (!status.ok) return null;
    if (typeof status.value === 'string'
      && ['archived', 'deleted', 'cancelled', 'canceled', 'void', 'voided', 'inactive', 'gone', 'removed', 'closed', 'منسوخ', 'حذف', 'ختم', 'بند']
        .includes(cleanBigNameConfirmText(status.value).toLowerCase().replace(/[.!؟?،,؛;:۔]+$/u, '').trim())) return true;
  }
  return false;
}

// A figure counts only when it is a finite number: null, undefined,
// an empty string, or a boolean is "not a number", never zero — a
// null figure must never invent a zero dues, and a boolean must
// never read as one rupee. (Same defensive rule as the still-owes
// line's figure check.)
const BIG_NAME_CONFIRM_MAX_RUPEES = 999999999;
export function bigNameConfirmFigure(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= BIG_NAME_CONFIRM_MAX_RUPEES ? value : null;
  }
  if (typeof value !== 'string') return null;
  // A stored dues figure may arrive as grouped or Urdu-digit text;
  // it counts only in that strict shape, never as hex or exponent.
  // Fullwidth and Arabic separators fold, grouping must be a real
  // western or lakh grouping, and a figure past the nine-digit
  // ceiling is a damaged record, never dues to confirm.
  const folded = foldBigNameDigits(value.normalize('NFKC')
    .replace(/[\u00AD\u061C\u0640\u180E\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, ''))
    .trim().replace(/^(?:pkr|rs\.?|rupees?|روپے|روپیہ|روپيہ|روپيه)\s*(?:\/-)?\s*:?\s*/i, '').replace(/[\s]*(?:(?:pkr|rs\.?|rupees?|روپے|روپیہ|روپيہ|روپيه)\s*(?:\/-)?|\/-)\s*[:۔.]?\s*$/i, '')
    .replace(/\u066C/g, ',').replace(/\u066B/g, '.').replace(/\s/g, '');
  // ڈیڑھ/ڈھائی/آدھا سو/ہزار/لاکھ (spaces already folded away) is
  // the same dues.
  const derhFigure = /^(ڈیڑھ|ڈھائی|آدھا)(لاکھ|لاكھ|ہزار|هزار|سو)$/.exec(folded);
  if (derhFigure) {
    const base = derhFigure[1] === 'ڈھائی' ? 2.5 : derhFigure[1] === 'آدھا' ? 0.5 : 1.5;
    return base * (/لاکھ|لاكھ/.test(derhFigure[2]) ? 100000 : /ہزار|هزار/.test(derhFigure[2]) ? 1000 : 100);
  }
  // A سو/ہزار/لاکھ word figure is the same dues in words.
  const wordFigure = /^([-+]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?)(lakhs?|لاکھ|لاكھ|thousands?|ہزار|هزار|hundreds?|سو)$/i.exec(folded);
  if (wordFigure) {
    const multiplier = /lakhs?|لاکھ|لاكھ/i.test(wordFigure[2]) ? 100000
      : /thousands?|ہزار|هزار/i.test(wordFigure[2]) ? 1000 : 100;
    const n = Math.abs(Number(wordFigure[1].replace(/,/g, ''))) * multiplier
      * (wordFigure[1].startsWith('-') ? -1 : 1);
    return Number.isFinite(n) && Math.abs(n) <= BIG_NAME_CONFIRM_MAX_RUPEES ? n : null;
  }
  if (!/^[-+]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/.test(folded)) return null;
  const n = Number(folded.replace(/,/g, ''));
  return Number.isFinite(n) && Math.abs(n) <= BIG_NAME_CONFIRM_MAX_RUPEES ? n : null;
}

/** Format an amount the way the app shows money (min-0 decimals). */
export function formatBigNameConfirmAmount(amount) {
  // Paisa-exact and capped: a sub-paisa figure prints the zero it
  // rounds to, an absurd figure prints the same zero as no figure.
  // A typed currency spelling reads as the same figure.
  const figure = bigNameConfirmFigure(amount);
  const usable = figure !== null && figure >= 0;
  const n = usable ? Math.round(figure * 100) / 100 : 0;
  return n.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function cappedText(value, cap) {
  // A {name} object place/name reads as its name, never
  // [object Object]; an empty or placeholder name inside the
  // object is no name, so the next recorded field is read.
  let unwrapped = value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    unwrapped = '';
    for (const key of ['name', 'mohalla', 'area', 'label', 'title']) {
      const got = safeBigNameGet(value, key);
      if (!got.ok) continue;
      const candidate = cleanBigNameConfirmText(got.value);
      if (candidate && !isBigNamePlaceholder(candidate)) { unwrapped = got.value; break; }
    }
  }
  const text = cleanBigNameConfirmText(unwrapped);
  if (isBigNamePlaceholder(text)) return '';
  return [...text].slice(0, cap).join('');
}

// The mohalla the line shows: the record's own mohalla first, the
// legacy area field second, 'Unassigned' when neither is recorded —
// the same order the payment defaults already use, so the line and
// the header above it never disagree about where the customer is.
export function bigNameConfirmMohalla(customer) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return BIG_NAME_CONFIRM_UNASSIGNED_MOHALLA;
  const mohalla = cappedText(safeBigNameGet(customer, 'mohalla').value, BIG_NAME_CONFIRM_MOHALLA_CAP)
    || cappedText(safeBigNameGet(customer, 'mohalla_name').value, BIG_NAME_CONFIRM_MOHALLA_CAP)
    || cappedText(safeBigNameGet(customer, 'mohallaName').value, BIG_NAME_CONFIRM_MOHALLA_CAP);
  if (mohalla) return mohalla;
  const area = cappedText(safeBigNameGet(customer, 'area').value, BIG_NAME_CONFIRM_MOHALLA_CAP)
    || cappedText(safeBigNameGet(customer, 'area_name').value, BIG_NAME_CONFIRM_MOHALLA_CAP)
    || cappedText(safeBigNameGet(customer, 'areaName').value, BIG_NAME_CONFIRM_MOHALLA_CAP);
  if (area) return area;
  return BIG_NAME_CONFIRM_UNASSIGNED_MOHALLA;
}

/**
 * The normalized confirmation line for one selected customer, or
 * null when there is no usable customer to confirm — no usable id,
 * or no name at all. A customer with an unusable dues figure still
 * gets a line: the name and mohalla are worth confirming on their
 * own, and the dues part is simply left out rather than guessed.
 *
 * @param {Object} customer - the customer record ({ id, name, mohalla, area }).
 * @param {number} duesRupees - current dues in rupees (open bills + unpaid manual baqaya).
 * @returns {Object|null} { customerId, name, mohalla, dues, duesKnown }.
 */
export function bigNameConfirmLine(customer, duesRupees) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return null;
  if (bigNameGone(customer) !== false) return null;
  const customerId = canonicalBigNameId(safeBigNameGet(customer, 'id').value)
    || canonicalBigNameId(safeBigNameGet(customer, 'customer_id').value)
    || canonicalBigNameId(safeBigNameGet(customer, 'customerId').value);
  if (!customerId) return null;
  // A placeholder name is no name: the recorded customerName, when
  // present, is the name worth confirming. An unreadable name field
  // falls back the same way instead of crashing the sheet.
  const name = cappedText(safeBigNameGet(customer, 'name').value, BIG_NAME_CONFIRM_NAME_CAP)
    || cappedText(safeBigNameGet(customer, 'customerName').value, BIG_NAME_CONFIRM_NAME_CAP)
    || cappedText(safeBigNameGet(customer, 'customer_name').value, BIG_NAME_CONFIRM_NAME_CAP)
    || cappedText(safeBigNameGet(customer, 'fullName').value, BIG_NAME_CONFIRM_NAME_CAP)
    || cappedText(safeBigNameGet(customer, 'full_name').value, BIG_NAME_CONFIRM_NAME_CAP);
  if (!name) return null;
  let duesFigure = bigNameConfirmFigure(duesRupees);
  if (duesFigure === null) {
    // Stored rupee dues fields are read separately past a missing
    // caller figure, each on its own like the cents fields below.
    for (const key of ['totalDues', 'dues', 'total_dues', 'duesRupees']) {
      const got = safeBigNameGet(customer, key);
      if (!got.ok) continue;
      duesFigure = bigNameConfirmFigure(got.value);
      if (duesFigure !== null) break;
    }
  }
  if (duesFigure === null) {
    // Money fields are read separately: an unusable dues figure
    // falls back to the stored cents fields, each on its own, so a
    // throwing totalDuesCents read still leaves duesCents readable.
    for (const key of ['totalDuesCents', 'duesCents', 'total_dues_cents', 'dues_cents']) {
      const got = safeBigNameGet(customer, key);
      if (!got.ok) continue;
      const text = typeof got.value === 'string' ? foldBigNameDigits(got.value.trim()) : '';
      // A grouped cents figure (150,000 / 1,50,000) is the same
      // cents; a damaged grouping stays unusable.
      const cents = typeof got.value === 'number' ? got.value
        : /^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)$/.test(text)
          ? Number(text.replace(/,/g, '')) : null;
      if (cents !== null && Number.isSafeInteger(cents) && cents >= 0
        && cents <= BIG_NAME_CONFIRM_MAX_RUPEES * 100) { duesFigure = cents / 100; break; }
    }
  }
  const dues = duesFigure === null ? null : Math.round(Math.max(0, duesFigure) * 100) / 100;
  return {
    customerId,
    name,
    mohalla: bigNameConfirmMohalla(customer),
    dues,
    duesKnown: dues !== null,
  };
}

// The line as one plain-text line, for the screen-reader
// announcement and for tests: name, mohalla, and dues when known.
function bigNameLineParts(line) {
  if (!line || typeof line !== 'object' || Array.isArray(line)) return null;
  let name = '';
  for (const key of ['name', 'fullName', 'customerName', 'customer_name', 'full_name']) {
    name = cappedText(safeBigNameGet(line, key).value, BIG_NAME_CONFIRM_NAME_CAP);
    if (name) break;
  }
  if (!name) return null;
  let mohalla = '';
  for (const key of ['mohalla', 'mohalla_name', 'mohallaName', 'area', 'area_name', 'areaName']) {
    mohalla = cappedText(safeBigNameGet(line, key).value, BIG_NAME_CONFIRM_MOHALLA_CAP);
    if (mohalla) break;
  }
  // Only a strictly-known, non-negative, sane figure is shown: a
  // forged known flag, a negative or an absurd figure never reads
  // as settled dues, and the figure shown is paisa-exact.
  let duesFigure = null;
  for (const key of ['dues', 'totalDues', 'duesRupees', 'total_dues']) {
    duesFigure = bigNameConfirmFigure(safeBigNameGet(line, key).value);
    if (duesFigure !== null) break;
  }
  const duesShown = (safeBigNameGet(line, 'duesKnown').value
    ?? safeBigNameGet(line, 'dues_known').value) === true
    && duesFigure !== null && duesFigure >= 0;
  return { name, mohalla, duesShown, dues: duesShown ? Math.round(duesFigure * 100) / 100 : null };
}
export function bigNameConfirmLineText(line) {
  const parts0 = bigNameLineParts(line);
  if (!parts0) return '';
  const parts = [parts0.name];
  if (parts0.mohalla) parts.push(parts0.mohalla);
  if (parts0.duesShown) parts.push(`Dues PKR ${formatBigNameConfirmAmount(parts0.dues)}`);
  return parts.join(' — ');
}

/** Escapes HTML characters for safe template string interpolation. */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

/**
 * The line markup: the name large and bold, the mohalla beside it,
 * and the dues in the receipt card's own balance colours — amber
 * while something is still owed, green when the dues are settled —
 * so no new colour enters the stylesheet. Every value is escaped,
 * so a name typed on a record can never break out of the line.
 * An unusable line renders nothing.
 */
export function bigNameConfirmLineHtml(line) {
  const parts0 = bigNameLineParts(line);
  if (!parts0) return '';
  const name = `<strong class="bnc-name">${escapeHtml(parts0.name)}</strong>`;
  const mohalla = parts0.mohalla ? ` <span class="bnc-sep">—</span> <span class="bnc-mohalla">${escapeHtml(parts0.mohalla)}</span>` : '';
  if (!parts0.duesShown) return `${name}${mohalla}`;
  const duesClass = parts0.dues > 0 ? 'qc-meta-val has-balance' : 'qc-meta-val zero-balance';
  const dues = `<strong class="${duesClass}">Dues PKR ${formatBigNameConfirmAmount(parts0.dues)}</strong>`;
  return `${name}${mohalla} <span class="bnc-sep">—</span> ${dues}`;
}
