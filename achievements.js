/**
 * Achievements register: the set of milestone ids already celebrated.
 * Mirrors upstream-providers.js (KEY + load/save + sanitize + try/catch).
 * loadAchievements returns null when the key was never stored -- the caller
 * treats that as FIRST RUN and seeds the already-passed milestones
 * SILENTLY (no toasts); returning null instead of seeding here keeps the
 * "toast or not" decision in exactly one place (app.js). A corrupt value
 * returns an empty set (the crossings then toast once -- harmless, and
 * corruption is not a normal path). Unknown ids are dropped on save/load
 * (a hand-edited or stale register never re-celebrates a dead rung).
 * Customers loyalty batch: duplicate award ids collapse to one, id
 * spelling variants (padding/case/invisible marks) recover to the known
 * id instead of re-celebrating, legacy array/single-string shapes read
 * as the achieved list, and a BOM/invisible-wrapped stored JSON still
 * loads instead of resetting the register.
 */
import { ACHIEVEMENT_MILESTONES } from './dashboard-pnl.js';

export const ACHIEVEMENTS_KEY = 'shahdara_achievements_v1';

const KNOWN_IDS = new Set(ACHIEVEMENT_MILESTONES.map((m) => m.id));
const INVISIBLE_RE = /[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g;

function normalizeAchievementId(value) {
  if (typeof value !== 'string') return null;
  const id = value.replace(INVISIBLE_RE, '').trim().toLowerCase();
  return KNOWN_IDS.has(id) ? id : null;
}

function sanitizeAchievements(data) {
  const raw = Array.isArray(data) ? data
    : Array.isArray(data?.achieved) ? data.achieved
      : typeof data?.achieved === 'string' ? [data.achieved]
        : typeof data === 'string' ? [data] : [];
  const seen = new Set();
  const achieved = [];
  for (const value of raw) {
    const id = normalizeAchievementId(value);
    if (id && !seen.has(id)) { seen.add(id); achieved.push(id); }
  }
  return { achieved };
}

export function loadAchievements() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
    if (raw === null || raw === undefined) return null;
    if (typeof raw !== 'string' || !raw.replace(INVISIBLE_RE, '').trim()) return { achieved: [] };
    return sanitizeAchievements(JSON.parse(raw.replace(INVISIBLE_RE, '').trim()));
  } catch {
    return { achieved: [] };
  }
}

export function saveAchievements(data) {
  const cleaned = sanitizeAchievements(data);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(cleaned));
  } catch { /* storage unavailable -- the caller still gets the cleaned data back */ }
  return cleaned;
}
