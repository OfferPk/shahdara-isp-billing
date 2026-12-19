// Global button-press feedback: a short synthesized tap click (Web Audio API)
// + a light haptic pulse, fired for EVERY button tap via one delegated
// document pointerdown listener, gated by the More-menu Settings toggle.
//
// Pure module — no DOM access, no imports, no side effects on import.
// The AudioContext is created lazily, only on a tap that actually needs a
// sound, and NEVER when the setting is OFF or at module load / page load.
// No audio files: the click is synthesized (oscillator + gain envelope),
// so it works 100% offline with zero delay.
//
// Sound variants (tunable constants — verify by ear on the phone and tune
// ONLY these three): standard = the default for every button; soft = a
// quieter, lower tone for navigation / tabs / segmented controls / modal
// close buttons; primary = a slightly higher, louder, longer confirm pop
// for Collect / Save actions.

export const BUTTON_SOUND_STORAGE_KEY = 'app_button_sound_enabled';

// The delegated pointerdown selector. `button` alone covers bottom-nav
// items, tabs, segmented controls, modal close/action buttons and every
// dynamically rendered button (the listener lives on `document`).
// `a.customer-card-action-btn` closes the Call-link gap: the customer-card
// Call action is an <a href="tel:"> (its disabled no-phone variant IS a
// <button>), so without this the Call link would stay silent while its
// Collect/Profile siblings click. `.nav-item` is deliberately NOT here —
// it matches nothing in this app.
export const BUTTON_PRESS_SELECTOR =
  'button, [role="button"], input[type="button"], input[type="submit"], .btn, a.customer-card-action-btn';

// Buttons whose tap gets the soft variant (navigation surfaces).
const SOFT_BUTTON_SELECTOR =
  '.mobile-bottom-nav, .ds-segmented, [data-mobile-nav], .customer-filter-button, .close-button, .modal-close-btn, .billing-modal-close';

// Buttons whose tap gets the primary confirm pop (Collect / Save actions).
const PRIMARY_BUTTON_SELECTOR =
  '.primary-button, .qc3-collect, .qc-one-screen-save, [data-card-collect], .mohalla-card-collect--primary';

export const BUTTON_CLICK_VARIANTS = Object.freeze({
  standard: Object.freeze({ type: 'triangle', frequency: 1500, durationMs: 30, peakGain: 0.08 }),
  soft: Object.freeze({ type: 'sine', frequency: 1000, durationMs: 25, peakGain: 0.05 }),
  primary: Object.freeze({ type: 'triangle', frequency: 1800, durationMs: 35, peakGain: 0.12 })
});

// The setting defaults to ON: an absent key, an unreadable value, or a
// storage access throw (e.g. private mode) all mean feedback is on.
const BUTTON_SOUND_OFF = new Set(['0', 'false', 'off', 'no']);
const BUTTON_SOUND_ON = new Set(['1', 'true', 'on', 'yes']);
// Forged/imported spellings fold the same way everywhere: a stored
// ' FALSE ', boolean false or number 0 is OFF, never a surprise click;
// unknown garbage keeps the documented default ON.
function buttonSoundFlag(value) {
  if (value === false || value === 0) return false;
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const clean = value.trim().toLowerCase();
    if (BUTTON_SOUND_OFF.has(clean)) return false;
    if (BUTTON_SOUND_ON.has(clean)) return true;
  }
  return null;
}

export function isButtonSoundEnabled(storage) {
  try {
    const raw = storage ? storage.getItem(BUTTON_SOUND_STORAGE_KEY) : null;
    if (raw === null || raw === undefined) return true;
    return buttonSoundFlag(raw) !== false;
  } catch {
    return true;
  }
}

export function setButtonSoundEnabled(storage, enabled) {
  try {
    if (storage) storage.setItem(BUTTON_SOUND_STORAGE_KEY, buttonSoundFlag(enabled) === false ? '0' : '1');
  } catch {
    // Private mode / unavailable storage: the in-memory toggle still flips
    // via aria-checked; the preference just does not persist.
  }
}

export function variantForButton(btn) {
  if (!btn || typeof btn.closest !== 'function') return 'standard';
  try {
    if (btn.closest(PRIMARY_BUTTON_SELECTOR)) return 'primary';
    if (btn.closest(SOFT_BUTTON_SELECTOR)) return 'soft';
  } catch {
    // A forged closest() must never crash the tap path.
    return 'standard';
  }
  return 'standard';
}

// Plays one click of the given variant. `deps` carries the injectable
// seams so tests can run with a fake AudioContext and no real audio:
//   { audioCtx, createAudioContext, vibrate, enabled }
// Returns the (possibly newly created) AudioContext, or null when no
// sound could be played. Never throws. The haptic fires even if audio
// creation fails — the two feedback channels are independent.
export function playButtonClick(variant, deps) {
  const { audioCtx: injectedCtx, createAudioContext, vibrate, enabled } = deps || {};
  if (buttonSoundFlag(enabled) === false) return injectedCtx ?? null;
  try {
    if (typeof vibrate === 'function') vibrate();
  } catch {
    // Haptics are best-effort; a throw here must never silence the click.
  }
  let ctx = injectedCtx || null;
  if (!ctx) {
    if (typeof createAudioContext !== 'function') return null;
    try {
      ctx = createAudioContext();
    } catch {
      return null;
    }
    if (!ctx) return null;
  }
  try {
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      // Fire-and-forget: never await resume in the pointerdown path. The
      // very first tap may be near-silent if resume lags — accepted.
      const resumed = ctx.resume();
      if (resumed && typeof resumed.catch === 'function') resumed.catch(() => {});
    }
    const spec = Object.prototype.hasOwnProperty.call(BUTTON_CLICK_VARIANTS, variant)
      ? BUTTON_CLICK_VARIANTS[variant] : BUTTON_CLICK_VARIANTS.standard;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.frequency, now);
    gain.gain.setValueAtTime(spec.peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + spec.durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + spec.durationMs / 1000);
  } catch {
    // A failed blip must never break the tap that triggered it.
  }
  return ctx;
}

// Reflects the stored setting on the More-menu toggle row
// (<button role="switch">). No-op when the element is absent.
export function syncButtonSoundToggle(toggleEl, storage) {
  if (!toggleEl || typeof toggleEl.setAttribute !== 'function') return;
  toggleEl.setAttribute('aria-checked', String(isButtonSoundEnabled(storage)));
}

// Wires the ONE global document pointerdown listener. `deps`:
//   { document, storage, createAudioContext, vibrate, audioCtx? }
// The handler never throws (the whole body is try/catch guarded — it runs
// on EVERY tap app-wide), never creates an AudioContext while the setting
// is OFF, and skips non-primary pointer buttons, disabled buttons and
// aria-disabled buttons. Returns { teardown, playClick, syncToggle }:
// teardown removes the listener (tests); playClick shares the listener's
// lazy AudioContext for the toggle's preview click; syncToggle reflects
// the stored setting on a toggle element.
export function setupButtonPressFeedback(deps) {
  const doc = deps ? deps.document : null;
  const storage = deps ? deps.storage ?? null : null;
  const createAudioContext = deps ? deps.createAudioContext : undefined;
  const vibrate = deps ? deps.vibrate : undefined;
  let audioCtx = deps && deps.audioCtx ? deps.audioCtx : null;

  const onPointerDown = (event) => {
    try {
      if (!event || event.button !== 0 || event.isPrimary === false) return;
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      const btn = target.closest(BUTTON_PRESS_SELECTOR);
      if (!btn) return;
      const ariaDisabled = typeof btn.getAttribute === 'function'
        ? String(btn.getAttribute('aria-disabled') || '').trim().toLowerCase() : '';
      if (btn.disabled === true || btn.disabled === 'true' || ariaDisabled === 'true') return;
      if (!isButtonSoundEnabled(storage)) return;
      audioCtx = playButtonClick(variantForButton(btn), {
        audioCtx,
        createAudioContext,
        vibrate,
        enabled: true
      });
    } catch {
      // The delegated handler runs on every tap app-wide: it must never
      // throw, whatever the tap target or the storage/audio state is.
    }
  };

  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('pointerdown', onPointerDown, { passive: true });
  }

  return {
    teardown() {
      try {
        if (doc && typeof doc.removeEventListener === 'function') {
          doc.removeEventListener('pointerdown', onPointerDown);
        }
      } catch {}
    },
    playClick(variant) {
      if (!isButtonSoundEnabled(storage)) return audioCtx;
      audioCtx = playButtonClick(variant, {
        audioCtx,
        createAudioContext,
        vibrate,
        enabled: true
      });
      return audioCtx;
    },
    syncToggle(toggleEl) {
      syncButtonSoundToggle(toggleEl, storage);
    }
  };
}
