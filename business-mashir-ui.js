/**
 * business-mashir-ui.js — Business Khooji dashboard card controller.
 *
 * One card on the dashboard: "Aaj ka mashwara / Business Khooji".
 * - Key: single-key simple Save / Test / Delete on the EXISTING
 *   gemini-keys.js store (localStorage `aiGeminiKeys`, the same store the
 *   hidden Gemini Keys settings use — now visible through this card and
 *   the unhidden More-menu button). The key is shown masked only, and
 *   never enters backup/export/log/screenshot (pinned by tests).
 * - No key: the app works exactly as before; the card only explains.
 * - Preview first: the exact aggregate payload is shown and Chief
 *   confirms before anything is sent. Roz pehli dafa the card shows a
 *   ready note, but it NEVER auto-sends without that preview — wajah:
 *   preview hadd lazmi hai, Chief har dafa dekhe ke kya ja raha hai.
 * - Advice is saved locally with its date; offline the last advice
 *   stays visible. Roadmap steps tick only by Chief's own hand.
 * - The chart is CSS bars drawn by the app from the real aggregate
 *   numbers — Gemini never makes a picture.
 *
 * Injected { document, storage, fetchFn, getState, isBlocked } for tests.
 */

import { t } from './nav-language.js';
import {
  getGeminiKeys, addGeminiKey, removeGeminiKey, recordKeyTest,
  getNextUsableKey, testGeminiKey, maskGeminiKey, callGemini
} from './gemini-keys.js';
import {
  buildBusinessMashirAggregate, buildMashirPrompt, parseMashirAdvice,
  guardMashirQuestion, createGeminiMashirProvider,
  loadMashirAdvice, saveMashirAdvice, mashirDailyAdviceDue,
  loadMashirRoadmap, saveMashirRoadmap, mergeMashirRoadmapSteps,
  toggleMashirRoadmapStep, mashirChartBars
} from './business-mashir.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CHIP_KEYS = ['bm_chip_collection', 'bm_chip_baqaya', 'bm_chip_kharcha', 'bm_chip_customer'];
const CHART_LABEL_KEYS = {
  collection: 'bm_chart_collection',
  baqaya: 'bm_chart_baqaya',
  customers: 'bm_chart_customers',
  munafa: 'bm_chart_munafa'
};

/** Pure chart renderer: CSS bars from the aggregate, values in words too. */
export function renderMashirChartHtml(payload, translate = t) {
  const bars = mashirChartBars(payload);
  const rows = bars.map((bar) => {
    const label = translate(CHART_LABEL_KEYS[bar.id] ?? bar.id);
    const value = bar.id === 'customers'
      ? String(bar.value)
      : `PKR ${bar.value.toLocaleString('en-PK')}`;
    return `<div class="bm-bar-row">`
      + `<span class="bm-bar-label">${escapeHtml(label)}</span>`
      + `<span class="bm-bar-track" aria-hidden="true"><span class="bm-bar-fill bm-bar-fill--${bar.id}" style="width:${bar.percent}%"></span></span>`
      + `<span class="bm-bar-value">${escapeHtml(value)}</span>`
      + `</div>`;
  }).join('');
  return `<div class="bm-chart" role="img" aria-label="${escapeHtml(translate('bm_chart_title'))}">${rows}</div>`;
}

export function initBusinessMashirCard(options = {}) {
  const doc = options.document
    || (typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document : null);
  if (!doc) return null;
  const card = doc.getElementById(options.cardId || 'businessMashirCard');
  if (!card) return null;

  const storage = options.storage;
  const fetchFn = options.fetchFn;
  const getState = typeof options.getState === 'function' ? options.getState : () => null;
  const isBlocked = typeof options.isBlocked === 'function' ? options.isBlocked : () => false;
  const provider = options.provider || createGeminiMashirProvider({ callGeminiFn: callGemini, storage, fetchFn });

  let dashboardTotals = null;
  let pendingPayload = null;
  let message = '';
  let busy = false;

  const currentKey = () => getNextUsableKey(storage) || getGeminiKeys(storage)[0] || null;

  function aggregate(question) {
    return buildBusinessMashirAggregate(getState() ?? {}, {
      dashboard: dashboardTotals,
      roadmap: loadMashirRoadmap(storage),
      previousAdvice: loadMashirAdvice(storage),
      question
    });
  }

  function render(preserve = {}) {
    if (isBlocked()) {
      card.innerHTML = `<h3 class="bm-title">${escapeHtml(t('bm_title'))}</h3>`
        + `<p class="bm-note">${escapeHtml(t('bm_owner_only'))}</p>`;
      return;
    }
    const keys = getGeminiKeys(storage);
    const key = currentKey();
    const advice = loadMashirAdvice(storage);
    const roadmap = loadMashirRoadmap(storage);
    const done = roadmap.filter((step) => step.done).length;
    const dailyDue = mashirDailyAdviceDue(advice, keys.length > 0);

    const keyBlock = key
      ? `<p class="bm-note">${escapeHtml(t('bm_key_saved', null, { masked: maskGeminiKey(key.key) }))}</p>`
        + `<div class="bm-row">`
        + `<button type="button" class="secondary-button btn-sm" data-bm-action="test-key" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_key_test'))}</button>`
        + `<button type="button" class="secondary-button btn-sm" data-bm-action="delete-key" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_key_delete'))}</button>`
        + `</div>`
      : `<p class="bm-note">${escapeHtml(t('bm_key_none'))}</p>`
        + `<label class="bm-label" for="bmKeyInput">${escapeHtml(t('bm_key_label'))}</label>`
        + `<div class="bm-row">`
        + `<input id="bmKeyInput" class="bm-input" type="password" maxlength="200" autocomplete="off" value="${escapeHtml(preserve.keyInput ?? '')}">`
        + `<button type="button" class="primary-button btn-sm" data-bm-action="save-key">${escapeHtml(t('bm_key_save'))}</button>`
        + `</div>`;

    const adviceBlock = advice
      ? `<div class="bm-advice">`
        + `<p class="bm-advice-date">${escapeHtml(t('bm_advice_date', null, { date: advice.date }))}</p>`
        + `<p class="bm-advice-text" dir="auto">${escapeHtml(advice.mashwara)}</p>`
        + (advice.qadam
          ? `<p class="bm-advice-qadam"><strong>${escapeHtml(t('bm_qadam'))}:</strong> <span dir="auto">${escapeHtml(advice.qadam)}</span></p>`
          : '')
        + (advice.number
          ? `<p class="bm-note"><strong>${escapeHtml(t('bm_number_basis'))}:</strong> <span dir="auto">${escapeHtml(advice.number)}</span></p>`
          : '')
        + `</div>`
      : `<p class="bm-note">${escapeHtml(t('bm_no_advice'))}</p>`;

    const roadmapBlock = roadmap.length
      ? `<p class="bm-note">${escapeHtml(t('bm_roadmap_count', null, { done, pending: roadmap.length - done }))}</p>`
        + roadmap.map((step, index) =>
          `<label class="bm-step"><input type="checkbox" data-bm-step="${index}" ${step.done ? 'checked' : ''}>`
          + `<span dir="auto">${escapeHtml(step.text)}</span></label>`).join('')
      : `<p class="bm-note">${escapeHtml(t('bm_roadmap_empty'))}</p>`;

    const previewBlock = pendingPayload
      ? `<div class="bm-preview">`
        + `<p class="bm-preview-title">${escapeHtml(t('bm_preview_title'))}</p>`
        + `<pre class="bm-preview-json">${escapeHtml(JSON.stringify(pendingPayload, null, 2))}</pre>`
        + `<p class="bm-note">${escapeHtml(t('bm_preview_note'))}</p>`
        + `<div class="bm-row">`
        + `<button type="button" class="primary-button btn-sm" data-bm-action="confirm-send" ${busy ? 'disabled' : ''}>${escapeHtml(busy ? t('bm_sending') : t('bm_send'))}</button>`
        + `<button type="button" class="secondary-button btn-sm" data-bm-action="cancel-send" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_cancel'))}</button>`
        + `</div></div>`
      : '';

    card.innerHTML = `<h3 class="bm-title">${escapeHtml(t('bm_title'))}</h3>`
      + `<p class="bm-note">${escapeHtml(t('bm_subtitle'))}</p>`
      + `<p class="bm-note">${escapeHtml(t('bm_limits'))}</p>`
      + keyBlock
      + (dailyDue && !pendingPayload ? `<p class="bm-daily">${escapeHtml(t('bm_daily_ready'))}</p>` : '')
      + `<div class="bm-row"><button type="button" class="primary-button btn-sm" data-bm-action="get-advice" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_get_advice'))}</button></div>`
      + previewBlock
      + (message ? `<p class="bm-message" role="status">${escapeHtml(message)}</p>` : '')
      + adviceBlock
      + `<p class="bm-note">${escapeHtml(t('bm_offline_note'))}</p>`
      + `<h4 class="bm-subtitle">${escapeHtml(t('bm_chart_title'))}</h4>`
      + `<div id="bmChart">${renderMashirChartHtml(aggregate())}</div>`
      + `<h4 class="bm-subtitle">${escapeHtml(t('bm_roadmap_title'))}</h4>`
      + roadmapBlock
      + `<h4 class="bm-subtitle">${escapeHtml(t('bm_question_title'))}</h4>`
      + `<p class="bm-warn">${escapeHtml(t('bm_question_warn'))}</p>`
      + `<div class="bm-chips">${CHIP_KEYS.map((chipKey) =>
          `<button type="button" class="secondary-button btn-sm bm-chip" data-bm-chip="${chipKey}">${escapeHtml(t(chipKey))}</button>`).join('')}</div>`
      + `<div class="bm-row">`
      + `<input id="bmQuestionInput" class="bm-input" type="text" maxlength="500" placeholder="${escapeHtml(t('bm_question_placeholder'))}" value="${escapeHtml(preserve.questionInput ?? '')}">`
      + `<button type="button" class="primary-button btn-sm" data-bm-action="ask">${escapeHtml(t('bm_question_ask'))}</button>`
      + `</div>`
      + `<p class="bm-disclaimer">${escapeHtml(t('bm_disclaimer'))}</p>`;
  }

  function preserveInputs() {
    return {
      keyInput: doc.getElementById('bmKeyInput')?.value ?? '',
      questionInput: doc.getElementById('bmQuestionInput')?.value ?? ''
    };
  }

  function startPreview(question) {
    if (getGeminiKeys(storage).length === 0) {
      message = t('bm_error_no_key');
      render(preserveInputs());
      return;
    }
    pendingPayload = aggregate(question);
    message = '';
    render(preserveInputs());
  }

  async function confirmSend() {
    if (!pendingPayload || busy) return;
    busy = true;
    render(preserveInputs());
    try {
      const result = await provider.ask(buildMashirPrompt(pendingPayload));
      if (!result.ok) {
        message = result.error === 'no-keys' ? t('bm_error_no_key')
          : result.error === 'all-exhausted' ? t('bm_error_quota')
            : result.error === 'network' ? t('bm_error_network')
              : t('bm_error_generic');
        return;
      }
      const advice = parseMashirAdvice(result.text);
      if (!advice.mashwara) {
        message = t('bm_error_generic');
        return;
      }
      saveMashirAdvice(advice, storage);
      if (advice.steps.length) {
        saveMashirRoadmap(mergeMashirRoadmapSteps(loadMashirRoadmap(storage), advice.steps), storage);
      }
      pendingPayload = null;
      message = '';
    } finally {
      busy = false;
      render(preserveInputs());
    }
  }

  async function onAction(action) {
    if (action === 'save-key') {
      const input = doc.getElementById('bmKeyInput');
      const value = String(input?.value ?? '').trim();
      if (!value) { message = t('bm_key_empty'); render(preserveInputs()); return; }
      if (value.length < 10) { message = t('bm_key_short'); render(preserveInputs()); return; }
      const result = addGeminiKey('Business Khooji', value, storage);
      if (!result.ok) {
        message = result.error === 'duplicate' ? t('bm_key_saved', null, { masked: maskGeminiKey(value) }) : t('bm_key_short');
        render(preserveInputs());
        return;
      }
      message = t('bm_key_saved', null, { masked: maskGeminiKey(result.entry.key) });
      render();
      // Music Downloader ki tarah: save ke saath test bhi, taake Chief ko
      // foran pata chale key chalti hai ya nahi.
      await onAction('test-key');
    } else if (action === 'test-key') {
      const key = currentKey();
      if (!key || busy) return;
      busy = true;
      render(preserveInputs());
      try {
        const result = await testGeminiKey(key.key, fetchFn);
        recordKeyTest(key.id, result, storage);
        message = result.status === 'ok' ? t('bm_key_works')
          : result.status === 'quota' ? t('bm_key_quota')
            : result.status === 'network' ? t('bm_key_network')
              : t('bm_key_invalid');
      } finally {
        busy = false;
        render(preserveInputs());
      }
    } else if (action === 'delete-key') {
      const key = currentKey();
      if (key) removeGeminiKey(key.id, storage);
      pendingPayload = null;
      message = t('bm_key_deleted');
      render();
    } else if (action === 'get-advice') {
      startPreview(undefined);
    } else if (action === 'ask') {
      const question = String(doc.getElementById('bmQuestionInput')?.value ?? '').trim();
      if (!question) return;
      const guard = guardMashirQuestion(question);
      if (!guard.ok) {
        message = guard.reason === 'cnic' ? t('bm_guard_cnic') : t('bm_guard_phone');
        render(preserveInputs());
        return;
      }
      startPreview(question);
    } else if (action === 'confirm-send') {
      await confirmSend();
    } else if (action === 'cancel-send') {
      pendingPayload = null;
      message = '';
      render(preserveInputs());
    }
  }

  card.addEventListener('click', (e) => {
    const target = e.target && typeof e.target.closest === 'function' ? e.target : null;
    if (!target) return;
    const chip = target.closest('[data-bm-chip]');
    if (chip) {
      const question = t(chip.getAttribute('data-bm-chip'));
      const input = doc.getElementById('bmQuestionInput');
      if (input) input.value = question;
      startPreview(question);
      return;
    }
    const button = target.closest('[data-bm-action]');
    if (!button) return;
    void onAction(button.getAttribute('data-bm-action'));
  });

  card.addEventListener('change', (e) => {
    const target = e.target;
    if (!target || typeof target.getAttribute !== 'function') return;
    const index = target.getAttribute('data-bm-step');
    if (index === null || index === undefined) return;
    // Tick Chief khud karta hai; agli dafa payload mein done/pending jata hai.
    saveMashirRoadmap(toggleMashirRoadmapStep(loadMashirRoadmap(storage), Number(index)), storage);
    render(preserveInputs());
  });

  if (typeof globalThis !== 'undefined' && typeof globalThis.addEventListener === 'function'
      && options.listenLanguage !== false) {
    globalThis.addEventListener('shahdara:language-change', () => render(preserveInputs()));
  }

  render();

  return {
    render: () => render(preserveInputs()),
    // Dashboard har save par totals deta hai; sirf chart taaza hota hai,
    // likha hua sawal/key kabhi nahi urta.
    refreshData(totals) {
      if (totals && typeof totals === 'object') dashboardTotals = totals;
      const chartEl = doc.getElementById('bmChart');
      if (chartEl && !isBlocked()) chartEl.innerHTML = renderMashirChartHtml(aggregate());
    },
    _pendingPayload: () => pendingPayload
  };
}
