import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { TRANSLATIONS } from '../nav-language.js';
import {
  GEMINI_KEYS_STORAGE_KEY,
  MAX_GEMINI_KEYS,
  maskGeminiKey,
  getGeminiKeys,
  addGeminiKey,
  parseBulkGeminiKeys,
  addGeminiKeysBulk,
  removeGeminiKey,
  renameGeminiKey,
  setGeminiKeyEnabled,
  markKeyExhausted,
  markKeyFailed,
  markKeyActive,
  recordKeyTest,
  getNextUsableKey,
  testGeminiKey,
  extractGeminiText,
  callGemini
} from '../gemini-keys.js';
import { renderGeminiKeysListHtml, initGeminiKeysSettingsModal } from '../gemini-keys-settings.js';

// Placeholder keys only — never a real key. These are fake strings the
// tests invent; nothing here can call Gemini for real.
const KEY_A = 'test-key-alpha-0001';
const KEY_B = 'test-key-bravo-0002';
const KEY_C = 'test-key-charlie-0003';

function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
    _data: data
  };
}

function fillStorage(n, prefix = 'test-key-fill') {
  const storage = fakeStorage();
  for (let i = 1; i <= n; i += 1) addGeminiKey('', `${prefix}-${String(i).padStart(4, '0')}`, storage);
  return storage;
}

/* ---------------- masking ---------------- */

test('gemini keys: masking shows only last 4 (Batch21)', () => {
  assert.equal(maskGeminiKey(KEY_A), '••••••••0001');
  assert.equal(maskGeminiKey('short'), '••••••••');
  assert.equal(maskGeminiKey('12345678'), '••••••••');
});

test('gemini keys: no full key ever appears in the rendered list HTML', () => {
  const storage = fakeStorage();
  addGeminiKey('My key', KEY_A, storage);
  const html = renderGeminiKeysListHtml(getGeminiKeys(storage), (k) => TRANSLATIONS.en[k] ?? k);
  assert.ok(!html.includes(KEY_A), 'full key leaked into list HTML');
  assert.ok(html.includes(maskGeminiKey(KEY_A)), 'masked key missing');
  assert.ok(html.includes('My key'), 'label missing');
});

/* ---------------- add / limit / delete / persistence ---------------- */

test('gemini keys: add up to 10, the 11th is refused', () => {
  const storage = fillStorage(10);
  assert.equal(getGeminiKeys(storage).length, 10);
  const over = addGeminiKey('', 'test-key-extra-0011', storage);
  assert.equal(over.ok, false);
  assert.equal(over.error, 'limit');
  assert.equal(getGeminiKeys(storage).length, 10);
});

test('gemini keys: empty, too-short and duplicate adds are refused', () => {
  const storage = fakeStorage();
  assert.deepEqual(addGeminiKey('', '', storage).error, 'empty');
  assert.deepEqual(addGeminiKey('', 'tiny', storage).error, 'too-short');
  assert.equal(addGeminiKey('First', KEY_A, storage).ok, true);
  assert.deepEqual(addGeminiKey('Again', KEY_A, storage).error, 'duplicate');
  assert.equal(getGeminiKeys(storage).length, 1);
});

test('gemini keys: delete removes only that key; persistence round-trips', () => {
  const storage = fakeStorage();
  const a = addGeminiKey('A', KEY_A, storage).entry;
  addGeminiKey('B', KEY_B, storage);
  assert.equal(removeGeminiKey(a.id, storage), true);
  assert.equal(removeGeminiKey(a.id, storage), false);
  const keys = getGeminiKeys(storage);
  assert.equal(keys.length, 1);
  assert.equal(keys[0].key, KEY_B);
  // A fresh read of the same storage sees the same keys (round-trip).
  assert.equal(JSON.parse(storage._data[GEMINI_KEYS_STORAGE_KEY]).length, 1);
  assert.equal(getGeminiKeys(storage)[0].label, 'B');
});

test('gemini keys: corrupt storage reads as no keys, never throws', () => {
  const storage = fakeStorage();
  storage.setItem(GEMINI_KEYS_STORAGE_KEY, '{not json');
  assert.deepEqual(getGeminiKeys(storage), []);
  storage.setItem(GEMINI_KEYS_STORAGE_KEY, JSON.stringify({ not: 'an array' }));
  assert.deepEqual(getGeminiKeys(storage), []);
});

test('gemini keys: rename trims, caps at 40 chars, empty keeps the old label', () => {
  const storage = fakeStorage();
  const entry = addGeminiKey('Old', KEY_A, storage).entry;
  assert.equal(renameGeminiKey(entry.id, '  New name  ', storage), true);
  assert.equal(getGeminiKeys(storage)[0].label, 'New name');
  assert.equal(renameGeminiKey(entry.id, '   ', storage), true);
  assert.equal(getGeminiKeys(storage)[0].label, 'New name');
  assert.equal(renameGeminiKey('no-such-id', 'X', storage), false);
});

/* ---------------- status transitions + rotation ---------------- */

test('gemini keys: status transitions unused -> active -> exhausted, failed revives on ok', () => {
  const storage = fakeStorage();
  const a = addGeminiKey('A', KEY_A, storage).entry;
  const b = addGeminiKey('B', KEY_B, storage).entry;
  assert.equal(getGeminiKeys(storage)[0].status, 'unused');

  markKeyActive(a.id, storage);
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).status, 'active');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).lastUsed !== null, true);

  // Adopting B demotes A back to unused — only one key is active at a time.
  markKeyActive(b.id, storage);
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).status, 'unused');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === b.id).status, 'active');

  markKeyExhausted(b.id, storage);
  const exhausted = getGeminiKeys(storage).find((k) => k.id === b.id);
  assert.equal(exhausted.status, 'exhausted');
  assert.equal(exhausted.lastError, 'quota');

  markKeyFailed(a.id, storage);
  const failed = getGeminiKeys(storage).find((k) => k.id === a.id);
  assert.equal(failed.status, 'failed');
  assert.equal(failed.lastError, 'invalid');

  // A failed key that tests ok revives to active.
  recordKeyTest(a.id, { status: 'ok' }, storage);
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).status, 'active');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).lastStatus, 'ok');

  // A network error never moves a status.
  recordKeyTest(a.id, { status: 'network' }, storage);
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).status, 'active');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).lastStatus, 'network');
});

test('gemini keys: getNextUsableKey prefers the active key, skips exhausted/failed/disabled', () => {
  const storage = fakeStorage();
  const a = addGeminiKey('A', KEY_A, storage).entry;
  const b = addGeminiKey('B', KEY_B, storage).entry;
  const c = addGeminiKey('C', KEY_C, storage).entry;
  // No active key yet: first unused in stored order.
  assert.equal(getNextUsableKey(storage).id, a.id);
  markKeyActive(b.id, storage);
  assert.equal(getNextUsableKey(storage).id, b.id);
  markKeyExhausted(b.id, storage);
  assert.equal(getNextUsableKey(storage).id, a.id);
  markKeyFailed(a.id, storage);
  assert.equal(getNextUsableKey(storage).id, c.id);
  setGeminiKeyEnabled(c.id, false, storage);
  assert.equal(getNextUsableKey(storage), null);
});

/* ---------------- key test classification ---------------- */

function fakeFetchFor(map) {
  return async (url, options) => {
    const key = options?.headers?.['x-goog-api-key'] || '';
    const hit = Object.entries(map).find(([needle]) => key.includes(needle));
    if (!hit) return { ok: true, status: 200, json: async () => ({ models: [] }) };
    const status = hit[1];
    if (status === 'throw') throw new Error('offline');
    return { ok: status === 200, status, json: async () => ({}) };
  };
}

test('gemini keys: test classifies ok / invalid / quota / network', async () => {
  const fetchFn = fakeFetchFor({ 'test-key-alpha': 200, 'test-key-bravo': 401, 'test-key-charlie': 429, 'test-key-delta': 'throw' });
  assert.deepEqual(await testGeminiKey(KEY_A, fetchFn), { ok: true, status: 'ok' });
  assert.deepEqual(await testGeminiKey(KEY_B, fetchFn), { ok: false, status: 'invalid', httpStatus: 401 });
  assert.deepEqual(await testGeminiKey(KEY_C, fetchFn), { ok: false, status: 'quota', httpStatus: 429 });
  assert.deepEqual(await testGeminiKey('test-key-delta-0004', fetchFn), { ok: false, status: 'network' });
});

/* ---------------- bulk add ---------------- */

test('gemini keys: bulk parse splits newlines + commas, trims, counts empties', () => {
  // Separator runs collapse (', ' and '\n\n' are one split each), so the
  // only empty piece here is the trailing one after the final newline.
  const { candidates, emptyCount } = parseBulkGeminiKeys(`  ${KEY_A}  \n\n${KEY_B},${KEY_C} ,\n`);
  assert.deepEqual(candidates, [KEY_A, KEY_B, KEY_C]);
  assert.equal(emptyCount, 1);
});

test('gemini keys: bulk add dedupes within the paste and against stored keys, labels sequentially', () => {
  const storage = fakeStorage();
  addGeminiKey('Key 1', KEY_A, storage);
  const result = addGeminiKeysBulk(`${KEY_A}\n${KEY_B}\n${KEY_B}\n${KEY_C}`, storage);
  assert.equal(result.addedCount, 2);
  assert.equal(result.duplicateCount, 2);
  assert.deepEqual(result.added.map((entry) => entry.label), ['Key 2', 'Key 3']);
  assert.equal(getGeminiKeys(storage).length, 3);
});

test('gemini keys: bulk add stops at 10 and reports the skipped count', () => {
  const storage = fillStorage(8);
  const paste = ['test-key-bulk-0001', 'test-key-bulk-0002', 'test-key-bulk-0003', 'test-key-bulk-0004'].join('\n');
  const result = addGeminiKeysBulk(paste, storage);
  assert.equal(result.addedCount, 2);
  assert.equal(result.skippedOverLimit, 2);
  assert.equal(getGeminiKeys(storage).length, 10);
  assert.deepEqual(result.added.map((entry) => entry.label), ['Key 9', 'Key 10']);
});

test('gemini keys: bulk summary counts match the paste exactly', () => {
  const storage = fakeStorage();
  // Leading newline = the 1 empty piece; KEY_A twice = 1 duplicate;
  // 'short' is too short to be a key = 1 invalid.
  const result = addGeminiKeysBulk(`\n${KEY_A}, ${KEY_A}\nshort\n${KEY_B}`, storage);
  assert.equal(result.addedCount, 2);
  assert.equal(result.duplicateCount, 1);
  assert.equal(result.invalidCount, 1);
  assert.equal(result.emptyCount, 1);
  assert.equal(result.skippedOverLimit, 0);
});

/* ---------------- central client: callGemini ---------------- */

function geminiFetchFor(map) {
  // map: key needle -> { httpStatus, text } or 'throw'
  return async (url, options) => {
    const key = options?.headers?.['x-goog-api-key'] || '';
    const hit = Object.entries(map).find(([needle]) => key.includes(needle));
    const body = options && options.body ? JSON.parse(options.body) : {};
    assert.ok(Array.isArray(body.contents), 'callGemini posts a contents array');
    if (!hit) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'default answer' }] } }] }) };
    const spec = hit[1];
    if (spec === 'throw') throw new Error('offline');
    if (spec.httpStatus === 200) {
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: spec.text }] } }] }) };
    }
    return { ok: false, status: spec.httpStatus, json: async () => ({}) };
  };
}

const CONTENTS = [{ role: 'user', parts: [{ text: 'test question' }] }];

test('gemini keys: callGemini succeeds on the first key and adopts it as active', async () => {
  const storage = fakeStorage();
  const a = addGeminiKey('A', KEY_A, storage).entry;
  addGeminiKey('B', KEY_B, storage);
  const fetchFn = geminiFetchFor({ 'test-key-alpha': { httpStatus: 200, text: 'hello there' } });
  const result = await callGemini({ model: 'gemini-2.5-flash', contents: CONTENTS, fetchFn, storage });
  assert.equal(result.ok, true);
  assert.equal(result.text, 'hello there');
  assert.equal(result.keyId, a.id);
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).status, 'active');
});

test('gemini keys: callGemini retries once on 429 — key 1 exhausted, key 2 serves', async () => {
  const storage = fakeStorage();
  const a = addGeminiKey('A', KEY_A, storage).entry;
  const b = addGeminiKey('B', KEY_B, storage).entry;
  const fetchFn = geminiFetchFor({
    'test-key-alpha': { httpStatus: 429 },
    'test-key-bravo': { httpStatus: 200, text: 'second key answered' }
  });
  const result = await callGemini({ contents: CONTENTS, fetchFn, storage });
  assert.equal(result.ok, true);
  assert.equal(result.text, 'second key answered');
  assert.equal(result.keyId, b.id);
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).status, 'exhausted');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === b.id).status, 'active');
});

test('gemini keys: callGemini returns a plain error when all keys are exhausted', async () => {
  const storage = fakeStorage();
  const a = addGeminiKey('A', KEY_A, storage).entry;
  const b = addGeminiKey('B', KEY_B, storage).entry;
  const fetchFn = geminiFetchFor({
    'test-key-alpha': { httpStatus: 429 },
    'test-key-bravo': { httpStatus: 429 }
  });
  const result = await callGemini({ contents: CONTENTS, fetchFn, storage });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'all-exhausted');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).status, 'exhausted');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === b.id).status, 'exhausted');
  // A later rotation skips both.
  assert.equal(getNextUsableKey(storage), null);
});

test('gemini keys: callGemini marks an invalid key failed, retries, and skips it next time', async () => {
  const storage = fakeStorage();
  const a = addGeminiKey('A', KEY_A, storage).entry;
  const b = addGeminiKey('B', KEY_B, storage).entry;
  const fetchFn = geminiFetchFor({
    'test-key-alpha': { httpStatus: 401 },
    'test-key-bravo': { httpStatus: 200, text: 'good key answered' }
  });
  const result = await callGemini({ contents: CONTENTS, fetchFn, storage });
  assert.equal(result.ok, true);
  assert.equal(result.keyId, b.id);
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).status, 'failed');
  // Next time the failed key is skipped outright.
  assert.equal(getNextUsableKey(storage).id, b.id);
});

test('gemini keys: callGemini network error is plain and moves no status', async () => {
  const storage = fakeStorage();
  const a = addGeminiKey('A', KEY_A, storage).entry;
  const fetchFn = geminiFetchFor({ 'test-key-alpha': 'throw' });
  const result = await callGemini({ contents: CONTENTS, fetchFn, storage });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'network');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).status, 'unused');
});

test('gemini keys: callGemini with no keys stored reports no-keys', async () => {
  const storage = fakeStorage();
  const result = await callGemini({ contents: CONTENTS, fetchFn: geminiFetchFor({}), storage });
  assert.deepEqual(result, { ok: false, error: 'no-keys' });
});

test('gemini keys: extractGeminiText joins parts and tolerates empty responses', () => {
  assert.equal(extractGeminiText({ candidates: [{ content: { parts: [{ text: 'a' }, { text: 'b' }] } }] }), 'ab');
  assert.equal(extractGeminiText({}), '');
  assert.equal(extractGeminiText(null), '');
});

/* ---------------- list rendering: four distinct statuses ---------------- */

test('gemini keys: list renders each status with its own badge class + word', () => {
  const storage = fakeStorage();
  const a = addGeminiKey('Unused one', KEY_A, storage).entry;
  const b = addGeminiKey('Active one', KEY_B, storage).entry;
  const c = addGeminiKey('Tired one', KEY_C, storage).entry;
  markKeyActive(b.id, storage);
  markKeyExhausted(c.id, storage);
  const d = addGeminiKey('Bad one', 'test-key-delta-0004', storage).entry;
  markKeyFailed(d.id, storage);
  const html = renderGeminiKeysListHtml(getGeminiKeys(storage), (k) => TRANSLATIONS.en[k] ?? k);
  assert.ok(html.includes('gemini-key-status--unused'), 'unused badge class missing');
  assert.ok(html.includes('gemini-key-status--active'), 'active badge class missing');
  assert.ok(html.includes('gemini-key-status--exhausted'), 'exhausted badge class missing');
  assert.ok(html.includes('gemini-key-status--failed'), 'failed badge class missing');
  assert.ok(html.includes('>Unused<'), 'unused word missing');
  assert.ok(html.includes('>Active<'), 'active word missing');
  assert.ok(html.includes('>Exhausted<'), 'exhausted word missing');
  assert.ok(html.includes('>Failed<'), 'failed word missing');
  assert.ok(!html.includes(KEY_A) && !html.includes(KEY_B) && !html.includes(KEY_C), 'a full key leaked');
  assert.ok(html.includes('Unused one') && html.includes('Bad one'), 'labels missing');
  assert.ok(html.includes('data-gemini-action="test"'), 'Test button missing');
  assert.ok(html.includes('data-gemini-action="delete"'), 'Delete button missing');
  void a;
});

test('gemini keys: list escapes a hostile label instead of rendering it', () => {
  const storage = fakeStorage();
  addGeminiKey('<script>alert(1)</script>', KEY_A, storage);
  const html = renderGeminiKeysListHtml(getGeminiKeys(storage), (k) => TRANSLATIONS.en[k] ?? k);
  assert.ok(!html.includes('<script>alert(1)</script>'), 'label was not escaped');
  assert.ok(html.includes('&lt;script&gt;'), 'escaped label missing');
});

/* ---------------- i18n: every gemini key in both dictionaries ---------------- */

const GEMINI_I18N_KEYS = [
  'gemini_keys_title', 'gemini_keys_subtitle', 'gemini_keys_label_aria',
  'gemini_keys_status_unused', 'gemini_keys_status_active', 'gemini_keys_status_exhausted', 'gemini_keys_status_failed',
  'gemini_keys_test', 'gemini_keys_testing', 'gemini_keys_delete',
  'gemini_keys_add_label', 'gemini_keys_add_key', 'gemini_keys_add', 'gemini_keys_show', 'gemini_keys_hide',
  'gemini_keys_empty', 'gemini_keys_added', 'gemini_keys_add_empty', 'gemini_keys_add_short',
  'gemini_keys_duplicate', 'gemini_keys_limit', 'gemini_keys_deleted',
  'gemini_keys_test_ok', 'gemini_keys_test_invalid', 'gemini_keys_test_quota', 'gemini_keys_test_network', 'gemini_keys_test_error',
  'gemini_keys_bulk_title', 'gemini_keys_bulk_help', 'gemini_keys_bulk_add',
  'gemini_keys_bulk_summary', 'gemini_keys_bulk_invalid', 'gemini_keys_bulk_empty',
  'gemini_keys_close'
];

test('gemini keys: every gemini_keys_* string exists in English and Urdu', () => {
  for (const key of GEMINI_I18N_KEYS) {
    assert.ok(TRANSLATIONS.en[key], `missing en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `missing ur ${key}`);
  }
});

test('gemini keys: bulk summary substitutes counts in both languages', async () => {
  const { t } = await import('../nav-language.js');
  assert.equal(
    t('gemini_keys_bulk_summary', 'en', { added: 7, duplicates: 2, skipped: 1 }),
    '7 keys added, 2 duplicates, 1 skipped (10-key limit).'
  );
  assert.equal(
    t('gemini_keys_bulk_summary', 'ur', { added: 7, duplicates: 2, skipped: 1 }),
    '7 keys add ho gayi, 2 duplicate thi, 1 limit ki wajah se reh gayi'
  );
});

/* ---------------- wiring: dialog + menu + app + CSS ---------------- */

test('gemini keys: dialog and menu button exist in index.html, controller wired in app.js', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="geminiKeysSettingsModal"'), 'dialog missing from index.html');
  assert.ok(html.includes('id="mobileMoreGeminiKeysBtn"'), 'More-menu button missing');
  assert.ok(html.includes('data-mobile-more="gemini-keys"'), 'menu action missing');
  assert.ok(html.includes('id="geminiKeysList"'), 'list container missing');
  assert.ok(html.includes('id="geminiKeysBulkInput"'), 'bulk textarea missing');
  assert.ok(html.includes('id="geminiKeysBulkAddBtn"'), 'bulk add button missing');
  assert.ok(html.includes('id="geminiKeysAddForm"'), 'add form missing');
  assert.ok(!html.includes('AIza'), 'no real-looking key in the markup');

  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("from './gemini-keys-settings.js"), 'controller not imported in app.js');
  assert.ok(app.includes('initGeminiKeysSettingsModal()'), 'controller not initialised in app.js');
  assert.ok(app.includes('geminiKeysSettingsController'), 'controller not exposed on window');
});

test('gemini keys: status CSS is token-only (no new hex) and covers all four states', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const start = css.indexOf('.gemini-key-status');
  assert.ok(start !== -1, 'gemini status CSS missing');
  const block = css.slice(start, css.indexOf('.gemini-key-input-row'));
  assert.ok(block.includes('.gemini-key-status--active'), 'active pill CSS missing');
  assert.ok(block.includes('.gemini-key-status--unused'), 'unused pill CSS missing');
  assert.ok(block.includes('.gemini-key-status--exhausted'), 'exhausted pill CSS missing');
  assert.ok(block.includes('.gemini-key-status--failed'), 'failed pill CSS missing');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'gemini status CSS must be theme tokens only (no new hex)');
});

/* ---------------- controller against a fake document ---------------- */

function fakeElement(id) {
  const listeners = {};
  const el = {
    id,
    value: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    open: false,
    disabled: false,
    type: 'password',
    _attrs: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    style: {},
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    fire(type, event = {}) {
      const full = { ...event, target: event.target ?? el, preventDefault() {} };
      for (const fn of listeners[type] ?? []) fn(full);
    },
    setAttribute(name, value) { el._attrs[name] = value; },
    getAttribute(name) { return el._attrs[name] ?? null; },
    removeAttribute(name) { delete el._attrs[name]; },
    focus() { el._focused = true; },
    showModal() { el.open = true; },
    close() { el.open = false; },
    click() { el.fire('click'); }
  };
  return el;
}

function fakeDocument() {
  const ids = [
    'geminiKeysSettingsModal', 'geminiKeysList', 'geminiKeysEmpty', 'geminiKeysCount',
    'geminiKeysMessage', 'geminiKeysAddForm', 'geminiNewKeyLabel', 'geminiNewKeyInput',
    'geminiNewKeyShowBtn', 'geminiKeysBulkInput', 'geminiKeysBulkAddBtn', 'geminiKeysBulkSummary',
    'closeGeminiKeysSettingsModalBtn', 'geminiKeysCloseFooterBtn', 'mobileMoreGeminiKeysBtn'
  ];
  const elements = {};
  for (const id of ids) elements[id] = fakeElement(id);
  return {
    getElementById: (id) => elements[id] ?? null,
    _elements: elements
  };
}

function fakeActionTarget(action, id) {
  const target = {
    getAttribute: (name) => (name === 'data-gemini-action' ? action : name === 'data-gemini-id' ? id : null),
    closest: (selector) => (selector === '[data-gemini-action]' ? target : null)
  };
  return target;
}

test('gemini keys: controller opens, renders, adds via the form, and closes', () => {
  const storage = fakeStorage();
  const doc = fakeDocument();
  const controller = initGeminiKeysSettingsModal({ document: doc, storage });
  assert.ok(controller, 'controller did not initialise');
  assert.equal(doc._elements.geminiKeysSettingsModal.open, false);
  controller.open();
  assert.equal(doc._elements.geminiKeysSettingsModal.open, true);
  assert.equal(doc._elements.geminiKeysEmpty.hidden, false);
  assert.equal(doc._elements.geminiKeysCount.textContent, '0 / 10');

  doc._elements.geminiNewKeyLabel.value = 'Work key';
  doc._elements.geminiNewKeyInput.value = KEY_A;
  doc._elements.geminiKeysAddForm.fire('submit');
  assert.equal(getGeminiKeys(storage).length, 1);
  assert.equal(getGeminiKeys(storage)[0].label, 'Work key');
  assert.equal(doc._elements.geminiKeysEmpty.hidden, true);
  assert.equal(doc._elements.geminiKeysCount.textContent, '1 / 10');
  assert.ok(!doc._elements.geminiKeysList.innerHTML.includes(KEY_A), 'full key in rendered list');
  assert.ok(doc._elements.geminiKeysMessage.textContent.includes('Work key'), 'add message missing');

  controller.close();
  assert.equal(doc._elements.geminiKeysSettingsModal.open, false);
});

test('gemini keys: controller refuses the 11th key with a plain message', () => {
  const storage = fillStorage(10);
  const doc = fakeDocument();
  const controller = initGeminiKeysSettingsModal({ document: doc, storage });
  controller.open();
  doc._elements.geminiNewKeyInput.value = 'test-key-extra-0011';
  doc._elements.geminiKeysAddForm.fire('submit');
  assert.equal(getGeminiKeys(storage).length, 10);
  assert.ok(doc._elements.geminiKeysMessage.textContent.length > 0, 'no limit message shown');
});

test('gemini keys: controller bulk-adds and shows the summary counts', () => {
  const storage = fakeStorage();
  addGeminiKey('Key 1', KEY_A, storage);
  const doc = fakeDocument();
  const controller = initGeminiKeysSettingsModal({ document: doc, storage });
  controller.open();
  doc._elements.geminiKeysBulkInput.value = `${KEY_A}\n${KEY_B}, ${KEY_C}\n\n`;
  doc._elements.geminiKeysBulkAddBtn.fire('click');
  assert.equal(getGeminiKeys(storage).length, 3);
  const summary = doc._elements.geminiKeysBulkSummary.textContent;
  assert.ok(summary.includes('2'), 'summary does not report the 2 added keys');
  assert.ok(summary.includes('1'), 'summary does not report the 1 duplicate');
});

test('gemini keys: controller Test button marks a good key active and a bad key failed', async () => {
  const storage = fakeStorage();
  const a = addGeminiKey('A', KEY_A, storage).entry;
  const b = addGeminiKey('B', KEY_B, storage).entry;
  const fetchFn = fakeFetchFor({ 'test-key-alpha': 200, 'test-key-bravo': 401 });
  const doc = fakeDocument();
  const controller = initGeminiKeysSettingsModal({ document: doc, storage, fetchFn });
  controller.open();
  doc._elements.geminiKeysList.fire('click', { target: fakeActionTarget('test', a.id) });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).status, 'active');
  doc._elements.geminiKeysList.fire('click', { target: fakeActionTarget('test', b.id) });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(getGeminiKeys(storage).find((k) => k.id === b.id).status, 'failed');
});

test('gemini keys: controller Delete button removes the key and re-renders', () => {
  const storage = fakeStorage();
  const a = addGeminiKey('A', KEY_A, storage).entry;
  const doc = fakeDocument();
  const controller = initGeminiKeysSettingsModal({ document: doc, storage });
  controller.open();
  assert.equal(doc._elements.geminiKeysCount.textContent, '1 / 10');
  doc._elements.geminiKeysList.fire('click', { target: fakeActionTarget('delete', a.id) });
  assert.equal(getGeminiKeys(storage).length, 0);
  assert.equal(doc._elements.geminiKeysCount.textContent, '0 / 10');
});

test('gemini keys: controller label change renames without re-rendering the list', () => {
  const storage = fakeStorage();
  const a = addGeminiKey('Old', KEY_A, storage).entry;
  const doc = fakeDocument();
  const controller = initGeminiKeysSettingsModal({ document: doc, storage });
  controller.open();
  const before = doc._elements.geminiKeysList.innerHTML;
  doc._elements.geminiKeysList.fire('change', {
    target: {
      getAttribute: (name) => (name === 'data-gemini-label-for' ? a.id : null),
      value: 'Renamed key'
    }
  });
  assert.equal(getGeminiKeys(storage)[0].label, 'Renamed key');
  assert.equal(doc._elements.geminiKeysList.innerHTML, before, 'label change re-rendered and would drop focus');
});

test('gemini keys: controller returns null without a document or without the dialog', () => {
  const storage = fakeStorage();
  assert.equal(initGeminiKeysSettingsModal({ document: { getElementById: () => null }, storage }), null);
  assert.equal(initGeminiKeysSettingsModal({ document: null, storage }), null);
});
