// Plan 235 (Plan 203-350) — Vehicle and fuel log for field visits.
//
// Field travel across 11 mohallas is a real running cost, but it is
// remembered loosely, so the owner cannot tell what a month of field
// visits actually cost in fuel or which vehicle did the most work.
// This module adds only the missing piece: one log entry per vehicle
// per refuelling or trip — the vehicle, the date, the fuel amount and
// cost as entered, the odometer reading if known, and the visits the
// entry covered.
//
// One log entry: the id, the vehicle, a strict calendar date, the
// fuel amount in litres as entered, the cost as entered, the odometer
// reading if known, and the visits covered.
//
// The fences, stated plainly:
//   - This records vehicle and fuel only. It is not the field visit
//     time and travel log (Plan 155), which records visit time, and
//     it is not the generator fuel log (Plan 135), which records fuel
//     for a generator: those modules are neither read nor rewritten
//     here, and this module imports nothing.
//   - An entry is never edited, only corrected by a dated follow-up
//     note. There is no edit function: only record, follow up, and
//     remove. A follow-up note never rewrites the vehicle, the date,
//     the fuel amount, the cost, the odometer, or the visits.
//   - Fuel entries per vehicle sum to a monthly total that matches
//     the entries listed for that month, and each entry names the
//     visits it covered.
//   - Recording fuel never changes any bill, payment, customer,
//     visit, or expense total by itself: the module takes no bill,
//     payment, customer, visit, or expense object in, edits none,
//     and returns none. It holds vehicle fuel entries only.
//   - Inputs are never mutated, and the module never reads storage,
//     the clock, the network, or the page.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function text(value) {
  return foldText(value);
}

// Typed/imported variants fold before any guard reads them: fullwidth
// (NFKC), tatweel and bidi/zero-width marks never smuggle a placeholder
// past the check, and whitespace runs collapse to one space.
function foldText(value) {
  return typeof value === 'string'
    ? value.normalize('NFKC').replace(/[\u0640\u00ad\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim()
    : '';
}
const PLACEHOLDER_KEYS = new Set(['unknown', 'na', 'none', 'null', 'undefined', 'tbd', 'notset', 'نامعلوم']);
function isPlaceholder(value) {
  const key = foldText(value).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
  return key === '' || PLACEHOLDER_KEYS.has(key);
}
function idKey(value) { return foldText(value).toLowerCase(); }


// Urdu/Arabic-Indic digits typed on a phone keyboard fold to ASCII so a
// date or amount is never refused only for its digit script.
function asciiDigits(value) {
  return String(value).normalize('NFKC')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) % 16))
    .replace(/\u066c/g, '').replace(/\u066b/g, '.');
}

function flagged(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string' && ['true', 'yes', 'on', 'y'].includes(foldText(value).toLowerCase());
}

// Strict decimal only: hex ('0x10'), exponent ('1e3'), boolean and
// array coercions are refused; comma-grouped typing ('1,000') and
// Urdu digits are accepted as the number the operator meant.
function decimal(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = asciiDigits(value).trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validVehicleFuelDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(asciiDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function normalizeMonth(value) {
  if (typeof value !== 'string') return null;
  const cleaned = asciiDigits(value.trim());
  const match = /^(\d{4})-(\d{2})$/.exec(cleaned);
  if (!match) return null;
  const month = Number(match[2]);
  return Number(match[1]) >= 1 && month >= 1 && month <= 12 ? cleaned : null;
}

function validMonth(value) {
  return normalizeMonth(value) !== null;
}

function cleanVisits(value) {
  const raw = Array.isArray(value) ? value : (typeof value === 'string' ? value.split(',') : []);
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const visit = text(item);
    const key = visit.toLowerCase();
    if (visit && !isPlaceholder(visit) && !seen.has(key)) {
      seen.add(key);
      out.push(visit);
    }
  }
  return out;
}

function cleanFollowUps(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const date = asciiDigits(text(item.date));
    const note = text(item.note);
    const key = `${date}\n${note.toLowerCase()}`;
    if (validVehicleFuelDate(date) && note && !isPlaceholder(note) && !seen.has(key)) {
      seen.add(key);
      out.push({ date, note });
    }
  }
  return out;
}

function cleanCostCents(entry) {
  if (Number.isInteger(entry.costCents) && entry.costCents >= 0) return entry.costCents;
  const cost = decimal(entry.cost);
  if (cost !== null && cost >= 0) return Math.round(cost * 100);
  return null;
}

function cleanEntry(entry) {
  try { return cleanEntryInner(entry); } catch { return null; }
}

function cleanEntryInner(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (flagged(entry.archived) || flagged(entry.deleted)) return null;
  const id = text(entry.id);
  const vehicle = text(entry.vehicle);
  const date = asciiDigits(text(entry.date));
  const fuel = decimal(entry.fuelLitres);
  if (!id || isPlaceholder(id) || !vehicle || isPlaceholder(vehicle) || !validVehicleFuelDate(date)) return null;
  if (fuel === null || fuel <= 0 || fuel > 100000) return null;
  const costCents = cleanCostCents(entry);
  if (costCents === null || costCents > 10000000000) return null;
  const visits = cleanVisits(entry.visits);
  if (!visits.length) return null;
  let odometer = null;
  if (entry.odometer !== undefined && entry.odometer !== null && entry.odometer !== '') {
    const reading = decimal(entry.odometer);
    if (reading === null || reading < 0 || reading > 10000000) return null;
    odometer = reading;
  }
  return {
    id,
    vehicle,
    date,
    fuelLitres: fuel,
    costCents,
    odometer,
    visits,
    followUps: cleanFollowUps(entry.followUps),
  };
}

export function normalizeVehicleFuelList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of list) {
    const clean = cleanEntry(entry);
    if (!clean || seen.has(idKey(clean.id))) continue;
    seen.add(idKey(clean.id));
    out.push(clean);
  }
  return out;
}

export function recordVehicleFuel(list, entry) {
  const clean = cleanEntry(entry);
  const base = normalizeVehicleFuelList(list);
  if (!clean) return base;
  if (base.some((item) => idKey(item.id) === idKey(clean.id))) return base;
  return [...base, clean];
}

export function removeVehicleFuel(list, id) {
  const target = text(id);
  return normalizeVehicleFuelList(list).filter((entry) => idKey(entry.id) !== idKey(target));
}

export function findVehicleFuel(list, id) {
  const target = text(id);
  return normalizeVehicleFuelList(list).find((entry) => idKey(entry.id) === idKey(target)) || null;
}

export function vehicleFuelSorted(list) {
  return normalizeVehicleFuelList(list).sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const va = a.vehicle.toLowerCase();
    const vb = b.vehicle.toLowerCase();
    if (va !== vb) return va < vb ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function vehicleFuelForVehicle(list, vehicle) {
  const needle = text(vehicle).toLowerCase();
  if (!needle) return vehicleFuelSorted(list);
  return vehicleFuelSorted(list).filter((entry) => entry.vehicle.toLowerCase().includes(needle));
}

export function vehicleFuelVehicles(list) {
  const seen = new Map();
  for (const entry of normalizeVehicleFuelList(list)) {
    const key = entry.vehicle.toLowerCase();
    if (!seen.has(key)) seen.set(key, entry.vehicle);
  }
  return [...seen.values()].sort((a, b) => {
    const la = a.toLowerCase();
    const lb = b.toLowerCase();
    return la < lb ? -1 : la > lb ? 1 : 0;
  });
}

export function vehicleFuelMonthlyEntries(list, vehicle, month) {
  const cleanMonth = normalizeMonth(month);
  if (!cleanMonth) return [];
  const target = text(vehicle).toLowerCase();
  return vehicleFuelSorted(list).filter((entry) => {
    return entry.date.slice(0, 7) === cleanMonth && (!target || entry.vehicle.toLowerCase() === target);
  });
}

export function vehicleFuelMonthlyTotal(list, vehicle, month) {
  if (!validMonth(month)) return null;
  const entries = vehicleFuelMonthlyEntries(list, vehicle, month);
  let fuelLitres = 0;
  let costCents = 0;
  for (const entry of entries) {
    fuelLitres += entry.fuelLitres;
    costCents += entry.costCents;
  }
  return { count: entries.length, fuelLitres: Math.round(fuelLitres * 1000) / 1000, costCents };
}

export function addVehicleFuelFollowUp(list, id, date, note) {
  const base = normalizeVehicleFuelList(list);
  const target = text(id);
  const followDate = asciiDigits(text(date));
  const followNote = text(note);
  if (!validVehicleFuelDate(followDate) || !followNote || isPlaceholder(followNote)) return base;
  return base.map((entry) => {
    if (idKey(entry.id) !== idKey(target)) return entry;
    const duplicate = entry.followUps.some(
      (item) => item.date === followDate && item.note.toLowerCase() === followNote.toLowerCase(),
    );
    if (duplicate) return entry;
    return { ...entry, visits: [...entry.visits], followUps: [...entry.followUps, { date: followDate, note: followNote }] };
  });
}

function moneyRs(costCents) {
  return (costCents / 100).toFixed(2);
}

export function vehicleFuelSummaryText(list) {
  const clean = normalizeVehicleFuelList(list);
  const vehicles = vehicleFuelVehicles(clean);
  let costCents = 0;
  let fuelLitres = 0;
  for (const entry of clean) {
    costCents += entry.costCents;
    fuelLitres += entry.fuelLitres;
  }
  const litres = Math.round(fuelLitres * 1000) / 1000;
  return `${clean.length} fuel entries across ${vehicles.length} vehicle${vehicles.length === 1 ? '' : 's'}: ${litres} litres, Rs. ${moneyRs(costCents)} in total.`;
}

export function vehicleFuelMonthlySummaryText(list, vehicle, month) {
  const total = vehicleFuelMonthlyTotal(list, vehicle, month);
  if (!total) return 'No monthly total: the month must be YYYY-MM.';
  const name = text(vehicle) || 'all vehicles';
  return `${name}, ${normalizeMonth(month)}: ${total.count} entries, ${total.fuelLitres} litres, Rs. ${moneyRs(total.costCents)}.`;
}

export function vehicleFuelText(entry) {
  const clean = cleanEntry(entry);
  if (!clean) return '';
  const odometer = clean.odometer === null ? 'Odometer not noted.' : `Odometer ${clean.odometer}.`;
  const visits = `Visits covered: ${clean.visits.join(', ')}.`;
  const followUps = clean.followUps.length
    ? ` Follow-ups: ${clean.followUps.map((item) => `${item.date}: ${item.note}`).join('; ')}.`
    : '';
  return `${clean.vehicle} on ${clean.date}: ${clean.fuelLitres} litres, Rs. ${moneyRs(clean.costCents)}. ${odometer} ${visits}${followUps}`;
}

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function vehicleFuelHtml(entry) {
  const clean = cleanEntry(entry);
  if (!clean) return '';
  return `<p>${esc(vehicleFuelText(clean))}</p>`;
}

export function vehicleFuelCsv(list) {
  const rows = [['id', 'vehicle', 'date', 'fuel litres', 'cost Rs', 'odometer', 'visits covered', 'follow-ups']];
  for (const entry of vehicleFuelSorted(list)) {
    rows.push([
      entry.id,
      entry.vehicle,
      entry.date,
      String(entry.fuelLitres),
      moneyRs(entry.costCents),
      entry.odometer === null ? '' : String(entry.odometer),
      entry.visits.join('; '),
      entry.followUps.map((item) => `${item.date}: ${item.note}`).join('; '),
    ]);
  }
  // A cell starting with = + - @ (or tab/CR) is a spreadsheet formula
  // when opened; a leading apostrophe keeps it plain text.
  const safe = (cell) => {
    const value = String(cell);
    return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  };
  return rows.map((row) => row.map((cell) => `"${safe(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
}

export function vehicleFuelFilename() {
  return 'vehicle-fuel-log.csv';
}
