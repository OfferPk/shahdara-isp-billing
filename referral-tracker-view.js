// Batch36 (Chief idea): Referral tracker ek jagah — kis ne bheja,
// kis ko bheja, halat, aur inaam/discount record (queued/applied/
// baqi) saath saath. Data wohi do record hain jo pehle se hain:
// Plan28 referral tracking + SISP-40 referral credits; ye sirf
// jod kar dikhata hai. Paisa auto-change NAHI: koi credit yahan se
// nahi lagta, koi bill/payment nahi badalta, puranay panel barqarar.
import { normalizeReferrals } from './referral-tracking.js';
import { sanitizeReferralCredits, referralRemaining } from './referral-credits.js';

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}
function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const archivedFlag = (customer) => {
  const v = customer?.archived;
  return v === true || v === 1 || (typeof v === 'string' && ['true', '1', 'yes'].includes(v.trim().toLowerCase()));
};

export function buildReferralTracker({ referrals = [], credits = [], customers = [] } = {}) {
  const byId = new Map();
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object') continue;
    const id = text(String(customer.id ?? ''));
    if (id && !byId.has(id)) byId.set(id, customer);
  }
  const nameOf = (id) => text(byId.get(id)?.name) || id;
  const rowsByReferred = new Map();
  const ensure = (referredId) => {
    if (!rowsByReferred.has(referredId)) {
      rowsByReferred.set(referredId, {
        referredCustomerId: referredId,
        referredName: nameOf(referredId),
        referredArchived: archivedFlag(byId.get(referredId)),
        referrerCustomerId: '',
        referrerName: '',
        date: '',
        status: '',
        inaamAmount: 0,
        inaamApplied: 0,
        inaamRemaining: 0,
        inaamStatus: '',
        mismatch: false,
      });
    }
    return rowsByReferred.get(referredId);
  };
  for (const row of normalizeReferrals(referrals)) {
    const entry = ensure(row.referredCustomerId);
    entry.referrerCustomerId = row.referrerCustomerId;
    entry.referrerName = nameOf(row.referrerCustomerId);
    entry.date = row.date || '';
    entry.status = row.status || '';
  }
  for (const credit of sanitizeReferralCredits(credits)) {
    const entry = ensure(credit.referredCustomerId);
    if (entry.referrerCustomerId && entry.referrerCustomerId !== credit.referrerCustomerId) {
      entry.mismatch = true;
    }
    if (!entry.referrerCustomerId) {
      entry.referrerCustomerId = credit.referrerCustomerId;
      entry.referrerName = nameOf(credit.referrerCustomerId);
    }
    entry.inaamAmount = credit.amount;
    entry.inaamApplied = credit.appliedAmount;
    entry.inaamRemaining = referralRemaining(credit);
    entry.inaamStatus = credit.status;
  }
  const rows = [...rowsByReferred.values()].sort((a, b) => (
    (b.inaamRemaining - a.inaamRemaining)
    || a.referrerName.localeCompare(b.referrerName, undefined, { numeric: true })
    || a.referredName.localeCompare(b.referredName, undefined, { numeric: true })
  ));
  const cents = (v) => Math.round((Number(v) || 0) * 100);
  return {
    rows,
    summary: {
      total: rows.length,
      referrers: new Set(rows.map((r) => r.referrerCustomerId).filter(Boolean)).size,
      inaamQueued: rows.reduce((sum, r) => sum + cents(r.inaamRemaining), 0) / 100,
      inaamApplied: rows.reduce((sum, r) => sum + cents(r.inaamApplied), 0) / 100,
    },
  };
}

export function referralTrackerHtml(view, labels = {}, formatAmount = (v) => String(v)) {
  const label = (key, fallback) => text(labels?.[key]) || fallback;
  const rows = Array.isArray(view?.rows) ? view.rows : [];
  if (!rows.length) return `<p class="empty-state">${escapeHtml(label('empty', 'No referral record yet.'))}</p>`;
  const body = rows.map((row) => {
    const inaam = row.inaamAmount > 0
      ? `${escapeHtml(label('inaam', 'Reward/discount'))}: <bdi>${escapeHtml(formatAmount(row.inaamAmount))}</bdi>`
        + ` · ${escapeHtml(label('applied', 'Applied'))}: <bdi>${escapeHtml(formatAmount(row.inaamApplied))}</bdi>`
        + ` · ${escapeHtml(label('remaining', 'Remaining'))}: <bdi>${escapeHtml(formatAmount(row.inaamRemaining))}</bdi>`
        + ` (${escapeHtml(row.inaamStatus)})`
      : `${escapeHtml(label('inaam', 'Reward/discount'))}: ${escapeHtml(label('notRecorded', 'Not recorded'))}`;
    return `<div class="ds-stack-item"><strong>${escapeHtml(row.referrerName || label('notRecorded', 'Not recorded'))}</strong>`
      + ` → <strong>${escapeHtml(row.referredName)}</strong>`
      + `${row.referredArchived ? ` · ${escapeHtml(label('archived', 'Archived'))}` : ''}<br>`
      + `${row.date ? `${escapeHtml(label('date', 'Date'))}: ${escapeHtml(row.date)} · ` : ''}`
      + `${row.status ? `${escapeHtml(label('status', 'Status'))}: ${escapeHtml(row.status)}<br>` : ''}`
      + `${inaam}`
      + `${row.mismatch ? `<br><strong>${escapeHtml(label('mismatch', 'Referrer differs between records — check'))}</strong>` : ''}</div>`;
  }).join('');
  return `<p class="ds-note-text">${escapeHtml(label('note', 'Record only — no money changes automatically here.'))}</p>${body}`;
}
