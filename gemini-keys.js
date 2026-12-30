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
 *   [{ id, label, key, enabled, status, lastTested, lastStatus, lastUsed,
 *      lastError, exhaustedAt, cooldownUntil }]
 * The key is sent only in the x-goog-api-key header, never in a URL,
 * and is displayed masked with only its last 4 characters.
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
 *
 * Batch 27: callGemini provider finishReason + promptFeedback
 * blockReason aagay deta hai taake adhoora/blocked jawab caller
 * pehchan sakay; paste ki hui key ke andar ka whitespace (space,
 * line break, tab) saaf ho jata hai; aur testGeminiKey ko model
 * diya jaye to test asal model par ek chhoti request se hota hai —
 * models-list test key to parkhta hai magar us model ka quota nahi,
 * is liye Khooji ka test asal model tak jata hai (koi customer
 * data nahi, sirf "ping"). Key sirf phone par, header mein, aur
 * backup/export/GitHub/log/screenshot mein kabhi nahi.
 *
 * Batch 28: callGemini rotation quota/invalid par har usable key
 * ek dafa parkhta hai (3 keys, pehli do 429, teesri theek to
 * jawab aata hai); network/timeout par wahin rukta hai aur woh
 * key kharab nahi ginni jati.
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
 * Masks a key for display: sirf aakhri 4 characters, us se pehle fixed
 * bullets (Batch 21 P0 — pehle 4 kabhi nahi, aur lambai bhi nahi
 * khulti). Short keys (8 chars or fewer) are fully masked — never
 * reveal most of a short key.
 * @param {string} key
 * @returns {string}
 */
export function maskGeminiKey(key) {
  const value = String(key ?? '');
  if (value.length <= 8) return '••••••••';
  return `••••••••${value.slice(-4)}`;
}

/**
 * Paste ki hui key saaf karta hai (Batch 27): andar ka har
 * whitespace — space, line break, tab — hat jata hai, kyunke asal
 * key mein whitespace hota hi nahi aur paste mein aksar aa jata
 * hai. Sirf saaf shakal save/test hoti hai.
 */
export function normalizeGeminiKeyInput(value) {
  return String(value ?? '').replace(/\s+/g, '').slice(0, 200);
}

function sanitizeGeminiKeyEntry(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const status = GEMINI_KEY_STATUSES.includes(source.status) ? source.status : 'unused';
  return {
    id: typeof source.id === 'string' && source.id ? source.id : newGeminiKeyId(),
    label: String(source.label ?? '').trim().slice(0, 40) || 'Key',
    key: normalizeGeminiKeyInput(source.key),
    enabled: source.enabled !== false,
    status,
    lastTested: Number.isFinite(source.lastTested) ? source.lastTested : null,
    lastStatus: typeof source.lastStatus === 'string' ? source.lastStatus : null,
    lastUsed: Number.isFinite(source.lastUsed) ? source.lastUsed : null,
    lastError: source.lastError === 'invalid' || source.lastError === 'quota' ? source.lastError : null,
    // Exhausted cooldown (Batch 21): kab quota khatam hua aur Google ke
    // diye hue retry waqt ke mutabiq kab dobara try ho sakta hai.
    // cooldownUntil null = Google ne waqt nahi diya, tareekh ghari nahi jati.
    exhaustedAt: Number.isFinite(source.exhaustedAt) ? source.exhaustedAt : null,
    cooldownUntil: Number.isFinite(source.cooldownUntil) ? source.cooldownUntil : null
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

/**
 * Batch 23 storage sachai: likhna kaafi nahi, read-back tasdeeq bhi —
 * jo likha wahi wapas parha jaye tabhi true. Storage bhara ho ya
 * setItem khamoshi se nakam ho to false, aur har caller jhoota
 * "save/delete ho gaya" paighaam rokta hai. Key ki value kabhi
 * error/log mein nahi jati — muqabla sirf andar hota hai.
 */
function saveGeminiKeys(keys, storage) {
  if (!storage) return false;
  try {
    const serialized = JSON.stringify(keys.map(sanitizeGeminiKeyEntry));
    storage.setItem(GEMINI_KEYS_STORAGE_KEY, serialized);
    return storage.getItem(GEMINI_KEYS_STORAGE_KEY) === serialized;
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
  const value = normalizeGeminiKeyInput(key);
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
  // Storage fail par ok:false aur entry bhi wapas nahi — caller key
  // save honay ka jhoota paighaam nahi de sakta.
  if (!saveGeminiKeys(keys, storage)) return { ok: false, error: 'storage' };
  return { ok: true, entry };
}

/**
 * Splits pasted text into key candidates: one per line, commas also split.
 * Har piece ke andar ka whitespace saaf ho jata hai (Batch 27);
 * empties are counted, not kept.
 * @param {string} text
 * @returns {{ candidates: string[], emptyCount: number }}
 */
export function parseBulkGeminiKeys(text) {
  const pieces = String(text ?? '').split(/[\n,]+/);
  const candidates = [];
  let emptyCount = 0;
  for (const piece of pieces) {
    const value = normalizeGeminiKeyInput(piece);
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
  if (added.length && !saveGeminiKeys([...stored, ...added], storage)) {
    // Kuch save nahi hua: added gintee jhooti nahi jati, storageError
    // saaf hai taake UI salees storage paighaam dikha sakay.
    return {
      added: [], addedCount: 0, duplicateCount, invalidCount, emptyCount,
      skippedOverLimit, storageError: true
    };
  }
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
  // Read-back tasdeeq ke baghair delete ka daawa nahi.
  return saveGeminiKeys(kept, storage);
}

/**
 * Deletes EVERY stored key (multi-key sachai: card par "sab delete" ka
 * raasta, taake ek delete ke baad baqi keys chhupi na reh jayen).
 * @param {Storage|null} [storage]
 * @returns {number} kitni keys delete hui; storage fail par -1
 *   (keys waisi ki waisi hain, delete ka jhoota daawa nahi)
 */
export function removeAllGeminiKeys(storage = defaultStorage()) {
  const count = getGeminiKeys(storage).length;
  if (count && !saveGeminiKeys([], storage)) return -1;
  return count;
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
  return saveGeminiKeys(keys, storage);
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
  return saveGeminiKeys(keys, storage);
}

function updateGeminiKey(id, patch, storage) {
  const keys = getGeminiKeys(storage);
  const entry = keys.find((item) => item.id === id);
  if (!entry) return null;
  Object.assign(entry, patch);
  return saveGeminiKeys(keys, storage) ? entry : null;
}

/**
 * Marks a key exhausted (its free quota finished). Rotation skips it.
 * @param {string} id
 * @param {Storage|null} [storage]
 * @returns {Object|null} the updated entry
 */
export function markKeyExhausted(id, storage = defaultStorage(), options = {}) {
  return updateGeminiKey(id, {
    status: 'exhausted',
    lastError: 'quota',
    exhaustedAt: Number.isFinite(options?.now) ? options.now : nowMs(),
    cooldownUntil: Number.isFinite(options?.cooldownUntil) ? options.cooldownUntil : null
  }, storage);
}

/**
 * Marks a key failed (the key itself is invalid). Rotation skips it.
 * @param {string} id
 * @param {Storage|null} [storage]
 * @returns {Object|null} the updated entry
 */
export function markKeyFailed(id, storage = defaultStorage()) {
  return updateGeminiKey(id, {
    status: 'failed', lastError: 'invalid', exhaustedAt: null, cooldownUntil: null
  }, storage);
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
  entry.exhaustedAt = null;
  entry.cooldownUntil = null;
  return saveGeminiKeys(keys, storage) ? entry : null;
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
    entry.exhaustedAt = null;
    entry.cooldownUntil = null;
  } else if (status === 'invalid') {
    entry.status = 'failed';
    entry.lastError = 'invalid';
    entry.exhaustedAt = null;
    entry.cooldownUntil = null;
  } else if (status === 'quota') {
    entry.status = 'exhausted';
    entry.lastError = 'quota';
    entry.exhaustedAt = nowMs();
    entry.cooldownUntil = Number.isFinite(result?.cooldownUntil) ? result.cooldownUntil : null;
  }
  // network / timeout / error: status nahi hilta — dead connection ya
  // slow net dead key nahi hai.
  // Status save na ho to null: UI test ka natija to bata sakta hai,
  // magar status save honay ka daawa nahi kar sakta.
  return saveGeminiKeys(keys, storage) ? entry : null;
}

/**
 * The next key the system should run on: the active key first if it is
 * still usable, else the first unused usable key. Skips exhausted, failed
 * and disabled keys. Pure read — the caller adopts the result with
 * markKeyActive().
 * @param {Storage|null} [storage]
 * @returns {Object|null}
 */
export function getNextUsableKey(storage = defaultStorage(), now = nowMs()) {
  const keys = getGeminiKeys(storage);
  const usable = keys.filter((entry) => entry.enabled && (entry.status === 'active' || entry.status === 'unused'));
  const fresh = usable.find((entry) => entry.status === 'active') ?? usable[0] ?? null;
  if (fresh) return fresh;
  // Cooldown guzar chuki exhausted key dobara try ke qabil hai (quota
  // reset ho chuka ho sakta hai); cooldown ke andar wali skip rehti hai.
  return keys.find((entry) => entry.enabled && entry.status === 'exhausted'
    && Number.isFinite(entry.cooldownUntil) && entry.cooldownUntil <= now) ?? null;
}

/**
 * Earliest future cooldown among exhausted keys — "kab dobara try
 * karein" ki sachhi tareekh, jab Google ne retry waqt diya ho.
 * @returns {number|null} epoch ms ya null (waqt maloom nahi)
 */
export function earliestGeminiCooldownUntil(storage = defaultStorage(), now = nowMs()) {
  const future = getGeminiKeys(storage)
    .filter((entry) => entry.status === 'exhausted'
      && Number.isFinite(entry.cooldownUntil) && entry.cooldownUntil > now)
    .map((entry) => entry.cooldownUntil);
  return future.length ? Math.min(...future) : null;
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
 * Google ke diye hue retry waqt ko ms mein badalta hai: Retry-After
 * header (seconds ya HTTP-date) ya error body ka RetryInfo retryDelay
 * ("30s"). Waqt na mile to null — tareekh ghari nahi jati.
 */
export function geminiRetryAfterMs(response, json, now = nowMs()) {
  try {
    const header = response?.headers && typeof response.headers.get === 'function'
      ? response.headers.get('retry-after')
      : null;
    if (header) {
      const seconds = Number(header);
      if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
      const when = Date.parse(header);
      if (Number.isFinite(when) && when > now) return when - now;
    }
  } catch { /* header na parha jaye to body dekho */ }
  const details = json?.error?.details;
  if (Array.isArray(details)) {
    for (const detail of details) {
      const delay = detail?.retryDelay;
      if (typeof delay === 'string') {
        const match = /^([\d.]+)s$/.exec(delay.trim());
        if (match) return Math.round(Number(match[1]) * 1000);
      }
    }
  }
  return null;
}

function geminiErrorBodySaysInvalidKey(json) {
  try {
    const haystack = JSON.stringify(json?.error ?? '');
    return /API_KEY_INVALID|api key not valid|invalid api key/i.test(haystack);
  } catch {
    return false;
  }
}

/**
 * Ek HTTP jawab ki sachhi pehchan (Batch 21 error sachai):
 * 429 = quota, 401/403 = key nahi chali, 400 sirf tab invalid jab body
 * API_KEY_INVALID kahe (warna request ki ghalti hai, key ki nahi),
 * baqi sab generic error.
 */
async function classifyGeminiHttpFailure(response) {
  const httpStatus = response ? response.status : 0;
  let json = null;
  try { json = response && typeof response.json === 'function' ? await response.json() : null; } catch { json = null; }
  if (httpStatus === 429) {
    const retryAfterMs = geminiRetryAfterMs(response, json);
    return {
      error: 'quota',
      httpStatus,
      ...(retryAfterMs !== null ? { retryAfterMs, cooldownUntil: nowMs() + retryAfterMs } : {})
    };
  }
  if (httpStatus === 401 || httpStatus === 403
      || (httpStatus === 400 && geminiErrorBodySaysInvalidKey(json))) {
    return { error: 'invalid', httpStatus };
  }
  return { error: 'error', httpStatus };
}

/**
 * Key sirf x-goog-api-key header mein jati hai — URL mein kabhi nahi
 * (URL log/history/screenshot mein reh sakta hai, header nahi).
 * Timeout alag pehchana jata hai: slow net ghalat key nahi hai.
 */
async function geminiFetch(fetchFn, url, { method, key, body, timeoutMs }) {
  let controller = null;
  let timeoutId = null;
  let timedOut = false;
  try {
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      timeoutId = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    }
    const response = await fetchFn(url, {
      method,
      headers: {
        'x-goog-api-key': key,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: controller ? controller.signal : undefined
    });
    return { response };
  } catch (err) {
    if (timedOut || err?.name === 'AbortError' || err?.name === 'TimeoutError') {
      return { failure: 'timeout' };
    }
    return { failure: 'network' };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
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
 * - Picks the next usable key (active first, else first unused, else a
 *   cooled-down exhausted key; skips exhausted-in-cooldown / failed /
 *   disabled keys) and POSTs to models/{model}:generateContent. The key
 *   travels ONLY in the x-goog-api-key header, never in the URL.
 * - On 429 (quota) it marks that key exhausted (with Google's cooldown
 *   tareekh when given); on an invalid key it marks it failed. Batch
 *   28: quota/invalid par har usable key ek dafa parkhi jati hai
 *   (sirf do koshish nahi). A network error, a timeout and other
 *   HTTP errors stop wahin — not retried on another key and never
 *   move a key's status.
 * - On success the serving key is adopted as active (markKeyActive) and
 *   its id is returned, so the settings list shows which key is running.
 *   Batch 27: finishReason (STOP / MAX_TOKENS / SAFETY / ...) aur
 *   promptFeedback blockReason bhi aagay jatay hain jab provider de,
 *   taake caller adhoora/blocked jawab save na karay.
 * - Returns { ok: true, text, raw, model, keyId, finishReason?, blockReason? } or
 *   { ok: false, error, reason?, cooldownUntil?, httpStatus? } where
 *   error is one of:
 *     'no-keys'      — no keys stored at all
 *     'all-exhausted'— keys exist but none usable, or every usable
 *                      key failed at the key level; reason says sach kya hai:
 *                      'quota' | 'invalid' | 'mixed' | 'disabled', and
 *                      cooldownUntil (epoch ms) jab Google ne diya ho
 *     'network'      — fetch itself failed (offline)
 *     'timeout'      — waqt khatam, net slow (key kharab nahi)
 *     'error'        — any other HTTP failure
 * The key itself is never logged or returned.
 *
 * @param {Object} args
 * @param {string} [args.model='gemini-2.5-flash']
 * @param {Array} args.contents — Gemini contents array (required)
 * @param {Object} [args.generationConfig]
 * @param {Function|null} [args.fetchFn] — injected fetch (tests)
 * @param {Storage|null} [args.storage]
 * @param {number} [args.timeoutMs=30000]
 * @returns {Promise<Object>}
 */
export async function callGemini({ model = 'gemini-2.5-flash', contents, generationConfig, fetchFn = defaultFetch(), storage = defaultStorage(), timeoutMs = 30000 } = {}) {
  if (!Array.isArray(contents) || contents.length === 0) {
    return { ok: false, error: 'error' };
  }
  if (typeof fetchFn !== 'function') return { ok: false, error: 'network' };

  async function attempt(entry) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const body = { contents };
    if (generationConfig && typeof generationConfig === 'object') body.generationConfig = generationConfig;
    const { response, failure } = await geminiFetch(fetchFn, url, {
      method: 'POST', key: entry.key, body, timeoutMs
    });
    if (failure) return { ok: false, error: failure };
    if (response && response.ok) {
      const json = await response.json().catch(() => null);
      markKeyActive(entry.id, storage);
      const finishReason = typeof json?.candidates?.[0]?.finishReason === 'string'
        ? json.candidates[0].finishReason : null;
      const blockReason = typeof json?.promptFeedback?.blockReason === 'string'
        ? json.promptFeedback.blockReason : null;
      return {
        ok: true, text: extractGeminiText(json), raw: json, model, keyId: entry.id,
        ...(finishReason ? { finishReason } : {}),
        ...(blockReason ? { blockReason } : {})
      };
    }
    const classified = await classifyGeminiHttpFailure(response);
    return { ok: false, ...classified };
  }

  function keyLevelFailure(reasons, httpStatus) {
    const unique = [...new Set(reasons)];
    const failure = {
      ok: false,
      error: 'all-exhausted',
      reason: unique.length === 1 ? unique[0] : 'mixed'
    };
    if (Number.isFinite(httpStatus)) failure.httpStatus = httpStatus;
    const cooldownUntil = earliestGeminiCooldownUntil(storage);
    if (cooldownUntil !== null) failure.cooldownUntil = cooldownUntil;
    return failure;
  }

  const stored = getGeminiKeys(storage);
  if (stored.length === 0) return { ok: false, error: 'no-keys' };

  // Batch 28 rotation: quota (429) ya invalid key par har usable
  // key ek dafa parkhi jati hai — 3 keys mein pehli do 429 aur
  // teesri theek ho to jawab teesri se aata hai, sirf do koshish
  // par all-exhausted nahi hota. Network/timeout/generic error
  // par wahin ruk jata hai: woh key kharab nahi ginni jati, us
  // ka status nahi hilta, aur baqi keys bhi nahi parkhi jatin
  // (net band ho to har key ko azmana bekaar hai). Tried set ek
  // hi key ko dobara azmanay se rokta hai, chahe cooldown guzar
  // chuka ho ya status save na hua ho.
  const triedIds = new Set();
  const keyReasons = [];
  let lastHttpStatus;
  for (;;) {
    const entry = getNextUsableKey(storage);
    if (!entry || triedIds.has(entry.id)) {
      if (keyReasons.length) return keyLevelFailure(keyReasons, lastHttpStatus);
      const reasons = getGeminiKeys(storage)
        .filter((item) => item.enabled)
        .map((item) => (item.status === 'exhausted' ? 'quota' : item.status === 'failed' ? 'invalid' : null))
        .filter(Boolean);
      return keyLevelFailure(reasons.length ? reasons : ['disabled'], undefined);
    }
    triedIds.add(entry.id);
    const result = await attempt(entry);
    if (result.ok) return result;
    if (result.error === 'quota' || result.error === 'invalid') {
      if (result.error === 'quota') {
        markKeyExhausted(entry.id, storage, { cooldownUntil: result.cooldownUntil });
      } else markKeyFailed(entry.id, storage);
      keyReasons.push(result.error);
      lastHttpStatus = result.httpStatus;
      continue;
    }
    // network / timeout / generic HTTP error: wahin rukain.
    return result;
  }
}

/**
 * Tests one key against Gemini — no user data is ever sent, only the
 * key itself, and only in the x-goog-api-key header (URL mein kabhi
 * nahi). Classifies the outcome sach ke saath so the caller can show
 * words and move the status.
 * Batch 27 mehfooz tareeqa: options.model diya jaye to test asal
 * model par ek chhoti "ping" request se hota hai — models-list test
 * key ki pehchan to kar deta hai magar us model ka quota khatam ho
 * to bhi "key theek hai" keh deta tha, jo Khooji ke liye jhooti
 * tasalli hai. Asal model test mein koi customer data nahi jata,
 * sirf ek lafz aur ek token ki hadd hai. Model na diya jaye to
 * purana models-list test waisa hi chalta hai (settings card).
 * @param {string} key
 * @param {Function|null} [fetchFn] — injected fetch (tests); defaults to global fetch
 * @param {Object} [options] — { timeoutMs, model }
 * @returns {Promise<{ ok: boolean, status: string, httpStatus?: number, cooldownUntil?: number, model?: string }>}
 *   status: 'ok' | 'invalid' | 'quota' | 'network' | 'timeout' | 'error'
 */
export async function testGeminiKey(key, fetchFn = defaultFetch(), options = {}) {
  const value = normalizeGeminiKeyInput(key);
  if (!value) return { ok: false, status: 'invalid' };
  if (typeof fetchFn !== 'function') return { ok: false, status: 'network' };
  const timeoutMs = Number.isFinite(options?.timeoutMs) ? options.timeoutMs : 15000;
  const model = typeof options?.model === 'string' && options.model.trim()
    ? options.model.trim() : null;
  const { response, failure } = model
    ? await geminiFetch(fetchFn,
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST', key: value, timeoutMs,
        body: {
          contents: [{ role: 'user', parts: [{ text: 'ping' }] }],
          generationConfig: { maxOutputTokens: 1, temperature: 0 }
        }
      })
    : await geminiFetch(fetchFn, GEMINI_MODELS_URL, {
      method: 'GET', key: value, timeoutMs
    });
  if (failure) return { ok: false, status: failure, ...(model ? { model } : {}) };
  if (response && response.ok) return { ok: true, status: 'ok', ...(model ? { model } : {}) };
  const classified = await classifyGeminiHttpFailure(response);
  const result = {
    ok: false, status: classified.error, httpStatus: classified.httpStatus,
    ...(model ? { model } : {})
  };
  if (Number.isFinite(classified.cooldownUntil)) result.cooldownUntil = classified.cooldownUntil;
  if (Number.isFinite(classified.retryAfterMs)) result.retryAfterMs = classified.retryAfterMs;
  return result;
}
