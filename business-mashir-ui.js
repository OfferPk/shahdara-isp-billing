/**
 * business-mashir-ui.js — Business Khooji dashboard card controller.
 *
 * One card on the dashboard: "Aaj ka mashwara / Business Khooji".
 * - Key: simple Save / Test / Delete on the EXISTING gemini-keys.js
 *   store (localStorage `aiGeminiKeys`, the same store the Gemini Keys
 *   settings use). Masked sirf aakhri 4, kul keys ki tadaad saaf,
 *   multi-key par sab-delete ka raasta, type ki hui key DOM value mein
 *   kabhi wapas nahi, aur key backup/export/log/screenshot mein kabhi
 *   nahi (pinned by tests). Collector mode mein har action par
 *   isBlocked guard: pendingPayload + chart + mashwara DOM se saaf.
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
  getGeminiKeys, addGeminiKey, removeGeminiKey, removeAllGeminiKeys, recordKeyTest,
  getNextUsableKey, testGeminiKey, maskGeminiKey, callGemini
} from './gemini-keys.js';
import {
  buildBusinessMashirAggregate, buildMashirPrompt, parseMashirAdvice,
  guardMashirQuestion, guardMashirPayload, mashirQuestionWarnings,
  createGeminiMashirProvider,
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

/** Cooldown tareekh insaani shakl mein (epoch ms -> "30 Dec 2026, 9:00 am"). */
export function formatMashirCooldownDate(ms) {
  if (!Number.isFinite(ms)) return '';
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-PK', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'
  });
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
    const value = bar.value === null
      ? translate('bm_suppressed_small')
      : bar.id === 'customers'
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
  let lastBlocked = null;
  // Naam/pata/raqam shak wala sawal: warning ke baad pehla confirm
  // sirf tasdeeq hai, doosra confirm bhejta hai (dobara preview).
  let questionSuspectAck = false;
  // Storage fail par aaya hua mashwara screen par rehta hai warning
  // ke saath — save honay ka jhoota daawa kabhi nahi.
  let unsavedAdvice = null;

  const currentKey = () => {
    const usable = getNextUsableKey(storage);
    if (usable) return usable;
    const keys = getGeminiKeys(storage);
    // Sab exhausted hon to woh key dikhayein jis ka cooldown sab se
    // pehle khatam hota hai — tareekh sachhi aur kaam ki ho.
    const exhausted = keys
      .filter((entry) => entry.status === 'exhausted' && Number.isFinite(entry.cooldownUntil))
      .sort((a, b) => a.cooldownUntil - b.cooldownUntil);
    return exhausted[0] || keys[0] || null;
  };

  function aggregate(question) {
    return buildBusinessMashirAggregate(getState() ?? {}, {
      dashboard: dashboardTotals,
      roadmap: loadMashirRoadmap(storage),
      previousAdvice: loadMashirAdvice(storage),
      question
    });
  }

  // Chart sirf phone par dikhta hai: asal number wahan, bheja janay
  // wala payload headline suppression ke saath alag banta hai.
  function aggregateChart() {
    return buildBusinessMashirAggregate(getState() ?? {}, {
      dashboard: dashboardTotals,
      forLocalChart: true
    });
  }

  function render(preserve = {}) {
    const blocked = isBlocked();
    lastBlocked = blocked;
    if (blocked) {
      // Collector mode: preview payload, chart, mashwara, key — sab
      // DOM se saaf. Pending payload bhi khatam, taake mode wapas
      // owner honay par purana preview confirm na ho sakay.
      pendingPayload = null;
      questionSuspectAck = false;
      unsavedAdvice = null;
      message = '';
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

    const cooldownNote = key && key.status === 'exhausted'
      ? (Number.isFinite(key.cooldownUntil)
        ? `<p class="bm-note">${escapeHtml(t('bm_key_cooldown', null, { date: formatMashirCooldownDate(key.cooldownUntil) }))}</p>`
        : Number.isFinite(key.exhaustedAt)
          ? `<p class="bm-note">${escapeHtml(t('bm_key_exhausted_since', null, { date: formatMashirCooldownDate(key.exhaustedAt) }))}</p>`
          : `<p class="bm-note">${escapeHtml(t('bm_key_quota'))}</p>`)
      : '';
    const keyBlock = key
      ? `<p class="bm-note">${escapeHtml(t('bm_key_saved', null, { masked: maskGeminiKey(key.key) }))}</p>`
        // Multi-key sachai: kul tadaad saaf, aur sab delete ka raasta —
        // ek delete ke baad baqi keys chhupi nahi rehti.
        + `<p class="bm-note">${escapeHtml(t('bm_key_count', null, { count: keys.length }))}</p>`
        + cooldownNote
        + `<div class="bm-row">`
        + `<button type="button" class="secondary-button btn-sm" data-bm-action="test-key" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_key_test'))}</button>`
        + `<button type="button" class="secondary-button btn-sm" data-bm-action="delete-key" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_key_delete'))}</button>`
        + (keys.length > 1
          ? `<button type="button" class="secondary-button btn-sm" data-bm-action="delete-all-keys" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_key_delete_all'))}</button>`
          : '')
        + `</div>`
      : `<p class="bm-note">${escapeHtml(t('bm_key_none'))}</p>`
        + `<label class="bm-label" for="bmKeyInput">${escapeHtml(t('bm_key_label'))}</label>`
        + `<div class="bm-row">`
        // Type ki hui key DOM value mein kabhi wapas nahi likhi jati —
        // render par input hamesha khaali (screenshot/log hifazat).
        + `<input id="bmKeyInput" class="bm-input" type="password" maxlength="200" autocomplete="off" autocapitalize="none" spellcheck="false" value="">`
        + `<button type="button" class="primary-button btn-sm" data-bm-action="save-key">${escapeHtml(t('bm_key_save'))}</button>`
        + `</div>`;

    const shownAdvice = unsavedAdvice || advice;
    const adviceBlock = shownAdvice
      ? `<div class="bm-advice">`
        + (unsavedAdvice
          ? `<p class="bm-warn" role="alert">${escapeHtml(t('bm_storage_advice_not_saved'))}</p>`
          : '')
        + `<p class="bm-advice-date">${escapeHtml(t('bm_advice_date', null, { date: shownAdvice.date }))}</p>`
        + `<p class="bm-advice-text" dir="auto">${escapeHtml(shownAdvice.mashwara)}</p>`
        + (shownAdvice.qadam
          ? `<p class="bm-advice-qadam"><strong>${escapeHtml(t('bm_qadam'))}:</strong> <span dir="auto">${escapeHtml(shownAdvice.qadam)}</span></p>`
          : '')
        + (shownAdvice.number
          ? `<p class="bm-note"><strong>${escapeHtml(t('bm_number_basis'))}:</strong> <span dir="auto">${escapeHtml(shownAdvice.number)}</span></p>`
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
        + (Array.isArray(pendingPayload.questionWarnings) && pendingPayload.questionWarnings.length
          ? `<p class="bm-warn" role="alert">${escapeHtml(t('bm_guard_suspect'))}</p>` : '')
        + ((Array.isArray(pendingPayload.privacyDropped) && pendingPayload.privacyDropped.length)
            || (Array.isArray(pendingPayload.headlineSuppressed) && pendingPayload.headlineSuppressed.length)
          ? `<p class="bm-note">${escapeHtml(t('bm_preview_privacy_note'))}</p>` : '')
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
      + `<div id="bmChart">${renderMashirChartHtml(aggregateChart())}</div>`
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
    // Sirf sawal preserve hota hai; key kabhi nahi (DOM value mein
    // wapas likhna mana hai — render par key input khaali rehta hai).
    return {
      questionInput: doc.getElementById('bmQuestionInput')?.value ?? ''
    };
  }

  function startPreview(question) {
    if (isBlocked()) { render(); return; }
    if (typeof question === 'string' && question.trim()) {
      const guard = guardMashirQuestion(question);
      if (!guard.ok) {
        pendingPayload = null;
        questionSuspectAck = false;
        message = guard.reason === 'cnic' ? t('bm_guard_cnic') : t('bm_guard_phone');
        render({ questionInput: '' });
        return;
      }
    }
    if (getGeminiKeys(storage).length === 0) {
      message = t('bm_error_no_key');
      render(preserveInputs());
      return;
    }
    pendingPayload = aggregate(question);
    questionSuspectAck = false;
    // Naam/pata/raqam shak: preview warning ke saath dobara dikhta
    // hai, pehla confirm sirf tasdeeq hoga (confirmSend mein).
    message = Array.isArray(pendingPayload.questionWarnings)
      && pendingPayload.questionWarnings.length ? t('bm_guard_suspect') : '';
    render(preserveInputs());
  }

  function sendErrorMessage(result) {
    if (result.error === 'no-keys') return t('bm_error_no_key');
    if (result.error === 'network') return t('bm_error_network');
    if (result.error === 'timeout') return t('bm_error_timeout');
    if (result.error === 'all-exhausted' && result.reason === 'invalid') return t('bm_key_invalid');
    if (result.error === 'all-exhausted' && result.reason === 'quota') {
      return Number.isFinite(result.cooldownUntil)
        ? `${t('bm_error_quota')} ${t('bm_key_cooldown', null, { date: formatMashirCooldownDate(result.cooldownUntil) })}`
        : t('bm_error_quota');
    }
    return t('bm_error_generic');
  }

  async function confirmSend() {
    if (isBlocked()) { render(); return; }
    if (!pendingPayload || busy) return;
    // Bhejnay se pehle ek hi guard dobara: sawal/roadmap/purana
    // mashwara — preview ke baad kuch badla ho to number bahar na jaye.
    const payloadGuard = guardMashirPayload(pendingPayload);
    if (!payloadGuard.ok) {
      pendingPayload = null;
      questionSuspectAck = false;
      message = payloadGuard.reason === 'cnic' ? t('bm_guard_cnic') : t('bm_guard_phone');
      render(preserveInputs());
      return;
    }
    // Shak wala sawal dobara preview par hai: pehla confirm warning
    // ki tasdeeq hai, bhejna doosray confirm par hoga.
    const suspect = (Array.isArray(pendingPayload.questionWarnings)
      && pendingPayload.questionWarnings.length > 0)
      || (typeof pendingPayload.question === 'string'
        && mashirQuestionWarnings(pendingPayload.question).length > 0);
    if (suspect && !questionSuspectAck) {
      questionSuspectAck = true;
      message = t('bm_guard_suspect_confirm');
      render(preserveInputs());
      return;
    }
    busy = true;
    render(preserveInputs());
    try {
      const result = await provider.ask(buildMashirPrompt(pendingPayload));
      if (isBlocked()) {
        // Jawab aanay tak mode collector ho gaya: mashwara save nahi,
        // card owner-only render hoga (finally mein).
        pendingPayload = null;
        questionSuspectAck = false;
        message = '';
        return;
      }
      if (!result.ok) {
        message = sendErrorMessage(result);
        return;
      }
      // Jawab validation save se pehle, isi payload ke numberon par:
      // ghara number/phone/naam/hukm wali satar save nahi hoti.
      const advice = parseMashirAdvice(result.text, pendingPayload);
      if (!advice.mashwara) {
        pendingPayload = null;
        questionSuspectAck = false;
        message = t('bm_advice_rejected');
        return;
      }
      const savedAdvice = saveMashirAdvice(advice, storage);
      const warnings = [];
      if (advice.dropped && advice.dropped.length) warnings.push(t('bm_advice_cleaned'));
      if (!savedAdvice || savedAdvice.saved !== true) {
        // Mashwara screen par warning ke saath, save ka daawa nahi.
        unsavedAdvice = savedAdvice
          ? { date: savedAdvice.date, mashwara: savedAdvice.mashwara, qadam: savedAdvice.qadam, number: savedAdvice.number }
          : null;
        warnings.push(t('bm_storage_advice_not_saved'));
      } else {
        unsavedAdvice = null;
      }
      if (advice.steps.length) {
        const roadmapResult = saveMashirRoadmap(
          mergeMashirRoadmapSteps(loadMashirRoadmap(storage), advice.steps), storage);
        if (!roadmapResult.saved) warnings.push(t('bm_storage_roadmap_not_saved'));
      }
      pendingPayload = null;
      questionSuspectAck = false;
      message = warnings.join(' ');
    } finally {
      busy = false;
      render(preserveInputs());
    }
  }

  async function onAction(action) {
    // Collector guard har action par — DOM mein purana button reh bhi
    // jaye to save/test/delete/send kuch nahi chalta, card saaf hota hai.
    if (isBlocked()) { render(); return; }
    if (action === 'save-key') {
      const input = doc.getElementById('bmKeyInput');
      const value = String(input?.value ?? '').trim();
      if (input) input.value = ''; // type ki hui key DOM mein na rahe
      if (!value) { message = t('bm_key_empty'); render(preserveInputs()); return; }
      if (value.length < 10) { message = t('bm_key_short'); render(preserveInputs()); return; }
      const result = addGeminiKey('Business Khooji', value, storage);
      if (!result.ok) {
        // Storage fail par key save nahi hui aur test bhi nahi chalta;
        // paighaam mein key ki value kabhi nahi aati.
        message = result.error === 'storage' ? t('bm_storage_key_save_failed')
          : result.error === 'duplicate' ? t('bm_key_saved', null, { masked: maskGeminiKey(value) })
            : result.error === 'limit' ? t('bm_key_limit')
              : t('bm_key_short');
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
        const recorded = recordKeyTest(key.id, result, storage);
        if (isBlocked()) { message = ''; return; }
        message = result.status === 'ok' ? t('bm_key_works')
          : result.status === 'quota'
            ? (Number.isFinite(result.cooldownUntil)
              ? `${t('bm_key_quota')} ${t('bm_key_cooldown', null, { date: formatMashirCooldownDate(result.cooldownUntil) })}`
              : t('bm_key_quota'))
            : result.status === 'network' ? t('bm_key_network')
              : result.status === 'timeout' ? t('bm_error_timeout')
                : result.status === 'invalid' ? t('bm_key_invalid')
                  : t('bm_error_generic');
        if (!recorded) message = `${message} ${t('bm_storage_not_saved')}`;
      } finally {
        busy = false;
        render(preserveInputs());
      }
    } else if (action === 'delete-key') {
      const key = currentKey();
      if (key && !removeGeminiKey(key.id, storage)) {
        // Delete nahi hui to wahi sach dikhayein, preview bhi rehta hai.
        message = t('bm_storage_key_delete_failed');
        render(preserveInputs());
        return;
      }
      pendingPayload = null;
      message = t('bm_key_deleted');
      render();
    } else if (action === 'delete-all-keys') {
      if (removeAllGeminiKeys(storage) < 0) {
        message = t('bm_storage_key_delete_failed');
        render(preserveInputs());
        return;
      }
      pendingPayload = null;
      message = t('bm_keys_deleted_all');
      render();
    } else if (action === 'get-advice') {
      startPreview(undefined);
    } else if (action === 'ask') {
      const question = String(doc.getElementById('bmQuestionInput')?.value ?? '').trim();
      if (!question) return;
      const guard = guardMashirQuestion(question);
      if (!guard.ok) {
        message = guard.reason === 'cnic' ? t('bm_guard_cnic') : t('bm_guard_phone');
        render({ questionInput: '' });
        return;
      }
      startPreview(question);
    } else if (action === 'confirm-send') {
      await confirmSend();
    } else if (action === 'cancel-send') {
      pendingPayload = null;
      questionSuspectAck = false;
      message = '';
      render(preserveInputs());
    }
  }

  card.addEventListener('click', (e) => {
    if (isBlocked()) { render(); return; }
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
    if (isBlocked()) { render(); return; }
    const target = e.target;
    if (!target || typeof target.getAttribute !== 'function') return;
    const index = target.getAttribute('data-bm-step');
    if (index === null || index === undefined) return;
    // Tick Chief khud karta hai; agli dafa payload mein done/pending jata hai.
    const roadmapResult = saveMashirRoadmap(
      toggleMashirRoadmapStep(loadMashirRoadmap(storage), Number(index)), storage);
    message = roadmapResult.saved ? '' : t('bm_storage_roadmap_not_saved');
    render(preserveInputs());
  });

  if (typeof globalThis !== 'undefined' && typeof globalThis.addEventListener === 'function'
      && options.listenLanguage !== false) {
    globalThis.addEventListener('shahdara:language-change', () => render(preserveInputs()));
  }

  // Mode switch par re-render (inhi files se mumkin hook): app.js abhi
  // mode-change event nahi bhejta, is liye teen raastay —
  // 1) 'shahdara:operator-mode-change' event jab coordinator app.js se
  //    dispatch karay (report mein likha hai),
  // 2) document click capture: mode badalnay ke baad pehli click par,
  //    kisi action se pehle, card saaf/owner-only ho jata hai,
  // 3) header mode toggle button par MutationObserver: switch par us
  //    ka text badalta hai, foran re-render.
  // Har haal mein onAction/confirmSend ka isBlocked guard asal hifazat
  // hai; ye hook sirf purana DOM collector ke saamnay rehnay nahi deta.
  function syncBlockedState() {
    const blocked = isBlocked();
    if (blocked !== lastBlocked) render(preserveInputs());
    else if (blocked && pendingPayload) render();
  }
  if (options.listenMode !== false) {
    if (typeof globalThis !== 'undefined' && typeof globalThis.addEventListener === 'function') {
      globalThis.addEventListener('shahdara:operator-mode-change', syncBlockedState);
    }
    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('click', syncBlockedState, true);
    }
    const toggle = typeof doc.getElementById === 'function'
      ? doc.getElementById('operatorModeToggleBtn') : null;
    if (toggle && typeof MutationObserver !== 'undefined') {
      try {
        const observer = new MutationObserver(syncBlockedState);
        observer.observe(toggle, { childList: true, characterData: true, subtree: true });
      } catch { /* observer na chale to click-capture + guard maujood hain */ }
    }
  }

  render();

  return {
    render: () => render(preserveInputs()),
    // Dashboard har save par totals deta hai; sirf chart taaza hota hai,
    // likha hua sawal/key kabhi nahi urta.
    refreshData(totals) {
      if (totals && typeof totals === 'object') dashboardTotals = totals;
      const blocked = isBlocked();
      if (blocked || blocked !== lastBlocked) {
        // Collector mein chart/preview saaf; owner wapas aaye to poora
        // card dobara — purana chart collector ko kabhi nahi dikhta.
        render(preserveInputs());
        return;
      }
      const chartEl = doc.getElementById('bmChart');
      if (chartEl) chartEl.innerHTML = renderMashirChartHtml(aggregateChart());
    },
    _pendingPayload: () => pendingPayload
  };
}
