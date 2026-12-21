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
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\u00ad\u0640]/g, '')
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/\u066c/g, '')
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
// The largest figure a chip may fill: nine whole rupees digits,
// the same ceiling the amount keypad carries. A larger figure is
// a damaged record, never a price to fill or a label to print.
// Money also moves in whole paisa: a fraction of a paisa names no
// payable figure, so it fills nothing instead of a sub-paisa sum.
const QUICK_AMOUNT_MAX_RUPEES = 999999999;
function wholePaisaRupees(amount) {
  if (!Number.isFinite(amount) || amount <= 0 || amount > QUICK_AMOUNT_MAX_RUPEES) return null;
  const paisa = Math.round(amount * 100);
  if (paisa <= 0 || Math.abs(amount * 100 - paisa) > 1e-6) return null;
  return paisa / 100;
}
function finitePositiveRupees(value) {
  if (typeof value === 'number') return wholePaisaRupees(value);
  if (typeof value !== 'string') return null;
  // A currency word around an ungrouped figure names the same
  // rupees (Rs. 1500/-, 1500 روپے); a grouped or exponent spelling
  // stays refused exactly as before.
  const text = foldTypedDigits(value).trim()
    .replace(/^(?:pkr|rs\.?|روپے)\s*/i, '')
    .replace(/\s*(?:pkr|rs\.?|روپے|\/-)$/i, '')
    .replace(/\s*\/-$/, '');
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  return wholePaisaRupees(Number(text));
}
// A damaged record may throw on a plain field read; a throwing
// read is a missing figure, never a crash on the entry form.
function safeField(record, field) {
  try { return record?.[field]; } catch { return undefined; }
}
const QUICK_AMOUNT_PLACEHOLDERS = new Set([
  '', 'n/a', 'na', 'n.a.', 'unknown', 'tbd', '-', '--', '---', '...',
  '?', 'none', 'null', 'undefined', 'not set', 'not-set', 'unassigned',
  'نامعلوم', 'n.a',
]);
function isQuickAmountPlaceholder(value) {
  const text = foldTypedDigits(value).trim().toLowerCase();
  if (QUICK_AMOUNT_PLACEHOLDERS.has(text)) return true;
  const parts = text.split(/[/|,;]/).map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 && parts.every((part) => QUICK_AMOUNT_PLACEHOLDERS.has(part));
}

// A package name matches its catalogue entry by its letters and
// digits alone: case, spacing and the separator the operator
// happened to type ("5 Mbps - 200 GB", "5 Mbps, 200GB", the label's
// own slash, the id's hyphen) name the same package, and Urdu
// digits in the speed name the same figure as ASCII digits.
function normalizeKey(value) {
  // Only a plain string or number names a package: an object whose
  // text conversion throws (or a symbol) is a damaged record, never
  // a crash on the entry form and never a guessed match. Letters of
  // any script count, so an Urdu-script package name matches its
  // catalogue row exactly as a Latin one does; tatweel and vowel
  // marks are decoration and name nothing.
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return foldTypedDigits(String(value))
    .replace(/\u064a/g, '\u06cc').replace(/\u0649/g, '\u06cc')
    .replace(/\u0643/g, '\u06a9').replace(/\u0629/g, '\u06c1')
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670]/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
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
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return null;
  const selling = finitePositiveRupees(safeField(customer, 'monthlySellingAmount'));
  if (selling !== null) return selling;
  const rawSpeed = safeField(customer, 'packageSpeed');
  // A placeholder package names no package at all, even when a
  // catalogue row carries the same placeholder word as its label.
  if (typeof rawSpeed === 'string' && isQuickAmountPlaceholder(rawSpeed)) return null;
  const wanted = normalizeKey(rawSpeed);
  if (!wanted || !Array.isArray(catalogue)) return null;
  // A duplicated catalogue row whose price is damaged must not
  // shadow a later row for the same package with a usable price.
  for (let i = 0; i < catalogue.length; i += 1) {
    let entry;
    try { entry = catalogue[i]; } catch { continue; }
    if (!entry || typeof entry !== 'object') continue;
    if (normalizeKey(safeField(entry, 'label')) !== wanted
      && normalizeKey(safeField(entry, 'id')) !== wanted) continue;
    const price = finitePositiveRupees(safeField(entry, 'price'));
    if (price !== null) return price;
  }
  return null;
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
  const named = foldTypedDigits(type).trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (named === 'full' || named === 'fulldues') return finitePositiveRupees(safeField(safeFigures, 'fullDues'));
  if (named === 'package' || named === 'packageprice') return finitePositiveRupees(safeField(safeFigures, 'packagePrice'));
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
  const list = Array.isArray(entries) ? entries : [];
  const kept = [];
  for (let i = 0; i < list.length; i += 1) {
    let entry;
    // A damaged chip slot that throws on read is skipped, never a
    // crash that takes the whole chip row down with it.
    try { entry = list[i]; } catch { continue; }
    // A chip value may arrive as a typed string ("1000", Urdu
    // digits) from the row builder; it names the same rupees as
    // the numeric chip, so the two still dedupe to one.
    const value = entry ? finitePositiveRupees(safeField(entry, 'value')) : null;
    if (value !== null) {
      if (seen.has(value)) continue;
      seen.add(value);
    }
    kept.push(entry);
  }
  return kept;
}
