// Plan 237 (Plan 203-350) — Contractor visit record.
//
// Outside technicians are called in for specialist work, but their
// visits leave no record, so nobody can later say who came, what
// they did, or what they were paid to do. This module adds only
// the missing piece: one record per contractor visit — the
// contractor name, the date, the job, the customer or segment,
// the work done in plain words, and the charge if any.
//
// The fences, stated plainly:
//   - This covers outside technicians only. It does not replace
//     the field safety note (Plan 153), the on-call rota
//     (Plan 154), or the field handover note (Plan 160): those
//     modules are neither read nor rewritten here, and this
//     module imports nothing.
//   - A record is never edited, only followed by a dated
//     correction note. There is no edit function: only record,
//     correct, and remove. A correction never rewrites the
//     contractor, the date, the job, the customer or segment,
//     the work done, or the charge.
//   - Contractor visits list by contractor and by date, and
//     each visit names its job and its segment or customer:
//     a visit with no job, or with neither a customer nor a
//     segment, is refused.
//   - Recording a visit never changes any bill, payment,
//     customer, fault, or staff record by itself: the module
//     takes no bill, payment, customer, fault, or staff object
//     in, edits none, and returns none. Customers, segments,
//     and jobs arrive as plain text, and a charge is only a
//     recorded figure, never a posted payment.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function asciiDigits(value) {
  return String(value ?? '').replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => {
    const code = ch.codePointAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function idText(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? String(value) : '';
  return text(value);
}

function nameKey(value) {
  return text(value).replace(/\s+/g, ' ').toLowerCase();
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validContractorVisitDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(asciiDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function chargeCentsOf(raw) {
  if (raw.chargeCents !== null && raw.chargeCents !== undefined) {
    if (Number.isSafeInteger(raw.chargeCents) && raw.chargeCents >= 0) return raw.chargeCents;
    // Stored cents sometimes round-trip as text (Urdu digits ok).
    if (typeof raw.chargeCents === 'string' && /^\d+$/.test(asciiDigits(raw.chargeCents.trim()))) {
      const cents = Number(asciiDigits(raw.chargeCents.trim()));
      if (Number.isSafeInteger(cents)) return cents;
    }
    return null;
  }
  let rupees = null;
  if (typeof raw.charge === 'number' && Number.isFinite(raw.charge) && raw.charge >= 0
    && Math.abs(raw.charge * 100 - Math.round(raw.charge * 100)) < 1e-9) {
    // More than 2 decimals would round up and invent paisa.
    rupees = raw.charge;
  } else if (typeof raw.charge === 'string' && raw.charge.trim() !== '') {
    // Plain decimal only (Urdu digits ok): hex/exponent invent a
    // charge; grouped 3,000 and decimal-comma 3000,50 both read true.
    let str = asciiDigits(raw.charge.trim()).replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s+/g, '');
    if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(str)) str = str.replace(/,/g, '');
    else if (/^\d+,\d{1,2}$/.test(str)) str = str.replace(',', '.');
    if (/^\d+(\.\d{1,2})?$/.test(str)) rupees = Number(str);
  }
  if (rupees === null) return null;
  const cents = Math.round(rupees * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function cleanCorrection(raw, visitDate) {
  if (!raw || typeof raw !== 'object') return null;
  const date = asciiDigits(text(raw.date));
  const note = text(raw.note).replace(/\s+/g, ' ');
  if (!validContractorVisitDate(date) || !note) return null;
  // A correction cannot predate the visit it corrects.
  if (visitDate && date < visitDate) return null;
  return { date, note };
}

function normalizeVisit(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.deleted === true || raw.archived === true) return null;
  const id = idText(raw.id);
  const contractor = text(raw.contractor).replace(/\s+/g, ' ');
  const date = asciiDigits(text(raw.date));
  const job = text(raw.job).replace(/\s+/g, ' ');
  const customer = text(raw.customer).replace(/\s+/g, ' ');
  const segment = text(raw.segment).replace(/\s+/g, ' ');
  const workDone = text(raw.workDone).replace(/\s+/g, ' ');
  if (!id || !contractor || !validContractorVisitDate(date)) return null;
  if (!job || (!customer && !segment) || !workDone) return null;
  const seenCorrections = new Set();
  const corrections = Array.isArray(raw.corrections)
    ? raw.corrections.map((c) => cleanCorrection(c, date)).filter((c) => {
      if (!c) return false;
      const key = `${c.date}|${c.note.toLowerCase()}`;
      if (seenCorrections.has(key)) return false;
      seenCorrections.add(key);
      return true;
    })
    : [];
  return { id, contractor, date, job, customer, segment, workDone, chargeCents: chargeCentsOf(raw), corrections };
}

export function normalizeContractorVisitList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const visit = normalizeVisit(raw);
    if (visit && !seen.has(visit.id)) {
      seen.add(visit.id);
      out.push(visit);
    }
  }
  return out;
}

export function recordContractorVisit(list, raw) {
  const clean = normalizeContractorVisitList(list);
  const visit = normalizeVisit(raw);
  if (!visit) return clean;
  if (clean.some((item) => item.id === visit.id)) return clean;
  // Double-submit (new id, same contractor/date/job/target/work/
  // charge) is one visit, not a second charge.
  const keyOf = (v) => [nameKey(v.contractor), v.date, nameKey(v.job), nameKey(v.customer),
    nameKey(v.segment), nameKey(v.workDone), String(v.chargeCents)].join('|');
  if (clean.some((item) => keyOf(item) === keyOf(visit))) return clean;
  return [...clean, visit];
}

export function removeContractorVisit(list, id) {
  const clean = normalizeContractorVisitList(list);
  const wanted = idText(id);
  if (!wanted) return clean;
  return clean.filter((item) => item.id !== wanted);
}

export function findContractorVisit(list, id) {
  const clean = normalizeContractorVisitList(list);
  const wanted = idText(id);
  return clean.find((item) => item.id === wanted) || null;
}

export function contractorVisitsSorted(list) {
  const clean = normalizeContractorVisitList(list);
  return [...clean].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const ca = a.contractor.toLowerCase();
    const cb = b.contractor.toLowerCase();
    if (ca !== cb) return ca < cb ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function contractorVisitsForContractor(list, contractor) {
  const wanted = nameKey(contractor);
  if (!wanted) return contractorVisitsSorted(list);
  return contractorVisitsSorted(list).filter((item) => nameKey(item.contractor).includes(wanted));
}

export function contractorVisitsOnDate(list, date) {
  const wanted = asciiDigits(text(date));
  if (!validContractorVisitDate(wanted)) return [];
  return contractorVisitsSorted(list).filter((item) => item.date === wanted);
}

export function contractorVisitContractors(list) {
  const clean = normalizeContractorVisitList(list);
  const seen = new Map();
  for (const item of clean) {
    const key = nameKey(item.contractor);
    if (!seen.has(key)) seen.set(key, item.contractor);
  }
  return [...seen.values()].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}

export function addContractorVisitCorrection(list, id, date, note) {
  const base = normalizeContractorVisitList(list);
  const target = idText(id);
  const correctionDate = asciiDigits(text(date));
  const correctionNote = text(note).replace(/\s+/g, ' ');
  if (!validContractorVisitDate(correctionDate) || !correctionNote) return base;
  return base.map((item) => {
    if (item.id !== target) return item;
    if (correctionDate < item.date) return item;
    if (item.corrections.some((c) => c.date === correctionDate
      && c.note.toLowerCase() === correctionNote.toLowerCase())) return item;
    return { ...item, corrections: [...item.corrections, { date: correctionDate, note: correctionNote }] };
  });
}

function moneyRs(chargeCents) {
  return (chargeCents / 100).toFixed(2);
}

export function contractorVisitSummaryText(list) {
  const clean = normalizeContractorVisitList(list);
  const contractors = contractorVisitContractors(clean);
  return `${clean.length} contractor visit${clean.length === 1 ? '' : 's'} from ${contractors.length} contractor${contractors.length === 1 ? '' : 's'}.`;
}

export function contractorVisitText(visit) {
  const clean = normalizeVisit(visit);
  if (!clean) return '';
  const target = clean.customer && clean.segment
    ? `customer ${clean.customer}, segment ${clean.segment}`
    : clean.customer
      ? `customer ${clean.customer}`
      : `segment ${clean.segment}`;
  const charge = clean.chargeCents === null ? 'No charge noted.' : `Charge Rs. ${moneyRs(clean.chargeCents)}.`;
  const corrections = clean.corrections.length
    ? ` Corrections: ${clean.corrections.map((item) => `${item.date}: ${item.note}`).join('; ')}`
    : '';
  return `${clean.contractor} on ${clean.date}: job ${clean.job} for ${target}. Work done: ${clean.workDone} ${charge}${corrections}`;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function contractorVisitHtml(visit) {
  const clean = normalizeVisit(visit);
  if (!clean) return '';
  return `<p>${esc(contractorVisitText(clean))}</p>`;
}

export function contractorVisitCsv(list) {
  const rows = [['id', 'contractor', 'date', 'job', 'customer', 'segment', 'work done', 'charge Rs', 'corrections']];
  for (const visit of contractorVisitsSorted(list)) {
    rows.push([
      visit.id,
      visit.contractor,
      visit.date,
      visit.job,
      visit.customer,
      visit.segment,
      visit.workDone,
      visit.chargeCents === null ? '' : moneyRs(visit.chargeCents),
      visit.corrections.map((item) => `${item.date}: ${item.note}`).join('; '),
    ]);
  }
  return rows.map((row) => row.map((cell) => {
    let str = String(cell);
    if (/^[=+\-@\t\r]/.test(str.trimStart())) str = `'${str}`;
    return `"${str.replace(/"/g, '""')}"`;
  }).join(',')).join('\n');
}

export function contractorVisitFilename() {
  return 'contractor-visits.csv';
}
