/**
 * voice-payment.js — Voice payment UI + orchestration (Voice Payment
 * Option 1). Lazy-loaded on the first mic tap (variable dynamic import from
 * each surface), never in the first load.
 *
 * Flow: mic tap -> mic permission gate (query/probe, BEFORE the model
 * download) -> first-load prompt (model ~67 MB, WiFi note) -> record
 * (10 s cap) -> transcribe in the worker -> parse -> HIGH confidence:
 * auto-save through the surface's existing save path (no sheet, no extra
 * Save tap; the surface's own success step / share / 10 s Undo runs
 * verbatim). LOW confidence: the confirmation sheet (fallback only) with
 * [Form bhar do] prefilling the existing form — the user still taps Save.
 *
 * Audio never leaves the phone: getUserMedia -> MediaRecorder -> decode to
 * 16 kHz mono -> worker. No fetch of audio anywhere. The model files live
 * in the repo (models/whisper-tiny/) and are cached by Transformers.js.
 *
 * Context contract (each surface passes its own):
 *   surface: 'qc' | 'field' | 'profile'
 *   roster: [{id, name, mohalla, archived, totalDuesCents?}]
 *   getDues(customerId) -> {totalDuesCents, openMonths[], currentMonth,
 *     largeCashThresholdCents} | null
 *   prefill(values) -> boolean   // fill the surface form, no submit.
 *     values: {customerId, amount, method, month, transactionId?}
 *   submit() -> boolean          // submit the surface form.
 */
import { parseTranscript, voiceSaveDecision } from './voice-parse.js';
import { PAYMENT_METHODS, isDigitalPaymentMethod, formatPKR } from './core.js';
import { t } from './nav-language.js';
import { dsIcon } from './ds-icons.js';

const RECORD_MAX_MS = 10000;
const TRANSCRIBE_TIMEOUT_MS = 30000;
// First download: model ~45.2 MB + WASM runtime ~21.6 MB.
const FIRST_LOAD_MB = 67;

let worker = null;
let workerReady = false;
let workerDevice = null;
let loadPromise = null;
let audioContext = null;
let dialog = null;
let styleInjected = false;
let currentContext = null;
let mediaRecorder = null;
let recordChunks = [];
let recordTimer = null;
let recordTimeout = null;
let recordStart = 0;
let transcribeTimer = null;
let transcribeToken = 0;
let flowCancelled = false;
let pendingWorker = null;
let sheetState = null;

function hasDocument() {
  return typeof document !== 'undefined' && typeof document.getElementById === 'function';
}

function escapeHtml(value) {
  return (typeof value === 'string' || typeof value === 'number' ? String(value) : '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}


// QC JS batch guards: mic/worker capability shapes, month/progress
// figures and sheet TID/amount text are all untrusted shapes. Read
// them strictly (Urdu digits fold, placeholders are empty, boolean/hex
// are not money) so a damaged value can never auto-save a payment.
function foldVoiceDigits(value) {
  return String(value ?? '')
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\u066c/g, ',');
}
function cleanVoiceText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value)
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
/** A digital TID typed/spoken with Urdu digits reads as typed; a
 *  placeholder ('N/A', 'not set') is no TID at all. */
export function cleanVoiceTid(value) {
  const text = foldVoiceDigits(cleanVoiceText(value)).replace(/\s+/g, '');
  if (!text || /^(?:notset|n\/a|na|null|undefined|none|-+)$/i.test(text)) return '';
  return text;
}
/** Sheet amount: whole rupees only, Urdu/comma digits fold. */
export function voiceAmountValue(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 1 && value <= 100000 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = foldVoiceDigits(value).trim();
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)$/.test(text)) return null;
  const num = Number(text.replace(/,/g, ''));
  return Number.isInteger(num) && num >= 1 && num <= 100000 ? num : null;
}
/** Model-download progress, clamped and NaN-safe. */
export function voiceProgressPercent(progress) {
  const total = progress && typeof progress === 'object' ? Number(progress.total) : NaN;
  const loaded = progress && typeof progress === 'object' ? Number(progress.loaded) : NaN;
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(loaded)) return 0;
  return Math.min(100, Math.max(0, Math.round((loaded / total) * 100)));
}
export function voiceEscapeHtml(value) {
  return escapeHtml(cleanVoiceText(value));
}
export function voiceLoadErrorMessage(err) {
  return loadErrorMessage(err);
}
export function voiceMonthLabel(monthKey) {
  return monthLabel(monthKey);
}

/** Mic + worker available on this device? Surfaces hide the mic button when false. */
export function isVoiceSupported() {
  return typeof navigator !== 'undefined'
    && !!navigator.mediaDevices
    && typeof navigator.mediaDevices.getUserMedia === 'function'
    && typeof Worker === 'function';
}

function ensureStyle() {
  if (styleInjected || !hasDocument()) return;
  styleInjected = true;
  const style = document.createElement('style');
  style.textContent = `
.voice-sheet{max-width:440px}
.voice-sheet h2{font-size:17px}
.voice-note{font-size:12px;line-height:1.6;color:var(--muted,#5c6e66);margin:8px 0}
.voice-transcript{font-size:12px;line-height:1.6;color:var(--muted,#5c6e66);background:#f7faf8;border:1px solid #edf1ef;border-radius:9px;padding:9px 11px;margin:10px 0;overflow-wrap:anywhere}
.voice-progress{height:8px;background:#eef3f0;border-radius:99px;overflow:hidden;margin:10px 0}
.voice-progress>i{display:block;height:100%;background:var(--green,#0e5b4d);width:0%}
.voice-rec{display:flex;align-items:center;gap:12px;margin:14px 0}
.voice-rec-dot{width:14px;height:14px;border-radius:50%;background:#b33c33;flex:0 0 auto;animation:voice-pulse 1.2s infinite}
@keyframes voice-pulse{0%{box-shadow:0 0 0 0 #b33c3344}70%{box-shadow:0 0 0 14px transparent}100%{box-shadow:0 0 0 0 transparent}}
.voice-timer{font:700 18px Manrope,system-ui,sans-serif;color:var(--ink,#12211c)}
.voice-field{margin:10px 0}
.voice-field label{display:block;font-size:12px;font-weight:700;color:#4b6259;margin:0 0 6px}
.voice-field input,.voice-field select{width:100%;height:40px;border:1px solid #dce6e1;border-radius:9px;background:#fff;padding:0 11px;color:var(--ink,#12211c);font:500 13px 'DM Sans',sans-serif}
.voice-field input:focus,.voice-field select:focus{outline:3px solid #cce9dd;border-color:#60a68d}
.voice-candidates{display:grid;gap:7px;margin:10px 0}
.voice-candidate{display:flex;justify-content:space-between;gap:8px;width:100%;text-align:start;border:1px solid #dce6e1;background:#fff;border-radius:9px;padding:10px 11px;font:600 13px 'DM Sans',sans-serif;color:var(--ink,#12211c);cursor:pointer}
.voice-candidate[aria-pressed="true"]{border-color:var(--green,#0e5b4d);background:#f4fbf7}
.voice-candidate small{color:var(--muted,#5c6e66);font-weight:500}
.voice-warn{font-size:12px;line-height:1.6;color:#8a5a12;background:#fdf6e8;border:1px solid #f0dfb8;border-radius:9px;padding:9px 11px;margin:10px 0}
.voice-error{font-size:12px;line-height:1.6;color:#b33c33;background:#fdf1f0;border:1px solid #f3d2cf;border-radius:9px;padding:9px 11px;margin:10px 0}
.voice-steps{font-size:12px;line-height:1.7;color:var(--ink,#12211c);margin:10px 0 10px 18px;padding:0}
.voice-steps li{margin:4px 0}
.voice-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px;flex-wrap:wrap}
.voice-toast{position:fixed;left:50%;bottom:calc(var(--bottom-nav-height,60px) + 16px);transform:translateX(-50%);padding:12px 16px;background:#183d32;color:#fff;border-radius:10px;box-shadow:0 8px 25px #0d291f35;font-size:13px;z-index:2000;max-width:calc(100% - 24px);text-align:center}
`;
  document.head.appendChild(style);
}

function ensureDialog() {
  if (dialog) return dialog;
  ensureStyle();
  dialog = document.createElement('dialog');
  dialog.className = 'modal voice-sheet';
  // Nested-dialog marker for the Universal Dialog Controller (#215):
  // the voice sheet opens FROM INSIDE the Quick Collect dialog (and the
  // Field Mode / profile screens). Without this, the controller's
  // "only one dialog open at a time" rule closes the host dialog when
  // the voice sheet opens — and the screen router then steps history
  // back off #/collect, whose popstate closes the voice sheet too.
  // With the marker the host stays open underneath and the voice sheet
  // pushes no history of its own (it is not top-level while a host is
  // open), so the sheet survives from mic tap to auto-save.
  dialog.setAttribute('data-nested-dialog', '');
  dialog.addEventListener('close', () => {
    flowCancelled = true;
    stopRecording({ silent: true });
    sheetState = null;
  });
  document.body.appendChild(dialog);
  return dialog;
}

function showVoiceToast(message) {
  if (!hasDocument()) return;
  const el = document.createElement('div');
  el.className = 'voice-toast';
  el.textContent = message;
  document.body.appendChild(el);
  globalThis.setTimeout(() => el.remove(), 3500);
}

function monthLabel(monthKey) {
  const key = foldVoiceDigits(cleanVoiceText(monthKey));
  if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(key)) return '';
  const [year, month] = key.split('-').map(Number);
  const en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ur = ['جنوری', 'فروری', 'مارچ', 'اپریل', 'مئی', 'جون', 'جولائی', 'اگست', 'ستمبر', 'اکتوبر', 'نومبر', 'دسمبر'];
  const lang = (typeof document !== 'undefined' && document.documentElement.getAttribute('lang')) || 'en';
  return lang === 'ur' ? `${ur[month - 1]} ${year}` : `${en[month - 1]} ${year}`;
}

function reasonText(parsed, dues, reasons) {
  const reason = reasons[0];
  if (!reason) return '';
  if (reason === 'dues-mismatch' && parsed.amountCents != null && parsed.remainingCents != null && dues) {
    return t('voice_reason_dues_mismatch', null, {
      amount: formatPKR(parsed.amountCents / 100),
      remaining: formatPKR(parsed.remainingCents / 100),
      total: formatPKR((parsed.amountCents + parsed.remainingCents) / 100),
      dues: formatPKR(dues.totalDuesCents / 100),
    });
  }
  return t(`voice_reason_${reason.replace(/-/g, '_')}`);
}

// ---------------------------------------------------------------------------
// Worker
// ---------------------------------------------------------------------------
function createWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./voice-transcribe-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (event) => {
    const data = event.data || {};
    if (!pendingWorker) return;
    if (data.type === 'progress' && pendingWorker.onProgress) {
      pendingWorker.onProgress(data);
      return;
    }
    if (data.type === 'ready' || data.type === 'result') {
      const resolve = pendingWorker.resolve;
      pendingWorker = null;
      resolve(data);
      return;
    }
    if (data.type === 'error') {
      const reject = pendingWorker.reject;
      pendingWorker = null;
      reject(new Error(data.message || 'Transcription failed.'));
    }
  };
  worker.onerror = () => {
    if (!pendingWorker) return;
    const reject = pendingWorker.reject;
    pendingWorker = null;
    reject(new Error('Transcription worker failed.'));
  };
  return worker;
}

function workerRequest(message, onProgress) {
  if (pendingWorker) return Promise.reject(new Error('Transcription is already running.'));
  const w = createWorker();
  return new Promise((resolve, reject) => {
    pendingWorker = { resolve, reject, onProgress };
    w.postMessage(message);
  });
}

function ensureModelLoaded(onProgress) {
  if (workerReady) return Promise.resolve(workerDevice);
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      try { await navigator.storage.persist(); } catch { /* best effort */ }
    }
    const result = await workerRequest({ type: 'load' }, onProgress);
    workerReady = true;
    workerDevice = result.device || null;
    // The mic button's "↓" pending badge (data-model="pending") never
    // cleared because nothing ever flipped it — flip it now that the
    // model is ready. (Mic permission flow, 2026-12-10.)
    if (currentContext && currentContext.micButton && currentContext.micButton.dataset) {
      currentContext.micButton.dataset.model = 'ready';
    }
    return workerDevice;
  })();
  loadPromise.catch(() => { loadPromise = null; });
  return loadPromise;
}

// ---------------------------------------------------------------------------
// Mic permission gate (2026-12-10, user ask: "app mic ka access ly ly").
//
// The mic is gated BEFORE the ~67 MB model download, so a blocked user
// finds out in ~1 s instead of after the download. There is deliberately
// NO session latch here: the old flag was set on the first denial and
// never cleared, so every later mic tap showed only a 3.5 s toast even
// a 3.5 s toast even after the user unblocked the site — the only escape
// was reloading the page. The gate re-queries on every tap instead, so
// unblocking the site and tapping again just works.
//
// Platform limits (honest, do not promise more):
// - A denied permission CANNOT be re-prompted programmatically: once the
//   origin is denied, getUserMedia rejects instantly with
//   NotAllowedError and the browser shows no dialog. The app guides
//   (renderMicGuide), it does not force.
// - There is no API to open site settings, and the installed PWA has no
//   address bar — the guide sends the user to Chrome first.
// - navigator.permissions.query does not exist on iOS Safari: the guard
//   falls back to 'unknown' and the probe attempts getUserMedia
//   directly (on iOS the prompt appears on the call itself).
// - A permission prompt needs a user gesture: never auto-request on app
//   open — only on mic tap / explicit re-check tap.
// ---------------------------------------------------------------------------

/** Mic permission state: 'granted' | 'prompt' | 'denied' | 'unknown'. */
export async function queryMicPermission() {
  try {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    const perms = nav && nav.permissions;
    if (!perms || typeof perms.query !== 'function') return 'unknown';
    const status = await perms.query({ name: 'microphone' });
    const state = status && typeof status.state === 'string'
      ? status.state.trim().toLowerCase() : '';
    if (state === 'granted' || state === 'prompt' || state === 'denied') {
      // Keep the button badge in sync if the user changes the permission
      // while the page is open (Chrome fires onchange on the status).
      try {
        status.onchange = () => {
          if (status.state === 'granted' || status.state === 'prompt') {
            setMicButtonState(currentContext, null);
          }
        };
      } catch { /* some PermissionStatus objects are frozen */ }
      return state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

/** Classify a getUserMedia rejection by err.name (qr-scanner.js:566-568 precedent). */
export function classifyMicError(err) {
  const rawName = typeof err === 'string' ? err : (err && err.name ? String(err.name) : '');
  const name = rawName.trim().toLowerCase()
    .replace(/^notallowederror$/, 'NotAllowedError')
    .replace(/^securityerror$/, 'SecurityError')
    .replace(/^notfounderror$/, 'NotFoundError')
    .replace(/^overconstrainederror$/, 'OverconstrainedError')
    .replace(/^notreadableerror$/, 'NotReadableError')
    .replace(/^aborterror$/, 'AbortError');
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing';
  if (name === 'NotReadableError') return 'busy';
  if (name === 'AbortError') return 'cancelled';
  return 'failed';
}

/**
 * Short mic probe: this getUserMedia call IS the browser Allow prompt
 * when the state is 'prompt'. Stops every track immediately — a leaked
 * probe stream keeps the mic indicator on and can make the real
 * MediaRecorder fail with NotReadableError (releaseCamera() pattern).
 * Returns 'granted' or a classifyMicError() kind.
 */
export async function probeMic() {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const gum = nav && nav.mediaDevices && nav.mediaDevices.getUserMedia;
  if (typeof gum !== 'function') return 'missing';
  let stream;
  try {
    // Call as a method of mediaDevices, not unbound: an unbound native
    // function throws "Illegal invocation" in real browsers.
    stream = await nav.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    return classifyMicError(err);
  }
  if (!stream || typeof stream.getTracks !== 'function') return 'failed';
  try {
    const tracks = stream.getTracks();
    (Array.isArray(tracks) ? tracks : [])
      .forEach((track) => { try { track?.stop?.(); } catch { /* already stopped */ } });
  } catch { return 'failed'; }
  return 'granted';
}

/** Mark/clear the mic button's permission state (uses the surfaces' ctx.micButton). */
function setMicButtonState(context, state) {
  const btn = context && context.micButton;
  if (!btn || !btn.dataset) return;
  if (state) btn.dataset.mic = state;
  else delete btn.dataset.mic;
}

/**
 * Run the mic gate before the model download / recording.
 * Returns true when the mic is known-good and the caller may continue.
 * Returns false after rendering a guide or error screen into dlg.
 */
async function runMicGate(dlg) {
  const state = await queryMicPermission();
  if (state === 'denied') {
    setMicButtonState(currentContext, 'denied');
    renderMicGuide(dlg);
    return false;
  }
  if (state === 'prompt' || state === 'unknown') {
    const probe = await probeMic();
    if (probe === 'granted') {
      setMicButtonState(currentContext, null);
      return true;
    }
    if (probe === 'denied') {
      setMicButtonState(currentContext, 'denied');
      renderMicGuide(dlg);
      return false;
    }
    if (probe === 'missing') {
      renderError(dlg, t('voice_mic_missing'));
      return false;
    }
    if (probe === 'busy') {
      renderError(dlg, t('voice_mic_busy'));
      return false;
    }
    if (probe === 'failed') {
      renderError(dlg, t('voice_mic_denied'));
      return false;
    }
    // 'cancelled' (AbortError): the request was aborted — silent, no dialog.
    return false;
  }
  // 'granted': nothing to do, the mic is known-good.
  setMicButtonState(currentContext, null);
  return true;
}

// ---------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------
function getAudioContext() {
  if (audioContext) return audioContext;
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctor) return null;
  // Created on the mic-tap gesture, so decodeAudioData is allowed.
  audioContext = new Ctor({ sampleRate: 16000 });
  return audioContext;
}

function stopRecording({ silent = false } = {}) {
  if (recordTimeout) { globalThis.clearTimeout(recordTimeout); recordTimeout = null; }
  if (recordTimer) { globalThis.clearInterval(recordTimer); recordTimer = null; }
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    try { mediaRecorder.stop(); } catch { /* already stopped */ }
  }
  if (mediaRecorder && mediaRecorder.stream) {
    mediaRecorder.stream.getTracks().forEach((track) => track.stop());
  }
  mediaRecorder = null;
  recordChunks = [];
  if (!silent && dialog && dialog.open) {
    // The dialog stays open for the next state; callers render it.
  }
}

async function decodeToMono16k(blob) {
  const ctx = getAudioContext();
  if (!ctx) throw new Error('Audio not supported on this device.');
  const buffer = await blob.arrayBuffer();
  const decoded = await ctx.decodeAudioData(buffer);
  const channels = decoded.numberOfChannels;
  const length = decoded.length;
  const out = new Float32Array(length);
  if (channels === 1) {
    out.set(decoded.getChannelData(0));
  } else {
    for (let ch = 0; ch < channels; ch += 1) {
      const data = decoded.getChannelData(ch);
      for (let i = 0; i < length; i += 1) out[i] += data[i] / channels;
    }
  }
  return out;
}

async function startRecording() {
  if (!isVoiceSupported()) {
    showVoiceToast(t('voice_mic_missing'));
    return;
  }
  flowCancelled = false;
  transcribeToken += 1;
  if (transcribeTimer) { globalThis.clearTimeout(transcribeTimer); transcribeTimer = null; }
  const dlg = ensureDialog();
  renderListening(dlg);
  if (!dlg.open) dlg.showModal();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    // Split by err.name instead of collapsing everything into
    // "blocked": a busy mic, a missing mic and a denied mic are three
    // different problems with three different fixes (qr-scanner.js:566).
    const kind = classifyMicError(err);
    if (kind === 'denied') {
      setMicButtonState(currentContext, 'denied');
      renderMicGuide(dlg);
    } else if (kind === 'missing') {
      renderError(dlg, t('voice_mic_missing'));
    } else if (kind === 'busy') {
      renderError(dlg, t('voice_mic_busy'));
    } else if (kind === 'cancelled') {
      // AbortError: the request itself was aborted — close silently.
      dlg.close();
    } else {
      renderError(dlg, t('voice_mic_denied'));
    }
    return;
  }
  const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', ''];
  const mimeType = mimeTypes.find((m) => !m || (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m))) || '';
  recordChunks = [];
  try {
    mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    renderError(dlg, t('voice_mic_missing'));
    return;
  }
  recordStart = Date.now();
  mediaRecorder.ondataavailable = (event) => {
    if (event.data && event.data.size) recordChunks.push(event.data);
  };
  mediaRecorder.onstop = async () => {
    if (recordTimer) { globalThis.clearInterval(recordTimer); recordTimer = null; }
    if (recordTimeout) { globalThis.clearTimeout(recordTimeout); recordTimeout = null; }
    const tracks = stream.getTracks();
    tracks.forEach((track) => track.stop());
    if (flowCancelled) return;
    const token = transcribeToken;
    const blob = new Blob(recordChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
    recordChunks = [];
    if (!blob.size) {
      renderEmpty(dlg);
      return;
    }
    renderTranscribing(dlg);
    try {
      const audio = await decodeToMono16k(blob);
      if (flowCancelled) return;
      const result = await transcribeWithTimeout(audio, dlg, token);
      if (result === null && !flowCancelled) {
        renderError(dlg, t('voice_transcribe_failed'));
        return;
      }
      // transcribeWithTimeout already unwraps the worker's {type:'result', text}
      // into the bare text string — pass it through, not .text (a string's
      // .text is undefined, which handleTranscript reads as "nothing heard").
      if (result) handleTranscript(result);
    } catch (err) {
      if (!flowCancelled) renderError(dlg, t('voice_transcribe_failed'));
    }
  };
  mediaRecorder.start(250);
  recordTimer = globalThis.setInterval(() => {
    const elapsed = Math.floor((Date.now() - recordStart) / 1000);
    const timerEl = dlg.querySelector('[data-voice-timer]');
    if (timerEl) timerEl.textContent = `0:${String(Math.min(elapsed, 10)).padStart(2, '0')}`;
  }, 250);
  recordTimeout = globalThis.setTimeout(() => {
    if (mediaRecorder && mediaRecorder.state === 'recording') mediaRecorder.stop();
  }, RECORD_MAX_MS);
}

function transcribeWithTimeout(audio, dlg, token) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (transcribeTimer) { globalThis.clearTimeout(transcribeTimer); transcribeTimer = null; }
      // A retry started a newer recording: drop this stale result.
      resolve(token === transcribeToken ? value : undefined);
    };
    transcribeTimer = globalThis.setTimeout(() => {
      // Still waiting after 30 s: offer a retry / type instead.
      const actions = dlg.querySelector('[data-voice-late-actions]');
      if (actions) actions.hidden = false;
    }, TRANSCRIBE_TIMEOUT_MS);
    workerRequest({ type: 'transcribe', audio }, null)
      .then((result) => finish(result && result.text ? result.text : ''))
      .catch(() => finish(null));
  });
}

// ---------------------------------------------------------------------------
// Transcript -> decision -> auto-save or sheet
// ---------------------------------------------------------------------------
function handleTranscript(text) {
  const ctx = currentContext;
  const dlg = ensureDialog();
  if (flowCancelled) return;
  if (!text || !text.trim()) {
    renderEmpty(dlg);
    return;
  }
  if (!ctx) {
    renderError(dlg, t('voice_transcribe_failed'));
    return;
  }
  const parsed = parseTranscript(text, ctx.roster || []);
  const dues = parsed.customerId && ctx.getDues ? ctx.getDues(parsed.customerId) : null;
  const decision = voiceSaveDecision(parsed, dues || {});
  if (decision.decision === 'auto' && dues) {
    dlg.close();
    const ok = ctx.prefill({
      customerId: parsed.customerId,
      amount: parsed.amount,
      method: parsed.method,
      month: parsed.month,
      transactionId: undefined,
    });
    if (ok) {
      ctx.submit();
      return;
    }
    // The form could not take the values (e.g. the profile form for a
    // different customer): fall back to the sheet instead of losing the
    // parse — the user can correct it there.
    renderSheet(dlg, parsed, dues, ['prefill-failed']);
    if (!dlg.open) dlg.showModal();
    return;
  }
  renderSheet(dlg, parsed, dues, decision.reasons);
}

// ---------------------------------------------------------------------------
// Dialog states
// ---------------------------------------------------------------------------
function bindCloseButtons(dlg) {
  dlg.querySelectorAll('[data-voice-close]').forEach((btn) => {
    btn.addEventListener('click', () => dlg.close());
  });
}

function renderLoadPrompt(dlg) {
  dlg.innerHTML = `
    <div class="modal-heading"><h2>${escapeHtml(t('voice_title'))}</h2>
      <button type="button" class="close-button" data-voice-close aria-label="${escapeHtml(t('voice_close'))}">${dsIcon('X', 16)}</button></div>
    <p class="voice-note">${escapeHtml(t('voice_load_note'))}</p>
    <p class="voice-note">${escapeHtml(t('voice_privacy'))}</p>
    <div class="voice-actions">
      <button type="button" class="secondary-button" data-voice-later>${escapeHtml(t('voice_load_later'))}</button>
      <button type="button" class="primary-button" data-voice-load-now>${escapeHtml(t('voice_load_now'))}</button>
    </div>`;
  bindCloseButtons(dlg);
  dlg.querySelector('[data-voice-later]').addEventListener('click', () => dlg.close());
  dlg.querySelector('[data-voice-load-now]').addEventListener('click', () => {
    renderLoading(dlg);
    ensureModelLoaded((progress) => updateProgress(dlg, progress))
      .then(() => {
        if (flowCancelled || !dlg.open) return;
        showVoiceToast(t('voice_ready'));
        startRecording();
      })
      .catch((err) => { if (!flowCancelled) renderError(dlg, loadErrorMessage(err)); });
  });
}

function renderLoading(dlg) {
  dlg.innerHTML = `
    <div class="modal-heading"><h2>${escapeHtml(t('voice_title'))}</h2>
      <button type="button" class="close-button" data-voice-close aria-label="${escapeHtml(t('voice_close'))}">${dsIcon('X', 16)}</button></div>
    <p class="voice-note">${escapeHtml(t('voice_loading'))}</p>
    <div class="voice-progress"><i data-voice-bar></i></div>
    <p class="voice-note" data-voice-file></p>
    <div class="voice-actions">
      <button type="button" class="secondary-button" data-voice-cancel>${escapeHtml(t('voice_close'))}</button>
    </div>`;
  bindCloseButtons(dlg);
  dlg.querySelector('[data-voice-cancel]').addEventListener('click', () => dlg.close());
}

function updateProgress(dlg, progress) {
  const bar = dlg.querySelector('[data-voice-bar]');
  const file = dlg.querySelector('[data-voice-file]');
  if (!bar || !file) return;
  const total = Number(progress?.total) || 0;
  const loaded = Number(progress?.loaded) || 0;
  const pct = voiceProgressPercent(progress);
  bar.style.width = `${pct}%`;
  const mb = (n) => (n / 1048576).toFixed(1);
  const name = String(progress.file || '').split('/').pop();
  file.textContent = name ? `${name} — ${mb(loaded)} / ${mb(total)} MB` : '';
}

function renderListening(dlg) {
  dlg.innerHTML = `
    <div class="modal-heading"><h2>${escapeHtml(t('voice_title'))}</h2>
      <button type="button" class="close-button" data-voice-close aria-label="${escapeHtml(t('voice_close'))}">${dsIcon('X', 16)}</button></div>
    <div class="voice-rec"><span class="voice-rec-dot"></span>
      <span class="voice-timer" data-voice-timer>0:00</span>
      <span class="voice-note ds-flush">${escapeHtml(t('voice_listening'))}</span></div>
    <div class="voice-actions">
      <button type="button" class="primary-button" data-voice-stop>${escapeHtml(t('voice_stop'))}</button>
    </div>`;
  bindCloseButtons(dlg);
  dlg.querySelector('[data-voice-stop]').addEventListener('click', () => {
    if (mediaRecorder && mediaRecorder.state === 'recording') mediaRecorder.stop();
  });
}

function renderTranscribing(dlg) {
  dlg.innerHTML = `
    <div class="modal-heading"><h2>${escapeHtml(t('voice_title'))}</h2>
      <button type="button" class="close-button" data-voice-close aria-label="${escapeHtml(t('voice_close'))}">${dsIcon('X', 16)}</button></div>
    <p class="voice-note">${escapeHtml(t('voice_transcribing'))}</p>
    <div class="voice-actions" data-voice-late-actions hidden>
      <button type="button" class="secondary-button" data-voice-type>${escapeHtml(t('voice_type_instead'))}</button>
      <button type="button" class="primary-button" data-voice-retry>${escapeHtml(t('voice_retry'))}</button>
    </div>
    <div class="voice-actions">
      <button type="button" class="secondary-button" data-voice-close>${escapeHtml(t('voice_close'))}</button>
    </div>`;
  bindCloseButtons(dlg);
  const retry = dlg.querySelector('[data-voice-retry]');
  if (retry) retry.addEventListener('click', () => startRecording());
  const typeBtn = dlg.querySelector('[data-voice-type]');
  if (typeBtn) typeBtn.addEventListener('click', () => dlg.close());
}

// Load failures must show WHY, not just the friendly line: the underlying
// message names the missing file/path, which is what makes a future failure
// diagnosable from a screenshot alone. (2026-12-09 hotfix: the old dialog
// hid a wrong model path behind "check the connection".) One short line.
function loadErrorMessage(err) {
  const detail = cleanVoiceText(err && err.message ? String(err.message) : '');
  return detail ? `${t('voice_load_failed')} (${detail.slice(0, 120)})` : t('voice_load_failed');
}

// Denied-mic guide (mic permission flow, 2026-12-10): a denied origin
// never re-shows the browser Allow prompt, so "Try again" on the generic
// error dialog looped forever. This dialog instead tells the user exactly
// how to unblock the site by hand, and "Dobara check karein" re-runs the
// gate — if the site is allowed by then, the flow proceeds with no
// reload. No fake "Open settings" button: there is no API to open site
// settings from a web page, and the installed PWA has no address bar.
function renderMicGuide(dlg) {
  const steps = t('voice_mic_guide_steps').split('\n').map((s) => s.trim()).filter(Boolean);
  dlg.innerHTML = `
    <div class="modal-heading"><h2>${escapeHtml(t('voice_title'))}</h2>
      <button type="button" class="close-button" data-voice-close aria-label="${escapeHtml(t('voice_close'))}">${dsIcon('X', 16)}</button></div>
    <p class="voice-error">${escapeHtml(t('voice_mic_guide_title'))}</p>
    <ol class="voice-steps">${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>
    <div class="voice-actions">
      <button type="button" class="secondary-button" data-voice-close>${escapeHtml(t('voice_close'))}</button>
      <button type="button" class="secondary-button" data-voice-type>${escapeHtml(t('voice_type_instead'))}</button>
      <button type="button" class="primary-button" data-voice-recheck>${escapeHtml(t('voice_mic_recheck'))}</button>
    </div>`;
  bindCloseButtons(dlg);
  const typeBtn = dlg.querySelector('[data-voice-type]');
  if (typeBtn) typeBtn.addEventListener('click', () => dlg.close());
  dlg.querySelector('[data-voice-recheck]').addEventListener('click', async () => {
    const micOk = await runMicGate(dlg);
    if (!micOk || flowCancelled || !dlg.open) return;
    if (workerReady) startRecording();
    else renderLoadPrompt(dlg);
  });
}

function renderError(dlg, message) {
  dlg.innerHTML = `
    <div class="modal-heading"><h2>${escapeHtml(t('voice_title'))}</h2>
      <button type="button" class="close-button" data-voice-close aria-label="${escapeHtml(t('voice_close'))}">${dsIcon('X', 16)}</button></div>
    <p class="voice-error">${escapeHtml(message)}</p>
    <div class="voice-actions">
      <button type="button" class="secondary-button" data-voice-close>${escapeHtml(t('voice_close'))}</button>
      <button type="button" class="primary-button" data-voice-retry>${escapeHtml(t('voice_try_again'))}</button>
    </div>`;
  bindCloseButtons(dlg);
  dlg.querySelector('[data-voice-retry]').addEventListener('click', () => {
    if (workerReady) startRecording();
    else {
      renderLoading(dlg);
      ensureModelLoaded((progress) => updateProgress(dlg, progress))
        .then(() => { if (!flowCancelled && dlg.open) startRecording(); })
        .catch((err) => { if (!flowCancelled) renderError(dlg, loadErrorMessage(err)); });
    }
  });
}

function renderEmpty(dlg) {
  dlg.innerHTML = `
    <div class="modal-heading"><h2>${escapeHtml(t('voice_title'))}</h2>
      <button type="button" class="close-button" data-voice-close aria-label="${escapeHtml(t('voice_close'))}">${dsIcon('X', 16)}</button></div>
    <p class="voice-note">${escapeHtml(t('voice_nothing_heard'))}</p>
    <div class="voice-actions">
      <button type="button" class="secondary-button" data-voice-close>${escapeHtml(t('voice_close'))}</button>
      <button type="button" class="primary-button" data-voice-retry>${escapeHtml(t('voice_retry'))}</button>
    </div>`;
  bindCloseButtons(dlg);
  dlg.querySelector('[data-voice-retry]').addEventListener('click', () => startRecording());
}

function renderSheet(dlg, parsed, dues, reasons) {
  const ctx = currentContext;
  const reason = reasonText(parsed, dues, reasons);
  const matched = parsed.customerId
    ? (ctx.roster || []).find((c) => c.id === parsed.customerId) : null;
  // Profile surface: the form is for one customer (defaultCustomerId).
  // When the name did not match anyone, preselect that customer — the
  // sheet shows the transcript, so the user can still close it if the
  // spoken name was someone else entirely.
  const defaultCustomer = !matched && ctx.defaultCustomerId
    ? (ctx.roster || []).find((c) => c.id === ctx.defaultCustomerId) : null;
  const effectiveMatched = matched || defaultCustomer;
  const monthOptions = buildMonthOptions(parsed, dues);
  sheetState = {
    parsed,
    selectedCustomerId: parsed.customerId || (defaultCustomer ? defaultCustomer.id : null),
    candidates: parsed.candidates || [],
  };
  const customerBlock = effectiveMatched
    ? `<p class="voice-note"><strong>${escapeHtml(effectiveMatched.name)}</strong>${effectiveMatched.mohalla ? ` · ${escapeHtml(effectiveMatched.mohalla)}` : ''}${dues ? ` · ${escapeHtml(formatPKR(dues.totalDuesCents / 100))}` : ''}</p>`
    : (sheetState.candidates.length
      ? `<p class="voice-note">${escapeHtml(t('voice_pick_customer'))}</p>
        <div class="voice-candidates">${sheetState.candidates.map((c) => `
          <button type="button" class="voice-candidate" data-voice-candidate="${escapeHtml(c.id)}" aria-pressed="false">
            <span>${escapeHtml(c.name)}${c.mohalla ? ` · ${escapeHtml(c.mohalla)}` : ''}</span>
            <small>${c.totalDuesCents != null ? escapeHtml(formatPKR(c.totalDuesCents / 100)) : ''}</small>
          </button>`).join('')}</div>`
      : `<p class="voice-note">${escapeHtml(t('voice_no_name'))}</p>`);
  dlg.innerHTML = `
    <div class="modal-heading"><h2>${escapeHtml(t('voice_confirm_title'))}</h2>
      <button type="button" class="close-button" data-voice-close aria-label="${escapeHtml(t('voice_close'))}">${dsIcon('X', 16)}</button></div>
    <p class="voice-transcript">${escapeHtml(t('voice_heard'))} “${escapeHtml(parsed.rawTranscript || parsed.transcript)}”</p>
    ${reason ? `<p class="voice-warn">${escapeHtml(reason)}</p>` : ''}
    <div data-voice-customer-block>${customerBlock}</div>
    <div class="voice-field"><label for="voice-amount">${escapeHtml(t('voice_amount'))}</label>
      <input id="voice-amount" type="number" inputmode="numeric" min="1" max="100000" step="1"
        value="${parsed.amount != null ? escapeHtml(String(parsed.amount)) : ''}" placeholder="3000"></div>
    ${parsed.remaining != null ? `<p class="voice-note">${escapeHtml(t('voice_remaining'))}: ${escapeHtml(formatPKR(parsed.remaining))}</p>` : ''}
    <div class="voice-field"><label for="voice-method">${escapeHtml(t('voice_method'))}</label>
      <select id="voice-method">${PAYMENT_METHODS.map((m) => `<option value="${escapeHtml(m)}" ${m === (parsed.method || 'Cash') ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}</select></div>
    <div class="voice-field"><label for="voice-month">${escapeHtml(t('voice_month'))}</label>
      <select id="voice-month">${monthOptions.map((m) => `<option value="${escapeHtml(m.value)}" ${m.selected ? 'selected' : ''}>${escapeHtml(m.label)}</option>`).join('')}</select></div>
    <div class="voice-field" data-voice-tid-field ${parsed.method && isDigitalPaymentMethod(parsed.method) ? '' : 'hidden'}>
      <label for="voice-tid">${escapeHtml(t('voice_tid'))}</label>
      <input id="voice-tid" type="text" inputmode="numeric" autocomplete="off" placeholder="">
    </div>
    <p class="voice-note" data-voice-sheet-error hidden></p>
    <div class="voice-actions">
      <button type="button" class="secondary-button" data-voice-retry>${escapeHtml(t('voice_retry'))}</button>
      <button type="button" class="secondary-button" data-voice-close>${escapeHtml(t('voice_close'))}</button>
      <button type="button" class="primary-button" data-voice-fill>${escapeHtml(t('voice_fill_form'))}</button>
    </div>`;
  bindCloseButtons(dlg);
  dlg.querySelector('[data-voice-retry]').addEventListener('click', () => startRecording());
  const methodSelect = dlg.querySelector('#voice-method');
  const tidField = dlg.querySelector('[data-voice-tid-field]');
  methodSelect.addEventListener('change', () => {
    tidField.hidden = !isDigitalPaymentMethod(methodSelect.value);
  });
  dlg.querySelectorAll('[data-voice-candidate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sheetState.selectedCustomerId = btn.getAttribute('data-voice-candidate');
      dlg.querySelectorAll('[data-voice-candidate]').forEach((b) => {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
    });
  });
  dlg.querySelector('[data-voice-fill]').addEventListener('click', () => {
    const errorEl = dlg.querySelector('[data-voice-sheet-error]');
    const amountInput = dlg.querySelector('#voice-amount');
    const amount = voiceAmountValue(amountInput.value);
    if (amount === null) {
      errorEl.textContent = t('voice_reason_no_amount');
      errorEl.hidden = false;
      amountInput.focus();
      return;
    }
    if (!sheetState.selectedCustomerId) {
      errorEl.textContent = t('voice_reason_no_name');
      errorEl.hidden = false;
      return;
    }
    const method = methodSelect.value;
    const tidInput = dlg.querySelector('#voice-tid');
    const tid = cleanVoiceTid(tidInput.value);
    if (isDigitalPaymentMethod(method) && !tid) {
      errorEl.textContent = t('voice_reason_digital_needs_tid');
      errorEl.hidden = false;
      tidInput.focus();
      return;
    }
    const month = dlg.querySelector('#voice-month').value || null;
    dlg.close();
    const ok = ctx.prefill({
      customerId: sheetState.selectedCustomerId,
      amount,
      method,
      month,
      transactionId: tid || undefined,
    });
    if (!ok) showVoiceToast(t('voice_transcribe_failed'));
  });
}

export function buildMonthOptions(parsed, dues) {
  const validMonth = (value) => {
    const key = foldVoiceDigits(cleanVoiceText(value));
    return /^\d{4}-(?:0[1-9]|1[0-2])$/.test(key) ? key : '';
  };
  const months = new Set();
  if (dues && Array.isArray(dues.openMonths)) {
    dues.openMonths.forEach((m) => { const key = validMonth(m); if (key) months.add(key); });
  }
  const currentMonth = validMonth(dues && dues.currentMonth) || validMonth(parsed && parsed.month);
  if (currentMonth) months.add(currentMonth);
  const parsedMonth = validMonth(parsed && parsed.month);
  if (parsedMonth) months.add(parsedMonth);
  const sorted = [...months].sort().reverse();
  const wanted = parsedMonth || validMonth(dues && dues.targetMonth) || currentMonth;
  const target = sorted.includes(wanted) ? wanted : sorted[0];
  return sorted.map((m) => ({ value: m, label: monthLabel(m), selected: m === target }));
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------
export async function startVoicePayment(context) {
  if (!hasDocument()) return false;
  if (!isVoiceSupported()) {
    showVoiceToast(t('voice_mic_missing'));
    return false;
  }
  currentContext = context;
  flowCancelled = false;
  getAudioContext();
  const dlg = ensureDialog();
  // Mic gate FIRST, before the ~67 MB model download: a blocked user
  // finds out in ~1 s, and "Dobara check karein" in the guide can
  // proceed without a reload. (Before this, the model downloaded first
  // and the denial only surfaced at record time — then the session latch
  // trapped every later tap behind a toast until reload.)
  const micOk = await runMicGate(dlg);
  if (!micOk) {
    if (!dlg.open) dlg.showModal();
    return false;
  }
  if (workerReady) {
    startRecording();
  } else {
    renderLoadPrompt(dlg);
    if (!dlg.open) dlg.showModal();
  }
  return true;
}

export { FIRST_LOAD_MB };
