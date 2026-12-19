// Transaction quick amount buttons (Plan 391): one row of buttons on
// the transaction entry form that fills the amount field with the
// figure the button names — full dues, the package price, Rs 500,
// Rs 1,000 — and nothing else. A button fills only: it never posts
// the payment, and it never changes any bill, payment, or customer
// record by itself. The operator can change the filled amount
// freely afterwards, exactly as if it had been typed.
//
// The row already carried buttons for the full balance, the current
// month, 50%, and the round figures 1,000 / 1,500 / 2,000. This
// module adds only what was missing: the package price and Rs 500.
// The full-dues and Rs 1,000 buttons already existed and are left
// exactly as they were.
//
// The package price follows the same rule the profile header strip
// already uses: the customer's own monthly selling amount when it
// is a usable figure, otherwise the catalogue price of the package
// the customer is on, matched by label or id. A customer with no
// usable selling amount and no catalogue match has no package price
// at all — the button then fills nothing, and never guesses a
// figure. The catalogue is passed in by the caller, so this module
// reads no catalogue, page, storage, clock, or network itself.
//
// Money is rupees throughout, PKR only, never converted. Inputs
// are never mutated.
// Typed figures arrive from whichever keyboard the operator last
// used: Urdu digits (U+06F0..), Arabic-Indic digits (U+0660..) and
// full-width digits all name the same rupees as ASCII digits, and
// the Urdu decimal separator (U+066B) is the same dot. Invisible
// joiner/space characters ride along on pasted figures and name
// nothing, so they are dropped. Grouping commas and inner spaces
// stay rejected exactly as before: a grouped figure is not the
// plain typed amount these helpers read.
function foldTypedDigits(text) {
  return text
    .normalize('NFKC')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/\u066b/g, '.');
}

// A usable rupee figure: a finite number greater than zero, or a
// plain typed decimal string naming one. Anything else is "not a
// number", never a figure: null, undefined, blank, boolean, and
// every object shape (an array wrapping a figure, a date whose
// timestamp is a huge positive number, a symbol that would throw
// on conversion) resolve to null instead of filling the field.
// Hex, exponent and signed strings are not plain typed amounts
// either, so they never fill a figure they do not name.
function finitePositiveRupees(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = foldTypedDigits(value).trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

// A package name matches its catalogue entry by its letters and
// digits alone: case, spacing and the separator the operator
// happened to type ("5 Mbps - 200 GB", "5 Mbps, 200GB", the label's
// own slash, the id's hyphen) name the same package, and Urdu
// digits in the speed name the same figure as ASCII digits.
function normalizeKey(value) {
  return foldTypedDigits(String(value ?? ''))
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * The customer's package price in rupees, or null when it cannot be
 * known: the monthly selling amount when it is a finite positive
 * figure, otherwise the catalogue price of the package named by the
 * customer's package field (label or id, case- and space-insensitive).
 * A zero, negative, blank, or non-numeric selling amount never reads
 * as a price, and a package with no catalogue match has no price.
 */
export function packagePriceForCustomer(customer, catalogue) {
  if (!customer || typeof customer !== 'object') return null;
  const selling = finitePositiveRupees(customer.monthlySellingAmount);
  if (selling !== null) return selling;
  const wanted = normalizeKey(customer.packageSpeed);
  if (!wanted || !Array.isArray(catalogue)) return null;
  const plan = catalogue.find((entry) => entry
    && (normalizeKey(entry.label) === wanted || normalizeKey(entry.id) === wanted));
  return plan ? finitePositiveRupees(plan.price) : null;
}

/**
 * The amount a quick amount button fills, in rupees, or null when
 * the button names no usable figure. 'full' fills the full dues,
 * 'package' fills the package price, and a plain number names the
 * round figure itself ('500' fills 500). Anything else — a button
 * the caller handles another way, a zero or negative figure, a
 * missing figure — resolves to null, and the caller leaves the
 * amount field untouched.
 */
export function resolveQuickAmount(type, figures = {}) {
  const safeFigures = figures && typeof figures === 'object' ? figures : {};
  if (typeof type === 'number') return finitePositiveRupees(type);
  if (typeof type !== 'string' || type.trim() === '') return null;
  const named = foldTypedDigits(type).trim().toLowerCase();
  if (named === 'full') return finitePositiveRupees(safeFigures.fullDues);
  if (named === 'package') return finitePositiveRupees(safeFigures.packagePrice);
  return finitePositiveRupees(type);
}

/**
 * The label for the package-price button: the price in view when it
 * is known ("Package (Rs 2,000)"), plain words ("Package price")
 * when it is not, so the button never shows a figure it cannot fill.
 */
export function packageChipLabel(packagePrice) {
  const price = finitePositiveRupees(packagePrice);
  return price === null
    ? 'Package price'
    : `Package (Rs ${price.toLocaleString('en-PK')})`;
}

/**
 * Deduplicate quick-amount chips by the rupee value each one fills
 * (QC Step 2 polish, 2026-11-19): the entry form's row offers the same
 * figure under several labels — Full dues, Package and the bare
 * number can all be Rs 1,000 — so each value appears once, under
 * the first label in row order (Full dues beats Package beats the
 * bare number; Half dues beats the bare number). Only positive
 * finite values dedupe: a chip that fills nothing (null) keeps its
 * place — 'Full dues (Rs 0)' and 'Half dues (Rs 0)' are a display
 * question of their own, not a duplicate value. Pure: inputs are
 * never mutated, and the returned array is a new array.
 */
export function dedupeQuickAmountChips(entries = []) {
  const seen = new Set();
  return (Array.isArray(entries) ? entries : []).filter((entry) => {
    // A chip value may arrive as a typed string ("1000", Urdu
    // digits) from the row builder; it names the same rupees as
    // the numeric chip, so the two still dedupe to one.
    const value = entry ? finitePositiveRupees(entry.value) : null;
    if (value === null) return true;
    if (seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}
