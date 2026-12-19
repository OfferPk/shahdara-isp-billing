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
  'undefined', 'not set', 'not-set', 'unassigned',
]);
function isBigNamePlaceholder(text) {
  return BIG_NAME_PLACEHOLDERS.has(text.toLowerCase());
}
function cleanBigNameConfirmText(value) {
  if (typeof value === 'string') {
    return value.normalize('NFC')
      .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}
function canonicalBigNameId(value) {
  const text = cleanBigNameConfirmText(value);
  if (isBigNamePlaceholder(text)) return '';
  return /^\d+$/.test(text) ? (text.replace(/^0+(?=\d)/, '')) : text;
}
function bigNameArchived(customer) {
  const v = customer?.archived;
  if (v === true || v === 1) return true;
  if (typeof v === 'string') return ['true', 'yes', 'y', '1', 'archived'].includes(v.trim().toLowerCase());
  return false;
}

// A figure counts only when it is a finite number: null, undefined,
// an empty string, or a boolean is "not a number", never zero — a
// null figure must never invent a zero dues, and a boolean must
// never read as one rupee. (Same defensive rule as the still-owes
// line's figure check.)
export function bigNameConfirmFigure(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // A stored dues figure may arrive as grouped or Urdu-digit text;
  // it counts only in that strict shape, never as hex or exponent.
  const folded = value
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.codePointAt(0) % 16))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.codePointAt(0) - 0xFF10))
    .trim().replace(/^(?:pkr|rs\.?)[\s]*/i, '').replace(/[\s]*(?:pkr|rs\.?)\s*$/i, '')
    .replace(/[,\u066C\s]/g, '');
  if (!/^[-+]?\d+(?:\.\d+)?$/.test(folded)) return null;
  const n = Number(folded);
  return Number.isFinite(n) ? n : null;
}

/** Format an amount the way the app shows money (min-0 decimals). */
export function formatBigNameConfirmAmount(amount) {
  const n = typeof amount === 'number' && Number.isFinite(amount) ? Math.max(0, amount) : 0;
  return n.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function cappedText(value, cap) {
  const text = cleanBigNameConfirmText(value);
  if (isBigNamePlaceholder(text)) return '';
  return [...text].slice(0, cap).join('');
}

// The mohalla the line shows: the record's own mohalla first, the
// legacy area field second, 'Unassigned' when neither is recorded —
// the same order the payment defaults already use, so the line and
// the header above it never disagree about where the customer is.
export function bigNameConfirmMohalla(customer) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return BIG_NAME_CONFIRM_UNASSIGNED_MOHALLA;
  const mohalla = cappedText(customer.mohalla, BIG_NAME_CONFIRM_MOHALLA_CAP);
  if (mohalla) return mohalla;
  const area = cappedText(customer.area, BIG_NAME_CONFIRM_MOHALLA_CAP);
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
  if (bigNameArchived(customer)) return null;
  const customerId = canonicalBigNameId(customer.id);
  if (!customerId) return null;
  // A placeholder name is no name: the recorded customerName, when
  // present, is the name worth confirming.
  const name = cappedText(customer.name, BIG_NAME_CONFIRM_NAME_CAP)
    || cappedText(customer.customerName, BIG_NAME_CONFIRM_NAME_CAP);
  if (!name) return null;
  const duesFigure = bigNameConfirmFigure(duesRupees);
  const dues = duesFigure === null ? null : Math.max(0, duesFigure);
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
  const name = cappedText(line.name, BIG_NAME_CONFIRM_NAME_CAP);
  if (!name) return null;
  const mohalla = cappedText(line.mohalla, BIG_NAME_CONFIRM_MOHALLA_CAP);
  // Only a strictly-known, non-negative figure is shown: a forged
  // known flag or a negative figure never reads as settled dues.
  const duesShown = line.duesKnown === true
    && typeof line.dues === 'number' && Number.isFinite(line.dues) && line.dues >= 0;
  return { name, mohalla, duesShown, dues: duesShown ? line.dues : null };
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
