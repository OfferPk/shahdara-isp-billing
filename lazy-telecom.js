/**
 * lazy-telecom.js — SISP-9: deferred loading for the heavy telecom /
 * engineering charts + diagnostics modals (dashboard-otdr, dashboard-dwdm,
 * dashboard-roadm, dashboard-bgp, dashboard-cgnat, dashboard-pon-dba, ... —
 * 43 modules in total, moved into telecom-charts.js).
 *
 * Before SISP-9, dashboard-charts.js statically imported all of them, so
 * esbuild bundled ~2.4 MB of telecom simulation code into the first-load
 * app.js chunk. Now telecom-charts.js is ONLY reached through the dynamic
 * import() below, so it ships as a separate chunk that the browser fetches
 * after first paint — and only when the dashboard charts region actually
 * becomes visible (IntersectionObserver). The service worker precaches every
 * dist file (build.mjs rewrites APP_FILES), so the lazy chunk still works
 * 100% offline.
 *
 * Quick jump (spec requirement 2) needed no new code and is NOT re-implemented
 * here: '/' already focuses #globalCustomerSearch (app.js), '/' already opens
 * the mobile search sheet (nav-customer-search.js), and Ctrl+K already opens
 * the command palette (nav.js setupCommandPalette) — every handler already
 * guards INPUT/TEXTAREA/SELECT so typing in a field is never hijacked.
 *
 * This module never throws: queueTelecomCharts is called on every dashboard
 * render, and a failed telecom load must never break the core charts that
 * already rendered. Failures surface once via options.onToast when provided,
 * and the next render retries (the failed import is not cached).
 */

// The dynamic import specifier MUST stay a string literal: esbuild turns it
// into a separate chunk, and build.mjs collectRuntimeFiles follows it, so the
// chunk lands in dist/ and in the service worker precache list.
const realImporter = () => import('./telecom-charts.js');

// Telemetry Lab: the 46 telecom diagnostics moved out of the Home charts
// region into the collapsed Lab panel at the top of #analyticsView, so the
// lazy trigger watches the Lab grid instead of the Home grid.
const CHARTS_REGION_SELECTOR = '.diagnostics-lab-region';

let telecomPromise = null;
let telecomLoaded = false;
let latestArgs = null;
let pendingObserver = null;
let attemptSeq = 0;

function plainOptions(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function disconnectPendingObserver() {
  if (!pendingObserver) return;
  try { if (typeof pendingObserver.disconnect === 'function') pendingObserver.disconnect(); } catch { /* decorative */ }
  pendingObserver = null;
}

/** Test-only reset (the loader cache is module state). */
export function resetTelecomLoaderForTests() {
  telecomPromise = null;
  telecomLoaded = false;
  latestArgs = null;
  disconnectPendingObserver();
}

export function isTelecomChartsLoaded() { return telecomLoaded; }

/**
 * Load the telecom chunk once; concurrent callers share the same promise.
 * A failed load clears the cache entry so the next call retries.
 * `importer` is injectable for tests (production uses the real dynamic import).
 */
export function loadTelecomCharts(importer = realImporter) {
  if (!telecomPromise) {
    telecomPromise = Promise.resolve()
      .then(() => importer())
      .then(mod => { telecomLoaded = true; return mod; })
      .catch(err => { telecomPromise = null; throw err; });
  }
  return telecomPromise;
}

/** Load (if needed) and render the telecom charts immediately. */
export async function renderTelecomChartsNow(state, referenceDate, options = {}, importer) {
  const mod = await loadTelecomCharts(importer);
  if (!mod || typeof mod.renderTelecomCharts !== 'function') {
    // A damaged chunk is not "loaded": clear the cache so the next
    // call re-imports instead of failing on the same broken module.
    telecomPromise = null;
    telecomLoaded = false;
    throw new Error('Telecom charts module is damaged');
  }
  return mod.renderTelecomCharts(state, referenceDate, plainOptions(options));
}

function globalOf(name) {
  return (typeof globalThis !== 'undefined' && globalThis[name]) || undefined;
}

/**
 * SK2 lazy-chunk skeleton: while a lazy chunk is in flight, its container
 * shows ds-skeleton bars (components.css, token-driven, reduced-motion and
 * forced-colors already covered) with aria-busy on the container and an
 * sr-only status label. Idempotent; safe on fake documents (every DOM
 * touch is guarded, failures are swallowed — a skeleton must never break
 * the render it decorates). The label is plain text for now: the keyed
 * loading_screen string is deferred so this slice stays off the
 * language module while the content-words lane owns it.
 */
export function showLazySkeleton(container, label = 'Loading…') {
  try {
    if (!container || typeof container.querySelector !== 'function') return null;
    const doc = container.ownerDocument ?? globalOf('document');
    if (!doc || typeof doc.createElement !== 'function') return null;
    const cleanLabel = typeof label === 'string' && label.trim() ? label.trim() : 'Loading…';
    let node = container.querySelector(':scope > .lazy-skeleton');
    if (node) {
      const sr = typeof node.querySelector === 'function' ? node.querySelector('.sr-only') : node.children?.[0];
      if (sr) sr.textContent = cleanLabel;
    }
    if (!node) {
      node = doc.createElement('div');
      node.className = 'lazy-skeleton';
      node.setAttribute('role', 'status');
      node.style.cssText = 'display:grid;gap:var(--space-2);grid-column:1/-1;';
      const sr = doc.createElement('span');
      sr.className = 'sr-only';
      sr.textContent = cleanLabel;
      node.appendChild(sr);
      for (let i = 0; i < 3; i++) {
        const bar = doc.createElement('div');
        bar.className = 'ds-skeleton';
        bar.setAttribute('aria-hidden', 'true');
        node.appendChild(bar);
      }
      if (typeof container.prepend === 'function') container.prepend(node);
      else container.appendChild(node);
    }
    container.setAttribute('aria-busy', 'true');
    return node;
  } catch {
    return null;
  }
}

export function clearLazySkeleton(container) {
  try {
    if (!container) return;
    let nodes = [];
    if (typeof container.querySelectorAll === 'function') {
      nodes = [...container.querySelectorAll(':scope > .lazy-skeleton')];
    } else if (typeof container.querySelector === 'function') {
      const node = container.querySelector(':scope > .lazy-skeleton');
      if (node) nodes = [node];
    }
    for (const node of nodes) {
      if (!node) continue;
      if (typeof node.remove === 'function') node.remove();
      else if (node.parentNode && typeof node.parentNode.removeChild === 'function') node.parentNode.removeChild(node);
      else if (typeof container.removeChild === 'function') container.removeChild(node);
    }
    if (typeof container.removeAttribute === 'function') container.removeAttribute('aria-busy');
  } catch {
    // Never let skeleton cleanup break the render.
  }
}

/** aria-busy on a trigger (button) while its lazy chunk loads. */
export function setLazyBusy(element, busy) {
  try {
    if (!element) return;
    if (busy) element.setAttribute('aria-busy', 'true');
    else if (typeof element.removeAttribute === 'function') element.removeAttribute('aria-busy');
    else if (typeof element.setAttribute === 'function') element.setAttribute('aria-busy', 'false');
  } catch {
    // Decorative state only.
  }
}

/**
 * Schedule a telecom render for the latest dashboard state, without blocking
 * first paint:
 * - Already loaded → render on a microtask (latest args win).
 * - Charts region observable via IntersectionObserver → render when it
 *   scrolls into view (a user who jumps straight to Customers never pays
 *   for telecom code at all).
 * - No observer support, or no region element in a real browser document →
 *   defer past first paint via requestIdleCallback / setTimeout.
 * - No querySelector on the document (unit-test fake documents) → do nothing;
 *   there is no region to observe and no real DOM to render into.
 * Re-queues are safe: every attempt renders whatever args are newest when
 * the load completes, so a render queued during a load is never dropped
 * (a duplicate render with the same args is harmless — setups already run
 * on every dashboard render today).
 */
export function queueTelecomCharts(state, referenceDate, options = {}, env = {}) {
  try {
    options = plainOptions(options);
    env = plainOptions(env);
    latestArgs = { state, referenceDate, options };
    const doc = env.document ?? globalOf('document');

    const attempt = () => {
      const seq = ++attemptSeq;
      // SK2: skeleton + aria-busy on the Lab region while the chunk is in
      // flight; cleared on success AND failure so it can never pulse
      // forever. Already-loaded re-renders skip it (no flash).
      const region = (!telecomLoaded && doc && typeof doc.querySelector === 'function')
        ? doc.querySelector(CHARTS_REGION_SELECTOR)
        : null;
      if (region) showLazySkeleton(region);
      loadTelecomCharts(env.importer).then(mod => {
        if (!mod || typeof mod.renderTelecomCharts !== 'function') {
          telecomPromise = null;
          telecomLoaded = false;
          throw new Error('Telecom charts module is damaged');
        }
        if (seq !== attemptSeq) return undefined;
        const args = latestArgs;
        if (!args) return undefined;
        return mod.renderTelecomCharts(args.state, args.referenceDate, args.options);
      }).then(() => {
        if (region) clearLazySkeleton(region);
      }).catch(() => {
        if (seq !== attemptSeq) return;
        if (region) clearLazySkeleton(region);
        const toast = latestArgs?.options?.onToast;
        if (typeof toast === 'function') {
          try { toast('Telecom charts load nahi ho sakay — dobara try karein'); } catch { /* never break core render */ }
        }
      });
    };

    if (telecomLoaded) { attempt(); return; }
    if (!doc || typeof doc.querySelector !== 'function') return; // fake document: nothing to observe

    const schedule = () => {
      const ric = env.requestIdleCallback ?? globalOf('requestIdleCallback');
      const timer = env.setTimeout ?? globalOf('setTimeout');
      try {
        if (typeof ric === 'function') { ric(() => attempt()); return; }
        throw new Error('no idle callback');
      } catch {
        try {
          if (typeof timer === 'function') { timer(() => attempt(), 0); return; }
          throw new Error('no timer');
        } catch {
          attempt();
        }
      }
    };

    const IO = env.IntersectionObserver ?? globalOf('IntersectionObserver');
    const region = doc.querySelector(CHARTS_REGION_SELECTOR);
    if (IO && region) {
      disconnectPendingObserver();
      const observer = new IO(entries => {
        if (pendingObserver !== observer) return;
        const list = Array.isArray(entries) ? entries : [];
        if (list.some(entry => entry && entry.isIntersecting)) {
          if (pendingObserver === observer) pendingObserver = null;
          if (typeof observer.disconnect === 'function') observer.disconnect();
          attempt();
        }
      });
      pendingObserver = observer;
      try {
        observer.observe(region);
        return;
      } catch {
        if (pendingObserver === observer) pendingObserver = null;
        schedule();
        return;
      }
    }

    schedule();
  } catch {
    // Never let lazy loading break the core dashboard render.
  }
}
