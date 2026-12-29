/**
 * gemini-keys-settings.js — Gemini API Keys settings dialog.
 *
 * Follows the Digital Payments & QR Settings dialog pattern: a <dialog> in
 * index.html, opened from the More menu "Settings & Tools" group, with this
 * controller wiring the trigger button and the dialog. Keys are stored ONLY
 * in localStorage on this phone (see gemini-keys.js) — this file never
 * writes a full key anywhere: the list shows masked keys only, and the
 * label is the only user text rendered into the list (HTML-escaped).
 *
 * The controller accepts injected { document, storage, fetchFn } so tests
 * run it against a fake document — the production call passes nothing.
 */

import { t } from './nav-language.js';
import {
  GEMINI_KEYS_STORAGE_KEY,
  MAX_GEMINI_KEYS,
  getGeminiKeys,
  addGeminiKey,
  addGeminiKeysBulk,
  removeGeminiKey,
  renameGeminiKey,
  recordKeyTest,
  getNextUsableKey,
  testGeminiKey,
  maskGeminiKey
} from './gemini-keys.js';

export { GEMINI_KEYS_STORAGE_KEY, MAX_GEMINI_KEYS };

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const STATUS_BADGE_CLASS = {
  unused: 'gemini-key-status--unused',
  active: 'gemini-key-status--active',
  exhausted: 'gemini-key-status--exhausted',
  failed: 'gemini-key-status--failed'
};

/**
 * Pure list renderer: masked keys + a status badge with words (never colour
 * alone) + Test / Delete buttons. A full key never appears in this HTML.
 * @param {Array<Object>} keys
 * @param {Function} [translate] — defaults to t()
 * @returns {string} HTML for the list container
 */
export function renderGeminiKeysListHtml(keys, translate = t) {
  const list = Array.isArray(keys) ? keys : [];
  return list.map((entry) => {
    const status = STATUS_BADGE_CLASS[entry.status] ? entry.status : 'unused';
    const statusWord = translate(`gemini_keys_status_${status}`);
    return `<div class="gemini-key-row" data-gemini-key-id="${escapeHtml(entry.id)}">`
      + `<input class="gemini-key-label" type="text" value="${escapeHtml(entry.label)}" maxlength="40" data-gemini-label-for="${escapeHtml(entry.id)}" aria-label="${escapeHtml(translate('gemini_keys_label_aria'))}">`
      + `<code class="gemini-key-masked">${escapeHtml(maskGeminiKey(entry.key))}</code>`
      + `<span class="gemini-key-status ${STATUS_BADGE_CLASS[status]}">${escapeHtml(statusWord)}</span>`
      + `<button type="button" class="secondary-button btn-sm" data-gemini-action="test" data-gemini-id="${escapeHtml(entry.id)}">${escapeHtml(translate('gemini_keys_test'))}</button>`
      + `<button type="button" class="secondary-button btn-sm" data-gemini-action="delete" data-gemini-id="${escapeHtml(entry.id)}">${escapeHtml(translate('gemini_keys_delete'))}</button>`
      + `</div>`;
  }).join('');
}

/**
 * Initializes the Gemini API Keys settings dialog.
 * @param {Object} [options] — { modalId, triggerId, document, storage, fetchFn, onOpen }
 * @returns {Object|null} Controller with open, close and render methods
 */
export function initGeminiKeysSettingsModal(options = {}) {
  const doc = options.document
    || (typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document : null);
  if (!doc) return null;
  const modal = doc.getElementById(options.modalId || 'geminiKeysSettingsModal');
  if (!modal) return null;

  const storage = options.storage;
  const fetchFn = options.fetchFn;
  const listEl = doc.getElementById('geminiKeysList');
  const emptyEl = doc.getElementById('geminiKeysEmpty');
  const countEl = doc.getElementById('geminiKeysCount');
  const messageEl = doc.getElementById('geminiKeysMessage');
  const addForm = doc.getElementById('geminiKeysAddForm');
  const labelInput = doc.getElementById('geminiNewKeyLabel');
  const keyInput = doc.getElementById('geminiNewKeyInput');
  const showKeyBtn = doc.getElementById('geminiNewKeyShowBtn');
  const bulkInput = doc.getElementById('geminiKeysBulkInput');
  const bulkAddBtn = doc.getElementById('geminiKeysBulkAddBtn');
  const bulkSummaryEl = doc.getElementById('geminiKeysBulkSummary');
  const closeBtn = doc.getElementById('closeGeminiKeysSettingsModalBtn');
  const closeFooterBtn = doc.getElementById('geminiKeysCloseFooterBtn');
  const triggerBtn = doc.getElementById(options.triggerId || 'mobileMoreGeminiKeysBtn');

  function setMessage(text) {
    if (messageEl) messageEl.textContent = text || '';
  }

  function setBulkSummary(text) {
    if (bulkSummaryEl) bulkSummaryEl.textContent = text || '';
  }

  function renderList() {
    const keys = getGeminiKeys(storage);
    if (listEl) listEl.innerHTML = renderGeminiKeysListHtml(keys);
    if (emptyEl) emptyEl.hidden = keys.length !== 0;
    if (countEl) countEl.textContent = `${keys.length} / ${MAX_GEMINI_KEYS}`;
    return keys;
  }

  function testMessageFor(status) {
    if (status === 'ok') return t('gemini_keys_test_ok');
    if (status === 'invalid') return t('gemini_keys_test_invalid');
    if (status === 'quota') return t('gemini_keys_test_quota');
    if (status === 'network') return t('gemini_keys_test_network');
    return t('gemini_keys_test_error');
  }

  async function onTestClicked(button, id) {
    const keys = getGeminiKeys(storage);
    const entry = keys.find((item) => item.id === id);
    if (!entry) return;
    if (button) {
      button.disabled = true;
      button.textContent = t('gemini_keys_testing');
    }
    try {
      const result = await testGeminiKey(entry.key, fetchFn);
      const recorded = recordKeyTest(id, result, storage);
      renderList();
      setMessage(recorded
        ? testMessageFor(result.status)
        : `${testMessageFor(result.status)} ${t('gemini_keys_storage_failed')}`);
    } finally {
      if (button) button.disabled = false;
    }
  }

  listEl?.addEventListener('click', (e) => {
    const target = e.target && typeof e.target.closest === 'function'
      ? e.target.closest('[data-gemini-action]')
      : null;
    if (!target) return;
    const action = target.getAttribute('data-gemini-action');
    const id = target.getAttribute('data-gemini-id');
    if (!id) return;
    if (action === 'delete') {
      if (removeGeminiKey(id, storage)) {
        renderList();
        setMessage(t('gemini_keys_deleted'));
      } else {
        // Delete nahi hui to wahi sach, list asal haalat dikhati hai.
        renderList();
        setMessage(t('gemini_keys_storage_failed'));
      }
    } else if (action === 'test') {
      void onTestClicked(target, id);
    }
  });

  // Label edits save on change — no re-render here, or the input loses focus.
  listEl?.addEventListener('change', (e) => {
    const target = e.target;
    if (!target || typeof target.getAttribute !== 'function') return;
    const id = target.getAttribute('data-gemini-label-for');
    if (!id) return;
    if (!renameGeminiKey(id, target.value, storage)) {
      renderList();
      setMessage(t('gemini_keys_storage_failed'));
    }
  });

  addForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const result = addGeminiKey(labelInput?.value || '', keyInput?.value || '', storage);
    if (!result.ok) {
      const errorKey = {
        empty: 'gemini_keys_add_empty',
        'too-short': 'gemini_keys_add_short',
        duplicate: 'gemini_keys_duplicate',
        limit: 'gemini_keys_limit',
        storage: 'gemini_keys_storage_failed'
      }[result.error] || 'gemini_keys_add_empty';
      setMessage(t(errorKey));
      return;
    }
    if (labelInput) labelInput.value = '';
    if (keyInput) keyInput.value = '';
    renderList();
    setMessage(t('gemini_keys_added', null, { label: result.entry.label }));
  });

  showKeyBtn?.addEventListener('click', () => {
    if (!keyInput) return;
    const showing = keyInput.type === 'text';
    keyInput.type = showing ? 'password' : 'text';
    showKeyBtn.textContent = showing ? t('gemini_keys_show') : t('gemini_keys_hide');
  });

  bulkAddBtn?.addEventListener('click', () => {
    const result = addGeminiKeysBulk(bulkInput?.value || '', storage);
    if (result.storageError) {
      // Kuch save nahi hua: paste waisa hi rehta hai taake dobara
      // koshish ho sakay, aur paighaam storage ki sachai hai.
      renderList();
      setBulkSummary('');
      setMessage(t('gemini_keys_storage_failed'));
      return;
    }
    if (bulkInput) bulkInput.value = '';
    renderList();
    let summary = t('gemini_keys_bulk_summary', null, {
      added: result.addedCount,
      duplicates: result.duplicateCount,
      skipped: result.skippedOverLimit
    });
    if (result.invalidCount > 0) {
      summary += ` ${t('gemini_keys_bulk_invalid', null, { invalid: result.invalidCount })}`;
    }
    if (result.emptyCount > 0) {
      summary += ` ${t('gemini_keys_bulk_empty', null, { empty: result.emptyCount })}`;
    }
    setBulkSummary(summary);
    setMessage('');
  });

  function openModal() {
    renderList();
    setMessage('');
    setBulkSummary('');
    if (typeof modal.showModal === 'function') {
      try {
        if (!modal.open) modal.showModal();
      } catch {
        modal.setAttribute('open', '');
      }
    } else {
      modal.setAttribute('open', '');
    }
    if (typeof options.onOpen === 'function') options.onOpen();
    keyInput?.focus?.();
  }

  function closeModal() {
    if (typeof modal.close === 'function') {
      try {
        if (modal.open) modal.close();
      } catch {
        modal.removeAttribute('open');
      }
    } else {
      modal.removeAttribute('open');
    }
  }

  closeBtn?.addEventListener('click', closeModal);
  closeFooterBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  triggerBtn?.addEventListener('click', openModal);

  return {
    open: openModal,
    close: closeModal,
    render: renderList,
    getNextUsableKey: () => getNextUsableKey(storage)
  };
}
