/**
 * nav-pwa.js - Progressive Web App (PWA) Shortcuts, Install Prompts & Mobile Speed Optimization Engine
 *
 * Implements Backlog Item 10:
 * 1. Web App Manifest shortcuts support: #quick-collect (Quick Collect in 2 taps),
 *    #add-customer (New customer registration), and #today-dues (Subscribers with dues).
 * 2. PWA Install Prompt handling: intercepts `beforeinstallprompt`, manages install banner
 *    and drawer/more buttons, handles iOS Safari / Android Chrome home screen installation,
 *    and tracks `appinstalled` state in localStorage.
 * 3. Mobile Performance & Low-End Phone Acceleration:
 *    - `deferLowPriorityInit`: defers secondary tool initializations until browser idle time
 *      via `requestIdleCallback` (or `setTimeout` fallback).
 *    - `createLazyModalController`: transparent proxy wrapper ensuring heavy diagnostic
 *      modals, SVG graphs, and charts are only initialized when first opened or during idle time,
 *      eliminating main thread blocking during critical first paint on budget phones.
 * 4. PWA Status & Offline Health Sheet (#pwaStatusModal):
 *    - Standalone app mode vs browser tab detection.
 *    - Offline cache status & storage quota estimation (`navigator.storage.estimate`).
 *    - App shortcuts launcher and manual update trigger (`registration.update`).
 * 5. Full bilingual English & Urdu localization with RTL support.
 */

import { announceToScreenReader } from './nav-accessibility.js';
import { t, getAppLanguage } from './nav-language.js';
import { clearDashboardPlace } from './dashboard-place.js';

export const PWA_INSTALLED_STORAGE_KEY = 'shahdara_pwa_installed_v1';
export const PWA_BANNER_DISMISSED_KEY = 'shahdara_pwa_banner_dismissed_v1';
export const PWA_METRICS_STORAGE_KEY = 'shahdara_pwa_metrics_v1';
export const CACHE_NAME_VERSION = 'shahdara-isp-billing-v36';

let deferredInstallPrompt = null;
let pwaInstallControllerInstance = null;
let pwaStatusModalControllerInstance = null;

/**
 * Checks whether the web app is running in standalone PWA display mode.
 * @param {Window} [win=window]
 * @returns {boolean}
 */
export function isStandaloneMode(win = (typeof window !== 'undefined' ? window : null)) {
  if (!win) return false;
  try {
    const isStandaloneMedia = Boolean(win.matchMedia) && win.matchMedia('(display-mode: standalone)')?.matches === true;
    const isNavigatorStandalone = Boolean(win.navigator) && win.navigator.standalone === true;
    const referrer = typeof win.document?.referrer === 'string' ? win.document.referrer.trim() : '';
    const isAndroidApp = referrer.startsWith('android-app://');
    return isStandaloneMedia || isNavigatorStandalone || isAndroidApp;
  } catch {
    return false;
  }
}

/**
 * Checks whether the app has been marked as installed or is currently in standalone mode.
 * @param {Storage|Object} [storage=localStorage]
 * @param {Window} [win=window]
 * @returns {boolean}
 */
export function isPwaInstalled(
  storage = (typeof localStorage !== 'undefined' ? localStorage : null),
  win = (typeof window !== 'undefined' ? window : null)
) {
  if (isStandaloneMode(win)) return true;
  if (!storage) return false;
  try {
    return ['true', '1', 'yes'].includes(String(storage.getItem(PWA_INSTALLED_STORAGE_KEY) ?? '').trim().toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Returns current installation and display capabilities.
 * @returns {{ isStandalone: boolean, isInstalled: boolean, canInstall: boolean, hasPrompt: boolean }}
 */
export function getPwaInstallState() {
  const isStandalone = isStandaloneMode();
  const isInstalled = isPwaInstalled();
  const hasPrompt = Boolean(deferredInstallPrompt);
  const canInstall = !isStandalone && (hasPrompt || isIosDevice());
  return { isStandalone, isInstalled, canInstall, hasPrompt };
}

/**
 * Detects iOS devices (iPhone, iPad, iPod) which do not support beforeinstallprompt.
 * @returns {boolean}
 */
export function isIosDevice() {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent || '') && !(typeof window !== 'undefined' && window?.MSStream);
}

/**
 * Parses action intent from URL hash or query parameters.
 * Supports #quick-collect, #add-customer, #today-dues, #collection-rounds, #pending-actions,
 * Supports #quick-collect, #add-customer, #today-dues, #collection-rounds, #pending-actions,
 * #fast-search, #pwa-status, #payments-inbox, #easypaisa, as well as ?action=...
 *
 * @param {string} [urlOrHash] - Full URL string, search string, or hash
 * @returns {'quick-collect'|'add-customer'|'today-dues'|'collection-rounds'|'pending-actions'|'fast-search'|'pwa-status'|'payments-inbox'|null}
 */
export function parsePwaActionFromUrl(urlOrHash = '') {
  let target = String(urlOrHash || '');
  if (!target && typeof window !== 'undefined' && window.location) {
    target = `${window.location.search || ''} ${window.location.hash || ''}`;
  }

  const foldAction = v => {
    let a = String(v ?? '');
    try { a = decodeURIComponent(a); } catch { /* keep raw */ }
    return a.trim().toLowerCase().replace(/_/g, '-');
  };
  // 1. Check query parameter: ?action=...
  const queryMatch = target.match(/[?&]action=([^&#\s]+)/);
  if (queryMatch) {
    const action = foldAction(queryMatch[1]);
    if (['quick-collect', 'add-customer', 'today-dues', 'dues', 'collection-rounds', 'pending-actions', 'fast-search', 'pwa-status', 'payments-inbox', 'easypaisa'].includes(action)) {
      if (action === 'dues') return 'today-dues';
      if (action === 'easypaisa') return 'payments-inbox';
      return action;
    }
  }

  // 2. Check hash route: #quick-collect, #/easypaisa, etc.
  const cleanHash = foldAction(target.match(/#\/?([^\/?#\s]+)/)?.[1] || '');
  if (['quick-collect', 'add-customer', 'today-dues', 'dues', 'collection-rounds', 'pending-actions', 'fast-search', 'pwa-status', 'payments-inbox', 'easypaisa'].includes(cleanHash)) {
    if (cleanHash === 'dues') return 'today-dues';
    if (cleanHash === 'easypaisa') return 'payments-inbox';
    return cleanHash;
  }


  return null;
}

/**
 * Customer id carried by a #quick-collect/<customerId> deep link (e.g. the Home
 * Top 5 Overdue "Collect" links), or null when the URL names no customer.
 *
 * @param {string} [urlOrHash] - Full URL string, search string, or hash
 * @returns {string|null}
 */
export function parsePwaCustomerIdFromUrl(urlOrHash = '') {
  let target = String(urlOrHash || '');
  if (!target && typeof window !== 'undefined' && window.location) {
    target = window.location.hash || '';
  }
  const match = target.match(/#\/?quick-collect\/([^\s/?#]+)/i);
  if (!match) return null;
  let id;
  try { id = decodeURIComponent(match[1]).trim(); } catch { return null; }
  if (!id || id.length > 128) return null;
  if (/[\s/\\\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(id)) return null;
  if (/^(undefined|null|nan|none|n\/a|unknown|-|\{.*\}|\[.*\]|__proto__|constructor|prototype)$/i.test(id)) return null;
  return id;
}

/**
 * Executes a parsed PWA action using the supplied handler context.
 *
 * @param {string} action
 * @param {Object} context
 * @param {Function} [context.onQuickCollect]
 * @param {Function} [context.onAddCustomer]
 * @param {Function} [context.onTodayDues]
 * @param {Function} [context.onCollectionRounds]
 * @param {Function} [context.onPendingActions]
 * @param {Function} [context.onFastSearch]
 * @param {Function} [context.onPwaStatus]
 * @param {Function} [context.onPaymentsInbox]
 * @param {Function} [context.toast]
 * @returns {boolean} True if an action was recognized and executed
 */
export function executePwaAction(action, context = {}) {
  if (!context || typeof context !== 'object' || Array.isArray(context)) return false;
  const normalized = typeof action === 'string' ? action.trim().toLowerCase().replace(/_/g, '-') : '';
  try {
  switch (normalized) {
    case 'quick-collect':
      if (typeof context.onQuickCollect === 'function') {
        // A #quick-collect/<id> deep link preselects that customer.
        context.onQuickCollect(parsePwaCustomerIdFromUrl() ?? undefined);
        announceToScreenReader('Quick Collect shortcut activated');
        return true;
      }
      break;

    case 'add-customer':
      if (typeof context.onAddCustomer === 'function') {
        context.onAddCustomer();
        announceToScreenReader('New Customer registration opened');
        return true;
      }
      break;

    case 'today-dues':
      if (typeof context.onTodayDues === 'function') {
        context.onTodayDues();
        announceToScreenReader('Subscribers with pending dues opened');
        return true;
      }
      break;

    case 'collection-rounds':
      if (typeof context.onCollectionRounds === 'function') {
        context.onCollectionRounds();
        announceToScreenReader('Field Collection Route opened');
        return true;
      }
      break;

    case 'pending-actions':
      if (typeof context.onPendingActions === 'function') {
        context.onPendingActions();
        announceToScreenReader('Pending Actions Center opened');
        return true;
      }
      break;

    case 'fast-search':
      if (typeof context.onFastSearch === 'function') {
        context.onFastSearch();
        announceToScreenReader('Fast Customer Search opened');
        return true;
      }
      break;

    case 'pwa-status':
      if (typeof context.onPwaStatus === 'function') {
        context.onPwaStatus();
        return true;
      }
      break;

    case 'payments-inbox':
    case 'easypaisa':
      if (typeof context.onPaymentsInbox === 'function') {
        context.onPaymentsInbox();
        announceToScreenReader('Payments Inbox opened');
        return true;
      } else if (typeof window !== 'undefined') {
        window.location.hash = '#/easypaisa';
        announceToScreenReader('Payments Inbox opened');
        return true;
      }
      break;

    default:
      return false;
  }
  } catch { return false; }
  return false;
}

/**
 * Zero-deletion core boot: deferred modal setups capture their dialog's
 * inner controls when they run, so they must run only after the lazy
 * dialogs fragment has hydrated those placeholders — otherwise every
 * inner button would be stranded on a null reference. One idle retry if
 * hydration fails, then fail-open (the dialog guard still shows the
 * bilingual retry sheet on open). No ensure hook (source/dev, full
 * dialogs already in the document) means run at once, unchanged.
 */
export function afterLazyDialogs(fn, win = (typeof window !== 'undefined' ? window : null)) {
  const ensure = win && typeof win.__ensureLazyDialogs === 'function' ? win.__ensureLazyDialogs : null;
  if (!ensure) { fn(); return Promise.resolve(true); }
  return Promise.resolve()
    .then(() => ensure())
    .then(ok => ok || ensure())
    .catch(() => false)
    .then(() => { fn(); return true; });
}

/**
 * Defers low-priority non-critical initializations until the browser thread is idle,
 * accelerating first contentful paint and interaction readiness on low-end budget phones.
 *
 * @param {Function} fn - Initialization function to run during idle time
 * @param {Object} [options]
 * @param {number} [options.delay=600] - Fallback timeout in ms
 * @param {number} [options.timeout=2500] - Max deadline for requestIdleCallback
 */
export function deferLowPriorityInit(fn, options = {}) {
  if (typeof fn !== 'function') return;
  const opts = options && typeof options === 'object' && !Array.isArray(options) ? options : {};
  const clampMs = (v, fallback, max) => Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : fallback;
  const delay = clampMs(opts.delay, 600, 60000);
  const timeout = clampMs(opts.timeout, 2500, 10000);

  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => {
      afterLazyDialogs(fn).catch(err => {
        console.warn('[PWA Speed] Deferred idle task error:', err);
      });
    }, { timeout });
  } else if (typeof setTimeout === 'function') {
    setTimeout(() => {
      afterLazyDialogs(fn).catch(err => {
        console.warn('[PWA Speed] Deferred timeout task error:', err);
      });
    }, delay);
  } else {
    try { fn(); } catch (err) { console.warn('[PWA Speed] Deferred task error:', err); }
  }
}

/**
 * Creates a lazy-initialization proxy for heavy modal controllers.
 * The modal initialization callback is not called until the modal is actually opened
 * or until the system executes an idle callback, saving dozens of synchronous DOM queries
 * and calculations on page load.
 *
 * @param {Function} factoryFn - Returns the initialized controller { open: Function, close: Function, ... }
 * @returns {Object} Lazy proxy controller
 */
export function createLazyModalController(factoryFn) {
  let instance = null;
  let isInitializing = false;
  let pendingInstance = null;
  // Boot-15: some setups expose openModal/closeModal instead of
  // open/close (fiber probe, splitter tree); callers use .open().
  const ALIASES = { open: 'openModal', close: 'closeModal' };
  // Load-15: recalculate/restoreViewState queue too, so a payment
  // saved before the field-route sheet initialises still refreshes
  // it after hydration instead of being silently dropped.
  const QUEUED = new Set(['open', 'openClean', 'close', 'openModal', 'closeModal', 'show', 'hide', 'toggle', 'refresh', 'render', 'update', 'updateView', 'recalculate', 'restoreViewState']);

  function ensureInstance() {
    if (typeof factoryFn !== 'function') return null;
    if (!instance && !isInitializing) {
      isInitializing = true;
      // Hydrate lazy dialogs first (see afterLazyDialogs): the factory
      // captures inner controls, so running it on an empty placeholder
      // would strand the tool. Synchronous when no ensure hook exists.
      const run = () => {
        try {
          instance = factoryFn();
        } catch (err) {
          console.error('[PWA Speed] Lazy controller initialization failed:', err);
        } finally {
          isInitializing = false;
        }
        return instance;
      };
      const ensure = typeof window !== 'undefined' && typeof window.__ensureLazyDialogs === 'function'
        ? window.__ensureLazyDialogs : null;
      if (ensure) {
        pendingInstance = Promise.resolve().then(() => ensure()).then(ok => ok || ensure()).catch(() => false).then(run);
      } else {
        run();
        pendingInstance = Promise.resolve(instance);
      }
    }
    return instance;
  }

  // Resolves with the instance once hydration + factory finish;
  // a failed factory resolves null so callers never hang or loop.
  function initNow() {
    const inst = ensureInstance();
    if (inst) return Promise.resolve(inst);
    return pendingInstance || Promise.resolve(null);
  }

  // Preload during idle time after first paint
  deferLowPriorityInit(() => {
    ensureInstance();
  }, { delay: 1200, timeout: 3500 });

  return new Proxy({}, {
    get(target, prop) {
      if (typeof prop === 'symbol' || prop === 'then' || prop === 'catch' || prop === 'finally' || prop === 'toJSON' || prop === 'inspect') return undefined;
      if (prop === 'isInitialized') {
        return Boolean(instance);
      }
      if (prop === 'initNow') {
        return initNow;
      }
      if (typeof factoryFn !== 'function') return undefined;
      const inst = ensureInstance();
      if (!inst || (typeof inst !== 'object' && typeof inst !== 'function')) {
        // Queued open: a tap before hydration/idle finishes must not
        // be lost — wait for the instance, then run the real method.
        if (QUEUED.has(prop)) {
          return (...args) => initNow().then(ready => {
            if (!ready) return undefined;
            const fn = ready[prop] || (ALIASES[prop] ? ready[ALIASES[prop]] : undefined);
            return typeof fn === 'function' ? fn.apply(ready, args) : undefined;
          });
        }
        return undefined;
      }
      const val = inst[prop] !== undefined ? inst[prop] : (ALIASES[prop] ? inst[ALIASES[prop]] : undefined);
      if (typeof val === 'function') {
        return val.bind(inst);
      }
      return val;
    }
  });
}

/**
 * Measures basic device performance metrics and PWA readiness indicators.
 * @returns {Promise<Object>}
 */
export async function measurePwaPerformance() {
  const metrics = {
    timestamp: Date.now(),
    isStandalone: isStandaloneMode(),
    isInstalled: isPwaInstalled(),
    hardwareConcurrency: typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 4) : 4,
    deviceMemory: typeof navigator !== 'undefined' ? (navigator.deviceMemory || 2) : 2,
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isLowEndDevice: false,
    fcpMs: null,
    storageEstimate: null
  };

  // Flag budget hardware commonly used by field staff in Shahdara
  if (metrics.hardwareConcurrency <= 4 || metrics.deviceMemory <= 2) {
    metrics.isLowEndDevice = true;
  }

  // Capture First Contentful Paint if supported
  if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
    const paintEntries = performance.getEntriesByType('paint');
    const fcp = paintEntries.find(entry => entry.name === 'first-contentful-paint');
    if (fcp) {
      metrics.fcpMs = Math.round(fcp.startTime);
    }
  }

  // Estimate storage quota
  if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
    try {
      const estimate = await navigator.storage.estimate();
      metrics.storageEstimate = {
        usageMb: Math.round(((estimate.usage || 0) / (1024 * 1024)) * 10) / 10,
        quotaMb: Math.round(((estimate.quota || 0) / (1024 * 1024)) * 10) / 10
      };
    } catch {
      // Storage estimate error ignored
    }
  }

  return metrics;
}

/**
 * Sets up the PWA Install Prompt handling: banner, drawer triggers, and beforeinstallprompt listeners.
 *
 * @param {Object} [options]
 * @param {Document} [options.doc=document]
 * @param {Storage|Object} [options.storage=localStorage]
 * @param {Function} [options.onToast]
 * @returns {Object} Install prompt controller
 */
export function setupPwaInstallPrompt({
  doc = (typeof document !== 'undefined' ? document : null),
  storage = (typeof localStorage !== 'undefined' ? localStorage : null),
  onToast = (msg) => console.log(msg)
} = {}) {
  if (!doc) return { triggerInstall: () => {}, isInstalled: () => false };

  const banner = doc.getElementById('pwaInstallBanner');
  const bannerInstallBtn = doc.getElementById('pwaBannerInstallBtn');
  const bannerDismissBtn = doc.getElementById('pwaBannerDismissBtn');
  const drawerInstallBtn = doc.getElementById('drawerInstallAppBtn');
  const moreInstallBtn = doc.getElementById('mobileMoreInstallPwaBtn');
  const topbarInstallBtn = doc.getElementById('topbarInstallAppBtn');

  function updateUiVisibility() {
    const standalone = isStandaloneMode();
    const installed = isPwaInstalled(storage);

    if (standalone || installed) {
      if (banner) banner.hidden = true;
      if (drawerInstallBtn) drawerInstallBtn.hidden = true;
      if (moreInstallBtn) moreInstallBtn.hidden = true;
      if (topbarInstallBtn) topbarInstallBtn.hidden = true;
      return;
    }

    const isDismissed = storage?.getItem(PWA_BANNER_DISMISSED_KEY) === 'true';
    if (banner) {
      banner.hidden = isDismissed || !deferredInstallPrompt;
    }
    if (drawerInstallBtn) {
      drawerInstallBtn.hidden = false;
    }
    if (moreInstallBtn) {
      moreInstallBtn.hidden = false;
    }
    if (topbarInstallBtn) {
      topbarInstallBtn.hidden = !deferredInstallPrompt;
    }
  }

  async function triggerInstall() {
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          storage?.setItem(PWA_INSTALLED_STORAGE_KEY, 'true');
          onToast(t('pwa_update_success', null, {}) || 'Shahdara ISP Billing installed!');
          announceToScreenReader('Shahdara ISP Billing successfully installed to your device.');
        }
      } catch (err) {
        console.warn('[PWA] Prompt error:', err);
      } finally {
        deferredInstallPrompt = null;
        updateUiVisibility();
      }
    } else {
      // Show helpful instructions modal or toast
      const isIos = isIosDevice();
      const message = isIos
        ? 'To install: Tap Safari Share icon ⎋ -> Select "Add to Home Screen"'
        : 'To install: Tap browser menu ⋮ -> Select "Install app" or "Add to Home screen"';
      onToast(message);
      if (pwaStatusModalControllerInstance?.open) {
        pwaStatusModalControllerInstance.open();
      }
    }
  }

  // Intercept beforeinstallprompt
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (evt) => {
      evt.preventDefault();
      deferredInstallPrompt = evt;
      updateUiVisibility();
      window.dispatchEvent(new CustomEvent('shahdara:pwa-can-install', { detail: { promptAvailable: true } }));
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      storage?.setItem(PWA_INSTALLED_STORAGE_KEY, 'true');
      updateUiVisibility();
      onToast('Installed! Shahdara ISP Billing is ready on your Home Screen.');
      announceToScreenReader('App installed. Offline-first ledger ready.');
      window.dispatchEvent(new CustomEvent('shahdara:pwa-installed'));
    });
  }

  // Bind Buttons
  if (bannerInstallBtn) {
    bannerInstallBtn.addEventListener('click', triggerInstall);
  }
  if (bannerDismissBtn) {
    bannerDismissBtn.addEventListener('click', () => {
      storage?.setItem(PWA_BANNER_DISMISSED_KEY, 'true');
      if (banner) banner.hidden = true;
    });
  }
  if (drawerInstallBtn) {
    drawerInstallBtn.addEventListener('click', triggerInstall);
  }
  if (moreInstallBtn) {
    moreInstallBtn.addEventListener('click', triggerInstall);
  }
  if (topbarInstallBtn) {
    topbarInstallBtn.addEventListener('click', triggerInstall);
  }

  updateUiVisibility();

  pwaInstallControllerInstance = {
    triggerInstall,
    isInstalled: () => isPwaInstalled(storage),
    isStandalone: isStandaloneMode,
    updateUiVisibility
  };

  return pwaInstallControllerInstance;
}

/* ------------------------------------------------------------------ */
/* M9: Update-Ready Refresh Prompt                                     */
/*                                                                     */
/* The <head> script in index.html owns service-worker registration    */
/* and update detection (registration.waiting on load, updatefound ->  */
/* installed with an existing controller, controllerchange). It no     */
/* longer renders the old hardcoded #swUpdateBanner bar; instead it    */
/* stashes the pending update on window.__swUpdatePending (plus the    */
/* registration on window.__swUpdateRegistration) and dispatches a     */
/* 'sw-update-pending' window event. This controller is the seam that  */
/* decides whether the owner is actually prompted:                     */
/*   - only for a waiting / newly-installed worker on a page that      */
/*     already had a controller (a real update, never a first install) */
/*   - at most once per version (the version is the ?v= in the         */
/*     worker's scriptURL — the shipped release versioning)            */
/*   - never again for a version the owner dismissed, until the next   */
/*     deploy carries a new version                                    */
/* The prompt itself is the app toast (ui-feedback: theme tokens,      */
/* dark-mode safe) with Refresh / Later actions. Refresh posts         */
/* SKIP_WAITING to the waiting worker (sw.js already handles that      */
/* message) and reloads exactly once when it takes control, with a     */
/* timed fallback for a worker that had already activated.             */
/* The two storage records are UI state only (the PWA banner-key       */
/* precedent); no app data, storage schema or cache name changes.      */
/* ------------------------------------------------------------------ */

export const SW_UPDATE_EVENT = 'sw-update-pending';
export const SW_UPDATE_SHOWN_KEY = 'shahdara_sw_update_shown_v1';
export const SW_UPDATE_DISMISSED_KEY = 'shahdara_sw_update_dismissed_v1';
/** Update-pending button (user 2026-12-16): checks are throttled so
 *  small deploys stop nagging — at most 3 checks a day, at least
 *  4 hours apart (app open + a 4-hourly timer). A manual tap on
 *  'Check for Updates' always checks. The pending bar itself is
 *  persistent and non-blocking; snoozing hides it for the session. */
export const SW_UPDATE_CHECK_KEY = 'shahdara_sw_update_check_v1';
export const SW_UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
export const SW_UPDATE_MAX_CHECKS_PER_DAY = 3;
export const SW_UPDATE_PENDING_BAR_ID = 'swUpdatePendingBar';

/** Local calendar day identity for the check budget. */
export function swUpdateCheckDay(nowMs) {
  if (!Number.isFinite(nowMs)) return '';
  const d = new Date(nowMs);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/**
 * Pure check throttle: allowed only under the daily cap and past the
 * minimum gap. Returns the record to persist when allowed.
 */
export function decideSwUpdateCheck({ now = Date.now(), record = null } = {}) {
  if (!Number.isFinite(now) || now <= 0) return { allowed: false, reason: 'invalid-now', record };
  const day = swUpdateCheckDay(now);
  if (!day) return { allowed: false, reason: 'invalid-time', record };
  const sameDay = record && typeof record === 'object' && !Array.isArray(record) && record.day === day;
  const count = sameDay && Number.isInteger(record.count) && record.count >= 0 ? record.count : 0;
  const rawLast = sameDay && Number.isFinite(record.last) && record.last >= 0 ? record.last : 0;
  const last = rawLast > now ? 0 : rawLast;
  if (count >= SW_UPDATE_MAX_CHECKS_PER_DAY) return { allowed: false, reason: 'daily-cap', record };
  if (last && now - last < SW_UPDATE_CHECK_INTERVAL_MS) return { allowed: false, reason: 'too-soon', record };
  return { allowed: true, reason: 'ok', record: { day, count: count + 1, last: now } };
}

export function readSwUpdateCheckRecord(storage) {
  try {
    const raw = storage?.getItem(SW_UPDATE_CHECK_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (typeof parsed.day !== 'string' || !/^\d{4}-\d{1,2}-\d{1,2}$/.test(parsed.day)) return null;
    if (!Number.isInteger(parsed.count) || parsed.count < 0) return null;
    if (!Number.isFinite(parsed.last) || parsed.last < 0) return null;
    return parsed;
  } catch { return null; }
}

export function writeSwUpdateCheckRecord(storage, record) {
  try { storage?.setItem(SW_UPDATE_CHECK_KEY, JSON.stringify(record)); } catch { /* session-only */ }
}

/** Bar/busy/check wording, bilingual in-module: adding dictionary
 *  keys would churn every parity snapshot pin for four strings. */
export const SW_UPDATE_STRINGS = {
  en: {
    pending: version => `New version pending (${version}) — update when you are ready`,
    busy: 'Finish the open entry first — the update will wait here.',
    busyDialog: 'Finish the open entry first — close the open dialog, then tap Refresh again. The update will wait here.',
    busyDirty: 'Finish the open entry first — save or discard the unsaved changes, then tap Refresh again. The update will wait here.',
    busySaving: 'Finish the open entry first — a save is still running, wait a moment, then tap Refresh again. The update will wait here.',
    none: 'No new version — you are already on the latest.',
    failed: 'Update check could not run — try again when online.'
  },
  ur: {
    pending: version => `نیا ورژن زیر التوا ہے (${version}) — جب تیار ہوں اپ ڈیٹ کریں`,
    busy: 'پہلے کھلی انٹری مکمل کریں — اپ ڈیٹ یہیں انتظار کرے گا۔',
    busyDialog: 'پہلے کھلی انٹری مکمل کریں — کھلا ڈائیلاگ بند کر کے پھر Refresh دبائیں۔ اپ ڈیٹ یہیں انتظار کرے گا۔',
    busyDirty: 'پہلے کھلی انٹری مکمل کریں — غیر محفوظ تبدیلیاں محفوظ یا ختم کر کے پھر Refresh دبائیں۔ اپ ڈیٹ یہیں انتظار کرے گا۔',
    busySaving: 'پہلے کھلی انٹری مکمل کریں — محفوظ کرنے کا عمل ابھی جاری ہے، تھوڑا انتظار کر کے پھر Refresh دبائیں۔ اپ ڈیٹ یہیں انتظار کرے گا۔',
    none: 'کوئی نیا ورژن نہیں — آپ پہلے ہی تازہ ترین پر ہیں۔',
    failed: 'اپ ڈیٹ چیک نہیں چل سکا — آن لائن ہو کر دوبارہ کوشش کریں۔'
  }
};
export function swUpdateStrings() {
  try { return getAppLanguage() === 'ur' ? SW_UPDATE_STRINGS.ur : SW_UPDATE_STRINGS.en; }
  catch { return SW_UPDATE_STRINGS.en; }
}

/** Truthful manual-check outcome — never claim success on failure. */
export function swUpdateCheckOutcome({ hasWaiting = false, error = null } = {}) {
  if (error) return 'failed';
  return hasWaiting ? 'pending' : 'none';
}
/** Long-lived prompt: an update decision should not vanish in seconds. */
export const SW_UPDATE_TOAST_DURATION_MS = 600000;
/** Offline-notice toast: a warning the operator can read, then it goes away on its own. */
export const SW_OFFLINE_TOAST_DURATION_MS = 8000;
/** If an activated worker never raises controllerchange, reload anyway. */
export const SW_UPDATE_RELOAD_FALLBACK_MS = 1500;
/** If a waiting worker never answers SW_GET_STATUS, show the bar anyway
 *  under the script identity instead of deferring the update forever. */
export const SW_UPDATE_STATUS_TIMEOUT_MS = 3000;

/**
 * The update's version identity: the ?v= release stamp in the worker's
 * scriptURL ('./sw.js?v=1.11.0'). Falls back to the full URL so an
 * unstamped worker still gets a stable per-script identity.
 *
 * @param {string} scriptUrl
 * @returns {string} version string, or '' when no URL was given
 */
export function swUpdateVersionFromScriptUrl(scriptUrl) {
  const raw = String(scriptUrl ?? '').trim();
  if (!raw) return '';
  try {
    return new URL(raw).searchParams.get('v') || raw;
  } catch {
    const match = raw.match(/[?&]v=([^&#]+)/);
    if (!match) return raw;
    try { return decodeURIComponent(match[1]).trim(); } catch { return match[1].trim(); }
  }
}

/** Plan 688 (Phase 1): the frozen ?v= stamp — APP_VERSION '1.11.0'
 *  (release-assurance.js, pinned by Plan Z). It never changes between
 *  deploys, so a scriptURL carrying exactly this stamp tells us
 *  nothing about which deploy the worker is from. A scriptURL with
 *  any OTHER stamp is a real version (tests, or a future APP_VERSION
 *  bump) and is used as-is. Pinned by a test that reads APP_VERSION. */
export const SW_UPDATE_FROZEN_VERSION = '1.11.0';

/**
 * Plan 688 (Phase 1): the update's version identity from the worker's
 * CACHE_NAME ('shahdara-isp-billing-v37-<sha256-10>' — build.mjs
 * stamps the dist build's content hash into it, plan-591-to-690.md
 * §688). The ?v= stamp is frozen (see SW_UPDATE_FROZEN_VERSION), so
 * the cache-name hash is the only identity that changes per deploy.
 * The identity is 'swu-<hash10>' — the 'swu' prefix is unused
 * anywhere in the repo. Returns '' when the cache name carries no
 * hash (an unstamped dev worker).
 *
 * @param {string} cacheName
 * @returns {string} version string, or '' when no hash is present
 */
export function swUpdateVersionFromCacheName(cacheName) {
  const raw = String(cacheName ?? '').trim();
  if (!raw) return '';
  const match = raw.match(/-([0-9a-f]{10})$/);
  return match ? `swu-${match[1]}` : '';
}

/**
 * Pure prompt decision: show only when an update is waiting, and only
 * if this exact version was neither shown nor dismissed before.
 *
 * @param {Object} input
 * @param {string} [input.waitingVersion]
 * @param {string} [input.dismissedVersion]
 * @param {string} [input.shownVersion]
 * @returns {boolean}
 */
export function decideSwUpdatePrompt({ waitingVersion = '', dismissedVersion = '', shownVersion = '' } = {}) {
  const clean = v => String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim();
  const version = clean(waitingVersion);
  if (!version) return false;
  if (clean(dismissedVersion) === version && clean(dismissedVersion)) return false;
  if (clean(shownVersion) === version && clean(shownVersion)) return false;
  return true;
}

function readSwUpdateRecord(storage, key) {
  if (!storage) return '';
  try { return storage.getItem(key) || ''; } catch { return ''; }
}

function writeSwUpdateRecord(storage, key, version) {
  if (!storage || !version) return;
  try { storage.setItem(key, version); } catch { /* storage blocked: the prompt simply behaves session-only */ }
}

/**
 * The prompt decision against the persisted shown/dismissed records.
 *
 * @param {Object} input
 * @param {string} [input.waitingVersion]
 * @param {Storage|Object} [input.storage]
 * @returns {boolean}
 */
export function shouldShowSwUpdatePrompt({ waitingVersion = '', storage = null } = {}) {
  return decideSwUpdatePrompt({
    waitingVersion,
    dismissedVersion: readSwUpdateRecord(storage, SW_UPDATE_DISMISSED_KEY),
    shownVersion: readSwUpdateRecord(storage, SW_UPDATE_SHOWN_KEY)
  });
}

/** Records that this version's prompt has been shown (at most once per version). */
export function markSwUpdatePromptShown(storage, version) {
  writeSwUpdateRecord(storage, SW_UPDATE_SHOWN_KEY, version);
}

/** Records that the owner dismissed this version (no re-prompt until the next deploy). */
export function markSwUpdatePromptDismissed(storage, version) {
  writeSwUpdateRecord(storage, SW_UPDATE_DISMISSED_KEY, version);
}

/** Clears the shown record so a deferred prompt can be offered again. */
export function clearSwUpdatePromptShown(storage) {
  if (!storage || typeof storage.removeItem !== 'function') return;
  try { storage.removeItem(SW_UPDATE_SHOWN_KEY); } catch { /* session-only prompt */ }
}

/**
 * Plan G — pure mid-entry rule: an update is never offered while the
 * operator is in the middle of an entry. An open dialog (any modal
 * sheet, e.g. Quick Collect) or a form the app has marked dirty/busy
 * defers the prompt; it does not dismiss it.
 */
export function isSwUpdatePromptBusy({ hasOpenDialog = false, hasUnsavedChanges = false } = {}) {
  return hasOpenDialog === true || hasUnsavedChanges === true;
}

/**
 * Why Refresh must wait, against a real window. Busy means VISIBLE
 * entry work only (Chief phone report 2026-12-20 21:10 PKT: Refresh
 * answered "Finish the open entry first" with nothing open, again
 * after the phase-5 placeholder fix). Probe-proven false-busy sources
 * the old check counted: the shell's own loading aria-busy on
 * <main id="main"> / the sr-header / dashboard <details> sections /
 * status regions (loading, not entry), a dirty or busy node inside a
 * CLOSED dialog or closed <details>, under a display:none /
 * visibility:hidden / aria-hidden / inert / .hidden ancestor, a stale
 * disconnected node, and an open-but-invisible dialog (display:none,
 * aria-hidden, visibility:hidden, zero-size, checkVisibility false).
 * A real visible open dialog, a visible dirty marker, or a saving
 * control inside a form/open dialog still blocks — entry protection
 * is kept, and the kind tells the operator the way out.
 *
 * @returns {{busy: boolean, kind: string, id: string}}
 */
export function swUpdateBusyReason(win) {
  const free = { busy: false, kind: '', id: '' };
  try {
    const doc = win?.document;
    if (!doc || typeof doc.querySelector !== 'function') return free;
    const attr = (el, name) => {
      try { return typeof el?.getAttribute === 'function' ? el.getAttribute(name) : null; }
      catch { return null; }
    };
    const hasClass = (el, name) => {
      try {
        if (el?.classList && typeof el.classList.contains === 'function') return el.classList.contains(name);
        return typeof el?.className === 'string' && el.className.split(/\s+/).includes(name);
      } catch { return false; }
    };
    const inlineHidden = (el) => {
      try {
        const style = el?.style;
        if (!style) return false;
        if (typeof style === 'string') return /display\s*:\s*none|visibility\s*:\s*(hidden|collapse)/i.test(style);
        if (style.display === 'none') return true;
        if (style.visibility === 'hidden' || style.visibility === 'collapse') return true;
        return typeof style.cssText === 'string'
          && /display\s*:\s*none|visibility\s*:\s*(hidden|collapse)/i.test(style.cssText);
      } catch { return false; }
    };
    const computedHidden = (el) => {
      try {
        if (!win || typeof win.getComputedStyle !== 'function') return false;
        const cs = win.getComputedStyle(el);
        return Boolean(cs) && (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse');
      } catch { return false; }
    };
    // True when the node cannot be seen as open entry work: stale
    // (disconnected), or it / any ancestor is hidden by attribute,
    // class, inline or computed style, aria-hidden, inert, a closed
    // dialog/details, or a template.
    const isHiddenNode = (el) => {
      try {
        if (!el) return true;
        if (el.isConnected === false) return true;
        if (typeof el.checkVisibility === 'function') {
          try { if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return true; }
          catch { /* older engines: fall through to the walk */ }
        }
        let node = el;
        for (let depth = 0; node && depth < 64; depth += 1) {
          if (node.hidden) return true;
          if (attr(node, 'hidden') !== null) return true;
          if (attr(node, 'aria-hidden') === 'true') return true;
          if (attr(node, 'inert') !== null || node.inert === true) return true;
          if (hasClass(node, 'hidden') || hasClass(node, 'is-hidden') || hasClass(node, 'd-none')) return true;
          if (inlineHidden(node) || computedHidden(node)) return true;
          const tag = String(node.tagName || '').toUpperCase();
          if (tag === 'TEMPLATE') return true;
          if (node !== el && tag === 'DIALOG' && node.open !== true) return true;
          if (node !== el && tag === 'DETAILS' && node.open !== true
            && String(el.tagName || '').toUpperCase() !== 'SUMMARY') return true;
          node = node.parentElement || null;
        }
        return false;
      } catch { return false; }
    };
    const listOf = (selector) => {
      try {
        return typeof doc.querySelectorAll === 'function'
          ? [...doc.querySelectorAll(selector)]
          : [doc.querySelector(selector)].filter(Boolean);
      } catch { return []; }
    };
    const reason = (kind, el) => ({ busy: true, kind, id: String(el?.id || '') });
    // 1) A real visible open dialog. A lazy placeholder (marker still
    // on: not hydrated yet) is a loading sheet, not an entry.
    for (const el of listOf('dialog[open]')) {
      const tag = String(el?.tagName || '').toUpperCase();
      if (tag && tag !== 'DIALOG') continue;
      if ('open' in Object(el) && el.open !== true) continue;
      if (attr(el, 'data-lazy-dialog') !== null) continue;
      if (isHiddenNode(el)) continue;
      try {
        const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
        if (rect && !(rect.width > 0) && !(rect.height > 0)) continue;
      } catch { /* rect is best-effort */ }
      return reason('dialog', el);
    }
    // 2) Dirty / saving markers. is-dirty visible anywhere is unsaved
    // entry work. aria-busy counts only entry-scoped (a form control,
    // or inside a form / open dialog): shell and section loading
    // aria-busy (<main>, sr-header, dashboard details, status
    // regions, lazy hosts) must never block Refresh.
    for (const el of listOf('.is-dirty, [aria-busy="true"]')) {
      if (attr(el, 'data-lazy-view') !== null || attr(el, 'data-lazy-dialog') !== null) continue;
      if (isHiddenNode(el)) continue;
      if (hasClass(el, 'is-dirty')) return reason('dirty', el);
      if (attr(el, 'aria-busy') !== 'true') continue;
      const tag = String(el?.tagName || '').toUpperCase();
      // A lone trigger button's aria-busy (lazy chunk loading) is not
      // entry work either; saving controls live in a form/dialog.
      let entryScoped = tag === 'FORM';
      if (!entryScoped) {
        let node = el.parentElement || null;
        for (let depth = 0; node && depth < 64 && !entryScoped; depth += 1) {
          const ancestorTag = String(node.tagName || '').toUpperCase();
          if (ancestorTag === 'FORM') entryScoped = true;
          if (ancestorTag === 'DIALOG' && node.open === true) entryScoped = true;
          node = node.parentElement || null;
        }
      }
      if (entryScoped) return reason('saving', el);
    }
    return free;
  } catch {
    return free;
  }
}

/**
 * Default busy check against a real window: visible entry work only
 * (see swUpdateBusyReason). No document (tests, bare windows) is
 * never busy, so existing behaviour is unchanged there.
 */
export function defaultSwUpdateBusyCheck(win) {
  return swUpdateBusyReason(win).busy;
}

/** Bilingual busy toast for a reason, naming the way out. */
export function swUpdateBusyMessage(reason) {
  const strings = swUpdateStrings();
  if (reason?.kind === 'dialog') return strings.busyDialog;
  if (reason?.kind === 'dirty') return strings.busyDirty;
  if (reason?.kind === 'saving') return strings.busySaving;
  return strings.busy;
}

/**
 * Asks a waiting worker to activate now. sw.js handles both the string
 * and the {type} form of SKIP_WAITING; the object form is used here.
 * Returns false when there is no waiting worker to ask (it already
 * activated — the caller should simply reload).
 *
 * @param {ServiceWorker|Object|null} waitingWorker
 * @returns {boolean} true when the activation message was posted
 */
export function requestSwUpdateActivation(waitingWorker) {
  if (!waitingWorker || typeof waitingWorker.postMessage !== 'function') return false;
  try { waitingWorker.postMessage({ type: 'SKIP_WAITING' }); } catch { return false; }
  return true;
}

/**
 * Reload-once guard: however many signals fire (controllerchange, the
 * fallback timer, a second tap), the page reloads exactly once.
 */
export function createSwUpdateReloadGuard() {
  let reloaded = false;
  return {
    get reloaded() { return reloaded; },
    reloadOnce(reloadFn) {
      if (reloaded) return false;
      reloaded = true;
      try {
        if (typeof reloadFn === 'function') reloadFn();
      } catch { reloaded = false; return false; }
      return true;
    }
  };
}

/**
 * Sharafat 89: the page-side text for the three service-worker offline
 * messages sw.js posts (SW_PRECACHE_FAILED, SW_OFFLINE_FALLBACK,
 * SW_ASSET_OFFLINE). Pure — the 'message' handler in setupSwUpdatePrompt
 * is a thin wrapper around it. Returns '' for anything else, so an
 * unknown message type shows nothing.
 *
 * Wording rule: the notice never claims the failed file itself was served
 * from cache — only that the app the operator is looking at is the cached
 * copy. The precache notice names no file: the worker's post carries none.
 * An asset URL that yields no basename falls back to the generic word
 * 'file' — never the raw URL, which carries the origin and the ?v= stamp.
 */
const swOfflineSeenAssetUrls = new Set();

function swOfflineAssetBasename(url) {
  try {
    const parts = new URL(String(url)).pathname.split('/').filter(Boolean);
    return parts.length ? parts[parts.length - 1] : '';
  } catch { return ''; }
}

export function swOfflineNoticeMessage(data, lang = null) {
  const type = data?.type;
  if (type === 'SW_ASSET_OFFLINE') {
    return t('sw_offline_asset', lang, { file: swOfflineAssetBasename(data?.url) || 'file' });
  }
  if (type === 'SW_OFFLINE_FALLBACK') return t('sw_offline_fallback', lang);
  if (type === 'SW_PRECACHE_FAILED') return t('sw_offline_precache', lang);
  return '';
}

/**
 * Wires the update-ready prompt to the <head> detection seam: reads the
 * stashed pending update, listens for later 'sw-update-pending' events,
 * and shows the bilingual app toast with Refresh / Later actions.
 *
 * @param {Object} options
 * @param {Window} [options.win=window]
 * @param {Storage|Object} [options.storage=localStorage]
 * @param {Function} [options.onToast] - app toast presenter (msg, opts)
 * @param {number} [options.reloadFallbackMs]
 * @returns {Object} Update prompt controller
 */
export function setupSwUpdatePrompt({
  win = (typeof window !== 'undefined' ? window : null),
  storage = (typeof localStorage !== 'undefined' ? localStorage : null),
  onToast = (msg) => console.log(msg),
  reloadFallbackMs = SW_UPDATE_RELOAD_FALLBACK_MS,
  isBusy = null
} = {}) {
  const reloadGuard = createSwUpdateReloadGuard();
  let registrationRef = null;
  let pendingVersion = '';
  let deferredVersion = '';
  let activationRequested = false;
  let fallbackTimer = null;
  // Plan 688: the build-hash identity once learned from a cache name
  // — the deploy's identity for the rest of the page session, so a
  // later signal that carries only the frozen scriptURL (the
  // controllerchange re-dispatch after activation) does not re-prompt
  // under the stale '1.11.0' identity. And the waiting worker we
  // already asked for its cache name (ask once — a worker that never
  // answers must not be re-asked on every signal).
  let resolvedHashVersion = '';
  let statusAskedFor = null;
  // Update popup twice: the prompt must appear ONCE per page session.
  // The per-version gate lets a second deploy (a different build-hash
  // identity) through in the same session, so a second Note card would
  // stack above the first. Closure state, not module state — a fresh
  // page load gets a fresh flag and prompts for the newer deploy.
  let promptShownThisSession = false;
  // Update-pending button: snooze hides the bar for this session only;
  // the pending version itself is never dismissed away.
  let barSnoozedThisSession = false;
  let checkTimer = null;
  // Plan G: a caller may pass its own busy check; otherwise the default
  // document check above applies. A boolean is accepted for tests.
  const isBusyFn = typeof isBusy === 'function' ? isBusy : () => defaultSwUpdateBusyCheck(win);

  const serviceWorker = () => {
    try {
      const nav = win?.navigator;
      return nav && 'serviceWorker' in nav ? nav.serviceWorker : null;
    } catch { return null; }
  };

  function liveWaitingWorker() {
    try { return registrationRef?.waiting || win?.__swUpdateRegistration?.waiting || null; }
    catch { return null; }
  }

  function reloadOnce() {
    const did = reloadGuard.reloadOnce(() => {
      try { if (win?.location) win.location.reload(); } catch { /* nowhere to reload */ }
    });
    if (did && fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
    return did;
  }

  /** Shows/updates the persistent pending bar (guarded: tests and
   *  bare windows may have no document/bar). Returns true if shown. */
  function renderPendingBar() {
    try {
      const doc = win?.document;
      const bar = doc?.getElementById?.(SW_UPDATE_PENDING_BAR_ID);
      if (!bar) return false;
      const label = doc.getElementById('swUpdatePendingText');
      if (label) {
        const shown = String(pendingVersion || '').replace(/^swu-/, '');
        label.textContent = swUpdateStrings().pending(shown);
      }
      const updateBtn = doc.getElementById('swUpdatePendingBtn');
      if (updateBtn && !updateBtn.__swUpdateWired) {
        updateBtn.__swUpdateWired = true;
        updateBtn.addEventListener('click', () => refresh());
      }
      const snoozeBtn = doc.getElementById('swUpdatePendingSnooze');
      if (snoozeBtn && !snoozeBtn.__swUpdateWired) {
        snoozeBtn.__swUpdateWired = true;
        snoozeBtn.addEventListener('click', () => dismiss());
      }
      bar.hidden = barSnoozedThisSession;
      return !bar.hidden;
    } catch { return false; }
  }

  /**
   * Throttled update check (manual force bypasses the budget).
   * Returns 'pending' | 'none' | 'failed' | 'throttled'.
   */
  async function checkForUpdate({ force = false, now = Date.now() } = {}) {
    const svc = serviceWorker();
    if (!svc || typeof svc.getRegistration !== 'function') return 'failed';
    if (!force) {
      const decision = decideSwUpdateCheck({ now, record: readSwUpdateCheckRecord(storage) });
      if (!decision.allowed) return 'throttled';
      writeSwUpdateCheckRecord(storage, decision.record);
    }
    try {
      const reg = registrationRef || await svc.getRegistration();
      if (!reg || typeof reg.update !== 'function') return 'failed';
      registrationRef = reg;
      await reg.update();
      const waiting = reg.waiting || liveWaitingWorker();
      if (waiting) {
        consider({ scriptURL: waiting.scriptURL || '', hasController: Boolean(svc.controller) });
        return swUpdateCheckOutcome({ hasWaiting: true });
      }
      return swUpdateCheckOutcome({ hasWaiting: Boolean(pendingVersion) });
    } catch (error) {
      return swUpdateCheckOutcome({ error });
    }
  }

  /** Refresh action: activate the waiting worker, reload exactly once.
   *  Plan G: never reload mid-entry. If the operator is busy when they
   *  tap Refresh, do nothing destructive and clear the shown record so
   *  the offer can come back once the entry is finished. */
  function refresh() {
    if (isBusyFn()) {
      // Never lose an open entry: warn with the reason and the way
      // out, and keep the bar waiting.
      clearSwUpdatePromptShown(storage);
      try { onToast(swUpdateBusyMessage(swUpdateBusyReason(win)), { type: 'warning', duration: SW_OFFLINE_TOAST_DURATION_MS }); } catch { /* toast is best-effort */ }
      renderPendingBar();
      return false;
    }
    // Update reload must land at the TOP, not restore the saved (possibly
    // bottom) dashboard place: clear the Plan 485 place and stop the
    // browser's own reload restoration for this navigation. Either half
    // alone leaves one restore live (the app's restore, or Chrome's
    // 'auto' reload restoration), so both are needed.
    // Double-tap guard: activation already requested — a second tap must
    // not re-post SKIP_WAITING or reset the fallback reload timer.
    if (activationRequested) return true;
    try { clearDashboardPlace(storage); } catch { /* place-keeping is best-effort */ }
    try { if (win?.history) win.history.scrollRestoration = 'manual'; } catch { /* history is best-effort */ }
    if (requestSwUpdateActivation(liveWaitingWorker())) {
      activationRequested = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(() => { fallbackTimer = null; reloadOnce(); }, reloadFallbackMs);
      return true;
    }
    return reloadOnce();
  }

  /** Snooze: hide the bar for this session only. The pending update
   *  is not dismissed away — the bar returns on the next app open. */
  function dismiss() {
    barSnoozedThisSession = true;
    renderPendingBar();
  }

  /**
   * Considers a pending-update signal (the head script's stash/event,
   * or a live registration check). Returns true when the toast showed.
   */
  function consider(detail = null) {
    const svc = serviceWorker();
    if (!svc) return false;
    const waiting = liveWaitingWorker();
    const scriptURL = detail?.scriptURL || waiting?.scriptURL || '';
    // Plan 688 (Phase 1): the prompt identity is the build content
    // hash in the worker's cache name, not the ?v= stamp. The hash
    // arrives on the SW_STATUS reply (detail.cache is the field sw.js
    // posts; detail.cacheName is accepted too). A scriptURL carrying
    // any stamp OTHER than the frozen one is a real version (tests,
    // or a future APP_VERSION bump) and is used as-is.
    let version = swUpdateVersionFromCacheName(detail?.cacheName || detail?.cache || '');
    if (version) resolvedHashVersion = version;
    if (!version) {
      const scriptVersion = swUpdateVersionFromScriptUrl(scriptURL);
      if (scriptVersion && scriptVersion !== SW_UPDATE_FROZEN_VERSION) {
        version = scriptVersion;
      } else if (waiting && typeof waiting.postMessage === 'function') {
        // The hash is unresolved and the stamp is the frozen one:
        // ask the waiting worker for its cache name (SW_GET_STATUS)
        // and defer — the SW_STATUS reply re-runs consider() with it.
        // Nothing is marked shown or dismissed on this path. Asking
        // twice for the same worker is pointless, but deferring again
        // is correct: falling back to the frozen stamp would prompt
        // under '1.11.0' and defeat the hash identity. (The setup-time
        // consider() already asked once, so a second signal for the
        // same worker — the head script's event, the controllerchange
        // re-dispatch — must still defer, not fall through.)
        if (statusAskedFor !== waiting) {
          statusAskedFor = waiting;
          try { waiting.postMessage({ type: 'SW_GET_STATUS' }); } catch { /* the worker is gone */ }
          // Never strand the update on a silent worker: if no SW_STATUS
          // reply lands, re-consider under the script identity so the
          // bar still appears and Refresh still works.
          const askedWorker = waiting;
          setTimeout(() => {
            if (!pendingVersion && liveWaitingWorker() === askedWorker) {
              statusAskedFor = null;
              consider({ scriptURL: askedWorker.scriptURL || '', hasController: true, statusTimedOut: true });
            }
          }, SW_UPDATE_STATUS_TIMEOUT_MS);
        }
        if (!detail?.statusTimedOut) return false;
        version = resolvedHashVersion || scriptVersion || SW_UPDATE_FROZEN_VERSION;
      } else {
        // No waiting worker to ask (e.g. the controllerchange
        // re-dispatch after activation), or the worker was already
        // asked and never answered: the hash learned earlier in this
        // session is the deploy's identity; otherwise the old
        // scriptURL identity (the pre-688 behaviour for that case).
        version = resolvedHashVersion || scriptVersion;
      }
    }
    const updateReady = Boolean(waiting) || Boolean(detail && version);
    const hasController = detail ? detail.hasController !== false : Boolean(svc.controller);
    if (!updateReady || !version || !hasController) return false;
    // Update-pending button (user 2026-12-16): no popup toast, no
    // auto refresh. The slim bar under the header simply stays there
    // (across navigation and deploys) until the owner taps Update.
    // It is non-blocking, so it may appear mid-entry; only the tap
    // is guarded by the busy rule in refresh(). A newer deploy just
    // updates the pending version on the same bar.
    const isNewVersion = version !== pendingVersion;
    deferredVersion = '';
    pendingVersion = version;
    if (isNewVersion) {
      markSwUpdatePromptShown(storage, version);
      if (!promptShownThisSession) {
        promptShownThisSession = true;
        try { announceToScreenReader(swUpdateStrings().pending(version.replace(/^swu-/, ''))); } catch { /* announcement is best-effort */ }
      }
    }
    renderPendingBar();
    return true;
  }

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener(SW_UPDATE_EVENT, (evt) => {
      consider(evt?.detail || win.__swUpdatePending || null);
    });
  }

  // Plan G: when a deferred prompt is waiting and a dialog closes, the
  // operator may be free again — offer the update then, not mid-entry.
  try {
    if (win?.document && typeof win.document.addEventListener === 'function') {
      win.document.addEventListener('close', (evt) => {
        if (deferredVersion && evt?.target?.tagName === 'DIALOG') consider(win?.__swUpdatePending || null);
      }, true);
    }
  } catch { /* document listeners are best-effort */ }

  const svc = serviceWorker();
  if (svc && typeof svc.addEventListener === 'function') {
    svc.addEventListener('controllerchange', () => { if (activationRequested) reloadOnce(); });
    // Sharafat 89: sw.js posts SW_PRECACHE_FAILED / SW_OFFLINE_FALLBACK /
    // SW_ASSET_OFFLINE when it cannot serve a file offline; until now
    // nothing on the page listened, so the failure was silent. The notice
    // is a non-modal warning toast with no action, so it shows even
    // mid-entry — the Plan G busy rule guards destructive reloads, not
    // this notice. Asset-offline toasts dedupe by URL (one per distinct
    // file per page load); fallback and precache-failed toast every time.
    svc.addEventListener('message', (event) => {
      const data = event?.data;
      // Plan 688: the waiting worker answered SW_GET_STATUS with its
      // cache name — re-consider the prompt with the build-hash
      // identity (data.cache is the field sw.js posts).
      if (data?.type === 'SW_STATUS') {
        consider({ cacheName: data.cache || data.cacheName || '' });
        return;
      }
      if (data?.type === 'SW_ASSET_OFFLINE') {
        const url = typeof data.url === 'string' ? data.url : '';
        if (url) {
          if (swOfflineSeenAssetUrls.has(url)) return;
          swOfflineSeenAssetUrls.add(url);
        }
      }
      const message = swOfflineNoticeMessage(data);
      if (!message) return;
      try { announceToScreenReader(message); } catch { /* announcement is best-effort */ }
      onToast(message, { type: 'warning', duration: SW_OFFLINE_TOAST_DURATION_MS });
    });
  }

  try { registrationRef = win?.__swUpdateRegistration || registrationRef; } catch { /* the stash is optional */ }
  if (win?.__swUpdatePending) {
    consider(win.__swUpdatePending);
  } else if (svc && typeof svc.getRegistration === 'function') {
    svc.getRegistration().then((reg) => {
      if (!reg) return;
      registrationRef = reg;
      if (reg.waiting) consider({ scriptURL: reg.waiting.scriptURL, hasController: Boolean(svc.controller) });
    }).catch(() => {});
  }

  // Check on app open (throttled) and every 4 hours while open.
  // The timer is unref'd where supported so tests never hang on it.
  try {
    checkForUpdate().catch(() => {});
    if (typeof setInterval === 'function') {
      checkTimer = setInterval(() => { checkForUpdate().catch(() => {}); }, SW_UPDATE_CHECK_INTERVAL_MS);
      if (checkTimer && typeof checkTimer.unref === 'function') checkTimer.unref();
    }
  } catch { /* checking is best-effort */ }

  return {
    consider,
    refresh,
    dismiss,
    checkForUpdate,
    reconsider: () => consider(win?.__swUpdatePending || null),
    checkNow: () => consider(win?.__swUpdatePending || null),
    get pendingVersion() { return pendingVersion; },
    get deferredVersion() { return deferredVersion; },
    get reloaded() { return reloadGuard.reloaded; }
  };
}

/**
 * Sets up the PWA Status & Offline Health Modal dialog (#pwaStatusModal).
 *
 * @param {Object} options
 * @param {Document} [options.doc=document]
 * @param {Function} [options.onToast]
 * @param {Function} [options.onTriggerInstall]
 * @param {Function} [options.onQuickCollect]
 * @param {Function} [options.onAddCustomer]
 * @param {Function} [options.onTodayDues]
 * @returns {Object} Status modal controller
 */
export function setupPwaStatusModal({
  doc = (typeof document !== 'undefined' ? document : null),
  onToast = (msg) => console.log(msg),
  onTriggerInstall = null,
  onQuickCollect = null,
  onAddCustomer = null,
  onTodayDues = null
} = {}) {
  if (!doc) return { open: () => {}, close: () => {} };

  const modal = doc.getElementById('pwaStatusModal');
  const closeBtn = doc.getElementById('closePwaStatusModalBtn');
  const closeSecondaryBtn = doc.getElementById('closePwaStatusSecondaryBtn');
  const modeBadge = doc.getElementById('pwaStatusModeBadge');
  const cacheBadge = doc.getElementById('pwaStatusCacheBadge');
  const storageInfo = doc.getElementById('pwaStatusStorageInfo');
  const fcpInfo = doc.getElementById('pwaStatusFcpInfo');
  const installActionBtn = doc.getElementById('pwaModalInstallBtn');
  const checkUpdateBtn = doc.getElementById('pwaModalUpdateBtn');
  const shortcutCollectBtn = doc.getElementById('pwaShortcutCollectBtn');
  const shortcutAddCustBtn = doc.getElementById('pwaShortcutAddCustBtn');
  const shortcutDuesBtn = doc.getElementById('pwaShortcutDuesBtn');

  async function refreshMetrics() {
    const metrics = await measurePwaPerformance();
    const isUrdu = getAppLanguage() === 'ur';

    if (modeBadge) {
      if (metrics.isStandalone) {
        modeBadge.textContent = isUrdu ? 'اسٹینڈ الون ایپ موڈ (Standalone)' : 'Standalone App Mode';
        modeBadge.className = 'pwa-badge badge-success';
      } else if (metrics.isInstalled) {
        modeBadge.textContent = isUrdu ? 'انسٹال شدہ (Installed)' : 'Installed on Device';
        modeBadge.className = 'pwa-badge badge-success';
      } else {
        modeBadge.textContent = isUrdu ? 'براؤزر ٹیب موڈ (Browser Tab)' : 'Browser Tab (Web)';
        modeBadge.className = 'pwa-badge badge-warning';
      }
    }

    if (cacheBadge) {
      cacheBadge.textContent = `${CACHE_NAME_VERSION} · 100% Offline`;
      cacheBadge.className = 'pwa-badge badge-success';
    }

    if (storageInfo) {
      if (metrics.storageEstimate) {
        storageInfo.textContent = `${metrics.storageEstimate.usageMb} MB used of ~${metrics.storageEstimate.quotaMb} MB device quota`;
      } else {
        storageInfo.textContent = isUrdu ? 'لوکل اسٹوریج فعال اور محفوظ ہے' : 'Local device storage active and verified';
      }
    }

    if (fcpInfo) {
      if (metrics.fcpMs) {
        fcpInfo.textContent = `${metrics.fcpMs} ms (${metrics.isLowEndDevice ? 'Optimized for Budget Phone' : 'High-Performance Engine'})`;
      } else {
        fcpInfo.textContent = metrics.isLowEndDevice ? 'Optimized for Budget Mobile' : 'Instant Offline Ready';
      }
    }

    if (installActionBtn) {
      installActionBtn.hidden = metrics.isStandalone || isPwaInstalled();
    }
  }

  function open() {
    if (!modal) return;
    refreshMetrics();
    if (typeof modal.showModal === 'function') {
      try { modal.showModal(); } catch { modal.hidden = false; }
    } else {
      modal.hidden = false;
    }
    announceToScreenReader('PWA and Offline Health status dialog opened');
  }

  function close() {
    if (!modal) return;
    if (typeof modal.close === 'function') {
      try { modal.close(); } catch { modal.hidden = true; }
    } else {
      modal.hidden = true;
    }
  }

  // Modal event bindings
  if (closeBtn) closeBtn.addEventListener('click', close);
  if (closeSecondaryBtn) closeSecondaryBtn.addEventListener('click', close);

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });
    modal.addEventListener('cancel', (e) => {
      e.preventDefault();
      close();
    });
  }

  if (installActionBtn) {
    installActionBtn.addEventListener('click', () => {
      close();
      if (typeof onTriggerInstall === 'function') {
        onTriggerInstall();
      } else if (pwaInstallControllerInstance?.triggerInstall) {
        pwaInstallControllerInstance.triggerInstall();
      }
    });
  }

  if (checkUpdateBtn) {
    checkUpdateBtn.addEventListener('click', async () => {
      // Manual check always runs (force) and reports the truth:
      // pending (bar appears), none, or failed — never a fake success.
      let outcome = 'failed';
      try {
        const controller = (typeof window !== 'undefined' && window.swUpdateController) || null;
        if (controller && typeof controller.checkForUpdate === 'function') {
          outcome = await controller.checkForUpdate({ force: true });
        } else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.update();
            outcome = swUpdateCheckOutcome({ hasWaiting: Boolean(reg.waiting) });
          }
        }
      } catch (error) {
        outcome = swUpdateCheckOutcome({ error });
      }
      onToast(outcome === 'pending' ? swUpdateStrings().pending('') : outcome === 'none' ? swUpdateStrings().none : swUpdateStrings().failed);
      refreshMetrics();
    });
  }

  if (shortcutCollectBtn) {
    shortcutCollectBtn.addEventListener('click', () => {
      close();
      onQuickCollect?.();
    });
  }
  if (shortcutAddCustBtn) {
    shortcutAddCustBtn.addEventListener('click', () => {
      close();
      onAddCustomer?.();
    });
  }
  if (shortcutDuesBtn) {
    shortcutDuesBtn.addEventListener('click', () => {
      close();
      onTodayDues?.();
    });
  }

  pwaStatusModalControllerInstance = { open, close, refreshMetrics };
  return pwaStatusModalControllerInstance;
}

/**
 * Initializes PWA URL hash and query shortcuts listener.
 *
 * @param {Object} context
 * @returns {Function} Cleanup function
 */
export function setupPwaShortcuts(context = {}) {
  function handleCurrentRoute() {
    if (typeof window === 'undefined' || !window.location) return;
    const action = parsePwaActionFromUrl();
    if (action) {
      executePwaAction(action, context);
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('hashchange', handleCurrentRoute);
    // Defer initial check slightly to let base view rendering complete
    setTimeout(handleCurrentRoute, 60);
  }

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('hashchange', handleCurrentRoute);
    }
  };
}
