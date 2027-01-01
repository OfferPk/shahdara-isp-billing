// Chief idea 2027-01-01 (22:01 hourly): Mohalla-wise wasooli
// raftaar board — har mohallay mein due ke muqablay wasool shuda
// raqam sirf aggregate feesad mein, sust mohalla sab se oopar
// taake reminder wahi pehle jaye. Zaati customer data board par
// NAHI: na naam, na raqam, sirf mohalla aur feesad. Hisaab wohi
// calculateMohallaBars wala ek sach hai (is mahine wasool banam
// baqi due, allocation engine se); ye module sirf tartib, band
// aur reminder-pehle nishan lagata hai, record nahi badalta.
function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}
function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const cents = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

export function buildMohallaWasooliBoard(summary = {}) {
  const source = Array.isArray(summary?.rows) ? summary.rows : [];
  const rows = [];
  for (const row of source) {
    if (!row || typeof row !== 'object') continue;
    const label = text(row.label);
    if (!label) continue;
    const collected = cents(row.collectedCents);
    const due = cents(row.dueCents);
    const total = collected + due;
    const percent = total > 0 ? Math.round((collected * 100) / total) : null;
    const band = percent === null ? 'nodue'
      : percent < 50 ? 'sust' : percent < 80 ? 'darmiyana' : 'tez';
    rows.push({
      key: text(row.key), label, percent, band,
      // Tartib ke liye andar hi rehta hai, board par raqam nahi.
      dueCents: due, reminderFirst: false,
    });
  }
  // Sust pehle: feesad kam, phir baqi due zyada. Jahan koi due
  // aur koi wasooli nahi, woh imaandari se aakhir mein.
  rows.sort((a, b) => {
    if ((a.percent === null) !== (b.percent === null)) return a.percent === null ? 1 : -1;
    return (a.percent ?? 101) - (b.percent ?? 101)
      || b.dueCents - a.dueCents
      || a.label.localeCompare(b.label, undefined, { numeric: true });
  });
  let flagged = 0;
  for (const row of rows) {
    if (row.band === 'sust' && flagged < 3) { row.reminderFirst = true; flagged += 1; }
  }
  const totalCollected = cents(summary?.totalCollectedCents);
  const totalDue = cents(summary?.totalDueCents);
  const grand = totalCollected + totalDue;
  return {
    month: text(summary?.month),
    rows: rows.map(({ dueCents, ...row }) => row),
    summary: {
      total: rows.length,
      active: rows.filter((r) => r.percent !== null).length,
      sust: rows.filter((r) => r.band === 'sust').length,
      overallPercent: grand > 0 ? Math.round((totalCollected * 100) / grand) : 0,
    },
  };
}

const BAND_COLOR = { sust: '#dc2626', darmiyana: '#d97706', tez: '#059669', nodue: '#94a3b8' };

export function mohallaWasooliBoardHtml(view, labels = {}) {
  const label = (key, fallback) => text(labels?.[key]) || fallback;
  const rows = Array.isArray(view?.rows) ? view.rows : [];
  if (!rows.length || !rows.some((r) => r.percent !== null)) {
    return `<p class="empty-state">${escapeHtml(label('empty', 'No collection record yet.'))}</p>`;
  }
  const bandLabel = {
    sust: label('sust', 'Slow'), darmiyana: label('darmiyana', 'Medium'),
    tez: label('tez', 'Fast'), nodue: label('noDue', 'No dues'),
  };
  const body = rows.map((row) => {
    const pct = row.percent === null ? 0 : Math.min(100, Math.max(0, row.percent));
    const figure = row.percent === null
      ? escapeHtml(bandLabel.nodue)
      : `<bdi>${pct}%</bdi> ${escapeHtml(label('collected', 'collected'))} · ${escapeHtml(bandLabel[row.band] ?? '')}`
        + `${row.reminderFirst ? ` · <strong>${escapeHtml(label('reminderFirst', 'Reminder first'))}</strong>` : ''}`;
    const bar = row.percent === null ? ''
      : `<div role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${escapeHtml(row.label)}" style="height:8px;background:rgba(127,127,127,.25);overflow:hidden;margin-top:4px"><div style="width:${pct}%;height:8px;background:${BAND_COLOR[row.band] ?? BAND_COLOR.nodue}"></div></div>`;
    return `<div class="ds-stack-item"><strong>${escapeHtml(row.label)}</strong> — ${figure}${bar}</div>`;
  }).join('');
  return `<p class="ds-note-text">${escapeHtml(label('note', 'Aggregate percent only — no customer name or amount here. Send the reminder to the slow mohalla first.'))}</p>${body}`;
}
