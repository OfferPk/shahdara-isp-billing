/**
 * Screen router (first step of #212).
 *
 * Opening a feature from the drawer, bottom tabs, More menu, desktop view tabs or a
 * Home tile shows that feature as its own screen at the top of the page: a title,
 * a "Home" back button and the screen's primary action, followed by the feature
 * section. The Home dashboard and the other sections are collapsed with a body class
 * (never removed), so every existing handler, form and dialog keeps working.
 *
 * Routes: #/home and #/customers, #/transactions, #/reports, #/analytics, #/inventory,
 * #/expenses. Browser Back/forward and deep links (reload) work. Legacy #customers-style
 * hashes and #customer=<id> keep working.
 *
 * The module only observes clicks (capture phase) and history; it never replaces the
 * app's own navigation handlers in app.js / owner-ui.js / nav.js.
 *
 * Quick Collect is a route too (#263): #/collect (also #collect, #quick-collect and the
 * #quick-collect/<customerId> deep link, which preselects that customer). Opening the
 * sheet from anywhere pushes #/collect; phone/browser Back closes it and returns to the screen
 * underneath; a deep link or reload on #/collect opens it. Bulk Collect (#/bulk-collect,
 * bulk-collect.js) stacks on top: one Back closes Bulk and re-opens Quick Collect, while
 * Bulk's × closes both and returns to the screen underneath.
 */

import { t } from './nav.js?v=1.11.0';

export const SCREENS = {
  customers: { view: 'customersView', tab: 'showCustomersButton', title: 'Customers', subtitle: 'Search, add and open customer ledgers', action: { label: '+ Add', click: '#addCustomerButton' }, filters: { selector: '.customer-filter-panel', mobileOnly: false } },
  transactions: { view: 'transactionsView', tab: 'showTransactionsButton', title: 'Transactions', subtitle: 'Every saved payment, newest first', action: { label: '+ Add Payment', click: '#quickAddPaymentButton' } },
  // Reports → Compare polish: the Monthly Report header has no redundant
  // back button (Home is already in the bottom nav). hideBack is consumed
  // by the Area Analytics PR's hideBack mechanism — this entry only
  // declares it; that PR merges first in queue order.
  reports: { view: 'billingReportsView', tab: 'showReportsButton', title: 'Monthly Report', subtitle: 'Bills, collections and dues for the month', action: { label: '+ Add Payment', click: '#quickAddPaymentButton' }, hideBack: true },
  bills: { view: 'billingReportsView', reportsTab: 'status', title: 'Monthly Bills', subtitle: 'Generated bills, due dates and customer billing status', action: { label: '+ Add Payment', click: '#quickAddPaymentButton' } },
  recovery: { view: 'billingReportsView', reportsTab: 'status', title: 'Dues Recovery', subtitle: 'Smart recovery triage and WhatsApp reminders', anchor: '#duesRecoveryPanel', action: { label: 'Remind Pending', click: '#bulkReminderDispatchBtn' } },
  // Smart Alerts cleanup: the alerts screen has NO header action by design —
  // its one 'View Alerts' button only scrolled to the panel the operator was
  // already looking at (the panel has no input to focus), and the screen shows
  // nothing else. The route, More menu and drawer entries reach it instead.
  alerts: { view: 'billingReportsView', reportsTab: 'status', title: 'Smart Alerts', subtitle: 'Local rule-based warnings on bills, collections and expenses', anchor: '#smartAlertsPanel' },
  assistant: { view: 'ownerCommandCenter', title: 'Owner Assistant', subtitle: 'Ask about saved bills, collections, and customer balances', action: { label: 'Ask Question', focus: '#ownerCommandInput' } },
  backup: { view: 'backupControls', title: 'Backup & Restore', subtitle: 'Automatic local backups, JSON snapshots and storage health', action: { label: 'Backup Now', click: '#backupNowButton' } },
  analytics: { view: 'analyticsView', tab: 'showAnalyticsButton', analyticsTab: 'areas', title: 'Area Analytics', subtitle: 'Areas, zones and packages', hideBack: true, action: { label: 'Export CSV', click: '#exportAreaIntelCsvBtn' } },
  // Telemetry Lab: the 46 enterprise telecom diagnostics live in a
  // collapsed <details> at the top of #analyticsView, not on their own
  // view — so this route has NO tab (adding one would make TAB_TO_SCREEN
  // send the Analytics view-tab here) and the header action focuses the
  // Lab summary; the generic loop in apply() opens the enclosing closed
  // <details> before scrolling. Area Analytics 4-tab: the Lab is Tab 5
  // of the analytics view, so the route carries analyticsTab 'lab' and
  // apply() activates it through window.setAnalyticsTab — without this
  // the route would land on Tab 1 with the Lab hidden inside Tab 5.
  'diagnostics-lab': { view: 'analyticsView', title: 'Network Diagnostics Lab', subtitle: 'Carrier diagnostics: OTDR, DWDM, BGP, splicer and more', anchor: '#diagnosticsLabCollapsible', analyticsTab: 'lab', action: { label: 'Open Lab', focus: '#diagnosticsLabSummary' } },
  inventory: { view: 'inventoryView', tab: 'showInventoryButton', title: 'Inventory', subtitle: 'Stock items and movements', action: { label: '+ Add Item', click: '#inventoryItemCreateSummary' } },
  // Dedicated Installations section: the header action focuses the
  // screen search, so a tap on 'Search' lands straight in the fast path.
  installations: { view: 'installationsView', tab: 'showInstallationsButton', title: 'Installations', subtitle: 'Connection fees, fiber, hardware & job margin', action: { label: 'Search', focus: '#installationsSearchInput' } },
  expenses: { view: 'expensesView', tab: 'showExpensesButton', title: 'Expenses', subtitle: 'Business expenses and payroll', action: { label: '+ Add Expense', focus: '#expenseForm' } },
  homeBudget: { view: 'homeBudgetView', tab: 'showHomeBudgetButton', title: 'Home Budget', subtitle: 'Personal household expenses, kept apart from business money', badge: '🏠', action: { label: '+ Add Home Expense', focus: '#homeBudgetDate' } },
  loans: { view: 'loanView', tab: 'showLoansButton', title: 'Loan Ledger', subtitle: 'Personal loans: dena hai and lena hai, kept apart from business money', action: { label: '+ Add Loan', focus: '#loanForm' } },
  waTemplates: { view: 'waTemplatesView', tab: 'showWaTemplatesButton', title: 'WhatsApp Templates', subtitle: 'Editable Urdu and Roman Urdu messages plus a 1-tap campaign queue', action: { label: 'Start Campaign', click: '#waTabCampaign' } },
  // Standalone Wada section: own menu screen + Home card. The header
  // action focuses the quick-add customer search, so a tap on '+ Add
  // Wada' lands straight in the fast path (multiple customers, one
  // after another, without opening profiles).
  wada: { view: 'wadaView', tab: 'showWadaButton', title: 'Wada', subtitle: 'Promise-to-pay: quick-add, follow-up and kept/broken stats', action: { label: '+ Add Wada', focus: '#wadaQuickAddCustomerSearch' } },
  // Payments Inbox cleanup: no header action — the toolbar inside the
  // view already carries the one Sync Sheet button, and a header action
  // would be the third copy of it. The shorter subtitle fits the phone
  // header without clipping ('Easypaisa transaction emails &
  // statements' ellipsised to '...stat...').
  easypaisa: { view: 'easypaisaView', title: 'Payments Inbox', subtitle: 'Easypaisa emails & statements' },
  // Info tab (Chief 2026-12-24): static field malomat, no header action
  // (the copy/share actions live inside the view).
  info: { view: 'infoView', tab: 'showInfoButton', title: 'Info', subtitle: 'OLT SFP qeemat aur router signal hadd', action: { label: 'Signal Check', focus: '#infoSignalInput' } }
};

export const HOME = 'home';

const TAB_TO_SCREEN = Object.fromEntries(
  Object.entries(SCREENS)
    .filter(([_, s]) => Boolean(s.tab))
    .map(([name, s]) => [s.tab, name])
);
// LIVE FIX 4: homeActionDuesList is NOT a route tile any more — the
// Dues list tile opens the Top Defaulters modal (the customer dues
// list), not the Dues Recovery screen. It must not appear here: the
// router's delegation would navigate to '#/recovery' on the same tap
// that opens the modal. Dues Recovery stays reachable from its own
// drawer / more-menu entries.
const TILE_TO_SCREEN = { quickActionRecordExpense: 'expenses', quickActionMonthlyReports: 'reports', quickActionAnalytics: 'analytics' };

/** Parse a location hash into a route, or null when the hash is not a screen route. */
export function parseRoute(hash = '') {
  const raw = String(hash).replace(/^#\/?/, '').trim();
  if (!raw || raw === HOME) return { screen: HOME };
  if (raw.startsWith('customer=')) return { screen: 'customers', customer: true };
  if (raw.startsWith('customers/') || raw.startsWith('customer/')) {
    const prefix = raw.startsWith('customers/') ? 'customers/' : 'customer/';
    const customerId = raw.slice(prefix.length).split(/[/?#]/)[0];
    return { screen: 'customers', customer: true, customerId };
  }
  const name = raw.split(/[/?]/)[0];
  if (name === 'payments') return { screen: 'transactions' };
  if (name === 'settings') return { screen: 'backup' };
  if (name === 'dues') return { screen: 'recovery' };
  if (name === 'field-tools' || name === 'tools') return { screen: 'field-tools', modal: true };
  if (SCREENS[name]) return { screen: name };
  return null;
}

export const routeHash = screen => `#/${screen}`;

/**
 * Load phase-4 — lazy views. The build extracts data-lazy-view sections
 * (today: analytics, a third of index.html) into dist/views/<name>.html;
 * the shell keeps an empty placeholder. Both routes whose content lives
 * in #analyticsView hydrate it on first open; every other screen never
 * fetches it. In source/dev the full view is already in the document, so
 * ensureLazyView is a no-op there.
 */
const LAZY_VIEW_BY_SCREEN = { analytics: 'analytics', 'diagnostics-lab': 'analytics' };
export function lazyViewNameForScreen(screen) {
  return LAZY_VIEW_BY_SCREEN[screen] ?? null;
}

/**
 * A fragment is only injected when it is provably the lazy view itself:
 * its root carries the view id AND the data-lazy-view marker. The app
 * shell (an old service worker's fallback), a 404 page or another view
 * can never be nested inside the placeholder.
 */
export function validateLazyFragment(html, name) {
  if (!html || typeof html !== 'string') return false;
  const head = html.slice(0, 512);
  return head.includes(`id="${name}View"`) && head.includes(`data-lazy-view="${name}"`);
}

/**
 * Load phase-5 — a dialogs fragment is only injected when it provably
 * carries the marked dialogs themselves: every expected id present as a
 * data-lazy-dialog dialog. The app shell (an old worker's fallback), a
 * 404 page or a truncated fragment can never be poured into the
 * placeholders.
 */
export function validateLazyDialogsFragment(html, ids) {
  if (!html || typeof html !== 'string' || !Array.isArray(ids) || !ids.length) return false;
  return ids.every(id => html.includes(`id="${id}"`) && html.includes('data-lazy-dialog'));
}

/** Zero-deletion core boot: while a lazy dialog hydrates the operator sees
 * a clean bilingual spinner, never a half-broken empty sheet. No aria-busy:
 * a closed placeholder must never read as a mid-entry state and block the
 * update Refresh (root fix #3183 stays intact). */
export function lazyDialogLoadingHtml() {
  return '<div data-lazy-ui role="status" style="padding:28px 16px;text-align:center">'
    + '<p aria-hidden="true" style="font-size:28px;margin:0 0 10px">\u23f3</p>'
    + '<p style="margin:0">Loading\u2026 / \u0644\u0648\u0688 \u06c1\u0648 \u0631\u06c1\u0627 \u06c1\u06d2\u2026</p></div>';
}
/** Failure is a clean bilingual reason + retry + close, never a stuck sheet.
 * The failure itself is not cached: the next attempt fetches again. */
export function lazyDialogRetryHtml() {
  return '<div data-lazy-ui role="alert" style="padding:28px 16px;text-align:center">'
    + '<p>Could not load this tool. Check connection and try again. / '
    + '\u06cc\u06c1 \u0627\u0648\u0632\u0627\u0631 \u0644\u0648\u0688 \u0646\u06c1\u06cc\u06ba \u06c1\u0648 \u0633\u06a9\u0627\u06d4 \u06a9\u0646\u06a9\u0634\u0646 \u062f\u06cc\u06a9\u06be \u06a9\u0631 \u062f\u0648\u0628\u0627\u0631\u06c1 \u06a9\u0648\u0634\u0634 \u06a9\u0631\u06cc\u06ba\u06d4</p>'
    + '<button type="button" data-lazy-retry class="secondary-button" style="min-height:44px;padding:8px 20px;margin:6px">Retry / \u062f\u0648\u0628\u0627\u0631\u06c1 \u06a9\u0648\u0634\u0634</button>'
    + '<button type="button" data-lazy-close class="secondary-button" style="min-height:44px;padding:8px 20px;margin:6px">Close / \u0628\u0646\u062f \u06a9\u0631\u06cc\u06ba</button></div>';
}

/**
 * Plan B — the one header pattern, as a pure contract. Every router screen
 * gets exactly: a back control (Home), a title, a subtitle, and a context
 * action (a click target or a focus target that already exists on the
 * screen). Returns null for Home and for anything that is not a router
 * screen, so a header can never be rendered for a screen with no spec.
 * The Bills screen follows the app language, exactly as apply() always did.
 * Plan 586 (D3(a)): Backup joins it as a one-screen exception — its title
 * resolves through t('drawer_backup'), the drawer item's own label, so the
 * heading matches the label the operator tapped in both languages.
 */
export function headerSpecForScreen(screen) {
  if (screen === HOME || !SCREENS[screen]) return null;
  const spec = SCREENS[screen];
  const title = screen === 'bills' ? t('bill_screen_title') : screen === 'backup' ? t('drawer_backup') : spec.title;
  const subtitle = screen === 'bills' ? t('bill_screen_subtitle') : spec.subtitle;
  const actionLabel = screen === 'bills' ? t('bill_screen_action') : (spec.action?.label ?? null);
  return {
    screen,
    title,
    subtitle,
    hasBack: !spec.hideBack,
    badge: spec.badge ?? null,
    actionLabel,
    actionKind: !spec.action ? null : (spec.action.click ? 'click' : 'focus'),
    actionTarget: spec.action?.click || spec.action?.focus || null
  };
}

/** Plan B — a shell loading state must never outlive this watchdog. */
export const SHELL_LOADING_TIMEOUT_MS = 3000;

/**
 * Plan B — the shell loading state machine. start() shows loading and arms
 * a watchdog; finish() hides it and disarms the watchdog; if the watchdog
 * fires while still loading, onStuck() runs once and the state resets to
 * idle, so a missed finish can never freeze the shell. `timer` is injected
 * only so tests can use short timeouts; production uses setTimeout.
 */
export function createShellLoadingState({ timeoutMs = SHELL_LOADING_TIMEOUT_MS, onStuck = () => {} } = {}) {
  let loading = false;
  let timer = null;
  let stuckFired = false;
  const clearTimer = () => { if (timer !== null) { clearTimeout(timer); timer = null; } };
  return {
    get loading() { return loading; },
    start() {
      loading = true;
      stuckFired = false;
      clearTimer();
      timer = setTimeout(() => {
        if (!loading) return;
        loading = false;
        timer = null;
        if (!stuckFired) { stuckFired = true; onStuck(); }
      }, timeoutMs);
    },
    finish() {
      loading = false;
      clearTimer();
    }
  };
}

export const COLLECT_HASH = '#/collect';
/**
 * True for the Quick Collect route: #/collect, #collect, #collect/ and the PWA
 * #quick-collect — including the #quick-collect/<customerId> deep link (Home's
 * Top 5 Overdue "Collect" links). A deep link is an opener, never a screen to
 * return to: opening replaces its history entry with #/collect (no
 * collectFrom), so closing the sheet can never navigate back onto a hash that
 * would reopen it.
 */
export function isCollectHash(hash = '') {
  const raw = String(hash).trim().toLowerCase().replace(/^#\/?/, '').replace(/\/$/, '');
  return raw === 'collect' || raw === 'quick-collect' || raw.startsWith('quick-collect/');
}

/**
 * Customer id carried by a #quick-collect/<customerId> deep link, or null for
 * the plain Quick Collect route and every other hash.
 */
export function quickCollectCustomerIdFromHash(hash = '') {
  const match = String(hash).trim().match(/^#\/?quick-collect\/([^\s/?#]+)/i);
  if (!match) return null;
  try { return decodeURIComponent(match[1]); } catch { return match[1]; }
}

/**
 * Which screen a click on `element` navigates to, or null if it is not a navigation control.
 * Returns { screen, anchor? }.
 */
export function intentForElement(element) {
  if (!element || typeof element.closest !== 'function') return null;
  const home = element.closest('[data-sr-home]');
  if (home) return { screen: HOME };
  const drawer = element.closest('[data-nav-target]');
  if (drawer) {
    const target = drawer.getAttribute('data-nav-target');
    if (target === 'home') return { screen: HOME };
    if (target === 'payments') return { screen: 'transactions' };
    if (target === 'bills') return { screen: 'bills' };
    if (target === 'settings' || target === 'backup') return { screen: 'backup' };
    if (target === 'dues') return { screen: 'recovery', anchor: '#duesRecoveryPanel' };
    if (target === 'field-tools' || target === 'tools') return { screen: 'field-tools', modal: true };
    if (SCREENS[target]) return { screen: target, anchor: SCREENS[target].anchor };
    return null;
  }
  const tab = element.closest('[data-mobile-nav]');
  if (tab) {
    const action = tab.getAttribute('data-mobile-nav');
    if (action === 'home') return { screen: HOME };
    if (action === 'customers' || action === 'reports') return { screen: action };
    // Load/Nav 2026-12-21: the bottom Dues tab opens Dues Recovery
    // (reports view, status tab, panel anchor) — same route as
    // More > Dues Recovery and the #/dues deep link.
    if (action === 'dues') return { screen: 'recovery', anchor: '#duesRecoveryPanel' };
    return null; // collection opens Quick Collect, more opens the menu
  }
  const more = element.closest('[data-mobile-more]');
  if (more) {
    const action = more.getAttribute('data-mobile-more');
    if (action === 'payments') return { screen: 'transactions' };
    if (action === 'settings') return { screen: 'backup' };
    if (action === 'dues') return { screen: 'recovery', anchor: '#duesRecoveryPanel' };
    if (action === 'field-tools' || action === 'tools') return { screen: 'field-tools', modal: true };
    if (SCREENS[action]) return { screen: action, anchor: SCREENS[action].anchor };
    return null;
  }
  const viewTab = element.closest('.view-nav-button');
  if (viewTab && TAB_TO_SCREEN[viewTab.id]) return { screen: TAB_TO_SCREEN[viewTab.id] };
  const tile = element.closest('button[id]');
  if (tile && TILE_TO_SCREEN[tile.id]) return { screen: TILE_TO_SCREEN[tile.id] };
  return null;
}

export function setupScreenRouter({ doc = document, win = window } = {}) {
  const body = doc.body;
  const main = doc.getElementById('main');
  if (!body || !main || body.dataset.screenRouter === 'ready') return null;
  body.dataset.screenRouter = 'ready';

  const history = win.history;
  const nativePush = history.pushState.bind(history);
  const nativeReplace = history.replaceState.bind(history);
  let current = null;
  let pendingIntent = null;
  let applying = false;

  // Load phase-4 lazy hydration state: one in-flight promise per view
  // (double taps / route + app guard share it), a nav race token so a
  // slow fragment can never re-apply a screen the operator already left,
  // and the pending analytics tab/anchor to replay after hydration.
  const lazyInFlight = new Map();
  const lazyDone = new Set();
  let lazyNavToken = 0;
  let pendingLazyReplay = null;

  const lazyHost = name => doc.querySelector(`[data-lazy-view="${name}"]`);
  const lazyHydrated = name => {
    if (lazyDone.has(name)) return true;
    const host = lazyHost(name);
    // Source/dev (full view in document) or already replaced: children
    // that are not our loading/retry UI mean the real view is present.
    return Boolean(host && host.childElementCount > 0 && !host.querySelector('[data-lazy-ui]'));
  };

  function showLazyLoading(host) {
    host.setAttribute('aria-busy', 'true');
    host.innerHTML = '<p data-lazy-ui role="status" style="padding:16px;text-align:center">Loading… / لوڈ ہو رہا ہے…</p>';
  }
  function showLazyRetry(host, name) {
    host.removeAttribute('aria-busy');
    host.innerHTML = '<div data-lazy-ui style="padding:16px;text-align:center">'
      + '<p>Could not load this screen. / یہ اسکرین لوڈ نہیں ہو سکی۔</p>'
      + '<button type="button" data-lazy-retry class="secondary-button" style="min-height:44px;padding:8px 20px">Retry / دوبارہ کوشش</button></div>';
    host.querySelector('[data-lazy-retry]')?.addEventListener('click', () => {
      ensureLazyView(name).then(ok => { if (ok && pendingLazyReplay) replayLazy(); });
    });
  }
  function replayLazy() {
    const replay = pendingLazyReplay;
    pendingLazyReplay = null;
    if (!replay) return;
    if (replay.analyticsTab && typeof win.setAnalyticsTab === 'function') win.setAnalyticsTab(replay.analyticsTab);
    if (replay.anchor) doc.querySelector(replay.anchor)?.scrollIntoView({ block: 'start' });
    if (replay.screen && current === replay.screen) apply(replay.screen, { anchor: replay.anchor, scroll: false });
  }

  function ensureLazyView(name) {
    if (lazyHydrated(name)) { lazyDone.add(name); return Promise.resolve(true); }
    if (lazyInFlight.has(name)) return lazyInFlight.get(name);
    const host = lazyHost(name);
    if (!host) return Promise.resolve(false);
    showLazyLoading(host);
    const task = (async () => {
      try {
        // No version query: the precache entry is ./views/<name>.html, so
        // the bare URL is a cache hit offline; a query would miss it.
        const res = await win.fetch(`./views/${name}.html`);
        if (!res || !res.ok) throw new Error(`lazy view ${name}: ${res ? res.status : 'no response'}`);
        const html = await res.text();
        if (!validateLazyFragment(html, name)) throw new Error(`lazy view ${name}: fragment failed validation`);
        const template = doc.createElement('template');
        template.innerHTML = html.trim();
        const node = template.content.firstElementChild;
        if (!node) throw new Error(`lazy view ${name}: empty fragment`);
        // Replace, never nest: the placeholder and the fragment root
        // share the view id, nesting would duplicate every id inside.
        // Visibility follows the placeholder (switchView may already
        // have un-hidden it while the fetch was in flight).
        if (!host.hidden) node.removeAttribute('hidden');
        node.removeAttribute('aria-busy');
        host.replaceWith(node);
        lazyDone.add(name);
        // Bind-once hook (app.js): tabs, controls, first render. The
        // language MutationObserver re-applies Urdu to the new nodes.
        if (typeof win.__bindAnalyticsView === 'function') win.__bindAnalyticsView();
        return true;
      } catch {
        // Fail open: dashboard and every other screen keep working; the
        // placeholder offers a retry instead of a blank view.
        const currentHost = lazyHost(name);
        if (currentHost && !lazyHydrated(name)) showLazyRetry(currentHost, name);
        return false;
      } finally {
        lazyInFlight.delete(name);
      }
    })();
    lazyInFlight.set(name, task);
    return task;
  }
  win.__ensureLazyView = ensureLazyView;

  // Load phase-5 lazy dialogs: the 73 telecom/QA dialogs ship in the
  // precached views/dialogs.html fragment; the shell keeps empty
  // placeholders with the same id/class. Hydration fills each
  // placeholder IN PLACE (innerHTML), so the dialog node identity —
  // and any reference a setup already captured — stays valid, and no
  // id is ever duplicated. One in-flight promise; a failed fetch is
  // not cached, so the next open retries. Fail-open: dashboard and
  // priority screens never depend on this fragment.
  let lazyDialogsPromise = null;
  let lazyDialogsDone = false;
  const lazyDialogPlaceholders = () => [...doc.querySelectorAll('dialog[data-lazy-dialog]')]
    .filter(d => d.childElementCount === 0 || (d.childElementCount === 1 && d.querySelector('[data-lazy-ui]')));
  function ensureLazyDialogs() {
    if (lazyDialogsDone) return Promise.resolve(true);
    const placeholders = lazyDialogPlaceholders();
    if (!placeholders.length) { lazyDialogsDone = true; return Promise.resolve(true); }
    if (lazyDialogsPromise) return lazyDialogsPromise;
    const ids = placeholders.map(d => d.id).filter(Boolean);
    lazyDialogsPromise = (async () => {
      try {
        // No version query: precache entry is ./views/dialogs.html.
        const res = await win.fetch('./views/dialogs.html');
        if (!res || !res.ok) throw new Error(`lazy dialogs: ${res ? res.status : 'no response'}`);
        const html = await res.text();
        if (!validateLazyDialogsFragment(html, ids)) throw new Error('lazy dialogs: fragment failed validation');
        const template = doc.createElement('template');
        template.innerHTML = html.trim();
        for (const node of template.content.querySelectorAll('dialog[data-lazy-dialog]')) {
          const host = doc.getElementById(node.id);
          if (!host || (host.childElementCount > 0 && !host.querySelector('[data-lazy-ui]'))) continue;
          host.innerHTML = node.innerHTML;
          host.removeAttribute('data-lazy-dialog');
        }
        lazyDialogsDone = lazyDialogPlaceholders().length === 0;
        return lazyDialogsDone;
      } catch {
        return false;
      } finally {
        lazyDialogsPromise = null;
      }
    })();
    return lazyDialogsPromise;
  }
  win.__ensureLazyDialogs = ensureLazyDialogs;

  // Zero-deletion core boot — session cache + idle health. One session
  // hydrates once (lazyDialogsDone / in-flight memo above = cache hit);
  // a service-worker controllerchange invalidates the session flags so
  // the next ensure re-checks placeholders against the new worker's
  // precache instead of trusting stale state. Already-hydrated content
  // is never torn down (zero deletion).
  try {
    win.navigator?.serviceWorker?.addEventListener?.('controllerchange', () => {
      lazyDialogsDone = false;
      lazyDialogsPromise = null;
    });
  } catch { /* invalidation is best-effort; placeholders still guard */ }
  // Idle health: cache-only look (no network, no battery/data cost) —
  // is the dialogs fragment in the precache and is a worker controlling?
  // Fail-open: a bad result is a note + event only, dashboard never blocks.
  async function lazyHealthCheck() {
    let fragmentCached = false;
    try {
      if (typeof win.caches?.match === 'function') {
        fragmentCached = Boolean(await win.caches.match('./views/dialogs.html'));
      }
    } catch { fragmentCached = false; }
    const controlled = Boolean(win.navigator?.serviceWorker?.controller);
    const health = { fragmentCached, controlled, ok: fragmentCached || controlled };
    win.__lazyHealth = health;
    try { win.dispatchEvent(new win.CustomEvent('lazy-health', { detail: health })); } catch { /* note only */ }
    return health;
  }
  win.__lazyHealthCheck = lazyHealthCheck;
  try {
    const idle = typeof win.requestIdleCallback === 'function'
      ? fn => win.requestIdleCallback(fn, { timeout: 4000 })
      : fn => win.setTimeout(fn, 1500);
    idle(() => { lazyHealthCheck().catch(() => { /* fail-open note only */ }); });
  } catch { /* health is best-effort */ }

  // Pending-open guard: any open path that reaches an unhydrated
  // placeholder (QA tools bar re-queries the modal at click time)
  // hydrates first and only then opens — an empty dialog must never
  // show, and a failed hydration leaves the dialog closed with a
  // bilingual retry message instead of a stuck open entry.
  try {
    const proto = win.HTMLDialogElement?.prototype;
    if (proto && typeof proto.showModal === 'function' && !proto.__lazyDialogGuard) {
      const nativeShowModal = proto.showModal;
      proto.__lazyDialogGuard = true;
      proto.showModal = function (...args) {
        if (this.hasAttribute?.('data-lazy-dialog')
          && (this.childElementCount === 0 || this.querySelector?.('[data-lazy-ui]'))) {
          const dialog = this;
          // Clean spinner first (never a half-broken sheet), then the real
          // content fills the same node in place; on failure a bilingual
          // retry replaces the spinner and the failure is not cached.
          dialog.innerHTML = lazyDialogLoadingHtml();
          if (!dialog.open) { try { nativeShowModal.apply(dialog, args); } catch { /* already open */ } }
          const showRetry = () => {
            dialog.innerHTML = lazyDialogRetryHtml();
            dialog.querySelector('[data-lazy-retry]')?.addEventListener('click', () => {
              dialog.innerHTML = lazyDialogLoadingHtml();
              ensureLazyDialogs().then(retryOk => {
                if (!retryOk && dialog.hasAttribute('data-lazy-dialog')) showRetry();
              });
            });
            dialog.querySelector('[data-lazy-close]')?.addEventListener('click', () => { try { dialog.close(); } catch { dialog.removeAttribute('open'); } });
          };
          ensureLazyDialogs().then(ok => {
            if (ok) return;
            showRetry();
            try {
              win.dispatchEvent(new win.CustomEvent('lazy-dialogs-failed', {
                detail: { message: 'Dialog could not load — check connection and try again. / ڈائیلاگ لوڈ نہیں ہو سکا — کنکشن دیکھ کر دوبارہ کوشش کریں۔' }
              }));
            } catch { /* notice is best-effort */ }
          });
          return undefined;
        }
        return nativeShowModal.apply(this, args);
      };
    }
  } catch { /* guard is best-effort; ensure-paths still hydrate */ }

  const header = doc.createElement('div');
  header.id = 'srScreenHeader';
  header.className = 'sr-screen-header';
  header.hidden = true;
  header.innerHTML = `
    <button type="button" class="sr-back-button" data-sr-home aria-label="Back to Home"><span aria-hidden="true">←</span><span>Home</span></button>
    <div class="sr-title-block"><div class="sr-title-row"><span id="srScreenBadge" class="sr-screen-badge" aria-hidden="true" hidden></span><h1 id="srScreenTitle" class="sr-screen-title" tabindex="-1"></h1></div><p id="srScreenSubtitle" class="sr-screen-subtitle"></p></div>
    <div class="sr-header-actions" role="group" aria-label="Screen actions"><button type="button" id="srPrimaryAction" class="sr-primary-action" hidden></button></div>`;
  main.insertBefore(header, main.firstChild);
  const titleEl = header.querySelector('#srScreenTitle');
  const badgeEl = header.querySelector('#srScreenBadge');
  const subtitleEl = header.querySelector('#srScreenSubtitle');
  const actionBtn = header.querySelector('#srPrimaryAction');
  const backBtn = header.querySelector('.sr-back-button');

  // Plan B — the shell loading bar lives in index.html as the first child
  // of <main> (created here only if that markup is ever missing), and the
  // loading state below guarantees it can never stay on: apply() finishes
  // it on the next animation frame, and the watchdog finishes it anyway.
  let loadingBar = doc.getElementById('shellLoadingBar');
  if (!loadingBar) {
    loadingBar = doc.createElement('div');
    loadingBar.id = 'shellLoadingBar';
    loadingBar.className = 'sr-loading-bar';
    loadingBar.setAttribute('aria-hidden', 'true');
    main.insertBefore(loadingBar, header.nextSibling);
  }
  const setShellLoading = on => {
    if (on) {
      body.dataset.shellLoading = '1';
      header.setAttribute('aria-busy', 'true');
      loadingBar.classList.add('is-loading');
    } else {
      delete body.dataset.shellLoading;
      header.removeAttribute('aria-busy');
      loadingBar.classList.remove('is-loading');
    }
  };
  const shellLoading = createShellLoadingState({ onStuck: () => setShellLoading(false) });
  const beginShellLoading = () => { shellLoading.start(); setShellLoading(true); };
  const endShellLoading = () => { shellLoading.finish(); setShellLoading(false); };

  actionBtn.addEventListener('click', () => {
    const action = SCREENS[current]?.action;
    if (!action) return;
    if (action.click) {
      doc.querySelector(action.click)?.click();
    } else if (action.focus) {
      // Owner Assistant restore: the panel is collapsed by default, so a
      // tap on Ask Question after a manual collapse would focus an input
      // inside the hidden body. Expand first; the focus below then lands.
      if (action.focus === '#ownerCommandInput' && typeof win.expandOwnerCommandCenter === 'function') win.expandOwnerCommandCenter();
      const el = doc.querySelector(action.focus);
      if (el) {
        // A focus target can sit inside a closed <details> (e.g. a form
        // collapsed behind a create summary). Focusing it then does nothing,
        // so open every enclosing closed details first — generic, not tied
        // to any one screen.
        let closedDetails = el.closest('details:not([open])');
        while (closedDetails) { closedDetails.open = true; closedDetails = el.closest('details:not([open])'); }
        el.scrollIntoView({ block: 'start', behavior: 'smooth' });
        const input = (typeof el.matches === 'function' && el.matches('input, select, textarea'))
          ? el
          : el.querySelector('input:not([type=hidden]):not([disabled]), select, textarea');
        input?.focus({ preventScroll: true });
      }
    }
  });

  // On feature screens the list comes first and the filter panel moves below it (CSS order,
  // same DOM, same handlers). A "Filters & sort" button at the top jumps straight to it.
  let filterSeq = 0;
  for (const [name, spec] of Object.entries(SCREENS)) {
    if (!spec.filters) continue;
    const panel = doc.getElementById(spec.view)?.querySelector(spec.filters.selector);
    if (!panel) continue;
    if (!panel.id) panel.id = `srFilters${++filterSeq}`;
    panel.classList.add('sr-moved-filters');
    if (spec.filters.mobileOnly) panel.classList.add('sr-mobile-only');
    const jump = doc.createElement('button');
    jump.type = 'button';
    jump.className = `sr-filter-jump${spec.filters.mobileOnly ? ' sr-mobile-only' : ''}`;
    jump.dataset.srFilters = name;
    jump.setAttribute('aria-controls', panel.id);
    jump.innerHTML = '<span aria-hidden="true">⚙</span> Filters &amp; sort <span aria-hidden="true">↓</span>';
    jump.addEventListener('click', () => {
      panel.scrollIntoView({ block: 'start', behavior: 'smooth' });
      panel.querySelector('select, input, button')?.focus({ preventScroll: true });
    });
    panel.parentNode.insertBefore(jump, panel);
  }

  const instantTop = () => {
    try { win.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch { win.scrollTo(0, 0); }
  };

  function openFieldToolsModal() {
    const modal = doc.getElementById('fieldToolsModal');
    if (!modal) return;
    try {
      if (!modal.open) {
        if (typeof modal.showModal === 'function') modal.showModal();
        else modal.setAttribute('open', '');
      }
    } catch {
      modal.setAttribute('open', '');
    }
  }

  doc.getElementById('fieldToolsModal')?.addEventListener('close', () => {
    const modal = doc.getElementById('fieldToolsModal');
    if (modal?._skipHistoryBack) {
      modal._skipHistoryBack = false;
      if (win.location.hash.includes('field-tools') || win.location.hash.includes('tools')) {
        const fallbackScreen = (history.state && history.state.screen && history.state.screen !== 'field-tools')
          ? history.state.screen
          : HOME;
        nativeReplace({ ...(history.state || {}), screen: fallbackScreen }, '', routeHash(fallbackScreen));
        updateNavActive(fallbackScreen);
      }
      return;
    }
    if (win.location.hash.includes('field-tools') || win.location.hash.includes('tools')) {
      if (history.length > 1) history.back();
      else nativeReplace({ ...(history.state || {}), screen: HOME }, '', routeHash(HOME));
    }
  });

  // #364: the app's own switchView() hides five of the six main views, but it
  // only runs on view-tab clicks. Router-driven navigation (browser Back,
  // drawer/sidebar, hash links, deep links) reaches apply() without it, so the
  // previously shown view stayed un-hidden under the next screen. apply() is
  // the single funnel for every path, so the cleanup lives here: after any
  // navigation exactly one main view is un-hidden, the desktop view tabs and
  // the mobile bottom nav highlight the screen actually shown, and the
  // footer backup panel (the Backup screen's content) is closed again.
  // Plan B — every view-backed screen is tracked here, including Home
  // Budget and WhatsApp Templates, which previously fell out of view sync:
  // switching to them left syncViewState unable to hide them again, so a
  // later switch could leave two screens visible at once.
  const APP_VIEWS = [
    ['customersView', 'showCustomersButton'],
    ['transactionsView', 'showTransactionsButton'],
    ['billingReportsView', 'showReportsButton'],
    ['analyticsView', 'showAnalyticsButton'],
    ['inventoryView', 'showInventoryButton'],
    ['installationsView', 'showInstallationsButton'],
    ['expensesView', 'showExpensesButton'],
    ['loanView', 'showLoansButton'],
    ['homeBudgetView', 'showHomeBudgetButton'],
    ['waTemplatesView', 'showWaTemplatesButton'],
    ['wadaView', 'showWadaButton'],
    ['infoView', 'showInfoButton']
  ];
  const SCREEN_VIEW = {
    customers: 'customersView',
    transactions: 'transactionsView',
    reports: 'billingReportsView',
    bills: 'billingReportsView',
    recovery: 'billingReportsView',
    alerts: 'billingReportsView',
    // Owner 5-part fix: the unified "Owner Command & Pucho Center"
    // card lives in the Customers view, so the Owner Assistant route
    // shows that view — without this entry the route hid every view
    // (including the card's own) and the card was unreachable from
    // the More menu or #/assistant.
    assistant: 'customersView',
    analytics: 'analyticsView',
    // Telemetry Lab: no view of its own — the Lab panel lives inside
    // #analyticsView, so syncViewState shows that view for this route.
    'diagnostics-lab': 'analyticsView',
    inventory: 'inventoryView',
    installations: 'installationsView',
    expenses: 'expensesView',
    loans: 'loanView',
    homeBudget: 'homeBudgetView',
    waTemplates: 'waTemplatesView',
    wada: 'wadaView',
    info: 'infoView'
  };
  function syncViewState(screen) {
    const activeView = SCREEN_VIEW[screen] || null;
    for (const [viewId, tabId] of APP_VIEWS) {
      const section = doc.getElementById(viewId);
      if (section && viewId !== activeView) section.setAttribute('hidden', '');
      const tab = doc.getElementById(tabId);
      if (tab) tab.setAttribute('aria-current', viewId === activeView ? 'page' : 'false');
    }
    if (screen !== 'backup') {
      const panel = doc.getElementById('backupControls');
      if (panel && !panel.hidden) {
        panel.setAttribute('hidden', '');
        doc.getElementById('backupControlsToggle')?.setAttribute('aria-expanded', 'false');
      }
    }
    // Mirror switchView()'s mobile mapping so Back/hash navigation cannot
    // leave a stale bottom-nav highlight either.
    const mobileKey = screen === HOME ? 'home'
      : screen === 'customers' ? 'customers'
      : screen === 'transactions' ? 'collection'
      : SCREEN_VIEW[screen] === 'billingReportsView' ? 'reports'
      : 'more';
    doc.querySelectorAll('[data-mobile-nav]').forEach(button => {
      button.setAttribute('aria-current', button.getAttribute('data-mobile-nav') === mobileKey ? 'page' : 'false');
    });
  }

  function updateNavActive(activeScreen) {
    const targets = doc.querySelectorAll('[data-nav-target]');
    targets.forEach(btn => {
      const target = btn.getAttribute('data-nav-target');
      btn.setAttribute('aria-current', target === activeScreen ? 'page' : 'false');
    });
  }

  function ensureViewVisible(screen) {
    if (screen === 'backup') {
      doc.getElementById('backupControls')?.removeAttribute('hidden');
      return;
    }
    if (screen === 'assistant') {
      // Pucho + Profile Header Polish — the panel is collapsed by default,
      // so the assistant route expands it; otherwise the input the route
      // focuses (and the chips) would stay hidden inside the collapsed body.
      if (typeof win.expandOwnerCommandCenter === 'function') win.expandOwnerCommandCenter();
      return;
    }
    if (screen === 'easypaisa') {
      doc.getElementById('easypaisaView')?.removeAttribute('hidden');
      return;
    }
    const spec = SCREENS[screen];
    if (!spec) return;
    const section = doc.getElementById(spec.view);
    // Telemetry Lab: a tab-less route whose view is analyticsView (the Lab
    // panel) falls back to the Analytics view-tab, mirroring the
    // billingReportsView fallback above.
    const tabId = spec.tab || (spec.view === 'billingReportsView' ? 'showReportsButton' : spec.view === 'analyticsView' ? 'showAnalyticsButton' : null);
    if (section && section.hidden && tabId) {
      // Ask the app to switch (renders the view); our click listener ignores it while applying.
      applying = true;
      try { doc.getElementById(tabId)?.click(); } finally { applying = false; }
    }
  }

  function apply(screen, { anchor = null, scroll = true } = {}) {
    if (screen === 'field-tools') {
      openFieldToolsModal();
      updateNavActive('field-tools');
      return;
    }
    // Plan B — every screen switch shows the shell loading state, and it
    // is always cleared: on the next animation frame after apply, or by
    // the watchdog in createShellLoadingState if that frame never comes.
    beginShellLoading();
    // Load phase-4: a lazy screen hydrates async while the header and
    // shell render immediately (fail-open). The tab/anchor the route
    // asked for is replayed after hydration — deep links to
    // #/diagnostics-lab land on Tab 5, not Tab 1 — and the race token
    // stops a late fragment re-applying a screen already left.
    const lazyName = lazyViewNameForScreen(screen);
    if (lazyName && !lazyHydrated(lazyName)) {
      const token = ++lazyNavToken;
      pendingLazyReplay = { screen, analyticsTab: SCREENS[screen]?.analyticsTab ?? null, anchor };
      ensureLazyView(lazyName).then(ok => {
        if (ok && token === lazyNavToken) replayLazy();
      });
    }
    const finishLoading = () => endShellLoading();
    if (typeof win.requestAnimationFrame === 'function') win.requestAnimationFrame(finishLoading);
    else finishLoading();
    const isHome = screen === HOME;
    if (!isHome) {
      ensureViewVisible(screen);
    } else {
      doc.getElementById('customersView')?.setAttribute('hidden', '');
    }
    syncViewState(screen);
    // Area Analytics 4-tab: a route that names an analytics tab (the
    // analytics route names Tab 1, the diagnostics-lab route Tab 5)
    // activates it through the app's window.setAnalyticsTab global, so
    // the route lands on the tab its content lives in. The tab choice
    // persists in the app, so a later render keeps it.
    const screenSpec = SCREENS[screen];
    if (screenSpec && screenSpec.analyticsTab && typeof win.setAnalyticsTab === 'function') {
      win.setAnalyticsTab(screenSpec.analyticsTab);
    }
    // Reports Tab: the bills / recovery / alerts routes force the Status
    // tab through the app's window.setReportsTab global (same pattern as
    // the analyticsTab block above), so the route lands on the tab its
    // content lives in. Forcing Status alone is not enough — the
    // wrapper-aware Issue-287 rules in styles.css do the hiding.
    if (screenSpec && screenSpec.reportsTab && typeof win.setReportsTab === 'function') {
      win.setReportsTab(screenSpec.reportsTab);
    }
    current = screen;
    body.dataset.screen = screen;
    header.dataset.screen = screen;
    // #287: Bills / Monthly Report / Dues Recovery / Smart Alerts share one view
    // element, but each screen shows only its own sections (CSS keys off this
    // attribute; nothing is removed from the DOM).
    const reportsView = doc.getElementById('billingReportsView');
    if (reportsView) {
      if (screen === 'bills' || screen === 'reports' || screen === 'recovery' || screen === 'alerts') reportsView.dataset.reportScreen = screen;
      else delete reportsView.dataset.reportScreen;
    }
    body.classList.toggle('sr-screen-mode', !isHome);
    header.hidden = isHome;
    updateNavActive(screen);
    if (screen === 'backup') {
      doc.getElementById('backupControls')?.removeAttribute('hidden');
    }
    if (screen === 'easypaisa') {
      doc.getElementById('easypaisaView')?.removeAttribute('hidden');
    } else {
      doc.getElementById('easypaisaView')?.setAttribute('hidden', '');
    }
    if (!isHome) {
      // Plan B — the header is rendered from the one contract, never from
      // a second copy of the titles: headerSpecForScreen already applies
      // the Bills language override, so there is no separate Bills block.
      const spec = headerSpecForScreen(screen);
      if (spec) {
        titleEl.textContent = spec.title;
        // Home Budget 5 polishes (D1): the 36px 🏠 badge beside the title.
        // Only homeBudget carries a badge; every other screen keeps the
        // badge hidden, so the header contract is unchanged elsewhere.
        if (badgeEl) {
          badgeEl.textContent = spec.badge || '';
          badgeEl.hidden = !spec.badge;
        }
        subtitleEl.textContent = spec.subtitle || '';
        // Area Analytics screen polish: analytics hides its Home back
        // button (Home is in the bottom nav) — the per-screen exception
        // to the Plan B one-header contract; every other screen keeps it.
        backBtn.hidden = !spec.hasBack;
        if (spec.actionLabel) {
          actionBtn.hidden = false;
          actionBtn.textContent = spec.actionLabel;
          actionBtn.dataset.screenAction = screen;
        } else {
          actionBtn.hidden = true;
        }
        doc.title = `${spec.title} · Shahdara ISP Billing`;
      }
    } else {
      doc.title = 'Shahdara ISP Billing';
    }
    if (!scroll) return;
    win.requestAnimationFrame(() => {
      instantTop();
    });
  }

  function navigate(intent, hashBefore) {
    if (intent.modal || intent.screen === 'field-tools') {
      const url = routeHash('field-tools');
      if (win.location.hash !== url) nativePush({ ...(history.state || {}), screen: 'field-tools' }, '', url);
      openFieldToolsModal();
      return;
    }
    const url = routeHash(intent.screen);
    const changedByApp = win.location.hash !== hashBefore;
    if (win.location.hash !== url) {
      const state = { ...(history.state || {}), screen: intent.screen };
      if (changedByApp) nativeReplace(state, '', url); else nativePush(state, '', url);
    }
    apply(intent.screen, { anchor: intent.anchor });
  }

  // Observe navigation clicks before the app's handlers run, finish after them.
  doc.addEventListener('click', event => {
    if (applying) return;
    const intent = intentForElement(event.target);
    if (!intent) return;
    const hashBefore = win.location.hash;
    pendingIntent = intent;
    win.setTimeout(() => {
      pendingIntent = null;
      navigate(intent, hashBefore);
    }, 0);
  }, true);

  // Navigation the app performs on its own (keyboard shortcuts, search results, customer links).
  history.pushState = function pushState(state, title, url) {
    if (applying) return;
    const target = url != null && String(url).includes('#') ? String(url).slice(String(url).indexOf('#')) : '';
    if (target && isCollectHash(target)) return collect.push(state);
    const useReplace = Boolean(history.state && history.state.modalDialogId);
    const result = useReplace ? nativeReplace(state, title, url) : nativePush(state, title, url);
    if (!pendingIntent && !applying && url != null) {
      const route = parseRoute(String(url).includes('#') ? String(url).slice(String(url).indexOf('#')) : '');
      if (route && route.screen !== HOME) {
        if (!route.customer) nativeReplace({ ...(state || {}), screen: route.screen }, '', routeHash(route.screen));
        apply(route.screen, { scroll: !route.customer });
      }
    }
    return result;
  };

  const collect = setupCollectRoute({ doc, win, nativePush, nativeReplace });

  const onHistory = () => {
    const route = parseRoute(win.location.hash);
    if (!route) return; // e.g. #quick-collect deep links are handled by the app
    apply(route.screen, { scroll: !route.customer });
  };
  win.addEventListener('popstate', onHistory);
  win.addEventListener('hashchange', onHistory);

  // Initial route (deep link / reload). Normalise legacy #customers to #/customers.
  const initial = parseRoute(win.location.hash);
  if (initial && initial.screen !== HOME && !initial.customer && win.location.hash !== routeHash(initial.screen)) {
    nativeReplace({ ...(history.state || {}), screen: initial.screen }, '', routeHash(initial.screen));
  }
  apply(initial ? initial.screen : HOME, { scroll: Boolean(initial && initial.screen !== HOME && !initial.customer) });

  // Urdu phase 4: re-apply the Bills screen header when the language changes.
  win.addEventListener('shahdara:language-change', () => {
    if (current !== 'bills') return;
    const spec = headerSpecForScreen('bills');
    if (!spec) return;
    titleEl.textContent = spec.title;
    subtitleEl.textContent = spec.subtitle;
    if (!actionBtn.hidden && spec.actionLabel) actionBtn.textContent = spec.actionLabel;
    doc.title = `${spec.title} · Shahdara ISP Billing`;
  });

  return {
    get current() { return current; },
    collect,
    go(screen) { if (screen === HOME || SCREENS[screen]) navigate({ screen }, win.location.hash); }
  };
}

/**
 * Quick Collect as a history route (#263). Watches the #quickCollectModal `open` attribute,
 * so every way of opening it (bottom-bar Collect, Home tiles, customer "Collect", shortcuts)
 * and closing it (×, Esc, backdrop tap, Bulk Collect taking over) stays in sync with history.
 */
export function setupCollectRoute({ doc, win, nativePush, nativeReplace }) {
  const history = win.history;
  const modal = () => doc.getElementById('quickCollectModal');
  const controller = () => win.quickCollectModalController;
  const hash = () => win.location.hash;
  let openTimer = null;

  function push(state) {
    const from = hash();
    if (isCollectHash(from)) {
      if (from !== COLLECT_HASH) nativeReplace({ ...(history.state || {}), ...(state || {}), collect: true }, '', COLLECT_HASH);
      return undefined;
    }
    return nativePush({ ...(state || {}), collect: true, collectFrom: from || '#/home' }, '', COLLECT_HASH);
  }

  function openSheet(tries = 0, customerId = undefined) {
    win.clearTimeout(openTimer);
    const m = modal();
    if (!isCollectHash(hash()) || m?.open) return;
    const ctl = controller();
    // A #quick-collect/<id> deep link preselects that customer (payment step).
    const targetId = customerId ?? quickCollectCustomerIdFromHash(hash()) ?? undefined;
    if (ctl?.open) { ctl.open(targetId); return; }
    // The controller is set up by app.js after start-up; a deep link can arrive first.
    if (tries < 50) openTimer = win.setTimeout(() => openSheet(tries + 1, targetId), 100);
  }

  function onOpened() {
    if (!isCollectHash(hash())) push(null);
    else if (hash() !== COLLECT_HASH) nativeReplace({ ...(history.state || {}), collect: true }, '', COLLECT_HASH);
  }

  let leaving = false; // a history.back() off #/collect is in flight
  let skipOpen = false; // the next arrival on #/collect should step past it (Bulk × closes both)
  function leave() {
    if (history.state?.collect && history.state.collectFrom) { leaving = true; history.back(); } // back to the screen underneath
    else nativeReplace({ ...(history.state || {}), collect: false }, '', '#/home'); // opened by deep link
  }

  function onClosed() {
    // Defer: Bulk Collect closes this sheet and pushes #/bulk-collect in the same task.
    win.setTimeout(() => {
      if (modal()?.open || !isCollectHash(hash()) || leaving) return;
      leave();
    }, 0);
  }

  function sync() {
    const m = modal();
    if (isCollectHash(hash())) {
      if (leaving) return;
      if (skipOpen) { skipOpen = false; leave(); return; }
      openSheet();
      return;
    }
    leaving = false;
    if (m?.open) {
      if (controller()?.close) controller().close();
      else { try { m.close(); } catch { m.removeAttribute('open'); } }
    }
  }

  let observed = null;
  function observe() {
    const m = modal();
    if (!m || m === observed || typeof win.MutationObserver === 'undefined') return Boolean(m);
    observed = m;
    let wasOpen = m.open;
    new win.MutationObserver(() => {
      if (m.open === wasOpen) return;
      wasOpen = m.open;
      if (m.open) onOpened(); else onClosed();
    }).observe(m, { attributes: true, attributeFilter: ['open'] });
    return true;
  }
  if (!observe()) {
    // Quick Collect's dialog may be injected later.
    const bodyObserver = new win.MutationObserver(() => { if (observe()) bodyObserver.disconnect(); });
    bodyObserver.observe(doc.body, { childList: true, subtree: true });
  }

  win.addEventListener('popstate', sync);
  win.addEventListener('hashchange', sync);
  if (isCollectHash(hash())) {
    // Capture a deep link's customer id before its history entry is normalised
    // to #/collect (the id is not part of the canonical route).
    const deepLinkCustomerId = quickCollectCustomerIdFromHash(hash()) ?? undefined;
    if (hash() !== COLLECT_HASH) nativeReplace({ ...(history.state || {}), collect: true }, '', COLLECT_HASH);
    win.setTimeout(() => openSheet(0, deepLinkCustomerId), 0);
  }
  return { push, open: () => { if (!isCollectHash(hash())) push(null); openSheet(); }, sync, skipNextOpen: () => { skipOpen = true; } };
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.screenRouter = setupScreenRouter();
}
