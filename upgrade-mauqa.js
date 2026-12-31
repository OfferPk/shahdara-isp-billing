// Batch35 (Chief idea): Package upgrade mauqa list — sirf nishan,
// auto price/message NAHI. Candidates wohi upsell engine se aatay
// hain (buildUpsellCandidates: speed shikayat, zyada devices nishan,
// on-time streak) taake sach ek rahe; ye list sirf dikhati hai kis
// ke paas mauqa hai aur kyun. Qeemat, offer aur message operator
// ka apna faisla hai — yahan koi price nahi, koi WhatsApp button
// nahi, koi record nahi badalta. Purana upsell card barqarar hai.
function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}
function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const count = (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Math.trunc(Number(value)) : 0);

export function buildUpgradeMauqa(candidates = []) {
  const rows = [];
  const seen = new Set();
  for (const candidate of Array.isArray(candidates) ? candidates : []) {
    if (!candidate || typeof candidate !== 'object') continue;
    const id = text(String(candidate.customerId ?? ''));
    if (!id || seen.has(id)) continue;
    const slow = count(candidate.slowSpeedComplaints);
    const devices = count(candidate.manyDevicesSignals);
    const streak = count(candidate.onTimeStreak);
    if (slow === 0 && devices === 0 && streak < 3) continue;
    seen.add(id);
    rows.push({
      customerId: id,
      customerName: text(candidate.customerName),
      mohalla: text(candidate.mohalla),
      currentLabel: text(candidate.currentLabel),
      slowSpeedComplaints: slow,
      manyDevicesSignals: devices,
      onTimeStreak: streak,
      // Nishan ki taqat: shikayat + devices pehle, phir on-time.
      strength: slow * 2 + devices * 2 + (streak >= 3 ? 1 : 0),
    });
  }
  rows.sort((a, b) => b.strength - a.strength
    || a.customerName.localeCompare(b.customerName, undefined, { numeric: true }));
  return {
    rows,
    summary: {
      total: rows.length,
      withComplaints: rows.filter((r) => r.slowSpeedComplaints > 0).length,
      withDevices: rows.filter((r) => r.manyDevicesSignals > 0).length,
    },
  };
}

export function upgradeMauqaHtml(view, labels = {}) {
  const label = (key, fallback) => text(labels?.[key]) || fallback;
  const rows = Array.isArray(view?.rows) ? view.rows : [];
  if (!rows.length) return `<p class="empty-state">${escapeHtml(label('empty', 'No upgrade opportunity right now.'))}</p>`;
  const body = rows.map((row) => {
    const signals = [];
    if (row.slowSpeedComplaints > 0) signals.push(`${escapeHtml(label('complaints', 'Slow-speed complaints'))}: ${row.slowSpeedComplaints}`);
    if (row.manyDevicesSignals > 0) signals.push(`${escapeHtml(label('devices', 'Many-devices signals'))}: ${row.manyDevicesSignals}`);
    if (row.onTimeStreak >= 3) signals.push(`${escapeHtml(label('ontime', 'Paid on time (months)'))}: ${row.onTimeStreak}`);
    return `<div class="ds-stack-item"><button type="button" class="text-button" data-mauqa-customer="${escapeHtml(row.customerId)}"><strong>${escapeHtml(row.customerName)}</strong></button>`
      + `${row.mohalla ? ` · ${escapeHtml(row.mohalla)}` : ''}<br>`
      + `${escapeHtml(label('package', 'Current package'))}: ${escapeHtml(row.currentLabel || label('notRecorded', 'Not recorded'))}<br>`
      + `${signals.join(' · ')}</div>`;
  }).join('');
  return `<p class="ds-note-text">${escapeHtml(label('note', 'Signals only — no price and no message is sent automatically. You decide the offer.'))}</p>${body}`;
}
