// Chief idea 2027-01-02 (11:01 hourly, Gemini HAAN): Ghar-wiring
// vs fiber fault alag ginti board — complaint band karte waqt asal
// wajah (ghar router/wiring, drop fiber, main fiber, bijli) sirf
// aggregate ginti mein, taake visit asal wajah par lage aur bar bar
// fault wali wajah pehle nazar aaye. Board par zaati customer data
// KABHI nahi: na naam, na phone, na account, na raqam — sirf wajah,
// ginti aur feesad. Wajah record na ho to imaandari se "not
// recorded" ginti alag, andaza kabhi nahi. Ye module sirf parhta
// hai, record nahi badalta.
export const FAULT_CAUSES = ['home', 'drop', 'main', 'power'];

export function canonicalFaultCause(value) {
  if (typeof value !== 'string') return '';
  const key = value.trim().toLowerCase().replace(/[\s_-]+/g, '');
  const aliases = {
    home: 'home', homerouterwiring: 'home', routerwiring: 'home', ghar: 'home',
    drop: 'drop', dropfiber: 'drop', dropfibre: 'drop',
    main: 'main', mainfiber: 'main', mainfibre: 'main',
    power: 'power', bijli: 'power', electricity: 'power',
  };
  return aliases[key] ?? '';
}

function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function text(value) { return typeof value === 'string' ? value.trim() : ''; }
function monthOf(value) {
  const m = /^(\d{4})-(\d{2})-\d{2}T\d{2}:\d{2}/.exec(text(value));
  return m ? `${m[1]}-${m[2]}` : '';
}
function prevMonth(month) {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return '';
  let year = Number(m[1]); let mon = Number(m[2]) - 1;
  if (mon < 1) { mon = 12; year -= 1; }
  return `${year}-${String(mon).padStart(2, '0')}`;
}

/**
 * Aggregate-only board from complaint records. Only Resolved
 * complaints count (wajah band karte waqt likhi jati hai); open
 * complaints ki wajah abhi maloom nahi, is liye woh ginti mein nahi.
 * Duplicate complaint id ek hi baar ginna jata hai (pehli row).
 */
export function buildFaultCauseBoard(complaints = [], referenceDate = new Date()) {
  const ref = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate : new Date();
  // resolvedAt Pakistan waqt mein likha jata hai, is liye mahina bhi
  // Pakistan waqt ka — phone kahin bhi ho, ginti ek hi rahe.
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit',
  }).formatToParts(ref).filter((x) => x.type !== 'literal').map((x) => [x.type, x.value]));
  const month = `${parts.year}-${parts.month}`;
  const previous = prevMonth(month);
  const counts = Object.fromEntries(FAULT_CAUSES.map((c) => [c, { month: 0, previous: 0, total: 0 }]));
  let unrecordedMonth = 0; let unrecordedTotal = 0; let resolvedMonth = 0; let resolvedTotal = 0;
  const seen = new Set();
  for (const row of Array.isArray(complaints) ? complaints : []) {
    if (!row || typeof row !== 'object') continue;
    if (text(row.status).toLowerCase() !== 'resolved') continue;
    const id = text(row.id).toUpperCase();
    if (id) { if (seen.has(id)) continue; seen.add(id); }
    const cause = canonicalFaultCause(row.faultCause);
    const resolvedMonthKey = monthOf(row.resolvedAt);
    resolvedTotal += 1;
    if (resolvedMonthKey === month) resolvedMonth += 1;
    if (!cause) {
      unrecordedTotal += 1;
      if (resolvedMonthKey === month) unrecordedMonth += 1;
      continue;
    }
    counts[cause].total += 1;
    if (resolvedMonthKey === month) counts[cause].month += 1;
    if (resolvedMonthKey === previous) counts[cause].previous += 1;
  }
  const recordedMonth = FAULT_CAUSES.reduce((sum, c) => sum + counts[c].month, 0);
  const rows = FAULT_CAUSES.map((cause) => ({
    cause,
    month: counts[cause].month,
    previous: counts[cause].previous,
    delta: counts[cause].month - counts[cause].previous,
    total: counts[cause].total,
    share: recordedMonth > 0 ? Math.round((counts[cause].month * 100) / recordedMonth) : 0,
    repeatFirst: false,
  })).sort((a, b) => b.month - a.month || b.total - a.total
    || FAULT_CAUSES.indexOf(a.cause) - FAULT_CAUSES.indexOf(b.cause));
  // Bar bar fault wali wajah pehle: is mahine sab se zyada wali
  // (kam az kam 2) par nishan, taake visit/samaan usi hisaab se ho.
  if (rows[0] && rows[0].month >= 2) rows[0].repeatFirst = true;
  return {
    month, previousMonth: previous, rows,
    summary: {
      resolvedMonth, resolvedTotal, recordedMonth,
      unrecordedMonth, unrecordedTotal,
      topCause: rows[0] && rows[0].month > 0 ? rows[0].cause : '',
    },
  };
}

const CAUSE_COLOR = { home: '#d97706', drop: '#2563eb', main: '#dc2626', power: '#7c3aed' };

export function faultCauseBoardHtml(view, labels = {}) {
  const label = (key, fallback) => text(labels?.[key]) || fallback;
  const rows = Array.isArray(view?.rows) ? view.rows : [];
  if (!view?.summary?.resolvedTotal) {
    return `<p class="empty-state">${escapeHtml(label('empty', 'No resolved complaint yet.'))}</p>`;
  }
  const causeLabel = {
    home: label('home', 'Home router / wiring'),
    drop: label('drop', 'Drop fiber'),
    main: label('main', 'Main fiber'),
    power: label('power', 'Power / electricity'),
  };
  const body = rows.map((row) => {
    const pct = Math.min(100, Math.max(0, row.share || 0));
    const delta = row.delta > 0 ? `+${row.delta}` : String(row.delta);
    const figure = `<bdi>${row.month}</bdi> ${escapeHtml(label('thisMonth', 'this month'))}`
      + ` · <bdi>${pct}%</bdi>`
      + ` · ${escapeHtml(label('allTime', 'all time'))} <bdi>${row.total}</bdi>`
      + ` · ${escapeHtml(label('vsPrev', 'vs last month'))} <bdi>${delta}</bdi>`
      + `${row.repeatFirst ? ` · <strong>${escapeHtml(label('repeatFirst', 'Repeat fault — check first'))}</strong>` : ''}`;
    const bar = row.month > 0
      ? `<div role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${escapeHtml(causeLabel[row.cause] ?? row.cause)}" style="height:8px;background:rgba(127,127,127,.25);overflow:hidden;margin-top:4px"><div style="width:${pct}%;height:8px;background:${CAUSE_COLOR[row.cause] ?? '#94a3b8'}"></div></div>`
      : '';
    return `<div class="ds-stack-item"><strong>${escapeHtml(causeLabel[row.cause] ?? row.cause)}</strong> — ${figure}${bar}</div>`;
  }).join('');
  const unrecorded = view.summary.unrecordedTotal > 0
    ? `<p class="ds-note-text">${escapeHtml(label('unrecorded', 'Cause not recorded'))}: <bdi>${view.summary.unrecordedMonth}</bdi> ${escapeHtml(label('thisMonth', 'this month'))} · <bdi>${view.summary.unrecordedTotal}</bdi> ${escapeHtml(label('allTime', 'all time'))}</p>`
    : '';
  const hint = view.summary.topCause
    ? `<p class="ds-note-text">${escapeHtml(label(`hint_${view.summary.topCause}`, ''))}</p>` : '';
  return `<p class="ds-note-text">${escapeHtml(label('note', 'Aggregate counts only — no customer name, phone, account or amount here.'))}</p>${body}${unrecorded}${hint}`;
}
