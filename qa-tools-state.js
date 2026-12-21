/* QA tools filter state (profile redesign, Step 5): the device-only
 * UI state for the Technical QA box — recent tools, favourite tools,
 * and the search + chip filter. Pure: no storage, no DOM, no network,
 * no clock. The caller owns the localStorage reads/writes under the
 * two keys below; this module only normalises lists and decides which
 * tools match. Inputs are never mutated.
 *
 * Store keys (parent decision D3, approved 2026-11-10): the recent
 * list is capped at 8 tool ids (most recent first); favourites have
 * no cap. Both are UI state only — they never touch a customer, bill,
 * payment, or QA record. The Recent row shows at most 4 tools. */

export const QA_RECENT_STORE_KEY = 'shahdara_qa_recent_tools_v1';
export const QA_RECENT_MAX = 8;
export const QA_FAVORITE_STORE_KEY = 'shahdara_qa_favorite_tools_v1';
export const QA_RECENT_ROW_MAX = 4;

// The six QA filter chips (parent decision D-T5): All plus one chip
// per tool group. A tool's group is its data-qa-group in the grid.
export const QA_TOOL_GROUPS = Object.freeze(['all', 'optical', 'otdr', 'splicing', 'safety', 'service']);

const PLACEHOLDER_IDS = new Set(['n/a', 'na', 'not set', 'not-set', 'none', 'null', '-', '--', 'unknown']);
const PLACEHOLDER_TOKENS = new Set(['n', 'a', 'na', 'not', 'set', 'none', 'null', 'unknown', 'nil', 'missing', 'yet', 'recorded', 'available']);

// Fullwidth phone-keyboard shapes and tatweel read as the plain tool id.
function foldQaText(value) {
  return value
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[\u0640\u200b\ufeff]/g, '');
}

// A compound placeholder ("unknown / n/a", "(not set).") is no tool id.
function isQaPlaceholder(value) {
  const tokens = foldQaText(value).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.length > 1 && tokens.every((token) => PLACEHOLDER_TOKENS.has(token));
}

function cleanQaToolId(value) {
  const id = typeof value === 'number' && Number.isFinite(value) ? String(value)
    : typeof value === 'string' ? foldQaText(value).trim() : '';
  return !id || PLACEHOLDER_IDS.has(id.toLowerCase()) || isQaPlaceholder(id) ? '' : id;
}

// A throwing getter drops only its own field, never the whole grid.
const QA_THROW = Symbol('qa-throw');
function safeQaField(tool, key) {
  try { return tool?.[key]; } catch { return QA_THROW; }
}

// A cap arriving as a dataset string or a fraction still caps, floored;
// booleans and junk mean no cap, as before.
function capOf(max) {
  const n = typeof max === 'number' ? max
    : typeof max === 'string' && /^\d+(\.\d+)?$/.test(foldQaText(max).trim()) ? Number(foldQaText(max).trim()) : NaN;
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : null;
}

// Normalise a stored id list: non-empty strings only, first occurrence
// wins, capped at `max` (no cap when max is not a positive number).
export function normalizeQaToolIdList(raw, max) {
  if (!Array.isArray(raw)) return [];
  const cap = capOf(max);
  const seen = new Set();
  const out = [];
  for (let index = 0; index < raw.length; index += 1) {
    let entry;
    try { entry = raw[index]; } catch { continue; }
    const id = cleanQaToolId(entry);
    const key = id.toLowerCase();
    if (!id || seen.has(key)) continue;
    seen.add(key);
    out.push(id);
    if (cap !== null && out.length >= cap) break;
  }
  return out;
}

// Record a tool as most recently used: newest first, capped at 8.
export function recordQaRecentTool(list, toolId) {
  const id = cleanQaToolId(toolId);
  if (!id) return normalizeQaToolIdList(list, QA_RECENT_MAX);
  return normalizeQaToolIdList([id, ...normalizeQaToolIdList(list, QA_RECENT_MAX)], QA_RECENT_MAX);
}

// Toggle a tool's favourite state: favouriting pins it first in the
// list; un-favouriting removes it. Order otherwise preserved.
export function toggleQaFavoriteTool(list, toolId) {
  const id = cleanQaToolId(toolId);
  if (!id) return normalizeQaToolIdList(list);
  const current = normalizeQaToolIdList(list);
  const key = id.toLowerCase();
  if (current.some((entry) => entry.toLowerCase() === key)) {
    return current.filter((entry) => entry.toLowerCase() !== key);
  }
  return [id, ...current];
}

function cleanQaToolText(value) {
  const text = typeof value === 'string' ? value
    : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
  return foldQaText(text).replace(/\s+/g, ' ').trim().toLowerCase();
}

// Does one tool match the current search + chip? The query is a
// substring match on the tool's label + title description; the chip
// is an exact group match ('all' passes every group).
export function qaToolMatches(tool, query, chip) {
  if (!tool || typeof tool !== 'object') return false;
  const rawGroup = safeQaField(tool, 'group');
  const rawLabel = safeQaField(tool, 'label');
  const rawTitle = safeQaField(tool, 'title');
  if (rawGroup === QA_THROW || rawLabel === QA_THROW || rawTitle === QA_THROW) return false;
  const group = cleanQaToolText(rawGroup).replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
  const cleanChip = cleanQaToolText(chip).replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
  // A stale stored chip that names no known group shows everything
  // instead of blanking the whole tool grid.
  if (cleanChip && cleanChip !== 'all' && QA_TOOL_GROUPS.includes(cleanChip) && group !== cleanChip) return false;
  const needle = cleanQaToolText(query);
  if (!needle) return true;
  const haystack = `${cleanQaToolText(rawLabel)} ${cleanQaToolText(rawTitle)}}`;
  return haystack.includes(needle);
}

// The ids of the tools that stay visible under the current search +
// chip, in grid order.
export function qaVisibleToolIds(tools, query, chip) {
  if (!Array.isArray(tools)) return [];
  const seen = new Set();
  const out = [];
  for (let index = 0; index < tools.length; index += 1) {
    let tool;
    try { tool = tools[index]; } catch { continue; }
    if (!tool || typeof tool !== 'object') continue;
    const rawId = safeQaField(tool, 'id');
    const id = typeof rawId === 'string' ? cleanQaToolId(rawId)
      : typeof rawId === 'number' && Number.isFinite(rawId) ? rawId : '';
    if (id === '' || seen.has(String(id).toLowerCase())) continue;
    if (qaToolMatches(tool, query, chip)) {
      seen.add(String(id).toLowerCase());
      out.push(id);
    }
  }
  return out;
}

// Resolve a stored id list to the live tools, in list order, skipping
// ids that no longer have a button in the grid; capped at `max`.
export function qaRowTools(ids, tools, max) {
  if (!Array.isArray(tools)) return [];
  const byId = new Map();
  for (let index = 0; index < tools.length; index += 1) {
    let tool;
    try { tool = tools[index]; } catch { continue; }
    if (!tool || typeof tool !== 'object') continue;
    const rawId = safeQaField(tool, 'id');
    const key = (typeof rawId === 'string' || typeof rawId === 'number')
      ? foldQaText(String(rawId)).trim().toLowerCase() : '';
    if (key && !byId.has(key)) byId.set(key, tool);
  }
  const cap = capOf(max);
  const out = [];
  for (const id of normalizeQaToolIdList(ids)) {
    const tool = byId.get(id.toLowerCase());
    if (!tool) continue;
    out.push(tool);
    if (cap !== null && out.length >= cap) break;
  }
  return out;
}
