// Plan 489 — full-dues and half-dues one-tap amount buttons for the
// Add payment screen: two buttons under the amount field on the
// Quick Collect form step — full dues, half dues. Each button fills
// the amount field with the figure it names and nothing else:
// tapping never posts the payment, and the filled amount stays
// freely editable afterwards, exactly as if it had been typed. The
// row only fills; it never changes any bill, payment, or customer
// record by itself.
//
// The one screen already carries its own row (Plan 430), and the
// form step's chip row already carries Full Balance and 50% — since
// Plan 521 those fill from the same Plan 429 full-dues default this
// module uses, half of it rounded to whole rupees, filling nothing
// when half works out to nothing; the entry chip row even reuses
// this module's figures function, so the rule is shared, not
// restated. This module is only the form step's pair: the full dues
// are the amount default the form already fills the field with
// (Plan 429 — every open bill plus unpaid manual baqaya, lifted to
// the full payable when ticket or boost charges are pending), and
// half dues are half of that, rounded to whole rupees.
//
// Figures come from the caller, never from storage, the page, the
// clock, or the network: the caller passes the amount default the
// form already computed. The buttons reuse the one screen's chip
// look (the same class), so no new style is introduced. Money is
// rupees throughout, PKR only, never converted. Inputs are never
// mutated.

// A usable rupee figure: a finite number greater than zero. A null,
// undefined, empty, or boolean figure is "not a number", never zero;
// a zero, negative, or non-numeric figure is not an amount either.
// Damaged-record guards (Dues picker JS batch): a figure typed or
// restored with Urdu/Arabic/fullwidth digits, thousands grouping, or
// zero-width/bidi padding reads as the amount it plainly names,
// while hex, scientific, array/object-coerced, placeholder, and
// sub-paisa figures are never amounts a chip may fill.

// Dues re-audit 2: stored/imported spellings rescue. Slash/dot/
// single-digit dates, tatweel/bracket/fullwidth canonical keys,
// compound placeholders, fallback fields and Rs/PKR amounts read
// plainly. Canonical exact values win first, ambiguous text
// refuses, pure Urdu is never a placeholder, a stored spelling is
// never rewritten, and strict public validators stay strict.
function foldFullwidthAscii(value) {
  return String(value).replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function unwrapText(value) {
  const raw = foldFullwidthAscii(String(value)).replace(/[\u0640\u00ad]/g, '').trim();
  const hadLead = /^[\[({]/.test(raw);
  const noLead = raw.replace(/^[\[({\s]+/, '');
  return (hadLead ? noLead.replace(/[\])}\s.\u06d4]+$/, '') : noLead.replace(/[.:\u06d4]+$/, '')).trim();
}
function isCompoundPlaceholder(value) {
  if (typeof value !== 'string') return false;
  const cleaned = unwrapText(value).toLowerCase();
  if (!cleaned) return true;
  const bad = new Set(['null', 'undefined', 'nan', 'none', 'na', 'unknown', 'tbd', '__proto__', 'constructor', 'prototype', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
  if (!/[\s\/\-–—|,;:]/.test(cleaned)) return bad.has(cleaned);
  const tokens = cleaned.replace(/n\/a/g, ' na ').split(/[\s\/\-–—|,;:]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((t) => bad.has(t));
}
function stripCurrency(value) {
  return foldFullwidthAscii(String(value)).trim()
    .replace(/^(?:rs\.?|pkr\.?|rupees?|\u20a8|\u0631\u0648\u067e\u06d2)\s*[:.]?\s*/i, '')
    .replace(/\s*(?:rs\.?|pkr\.?|rupees?|\u20a8|\u0631\u0648\u067e\u06d2)\s*[:.]?$/i, '').trim();
}
function canonicalDateText(value) {
  const s = unwrapText(value);
  return s.replace(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?=$|[T ])/,
    (m, y, mo, d) => `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`);
}

function foldDuesDigits(text) {
  return text.replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}

function finitePositiveRupees(value) {
  let amount = null;
  if (typeof value === 'number') {
    amount = value;
  } else if (typeof value === 'string') {
    const cleaned = stripCurrency(foldDuesDigits(value)
      .replace(/[\u200b\ufeff\u202a-\u202e\u2066-\u2069\u0640\u00ad]/g, '')
      .replace(/\u066c/g, ',')
      .replace(/\uff0c/g, ',')
      .replace(/[\u066b\uff0e]/g, '.')
      .replace(/\u00a0/g, ' ')
      .trim())
      .replace(/^(?:rs\.?|pkr\.?)\s*(?:\/-)?\s*/i, '')
      .replace(/\s*(?:rs\.?|pkr\.?)\s*(?:\/-)?$/i, '')
      .replace(/^\s*\/-\s*/, '')
      .replace(/\s*\/-$/, '')
      .replace(/^\+/, '')
      .replace(/\.$/, '');
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3}(?: \d{3})+|\d{1,2}(?: \d{2})* \d{3})(?:\.\d+)?$/.test(cleaned)) return null;
    amount = Number(cleaned.replace(/[, ]/g, ''));
  } else {
    return null;
  }
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (amount > Number.MAX_SAFE_INTEGER / 100) return null;
  const cents = amount * 100;
  if (Math.abs(cents - Math.round(cents)) > 1e-6) return null;
  return Math.round(cents) / 100;
}

/**
 * The two quick amounts for the Add payment form step, in rupees:
 * the full dues, and half the full dues (rounded to whole rupees).
 * Each is a positive finite figure or null when it cannot be known —
 * a zero, negative, blank, or non-numeric figure is never an amount,
 * and half of nothing is nothing.
 */
export function addPaymentDuesFigures(input = {}) {
  let full = null;
  try {
    if (input && typeof input === 'object' && !Array.isArray(input)) {
      full = finitePositiveRupees(input.fullDues);
      if (full === null) {
        for (const k of ['balanceDue', 'duesAmount', 'amountDue', 'amount', 'dues', 'full']) {
          full = finitePositiveRupees(input[k]);
          if (full !== null) break;
        }
      }
    }
  } catch { return { full: null, half: null }; }
  const half = full === null ? null : finitePositiveRupees(Math.round(full / 2));
  return { full, half };
}

// QC Modal Overhaul 2: addPaymentDuesButtonsHtml is DELETED with the
// row it rendered — the Full/Half chips live in the page now (the
// merged chip row), and the figures above are the module's only
// export. buttonLabel + formatRupees go with it: they served only
// the deleted Html export. The module header above still describes
// the shared figures rule (Plan 521), which is unchanged.
