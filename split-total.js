/*
 * Plan 533 — Split total, live on the form and on the confirm step.
 *
 * A split payment is two legs — leg 1 in the amount field, leg 2 in
 * the split block — and until this plan neither leg's input refreshed
 * anything live: the operator typed leg 2 and saw no total, no words,
 * no preview, and even the confirm summary listed the two legs
 * without ever adding them. This module is the total only: leg 1 +
 * leg 2, in PKR, as the operator reads it.
 *
 * Calculates ONLY. It posts nothing, reserves nothing, and changes no
 * bill, payment, or customer record by itself. It keeps no store: the
 * figures come from the two fields on the form, and the answer is
 * computed fresh on every render. The line text carries only the
 * module's own fixed words and figures the module itself formatted
 * from parsed numbers, so raw typed text never reaches any markup.
 *
 * What this module does NOT do: it never decides whether a split is
 * valid — leg recording, validation, and allocation stay exactly
 * where they are (SISP-121 split-tender-collect.js and the submit
 * handler). A leg figure that is missing or unusable contributes
 * nothing to the total; a negative figure contributes nothing
 * either, so a mistyped minus can never shrink the total below the
 * other leg.
 */


// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits fold to ASCII. Only a
// plain non-negative decimal figure is a leg: hex, exponent,
// boolean, array and object input never coerce into money.
function parseSplitFigure(value) {
  if (typeof value === 'bigint') value = Number(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > 1e12) return null;
    // A sub-paisa figure is damaged in every shape, number or text.
    return Math.abs(value * 100 - Math.round(value * 100)) > 1e-6 ? null : value;
  }
  if (typeof value !== 'string') return null;
  const folded = value.trim().normalize('NFKC')
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:rs\.?|pkr)$/i, '')
    .replace(/\u066c/g, '').replace(/\u066b/g, '.')
    .replace(/[,\s]/g, '');
  if (!/^\+?\d+(\.\d{1,2})?$/.test(folded)) return null;
  const n = Number(folded);
  return Number.isFinite(n) && n <= 1e12 ? n : null;
}

// PKR amounts use the app's min-0 decimals: whole rupees print with
// no decimals, a paisa figure prints only the decimals it has.
export function formatSplitTotalAmount(amount) {
  const value = parseSplitFigure(amount);
  if (value === null || value === 0) return '';
  return `PKR ${value.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

// One leg's figure as a usable number: a finite, non-negative figure
// in rupees. Null, undefined, blank, boolean, and non-numeric input
// contribute nothing — a leg not yet typed must never read as a
// negative or as a free payment — and neither does a negative figure.
export function splitTotalLegAmount(value) {
  const number = parseSplitFigure(value);
  return number === null ? 0 : number;
}

// The split total in rupees: leg 1 + leg 2, each as parsed above.
export function splitTotalAmount(leg1Amount, leg2Amount) {
  // Paisa-exact: 0.10 + 0.20 reads 0.3, never 0.30000000000000004.
  return Math.round((splitTotalLegAmount(leg1Amount) + splitTotalLegAmount(leg2Amount)) * 100) / 100;
}

// The line the operator reads, in plain words and figures: the split
// total, with the two legs named. '' while neither leg has a positive
// figure — the line stays hidden until there is something to show.
export function splitTotalLineText(leg1Amount, leg2Amount) {
  const total = splitTotalAmount(leg1Amount, leg2Amount);
  if (total <= 0) return '';
  return `Split total: ${formatSplitTotalAmount(total)} (leg 1 + leg 2)`;
}
