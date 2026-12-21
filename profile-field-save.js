// profile-field-save.js — per-field Save for the Customer Profile edit form.
//
// The profile edit form used to have exactly one save control ("Save
// profile") at the bottom, so saving one field (say the phone number)
// meant scrolling past ~69 fields and saving everything at once —
// including half-typed edits elsewhere. Each `.profile-field` now gets
// its own Save button on the same line as its control (wired in app.js);
// this module is the pure mapping behind those buttons.
//
// One input id maps to exactly one customer field key, matching the
// full-save patch in app.js field for field, so a per-field save goes
// through the same `updateCustomerProfile` validation and persistence
// as the full save. Nothing here reads or writes any store, bill,
// payment, visit, or lifecycle record — it only describes the patch.
//
// Deliberately NOT mapped (no per-field Save button):
// - saveProrataVoucherCheckbox / roundProrataCreditCheckbox /
//   roundProrataModeSelect: save options for the full save, not fields.
// - The contributor editor and the incident/uptime forms: separate
//   editors with their own save flows, not `.profile-field` labels.

export const PROFILE_FIELD_SAVE_MAP = Object.freeze({
  profileNameInput: 'name',
  nameUrduInput: 'nameUrdu',
  fatherOrReferenceNameInput: 'fatherOrReferenceName',
  searchAliasesInput: 'searchAliases',
  mohallaInput: 'mohalla',
  zoneInput: 'zone',
  upstreamCustomerInput: 'upstreamCustomerId',
  fiberZoneInput: 'fiberZone',
  feederHostCreditInput: 'feederHostCreditPKR',
  addressInput: 'address',
  customerNotesInput: 'notes',
  phoneInput: 'phone',
  whatsappPhoneInput: 'whatsappPhone',
  alternatePhoneInput: 'alternatePhone',
  prefersSmsCheckbox: 'prefersSms',
  preferredReceiptLangSelect: 'preferredReceiptLang',
  preferredReceiptChannelSelect: 'preferredReceiptChannel',
  cnicInput: 'cnic',
  ispProviderInput: 'ispProvider',
  serviceStatusInput: 'serviceStatus',
  preferredVisitWindowInput: 'preferredVisitWindow',
  connectionTypeInput: 'connectionType',
  pauseBillingCheckbox: 'paused',
  pauseStartDateInput: 'pauseStartDate',
  autoResumeDateInput: 'autoResumeDate',
  doNotSuspendUntilInput: 'doNotSuspendUntil',
  doNotSuspendReasonInput: 'doNotSuspendReason',
  packageSpeedInput: 'packageSpeed',
  monthlyPurchaseCostInput: 'monthlyPurchaseCost',
  monthlySellingAmountInput: 'monthlySellingAmount',
  seasonalRateInput: 'seasonalRatePKR',
  seasonalUntilMonthInput: 'seasonalUntilMonth',
  seasonalRestoreRateInput: 'restorePackageRatePKR',
  connectionDateInput: 'connectionDate',
  connectionFeeInput: 'connectionFee',
  routerModelInput: 'routerModel',
  routerPriceInput: 'routerPrice',
  fiberMetersInput: 'fiberMeters',
  splitterBoxIdInput: 'splitterBoxId',
  splitterPortInput: 'splitterPort',
  oltPonPortInput: 'oltPonPort',
  lastRxDbmInput: 'lastRxDbm',
  onuConnectorTypeInput: 'onuConnectorType',
  converterSideInput: 'customerConverterSide',
  poleNumberInput: 'poleNumber',
  boxLocationNoteInput: 'boxLocationNote',
  dropWireCoreColorInput: 'dropWireCoreColor',
  mediaConverterCostInput: 'mediaConverterCost',
  linemanInstallFeeInput: 'linemanInstallFee',
  // Polish #28 Phase D: any further install cost (optional) — the 70th
  // map key; the displayed counter moves 67 → 68 (Plan 513).
  otherInstallCostInput: 'otherInstallCost',
  installedByLinemanInput: 'installedByLineman',
  fiberPerMeterRateInput: 'fiberPerMeterRate',
  pppoeUsernameInput: 'pppoeUsername',
  pppoePasswordInput: 'pppoePassword',
  staticIpInput: 'staticIp',
  macAddressInput: 'macAddress',
  wifiSsidInput: 'wifiSsid',
  wifiPasswordInput: 'wifiPassword',
  routerAdminPortInput: 'routerAdminPort',
  routerAdminPasswordInput: 'routerAdminPassword',
  routerOwnershipInput: 'routerOwnership',
  mediaConverterOwnershipInput: 'mediaConverterOwnership',
  serialNumberInput: 'serialNumber',
  securityDepositInput: 'securityDeposit',
  residenceTypeInput: 'residenceType',
  landlordOrGuarantorNameInput: 'landlordOrGuarantorName',
  landlordPhoneInput: 'landlordPhone',
  expiryDateInput: 'expiryDate',
  cancellationDateInput: 'cancellationDate',
  packageChangeStaffNameInput: 'packageChangeStaffName',
});


// Canonical control-id / text helpers shared by the completion counter
// and the error jump, so all three read a control the same way. A
// forged id ('__proto__', 'constructor', an array that stringifies to
// a real id) never maps: only an own map key, reached after stripping
// bidi/invisible forge characters and trimming, or its case variant.
const PROFILE_FORGE_RE = /[\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufe00-\ufe0f\ufeff\u0640\u00ad\u061c]/g;
export function foldProfileFullwidth(text) {
  return typeof text === 'string'
    ? text.replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    : text;
}
export function safeProfileGet(raw, key) {
  try { return raw?.[key]; } catch { return undefined; }
}
const PROFILE_PLACEHOLDER_KEYS = new Set(['', 'na', 'none', 'null', 'undefined', 'unknown', 'tbd', 'nil', 'notset', 'notrecorded', 'نامعلوم']);
function profilePlaceholderKey(text) {
  return foldProfileFullwidth(String(text ?? '')).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, '');
}
// A compound placeholder ('N/A - unknown', 'none / tbd') is still a
// missing value; a real compound ('Dummy - Staff') never is. Only a
// spaced separator splits, so 'N/A' itself stays one placeholder word.
export function isProfileCompoundPlaceholderText(text) {
  if (typeof text !== 'string') return false;
  const parts = stripProfileForge(foldProfileFullwidth(text))
    .split(/\s*[-\u2013\u2014|,:;]\s*|\s+\/\s+/)
    .map((part) => profilePlaceholderKey(part)).filter(Boolean);
  return parts.length > 1 && parts.every((part) => PROFILE_PLACEHOLDER_KEYS.has(part));
}
export function isProfilePlaceholderText(text) {
  return typeof text === 'string'
    && (PROFILE_PLACEHOLDER_KEYS.has(profilePlaceholderKey(text))
      || isProfileCompoundPlaceholderText(text));
}
export function stripProfileForge(text) {
  return typeof text === 'string' ? text.replace(PROFILE_FORGE_RE, '') : text;
}
export function foldProfileDigits(text) {
  return typeof text === 'string'
    ? text.replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
        const code = ch.charCodeAt(0);
        const base = code >= 0xff10 ? 0xff10 : code >= 0x06f0 ? 0x06f0 : 0x0660;
        return String(code - base);
      })
    : text;
}
export function canonicalProfileFieldId(inputId) {
  if (typeof inputId !== 'string') return null;
  const cleaned = foldProfileFullwidth(stripProfileForge(inputId)).trim();
  if (Object.prototype.hasOwnProperty.call(PROFILE_FIELD_SAVE_MAP, cleaned)) return cleaned;
  // Case, separator and fullwidth variants (phone_input / phone.input /
  // fullwidth phoneInput) of a real control id still resolve to that
  // exact control; a forged prototype key never does (own map keys
  // only, compared folded). The stored customer id never changes.
  const fold = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const wanted = fold(cleaned);
  if (!wanted) return null;
  for (const id of Object.keys(PROFILE_FIELD_SAVE_MAP)) {
    if (fold(id) === wanted) return id;
  }
  return null;
}

// A checkbox state as a STORED/imported record carries it: true, 1
// and the true-words read true; everything else (including the
// string 'false') reads false. A live control is stricter — only a
// real boolean true is ticked (existing pin: checked 'true' saves
// false), so save/dirty-current/banner never use this reader.
export function profileCheckboxChecked(raw) {
  if (raw === true || raw === 1) return true;
  return typeof raw === 'string'
    && ['true', '1', 'yes', 'on', 'ہاں'].includes(
      foldProfileFullwidth(stripProfileForge(raw)).trim().toLowerCase());
}
export function isPlainProfileControl(control) {
  return !!control && typeof control === 'object' && !Array.isArray(control);
}
export function profileControlType(control) {
  const type = safeProfileGet(control, 'type');
  return typeof type === 'string'
    ? foldProfileFullwidth(stripProfileForge(type)).trim().toLowerCase() : '';
}
export function isProfileCheckbox(control) {
  return profileControlType(control) === 'checkbox';
}

// Build one single-field patch from a form control, or null when the
// control has no per-field save. `control` is duck-typed ({ type,
// value, checked }) so this stays testable without a DOM. Checkboxes
// save a boolean; every other control saves its raw value, exactly as
// the full save passes it to updateCustomerProfile (core trims and
// sanitises from there).
export function profileFieldSaveEntry(inputId, control) {
  const id = canonicalProfileFieldId(inputId);
  if (!id || !isPlainProfileControl(control)) return null;
  const key = PROFILE_FIELD_SAVE_MAP[id];
  if (isProfileCheckbox(control)) return { key, value: safeProfileGet(control, 'checked') === true };
  const rawValue = safeProfileGet(control, 'value');
  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
    // An unsafe/absurd integer (1e21) is damaged data, never a saved
    // figure; a safe figure saves exactly as before.
    if (Number.isInteger(rawValue) && !Number.isSafeInteger(rawValue)) return { key, value: '' };
    return { key, value: String(rawValue) };
  }
  if (typeof rawValue !== 'string') return { key, value: '' };
  // Bidi/invisible forge characters never belong in a saved field —
  // except a password, which is saved byte for byte as typed.
  const value = profileControlType(control) === 'password'
    ? rawValue
    : stripProfileForge(rawValue);
  // A compound placeholder typed/imported into a field is a missing
  // value, not a name to store; a single placeholder word and a real
  // compound save exactly as typed, a password byte for byte.
  if (profileControlType(control) !== 'password'
    && isProfileCompoundPlaceholderText(value)) return { key, value: '' };
  return { key, value };
}

// Plan 499 — Cancel means Close when nothing is unsaved.
//
// A per-field Save persists its field immediately, so "unsaved" here
// means "differs from the stored record" — NOT "differs from the
// values the form opened with" (that is the Plan 498 save-button
// baseline in ui-feedback.js, which still counts a per-field-saved
// value as changed). A field counts as dirty only when its current
// value differs from BOTH the stored record and the value the form
// opened with: the open-time value covers the derived pre-fills
// renderDetail writes (serviceStatus 'not-set', visit window
// 'anytime', connectionType 'residential', searchAliases joined with
// ', ', seasonal restore pre-filled with the applicable rate), which
// differ from the stored record on an untouched form. Closing never
// reverts a per-field-saved value: the stored record already holds
// it, so renderDetail re-renders it back unchanged.
//
// `controls` is an iterable of duck-typed controls ({ id, type,
// value, checked }); `openValues` maps control id to the duck-typed
// control captured when the form opened, or null when no snapshot
// exists (then dirty means "differs from the stored record" only —
// the safe direction, towards confirming). Controls with no map entry
// (save options, contributor editor, incident/uptime forms) are not
// profile fields and never count here.

// Current value of one control, in the same shape as its stored
// baseline: booleans for checkboxes, trimmed strings otherwise.
function profileFieldCurrentValue(control) {
  if (isProfileCheckbox(control)) return safeProfileGet(control, 'checked') === true;
  const rawValue = safeProfileGet(control, 'value');
  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) return String(rawValue);
  return typeof rawValue === 'string' ? rawValue.trim() : '';
}

// Stored value of one field, in the same shape: booleans stay
// booleans (an unset checkbox reads as false; an imported 'true'/1
// reads as true), arrays join the way the form renders them with
// blank/garbage entries dropped, everything else is a trimmed string.
function profileFieldStoredValue(raw, isCheckbox) {
  if (isCheckbox) return profileCheckboxChecked(raw);
  if (raw === null || raw === undefined) return '';
  if (Array.isArray(raw)) {
    let entries = [];
    try { entries = [...raw]; } catch { return ''; }
    return entries
      .filter((entry) => typeof entry === 'string' || (typeof entry === 'number' && Number.isFinite(entry)))
      .map((entry) => stripProfileForge(String(entry)).trim())
      .filter((entry) => entry !== '' && !isProfilePlaceholderText(entry))
      .join(', ');
  }
  if (typeof raw === 'object') return '';
  return String(raw).trim();
}

// Comparison shape for a non-password field: forge characters out,
// Urdu/Arabic-Indic/fullwidth digits folded to ASCII, whitespace
// collapsed — typing the same phone in Urdu digits, or a name with a
// double space, is not an unsaved edit. Passwords compare exactly
// (trim only): a double space or an Urdu digit in a password is a
// different password.
function profileFieldCompareText(text, isPassword) {
  const trimmed = String(text ?? '').trim();
  if (isPassword) return trimmed;
  return foldProfileDigits(foldProfileFullwidth(stripProfileForge(trimmed)))
    .replace(/\u066c/g, ',').replace(/\u066b/g, '.').replace(/\s+/g, ' ');
}

function profileFieldNumericValue(text) {
  // Plain, western-grouped or lakh-grouped decimal only, and never a
  // leading-zero string (a phone number is not a figure: 0300… must
  // not equal 300…). A currency mark the operator typed around the
  // same figure ('PKR 2,000', 'Rs. 2000/-') is still that figure.
  const bare = String(text).trim()
    .replace(/^(?:pkr|rs\.?)\s*/i, '')
    .replace(/\s*(?:\/-|pkr|rs\.?)\s*$/i, '');
  if (!/^[+-]?(0|[1-9]\d{0,2}(,\d{3})+|[1-9]\d?(,\d{2})*,\d{3}|[1-9]\d*)(\.\d+)?$/.test(bare)) return null;
  const value = Number(bare.replace(/,/g, ''));
  return Number.isFinite(value) ? value : null;
}

// One real calendar day in any hand-typed shape the stored record
// carries (ISO, dot/slash year-first, month-name, or an ISO datetime
// with a real clock and possible offset), as its ISO day; anything
// impossible or damaged is null, never a guessed day.
const PROFILE_MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function profileFieldCanonicalDay(text) {
  const value = String(text ?? '').trim();
  const realDay = (y, m, d) => {
    if (y < 1900 || y > 2199 || m < 1 || m > 12 || d < 1) return null;
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    if (d > [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
    || /^(\d{4})[./](\d{1,2})[./](\d{1,2})$/.exec(value);
  if (match) return realDay(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{4})-(\d{2})-(\d{2})[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?$/.exec(value);
  if (match) return realDay(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/.exec(value);
  if (match && PROFILE_MONTHS[match[2].slice(0, 3).toLowerCase()]) {
    return realDay(Number(match[3]), PROFILE_MONTHS[match[2].slice(0, 3).toLowerCase()], Number(match[1]));
  }
  match = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/.exec(value);
  if (match && PROFILE_MONTHS[match[1].slice(0, 3).toLowerCase()]) {
    return realDay(Number(match[3]), PROFILE_MONTHS[match[1].slice(0, 3).toLowerCase()], Number(match[2]));
  }
  return null;
}

function profileFieldValuesEqual(a, b, isPassword = false) {
  if (typeof a === 'boolean' || typeof b === 'boolean') return a === b;
  // A placeholder baseline ('unknown', fullwidth n/a, Urdu unknown)
  // is a missing value, not an unsaved edit against empty — but a
  // placeholder current value against an empty baseline stays dirty
  // (the derived 'not-set' pre-fill contract, Plan 499).
  if (!isPassword && String(b ?? '').trim() !== ''
    && isProfilePlaceholderText(String(b))
    && (String(a ?? '').trim() === '' || isProfilePlaceholderText(String(a)))) return true;
  const left = profileFieldCompareText(a, isPassword);
  const right = profileFieldCompareText(b, isPassword);
  if (left === right) return true;
  if (isPassword) return false;
  // The same real calendar day in a hand-typed shape (dot/slash,
  // month-name, or an ISO datetime with a real clock/offset) is not
  // an unsaved edit; an impossible day or offset never equals, so
  // the edit stays dirty, never hidden.
  const leftDay = profileFieldCanonicalDay(left);
  const rightDay = profileFieldCanonicalDay(right);
  if (leftDay && rightDay) return leftDay === rightDay;
  // The same figure typed grouped or with trailing zeros: 2,000 and
  // 2000.00 are the stored 2000, not an unsaved edit.
  const leftNumber = profileFieldNumericValue(left);
  const rightNumber = profileFieldNumericValue(right);
  return leftNumber !== null && rightNumber !== null && leftNumber === rightNumber;
}

export function dirtyProfileFieldKeys(customer, controls, openValues) {
  const dirty = [];
  const seen = new Set();
  let list = [];
  try {
    list = controls && typeof controls !== 'string'
      && typeof controls[Symbol.iterator] === 'function' ? [...controls] : [];
  } catch { list = []; }
  for (const control of list) {
    if (!isPlainProfileControl(control)) continue;
    const controlId = safeProfileGet(control, 'id');
    const id = canonicalProfileFieldId(controlId);
    if (!id) continue;
    const key = PROFILE_FIELD_SAVE_MAP[id];
    if (seen.has(key)) continue;
    const isCheckbox = isProfileCheckbox(control);
    const isPassword = profileControlType(control) === 'password';
    const current = profileFieldCurrentValue(control);
    if (profileFieldValuesEqual(current, profileFieldStoredValue(safeProfileGet(customer, key), isCheckbox), isPassword)) continue;
    let open;
    try {
      open = openValues instanceof Map
        ? (openValues.get(controlId) ?? openValues.get(id))
        : (safeProfileGet(openValues, controlId) ?? safeProfileGet(openValues, id));
    } catch { open = undefined; }
    if (open === undefined && openValues && typeof openValues === 'object') {
      // A snapshot keyed by a separator variant (profile_name_input)
      // is the same control's snapshot, exactly as the id itself folds.
      let entries = [];
      try {
        entries = openValues instanceof Map ? [...openValues.entries()] : Object.entries(openValues);
      } catch { entries = []; }
      for (const [snapId, snap] of entries) {
        if (canonicalProfileFieldId(snapId) === id) { open = snap; break; }
      }
    }
    // Only a real captured control snapshot can prove "unchanged since
    // open" — a garbage snapshot entry must never hide a real edit.
    if (isPlainProfileControl(open)
      && profileFieldValuesEqual(current, profileFieldCurrentValue(open), isPassword)) continue;
    seen.add(key);
    dirty.push(key);
  }
  return dirty;
}

export function hasUnsavedProfileEdits(customer, controls, openValues) {
  return dirtyProfileFieldKeys(customer, controls, openValues).length > 0;
}
