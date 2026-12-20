/**
 * lazy-home-today.js — LOAD/NAV batch (Chief, 2026-12-21): deferred
 * loading for the Morning Briefing + Home Today section
 * (morning-digest-bundle.js: home-today + morning-briefing, field-day
 * sheet, owner digest and partner digest in one lazy chunk).
 *
 * Before this split, app.js statically imported setupHomeTodaySection,
 * so home-today + morning-briefing (42,360 B source together) were
 * parsed in the boot graph and renderDashboard() computed the briefing
 * synchronously before first paint, although the Billing dashboard
 * (search, Live Summary, Add payment, KPIs) is what Chief opens first.
 * Now home-today.js is ONLY reached through the dynamic import below,
 * so it ships as a lazy chunk fetched on idle / first interaction —
 * never before the dashboard is interactive. The service worker
 * precaches every dist file (build.mjs rewrites APP_FILES), so the
 * lazy chunk still works 100% offline.
 *
 * Pattern mirrors lazy-qa.js / lazy-telecom.js: promise-cached loader,
 * injectable importer for tests, failed loads are not cached so the
 * next call retries. This module never decides WHAT to set up —
 * app.js scheduleHomeTodaySetup() runs setupHomeTodaySection with the
 * loaded namespace, exactly as the boot call did.
 */

// The dynamic import specifier MUST stay a string literal: esbuild turns
// it into a separate chunk, and build.mjs collectRuntimeFiles follows
// it, so the chunk lands in dist/ and in the service worker precache.
const realImporter = () => import('./morning-digest-bundle.js');

let homeTodayPromise = null;
let homeTodayLoaded = false;
let homeTodayGeneration = 0;

/** Test-only reset (the loader cache is module state). */
export function resetHomeTodayLoaderForTests() {
  homeTodayGeneration += 1;
  homeTodayPromise = null;
  homeTodayLoaded = false;
}

export function isHomeTodayLoaded() { return homeTodayLoaded; }

/**
 * Load the Home Today chunk once; concurrent callers share the same
 * promise. A failed load clears the cache entry so the next call
 * retries. `importer` is injectable for tests (production uses the
 * real dynamic import).
 */
export function loadHomeToday(importer = realImporter) {
  if (!homeTodayPromise) {
    const generation = homeTodayGeneration;
    const promise = Promise.resolve()
      .then(() => {
        if (typeof importer !== 'function') throw new TypeError('Home Today importer must be a function');
        return importer();
      })
      .then(mod => {
        if (!mod || (typeof mod !== 'object' && typeof mod !== 'function') || Array.isArray(mod)
          || typeof mod.setupHomeTodaySection !== 'function') {
          throw new TypeError('Home Today module did not load as a module namespace.');
        }
        if (generation === homeTodayGeneration) homeTodayLoaded = true;
        return mod;
      })
      .catch(err => {
        if (generation === homeTodayGeneration && homeTodayPromise === promise) {
          homeTodayPromise = null;
          homeTodayLoaded = false;
        }
        throw err;
      });
    homeTodayPromise = promise;
  }
  return homeTodayPromise;
}
