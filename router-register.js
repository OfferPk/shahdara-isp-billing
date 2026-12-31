// Batch34 (Chief idea 2026-12-31): Router/device register — har
// customer ke router ka model, serial (masked) aur lagne ki tareekh
// se device umar, taake fault par umar pehle se maloom ho.
// Read-only: koi record nahi badalta, password kabhi nahi aata,
// serial poora kabhi nahi (sirf aakhri 4), purana record khaali
// imaandari se khaali — andaza kabhi nahi.
function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}
function canonicalDate(value) {
  if (typeof value !== 'string') return null;
  const folded = value.trim()
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(folded);
  if (!m) return null;
  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3]);
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
  return `${m[1]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
export function maskSerial(value) {
  const serial = text(value).replace(/\s+/g, '');
  if (!serial) return '';
  return serial.length <= 4 ? '••••' : `••••${serial.slice(-4)}`;
}
export function deviceAgeDays(installedDate, today) {
  const from = canonicalDate(installedDate);
  const to = canonicalDate(today);
  if (!from || !to || from > to) return null;
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}
function isArchived(customer) {
  const v = customer?.archived;
  return v === true || v === 1 || (typeof v === 'string' && ['true', '1', 'yes'].includes(v.trim().toLowerCase()));
}
export function buildRouterRegister(customers = [], today) {
  const rows = [];
  const seen = new Set();
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object' || isArchived(customer)) continue;
    const id = text(customer.id) || String(customer.customerNumber ?? '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const installedDate = canonicalDate(customer.connectionDate) ?? canonicalDate(customer.addedOn);
    const ageDays = installedDate ? deviceAgeDays(installedDate, today) : null;
    rows.push({
      customerId: id,
      customerName: text(customer.name),
      mohalla: text(customer.mohalla) || text(customer.area),
      model: text(customer.routerModel),
      serialMasked: maskSerial(customer.serialNumber),
      installedDate: installedDate ?? '',
      dateSource: canonicalDate(customer.connectionDate) ? 'connection' : (installedDate ? 'added' : ''),
      ageDays,
      oldDevice: ageDays !== null && ageDays >= 1095,
    });
  }
  rows.sort((a, b) => (b.ageDays ?? -1) - (a.ageDays ?? -1)
    || a.customerName.localeCompare(b.customerName, undefined, { numeric: true }));
  return {
    rows,
    summary: {
      total: rows.length,
      withModel: rows.filter((r) => r.model).length,
      withSerial: rows.filter((r) => r.serialMasked).length,
      withDate: rows.filter((r) => r.installedDate).length,
      missing: rows.filter((r) => !r.model || !r.serialMasked || !r.installedDate).length,
      oldDevices: rows.filter((r) => r.oldDevice).length,
    },
  };
}
function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
export function routerRegisterHtml(view, labels = {}) {
  const label = (key, fallback) => text(labels?.[key]) || fallback;
  const rows = Array.isArray(view?.rows) ? view.rows : [];
  if (!rows.length) return `<p class="empty-state">${escapeHtml(label('empty', 'No active customer on record.'))}</p>`;
  const body = rows.map((row) => {
    const age = row.ageDays === null
      ? escapeHtml(label('ageUnknown', 'Age not recorded'))
      : `${Math.floor(row.ageDays / 365)} ${escapeHtml(label('years', 'years'))} ${Math.floor((row.ageDays % 365) / 30)} ${escapeHtml(label('months', 'months'))}`;
    return `<div class="ds-stack-item"><strong>${escapeHtml(row.customerName)}</strong>`
      + `${row.mohalla ? ` · ${escapeHtml(row.mohalla)}` : ''}<br>`
      + `${escapeHtml(label('model', 'Router'))}: ${escapeHtml(row.model || label('notRecorded', 'Not recorded'))} · `
      + `${escapeHtml(label('serial', 'Serial'))}: ${escapeHtml(row.serialMasked || label('notRecorded', 'Not recorded'))}<br>`
      + `${escapeHtml(label('installed', 'Installed'))}: ${escapeHtml(row.installedDate || label('notRecorded', 'Not recorded'))} · `
      + `${escapeHtml(label('age', 'Device age'))}: ${age}${row.oldDevice ? ` · <strong>${escapeHtml(label('old', 'Old device — check first on fault'))}</strong>` : ''}</div>`;
  }).join('');
  return `<p class="ds-note-text">${escapeHtml(label('note', 'Serial is masked here. Full serial stays on the customer profile. Nothing is changed by this list.'))}</p>${body}`;
}
