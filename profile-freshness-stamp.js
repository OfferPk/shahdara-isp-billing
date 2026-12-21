// Customer profile data freshness stamp (Plan 375): one line on the
// profile showing when this profile was last checked, in plain words
// ("checked on <date>"), drawn from the latest per-field change or
// the latest verification tick. Display only: it reads the two records
// the profile already keeps and it syncs nothing; it never changes
// any bill, payment, or customer record by itself. A profile never
// touched shows "not checked yet" (Plan 514: one wording pair —
// "Checked on …" / "Not checked yet" — shared with the verification
// tick, so both signals answer "is this record current?" in the same
// words).
//
// Plan 514: the stamp also takes an optional `formatDate` function
// (a date string in, display text out — the app passes its humanDate)
// so the stamp and the tick share one date format. A null or empty
// `texts.heading` means the caller renders the one group heading
// itself: the stamp then carries no <h4> of its own, only its line.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

const PROFILE_FRESHNESS_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function cleanProfileFreshnessText(value) {
  if (typeof value !== 'string') return '';
  // Bidi overrides, zero-width marks and control characters never
  // belong in a stamp label; the Urdu ZWNJ joiner is kept.
  return value
    .replace(/[\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFE00-\uFE0F\uFEFF]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim();
}

function foldProfileFreshnessDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, ch => {
    const code = ch.codePointAt(0);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xFF10);
  });
}

const PROFILE_FRESHNESS_PLACEHOLDERS = new Set(['', '—', '–', 'na', 'null', 'none', 'nil', 'notset', 'unknown', 'undefined', 'false', 'true', 'nan', 'tbd', 'نامعلوم', 'کوئی نہیں']);

function isProfileFreshnessPlaceholder(text) {
  const base = (part) => PROFILE_FRESHNESS_PLACEHOLDERS.has(part.toLowerCase().replace(/[\s./_-]+/g, ''));
  if (base(text)) return true;
  // A compound placeholder ('n/a - unknown') is still no label/id.
  const parts = text.split(/\s*[-\u2013\u2014|,:;]\s*|\s+\/\s+/).filter(Boolean);
  return parts.length > 1 && parts.every(base);
}

function cleanProfileFreshnessKey(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  const key = foldProfileFreshnessDigits(value.normalize('NFKC'))
    .replace(/[\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFE00-\uFE0F\uFEFF]/g, '')
    .trim().toLowerCase().replace(/^(?:id|no\.?)(?:\s*[:#-]\s*|\s+)/, '');
  // Customer zero names nobody: a zero-keyed row never matches.
  if (/^0+(\.0+)?$/.test(key)) return '';
  // A placeholder id names no customer: it must never match a
  // placeholder-keyed change/tick row.
  if (isProfileFreshnessPlaceholder(key)) return '';
  // '#102', '102.' and '102.0' name customer 102 (matching only;
  // the stored ID itself is never rewritten).
  const bare = key.replace(/^#/, '').replace(/^(\d+)\.(0+)?$/, '$1');
  // A leading-zero numeric spelling is the same customer (001 is 1).
  return /^\d+$/.test(bare) ? bare.replace(/^0+(?=\d)/, '') : key;
}

/** A stored date with hand-typed Urdu/fullwidth digits folds to the
 * plain ISO day; anything else strict-invalid reads as no date. */
function cleanProfileFreshnessDate(value) {
  if (typeof value !== 'string') return '';
  const folded = foldProfileFreshnessDigits(value.normalize('NFKC'))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFE00-\uFE0F\uFEFF\u0640\u00AD\u061C]/g, '').trim()
    .replace(/^(\d{4})[/.](\d{2})[/.](\d{2})(?=$|[T ])/, '$1-$2-$3');
  if (isStrictProfileFreshnessDate(folded)) return folded;
  // A month-name day ('20 Dec 2026', 'Dec 20, 2026') is the same
  // strict day; an impossible one (31 Feb) stays no date.
  const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const named = /^(\d{1,2})[ .\/-]([a-z]{3,9})[ .\/-]?(\d{4})$/i.exec(folded)
    || (() => { const m = /^([a-z]{3,9})[ .-]+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})$/i.exec(folded);
      return m ? [m[0], m[2], m[1], m[3]] : null; })();
  if (named) {
    const month = months[named[2].slice(0, 3).toLowerCase()];
    if (month) {
      const iso = `${named[3]}-${String(month).padStart(2, '0')}-${String(Number(named[1])).padStart(2, '0')}`;
      return isStrictProfileFreshnessDate(iso) ? iso : '';
    }
  }
  // A stored datetime contributes its strict date part; an
  // impossible date inside one still reads as no date.
  const day = folded.slice(0, 10);
  const time = /^[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(folded.slice(10));
  return time && Number(time[1]) <= 23 && Number(time[2]) <= 59
    && (time[3] === undefined || Number(time[3]) <= 59)
    && isStrictProfileFreshnessDate(day) ? day : '';
}

/** The shared formatter is caller code: a throw, a blank or a
 * non-string result falls back to the plain ISO date. */
function formatProfileFreshnessDate(formatDate, date) {
  if (typeof formatDate !== 'function') return date;
  try {
    const shown = cleanProfileFreshnessText(formatDate(date));
    // A placeholder formatter result is no display date at all.
    return shown && !isProfileFreshnessPlaceholder(shown) ? shown : date;
  } catch {
    return date;
  }
}

function isProfileFreshnessLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function isStrictProfileFreshnessDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // An absurd year (9999, 0001) is a corrupt stored date, never a
  // freshness stamp to show.
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return false;
  let limit = PROFILE_FRESHNESS_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isProfileFreshnessLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function escapeProfileFreshnessHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/**
 * The latest strict date of any field change recorded for one
 * customer. The raw list is scanned as given: entries with another
 * customer, or without a strict date, are ignored. Empty when the
 * customer has no dated change.
 */
export function latestFieldChangeDateForCustomer(changes, customerId) {
  const key = cleanProfileFreshnessKey(customerId);
  if (!key || !Array.isArray(changes)) return '';
  let latest = '';
  for (const entry of changes) {
    if (!entry || typeof entry !== 'object') continue;
    // A throwing getter on one row skips that row, never the stamp.
    let entryId, entryDate;
    try { entryId = entry.customerId; entryDate = entry.date; } catch { continue; }
    if (cleanProfileFreshnessKey(entryId) !== key) continue;
    const date = cleanProfileFreshnessDate(entryDate);
    if (!date) continue;
    if (!latest || date > latest) latest = date;
  }
  return latest;
}

/**
 * The strict verified date of the verification tick recorded for one
 * customer, or '' when the profile has no tick. Only one tick exists
 * per profile, so there is no latest-of-many to pick.
 */
export function latestVerificationDateForCustomer(ticks, customerId) {
  const key = cleanProfileFreshnessKey(customerId);
  if (!key || !Array.isArray(ticks)) return '';
  let latest = '';
  for (const tick of ticks) {
    if (!tick || typeof tick !== 'object') continue;
    let tickId, tickDate;
    try { tickId = tick.customerId; tickDate = tick.verifiedDate; } catch { continue; }
    if (cleanProfileFreshnessKey(tickId) !== key) continue;
    const date = cleanProfileFreshnessDate(tickDate);
    if (date && (!latest || date > latest)) latest = date;
  }
  return latest;
}

/**
 * The freshness of one profile: the later of the latest field-change
 * date and the latest verification-tick date. `source` names which
 * record the date came from ('change' or 'verification'); on a tie
 * the verification wins, because a deliberate check beats an edit
 * made the same day. Both empty when the profile was never touched.
 */
export function profileFreshnessForCustomer(changes, ticks, customerId) {
  const changeDate = latestFieldChangeDateForCustomer(changes, customerId);
  const verificationDate = latestVerificationDateForCustomer(ticks, customerId);
  if (!changeDate && !verificationDate) return { date: '', source: '' };
  if (verificationDate && (!changeDate || verificationDate >= changeDate)) {
    return { date: verificationDate, source: 'verification' };
  }
  return { date: changeDate, source: 'change' };
}

const PROFILE_FRESHNESS_DEFAULT_TEXTS = {
  heading: 'Profile freshness',
  checkedOn: 'Checked on {date}.',
  neverChecked: 'Not checked yet.',
};

/**
 * The stamp in plain words: "Checked on <date>." or "Not checked
 * yet." `freshness` is the object profileFreshnessForCustomer
 * returns; `texts` carries the heading, the checked-on template
 * (with a {date} placeholder) and the never-checked line in the
 * app's current language. Plain defaults apply when a text is
 * missing. `formatDate` is an optional function mapping the ISO
 * date to display text (Plan 514: the app passes humanDate so the
 * stamp and the tick share one date format); without it the plain
 * ISO date is shown.
 */
function cleanProfileFreshnessLabels(texts) {
  const raw = texts && typeof texts === 'object' && !Array.isArray(texts) ? texts : {};
  // A throwing label getter falls back to the default label.
  const get = (key) => { try { return raw[key]; } catch { return undefined; } };
  const supplied = { heading: get('heading'), checkedOn: get('checkedOn'), neverChecked: get('neverChecked') };
  const headingText = cleanProfileFreshnessText(supplied.heading);
  const heading = supplied.heading === null || supplied.heading === ''
    || (typeof supplied.heading === 'string' && !headingText)
    ? ''
    : headingText && !isProfileFreshnessPlaceholder(headingText) ? headingText : PROFILE_FRESHNESS_DEFAULT_TEXTS.heading;
  const checkedOn = cleanProfileFreshnessText(supplied.checkedOn);
  const neverChecked = cleanProfileFreshnessText(supplied.neverChecked);
  return {
    heading,
    // A template without the placeholder would hide the date, a
    // placeholder label is no label, and a non-string label would
    // print as object junk — defaults win.
    checkedOn: checkedOn.includes('{date}') && !isProfileFreshnessPlaceholder(checkedOn.replace('{date}', '').trim())
      ? checkedOn : PROFILE_FRESHNESS_DEFAULT_TEXTS.checkedOn,
    neverChecked: neverChecked && !isProfileFreshnessPlaceholder(neverChecked)
      ? neverChecked : PROFILE_FRESHNESS_DEFAULT_TEXTS.neverChecked,
  };
}

export function profileFreshnessStampText(freshness, texts, formatDate) {
  const labels = cleanProfileFreshnessLabels(texts);
  let rawDate; try { rawDate = freshness && typeof freshness === 'object' ? freshness.date : ''; } catch { rawDate = ''; }
  const date = cleanProfileFreshnessDate(rawDate);
  if (!date) return labels.neverChecked;
  const displayDate = formatProfileFreshnessDate(formatDate, date);
  return labels.checkedOn.replaceAll('{date}', () => displayDate);
}

/**
 * The stamp line on the profile: the heading plus "checked on
 * <date>" with the date emphasised, or the "not checked yet" line
 * when the profile was never touched. Labels come from the caller;
 * plain defaults apply when a label is missing. All text is
 * escaped, so a stored value can never break the markup.
 * `formatDate` is the optional shared date formatter (Plan 514).
 * A null or empty `texts.heading` renders the section with no
 * <h4> — the caller renders the one group heading itself (Plan
 * 514); the section keeps its class and its aria-label, which
 * falls back to the default heading.
 */
export function profileFreshnessStampHtml(customer, changes, ticks, texts, formatDate) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return '';
  let customerId; try { customerId = customer.id; } catch { return ''; }
  if (!cleanProfileFreshnessKey(customerId)) return '';
  const labels = cleanProfileFreshnessLabels(texts);
  const heading = labels.heading === '' ? '' : escapeProfileFreshnessHtml(labels.heading);
  const ariaLabel = heading || escapeProfileFreshnessHtml(PROFILE_FRESHNESS_DEFAULT_TEXTS.heading);
  const headingHtml = heading ? `<h4>${heading}</h4>` : '';
  const freshness = profileFreshnessForCustomer(changes, ticks, customerId);
  if (!freshness.date) {
    return `<section class="profile-freshness-stamp" aria-label="${ariaLabel}">${headingHtml}<p class="dfs-stamp dfs-none">${escapeProfileFreshnessHtml(labels.neverChecked)}</p></section>`;
  }
  const displayDate = formatProfileFreshnessDate(formatDate, freshness.date);
  const dateHtml = `<strong>${escapeProfileFreshnessHtml(displayDate)}</strong>`;
  const line = escapeProfileFreshnessHtml(labels.checkedOn).replaceAll('{date}', () => dateHtml);
  return `<section class="profile-freshness-stamp" aria-label="${ariaLabel}">${headingHtml}<p class="dfs-stamp">${line}</p></section>`;
}
