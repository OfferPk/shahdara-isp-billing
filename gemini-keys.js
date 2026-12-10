/**
 * gemini-keys.js — Gemini API keys store, rotation and test.
 *
 * Owner Assistant (item 31) needs a cloud brain when the phone is online:
 * the owner's own Gemini API keys, up to 10, stored ONLY in localStorage on
 * this phone — never in the repo, never in tests, never in a PR body, never
 * in a log. This module is the single owner of that store so the assistant
 * implementer consumes one shape and one rotation rule.
 *
 * Stored shape (localStorage key `aiGeminiKeys`):
 *   [{ id, label, key, enabled, status, lastTested, lastStatus, lastUsed, lastError }]
 *   status: 'unused' | 'active' | 'exhausted' | 'failed'
 *     unused    — added, never run on yet (grey)
 *     active    — the key the system is currently running on (green)
 *     exhausted — its free quota finished, rotation skips it (red)
 *     failed    — the key itself is invalid, rotation skips it (amber)
 *   lastTested / lastUsed: epoch ms or null. lastStatus: the last Test
 *   result ('ok' | 'invalid' | 'quota' | 'network' | 'error') or null.
 *   lastError: 'invalid' | 'quota' | null.
 *
 * Rotation rule (the assistant calls these two, in this order):
 *   1. getNextUsableKey() — the active key first if it is still usable,
 *      else the first unused usable key. Skips exhausted / failed /
 *      disabled keys. Pure read, never mutates.
 *   2. markKeyActive(id) — adopts the returned key: it becomes 'active',
 *      any other 'active' key drops back to 'unused', lastUsed is stamped.
 * A key that answers 429 becomes 'exhausted'; a key that answers
 * 400/401/403 becomes 'failed'. A network error changes no status — a
 * dead connection is not a dead key.
 *
 * Every function takes an optional storage (default: globalThis.localStorage
 * when it exists) so tests inject a fake. Nothing here touches the DOM.
 */

export const GEMINI_KEYS_STORAGE_KEY = 'aiGeminiKeys';
export const MAX_GEMINI_KEYS = 10;
export const GEMINI_MODELS_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

export const GEMINI_KEY_STATUSES = ['unused', 'active', 'exhausted', 'failed'];

function defaultStorage() {
  if (typeof globalThis === 'undefined') return null;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function defaultFetch() {
  if (typeof globalThis === 'undefined') return null;
  return typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null;
}

function nowMs() {
  return Date.now();
}

function newGeminiKeyId() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return `gk_${globalThis.crypto.randomUUID()}`;
  }
  return `gk_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e9).toString(36)}`;
}

/**
 * Masks a key for display: first 4 + last 4 characters, the rest bullets.
 * Short keys (8 chars or fewer) are fully masked — never reveal a short key.
 * @param {string} key
 * @returns {string}
 */
export function maskGeminiKey(key) {
  const value = String(key ?? '');
  if (value.length <= 8) return '•'.repeat(Math.max(value.length, 4));
  return `${value.slice(0, 4)}${'•'.repeat(value.length - 8)}${value.slice(-4)}`;
}

function sanitizeGeminiKeyEntry(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const status = GEMINI_KEY_STATUSES.includes(source.status) ? source.status : 'unused';
  return {
    id: typeof source.id === 'string' && source.id ? source.id : newGeminiKeyId(),
    label: String(source.label ?? '').trim().slice(0, 40) || 'Key',
    key: String(source.key ?? '').trim().slice(0, 200),
    enabled: source.enabled !== false,
    status,
    lastTested: Number.isFinite(source.lastTested) ? source.lastTested : null,
    lastStatus: typeof source.lastStatus === 'string' ? source.lastStatus : null,
    lastUsed: Number.isFinite(source.lastUsed) ? source.lastUsed : null,
    lastError: source.lastError === 'invalid' || source.lastError === 'quota' ? source.lastError : null
  };
}

/**
 * Reads the stored keys, sanitized. Never throws; corrupt storage reads as [].
 * @param {Storage|null} [storage]
 * @returns {Array<Object>}
 */
export function getGeminiKeys(storage = defaultStorage()) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(GEMINI_KEYS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeGeminiKeyEntry).filter((entry) => entry.key !== '');
  } catch {
    return [];
  }
}

function saveGeminiKeys(keys, storage) {
  if (!storage) return false;
  try {
    storage.setItem(GEMINI_KEYS_STORAGE_KEY, JSON.stringify(keys.map(sanitizeGeminiKeyEntry)));
    return true;
  } catch {
    return false;
  }
}

/**
 * Adds one key. Empty, duplicate and over-limit adds are refused with a
 * plain error code — the caller turns it into words.
 * @param {string} label — optional; empty auto-labels "Key N"
 * @param {string} key
 * @param {Storage|null} [storage]
 * @returns {{ ok: boolean, error?: string, entry?: Object }}
 */
export function addGeminiKey(label, key, storage = defaultStorage()) {
  const value = String(key ?? '').trim();
  if (!value) return { ok: false, error: 'empty' };
  if (value.length < 10) return { ok: false, error: 'too-short' };
  const keys = getGeminiKeys(storage);
  if (keys.some((entry) => entry.key === value)) return { ok: false, error: 'duplicate' };
  if (keys.length >= MAX_GEMINI_KEYS) return { ok: false, error: 'limit' };
  const entry = sanitizeGeminiKeyEntry({
    label: String(label ?? '').trim() || `Key ${keys.length + 1}`,
    key: value,
    enabled: true,
    status: 'unused'
  });
  keys.push(entry);
  saveGeminiKeys(keys, storage);
  return { ok: true, entry };
}

/**
 * Splits pasted text into key candidates: one per line, commas also split.
 * Trims each piece; empties are counted, not kept.
 * @param {string} text
 * @returns {{ candidates: string[], emptyCount: number }}
 */
export function parseBulkGeminiKeys(text) {
  const pieces = String(text ?? '').split(/[\n,]+/);
  const candidates = [];
  let emptyCount = 0;
  for (const piece of pieces) {
    const value = piece.trim();
    if (!value) {
      emptyCount += 1;
    } else {
      candidates.push(value);
    }
  }
  return { candidates, emptyCount };
}

/**
 * Bulk-adds pasted keys: dedupes within the paste and against stored keys,
 * auto-labels sequentially continuing the existing numbering, stops at the
 * 10-key cap and reports exactly what happened.
 * @param {string} text
 * @param {Storage|null} [storage]
 * @returns {{ added: Array<Object>, addedCount: number, duplicateCount: number, invalidCount: number, emptyCount: number, skippedOverLimit: number }}
 */
export function addGeminiKeysBulk(text, storage = defaultStorage()) {
  const { candidates, emptyCount } = parseBulkGeminiKeys(text);
  const stored = getGeminiKeys(storage);
  const seenInPaste = new Set();
  const storedKeys = new Set(stored.map((entry) => entry.key));
  const added = [];
  let duplicateCount = 0;
  let invalidCount = 0;
  let skippedOverLimit = 0;
  for (const value of candidates) {
    if (value.length < 10) {
      // Too short to be a key: a repeat of a stored/pasted key still counts
      // as a duplicate; anything else is junk input, counted on its own so
      // the summary never silently drops a pasted piece.
      if (storedKeys.has(value) || seenInPaste.has(value)) duplicateCount += 1;
      else invalidCount += 1;
      continue;
    }
    if (storedKeys.has(value) || seenInPaste.has(value)) {
      duplicateCount += 1;
      continue;
    }
    seenInPaste.add(value);
    if (stored.length + added.length >= MAX_GEMINI_KEYS) {
      skippedOverLimit += 1;
      continue;
    }
    const entry = sanitizeGeminiKeyEntry({
      label: `Key ${stored.length + added.length + 1}`,
      key: value,
      enabled: true,
      status: 'unused'
    });
    added.push(entry);
  }
  if (added.length) saveGeminiKeys([...stored, ...added], storage);
  return { added, addedCount: added.length, duplicateCount, invalidCount, emptyCount, skippedOverLimit };
}

/**
 * Deletes a key by id.
 * @param {string} id
 * @param {Storage|null} [storage]
 * @returns {boolean} true when a key was removed
 */
export function removeGeminiKey(id, storage = defaultStorage()) {
  const keys = getGeminiKeys(storage);
  const kept = keys.filter((entry) => entry.id !== id);
  if (kept.length === keys.length) return false;
  saveGeminiKeys(kept, storage);
  return true;
}

/**
 * Renames a key's label (trimmed, max 40 chars). An empty label keeps the old one.
 * @param {string} id
 * @param {string} label
 * @param {Storage|null} [storage]
 * @returns {boolean} true when a key was renamed
 */
export function renameGeminiKey(id, label, storage = defaultStorage()) {
  const keys = getGeminiKeys(storage);
  const entry = keys.find((item) => item.id === id);
  if (!entry) return false;
  const next = String(label ?? '').trim().slice(0, 40);
  if (next) entry.label = next;
  saveGeminiKeys(keys, storage);
  return true;
}

/**
 * Enables / disables a key. Disabled keys are skipped by rotation.
 * @param {string} id
 * @param {boolean} enabled
 * @param {Storage|null} [storage]
 * @returns {boolean}
 */
export function setGeminiKeyEnabled(id, enabled, storage = defaultStorage()) {
  const keys = getGeminiKeys(storage);
  const entry = keys.find((item) => item.id === id);
  if (!entry) return false;
  entry.enabled = enabled !== false;
  saveGeminiKeys(keys, storage);
  return true;
}

function updateGeminiKey(id, patch, storage) {
  const keys = getGeminiKeys(storage);
  const entry = keys.find((item) => item.id === id);
  if (!entry) return null;
  Object.assign(entry, patch);
  saveGeminiKeys(keys, storage);
  return entry;
}

/**
 * Marks a key exhausted (its free quota finished). Rotation skips it.
 * @param {string} id
 * @param {Storage|null} [storage]
 * @returns {Object|null} the updated entry
 */
export function markKeyExhausted(id, storage = defaultStorage()) {
  return updateGeminiKey(id, { status: 'exhausted', lastError: 'quota' }, storage);
}

/**
 * Marks a key failed (the key itself is invalid). Rotation skips it.
 * @param {string} id
 * @param {Storage|null} [storage]
 * @returns {Object|null} the updated entry
 */
export function markKeyFailed(id, storage = defaultStorage()) {
  return updateGeminiKey(id, { status: 'failed', lastError: 'invalid' }, storage);
}

/**
 * Adopts a key as the running one: it becomes 'active', any other 'active'
 * key drops back to 'unused', lastUsed is stamped. Only one key is active
 * at a time — the system runs on one key.
 * @param {string} id
 * @param {Storage|null} [storage]
 * @returns {Object|null} the updated entry
 */
export function markKeyActive(id, storage = defaultStorage()) {
  const keys = getGeminiKeys(storage);
  const entry = keys.find((item) => item.id === id);
  if (!entry) return null;
  for (const item of keys) {
    if (item.id !== id && item.status === 'active') item.status = 'unused';
  }
  entry.status = 'active';
  entry.lastUsed = nowMs();
  saveGeminiKeys(keys, storage);
  return entry;
}

/**
 * Records a Test result on a key: stamps lastTested/lastStatus, and moves
 * the status — ok adopts the key as active (a failed key that tests ok
 * revives to active), invalid fails it, quota exhausts it, a network error
 * leaves the status alone.
 * @param {string} id
 * @param {{ status: string }} result
 * @param {Storage|null} [storage]
 * @returns {Object|null} the updated entry
 */
export function recordKeyTest(id, result, storage = defaultStorage()) {
  const status = result && typeof result.status === 'string' ? result.status : 'error';
  const keys = getGeminiKeys(storage);
  const entry = keys.find((item) => item.id === id);
  if (!entry) return null;
  entry.lastTested = nowMs();
  entry.lastStatus = status;
  if (status === 'ok') {
    for (const item of keys) {
      if (item.id !== id && item.status === 'active') item.status = 'unused';
    }
    entry.status = 'active';
    entry.lastUsed = nowMs();
    entry.lastError = null;
  } else if (status === 'invalid') {
    entry.status = 'failed';
    entry.lastError = 'invalid';
  } else if (status === 'quota') {
    entry.status = 'exhausted';
    entry.lastError = 'quota';
  }
  saveGeminiKeys(keys, storage);
  return entry;
}

/**
 * The next key the system should run on: the active key first if it is
 * still usable, else the first unused usable key. Skips exhausted, failed
 * and disabled keys. Pure read — the caller adopts the result with
 * markKeyActive().
 * @param {Storage|null} [storage]
 * @returns {Object|null}
 */
export function getNextUsableKey(storage = defaultStorage()) {
  const keys = getGeminiKeys(storage);
  const usable = keys.filter((entry) => entry.enabled && (entry.status === 'active' || entry.status === 'unused'));
  return usable.find((entry) => entry.status === 'active') ?? usable[0] ?? null;
}

/**
 * Extracts the plain text answer from a Gemini generateContent response:
 * candidates[0].content.parts[].text joined. Returns '' when the response
 * carries no text (e.g. blocked by safety settings) — the caller decides
 * what that means; the raw JSON is always returned alongside.
 * @param {Object} json
 * @returns {string}
 */
export function extractGeminiText(json) {
  try {
    const parts = json?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return '';
    return parts.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('');
  } catch {
    return '';
  }
}

/**
 * callGemini — the ONE central AI call for the whole app.
 *
 * Whenever ANY feature needs AI (Owner Assistant, smart alerts, OCR help,
 * receipt parsing, anything later), it imports this helper instead of
 * wiring its own key handling. The helper owns key selection, rotation and
 * failure marking; callers only pass what to ask.
 *
 *   const result = await callGemini({
 *     model: 'gemini-2.5-flash',
 *     contents: [{ role: 'user', parts: [{ text: '...' }] }]
 *   });
 *   if (result.ok) use(result.text); else show(result.error);
 *
 * Behaviour:
 * - Picks the next usable key (active first, else first unused; skips
 *   exhausted / failed / disabled keys) and POSTs to
 *   models/{model}:generateContent with the given contents.
 * - On 429 (quota) it marks that key exhausted and automatically retries
 *   ONCE with the next usable key. On 400/401/403 (invalid key) it marks
 *   that key failed and retries ONCE the same way. A network error and
 *   other HTTP errors are not retried and never move a key's status.
 * - On success the serving key is adopted as active (markKeyActive) and
 *   its id is returned, so the settings list shows which key is running.
 * - Returns { ok: true, text, raw, model, keyId } or
 *   { ok: false, error, httpStatus? } where error is one of:
 *     'no-keys'      — no keys stored at all
 *     'all-exhausted'— keys exist but none usable, or the retry also failed
 *                      at the key level (quota / invalid)
 *     'network'      — fetch itself failed (offline)
 *     'error'        — any other HTTP failure
 * The key itself is never logged or returned.
 *
 * @param {Object} args
 * @param {string} [args.model='gemini-2.5-flash']
 * @param {Array} args.contents — Gemini contents array (required)
 * @param {Object} [args.generationConfig]
 * @param {Function|null} [args.fetchFn] — injected fetch (tests)
 * @param {Storage|null} [args.storage]
 * @returns {Promise<Object>}
 */
export async function callGemini({ model = 'gemini-2.5-flash', contents, generationConfig, fetchFn = defaultFetch(), storage = defaultStorage() } = {}) {
  if (!Array.isArray(contents) || contents.length === 0) {
    return { ok: false, error: 'error' };
  }
  if (typeof fetchFn !== 'function') return { ok: false, error: 'network' };

  async function attempt(entry) {
    let controller = null;
    let timeoutId = null;
    try {
      if (typeof AbortController !== 'undefined') {
        controller = new AbortController();
        timeoutId = setTimeout(() => controller.abort(), 30000);
      }
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(entry.key)}`;
      const body = { contents };
      if (generationConfig && typeof generationConfig === 'object') body.generationConfig = generationConfig;
      const response = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller ? controller.signal : undefined
      });
      if (response && response.ok) {
        const json = await response.json().catch(() => null);
        markKeyActive(entry.id, storage);
        return { ok: true, text: extractGeminiText(json), raw: json, model, keyId: entry.id };
      }
      const httpStatus = response ? response.status : 0;
      if (httpStatus === 429) return { ok: false, error: 'quota', httpStatus };
      if (httpStatus === 400 || httpStatus === 401 || httpStatus === 403) {
        return { ok: false, error: 'invalid', httpStatus };
      }
      return { ok: false, error: 'error', httpStatus };
    } catch {
      return { ok: false, error: 'network' };
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  const stored = getGeminiKeys(storage);
  if (stored.length === 0) return { ok: false, error: 'no-keys' };
  let entry = getNextUsableKey(storage);
  if (!entry) return { ok: false, error: 'all-exhausted' };

  const first = await attempt(entry);
  if (first.ok) return first;
  if (first.error === 'quota' || first.error === 'invalid') {
    if (first.error === 'quota') markKeyExhausted(entry.id, storage);
    else markKeyFailed(entry.id, storage);
    // One automatic retry on the next usable key (the failed key is now
    // skipped by rotation, so this is a different key when one exists).
    const next = getNextUsableKey(storage);
    if (!next || next.id === entry.id) return { ok: false, error: 'all-exhausted', httpStatus: first.httpStatus };
    const second = await attempt(next);
    if (second.ok) return second;
    if (second.error === 'quota') markKeyExhausted(next.id, storage);
    else if (second.error === 'invalid') markKeyFailed(next.id, storage);
    if (second.error === 'quota' || second.error === 'invalid') {
      return { ok: false, error: 'all-exhausted', httpStatus: second.httpStatus };
    }
    return second;
  }
  return first;
}
/**
 * Tests one key against Gemini with a tiny models-list request — no user
 * data is ever sent, only the key itself. Classifies the outcome so the
 * caller can show words and move the status.
 * @param {string} key
 * @param {Function|null} [fetchFn] — injected fetch (tests); defaults to global fetch
 * @returns {Promise<{ ok: boolean, status: string, httpStatus?: number }>}
 *   status: 'ok' | 'invalid' | 'quota' | 'network' | 'error'
 */
export async function testGeminiKey(key, fetchFn = defaultFetch()) {
  const value = String(key ?? '').trim();
  if (!value) return { ok: false, status: 'invalid' };
  if (typeof fetchFn !== 'function') return { ok: false, status: 'network' };
  let controller = null;
  let timeoutId = null;
  try {
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), 15000);
    }
    const response = await fetchFn(`${GEMINI_MODELS_URL}?key=${encodeURIComponent(value)}`, {
      method: 'GET',
      signal: controller ? controller.signal : undefined
    });
    if (response && response.ok) return { ok: true, status: 'ok' };
    const httpStatus = response ? response.status : 0;
    if (httpStatus === 400 || httpStatus === 401 || httpStatus === 403) {
      return { ok: false, status: 'invalid', httpStatus };
    }
    if (httpStatus === 429) return { ok: false, status: 'quota', httpStatus };
    return { ok: false, status: 'error', httpStatus };
  } catch {
    return { ok: false, status: 'network' };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
