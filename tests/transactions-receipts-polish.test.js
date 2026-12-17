// Transactions & Recent Receipts Polish (user spec 2026-11-13 ~16:32 PKT):
// (1) the 24 leaked cards are gone from the Transactions screen (SCTI
// move — verify-only here); (2) one unified search bar, count + ℹ️ on
// one row, filtered total on the count line; (3) pill strip clearance,
// finder follows the pill, Show More (25/page); (4) compact
// color-coded receipt cards — nowrap receipt-ID badge, method pill,
// 3-column actions; (5) ^ FAB opacity 0.85 + hide-while-scrolling
// (Phase 1 D9 — supersedes the §5 idle-hide; Pucho owns geometry).
// Fixtures are generic placeholders only — no real customer data from
// any screenshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const html = read('index.html');
const app = read('app.js');
const styles = read('styles.css');
const navCss = read('nav.css');
const navJs = read('nav.js');
const routerCss = read('screen-router.css');
const darkCss = read('dark-contrast.css');

test('transactions screen: the count line is the first content in the view, before the search bar', () => {
  // §1 acceptance: the count line immediately follows the header card
  // in DOM order — the count lives in the heading, ahead of the
  // unified search and the pills.
  assert.ok(html.indexOf('id="transactionsCount"') < html.indexOf('id="transactionLiveSearch"'), 'count precedes the search bar');
  assert.ok(html.indexOf('id="transactionLiveSearch"') < html.indexOf('class="tx-quick-pills"'), 'search precedes the pills');
  // The in-view articles (QC-5/6, shop settlement, install tracker,
  // wallet ledger, suspense) belong to the Collect tab by design —
  // they stay, inside #transactionsView, after the finder.
  const viewOpen = html.indexOf('id="transactionsView"');
  for (const card of ['qc5-field-recovery-card', 'qc6-collection-insights-card', 'summary-shop-settlement', 'summary-install-tracker', 'summary-wallet-ledger', 'summary-suspense-payments']) {
    assert.ok(html.indexOf(card) > viewOpen, `${card} still lives inside #transactionsView`);
  }
  // The dead recovery hide rule is gone (SCTI move fixed the mount).
  assert.ok(!routerCss.includes('body[data-screen="recovery"] main > article.summary-card{display:none}'), 'dead recovery hide rule is gone');
});

test('transactions header: count and help button share one row', () => {
  assert.ok(html.includes('class="transactions-count-row"'), 'count row wrapper exists');
  const wrapAt = html.indexOf('class="transactions-count-row"');
  assert.ok(wrapAt < html.indexOf('id="transactionsCount"'), 'count sits inside the row');
  assert.ok(html.indexOf('id="transactionsCount"') < html.indexOf('data-help="correct_payment"'), 'help button follows the count in the same row');
  assert.ok(styles.includes('.transactions-count-row { display: flex;'), 'count row is a flex row');
});

test('finder follows the active pill and pages at 25 per page', () => {
  assert.ok(app.includes('function renderReceiptFinder(filteredList)'), 'finder takes the filtered list');
  assert.ok(app.includes('renderReceiptFinder(transactions);'), 'renderTransactions passes its filtered list');
  assert.ok(app.includes('let receiptFinderShown = 25;'), 'finder page state starts at 25');
  assert.ok(app.includes('receiptFinderShown += 25;'), 'Show More adds 25');
  assert.ok(html.includes('id="receiptFinderShowMore"'), 'Show More button exists');
  assert.ok(app.includes("t('receipt_finder_recent', null, { shown, total:"), 'recent count line names shown + total');
  assert.ok(app.includes("t('receipt_finder_more', null, { shown, total:"), 'search count line names shown + total');
  // receipt-finder.js stays pure: its 10/20 caps are findReceipts
  // defaults, and the paging lives in app.js.
  assert.ok(app.includes('recentLimit: receiptFinderShown, searchLimit: receiptFinderShown'), 'paging passes explicit limits to findReceipts');
});

test('finder rows: nowrap receipt-ID badge, method pill, 3-column actions', () => {
  assert.ok(app.includes('class="receipt-finder-receipt-id"'), 'receipt ID is wrapped in its badge span');
  assert.ok(styles.includes('.receipt-finder-receipt-id { white-space: nowrap;'), 'badge never breaks mid-token');
  assert.ok(styles.includes('font-family: ui-monospace,'), 'badge is monospace');
  assert.ok(app.includes('class="method-chip ${receiptFinderMethodChipClass(transaction.method)}"'), 'method pill reuses .method-chip');
  assert.ok(styles.includes('.receipt-finder-actions { flex: 1 1 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));'), 'actions are one 3-column grid row');
  assert.ok(app.includes("t('receipt_finder_open_short')"), 'Open uses its short label');
  assert.ok(app.includes("draftLabel: t('receipt_finder_whatsapp_short')"), 'WhatsApp uses its short label');
  assert.ok(app.includes("t('receipt_finder_png_short')"), 'PNG uses its short label');
  assert.ok(styles.includes('.receipt-finder-actions .receipt-network-note { display: none; }'), 'network note hides in the finder row');
});

test('count line carries the filtered total from the same summary object', () => {
  assert.ok(app.includes("$('#transactionsCount').textContent"), 'count writer exists');
  assert.ok(app.includes('• ${formatAmount(summary.totalAmount)}'), 'count line appends the summary total');
  // The summary is computed before the count writer reads it, and the
  // summary bar below reads the same object — the two totals agree.
  assert.ok(app.indexOf('const summary = calculateTransactionSummary(transactions);') < app.indexOf("$('#transactionsCount').textContent"), 'summary is computed before the count writer');
});

test('scroll-top FAB: hide-while-scrolling + ~1s idle-show, and the >400px threshold is unchanged', () => {
  // Phase 1 (D9 — supersedes this file's §5 idle-hide): the FAB hides
  // AT ONCE on a scroll event and comes back ~1s after the last one.
  // The old 2s idle-hide scheduler is gone — it hid the button AFTER
  // scrolling stopped, which is the opposite of what the operator
  // needs: the fixed FAB covered the Profile button of cards sliding
  // past it while it was visible.
  assert.ok(navJs.includes('btn.hidden = true;'), 'the scroll listener hides the button at once');
  assert.ok(navJs.includes('}, 1000);'), 'the idle-show interval is ~1s');
  assert.ok(!navJs.includes('scheduleIdleHide'), 'the old idle-hide scheduler is gone');
  assert.ok(navJs.includes('scrollY > 400'), '>400px appearance threshold is unchanged');
  assert.match(navCss, /\.scroll-top-button\.is-visible\s*\{[^}]*opacity:\s*0\.85/, 'visible button is semi-transparent');
});

test('finder + history rows: dark twin replaces the white card (December item22 fix 1)', () => {
  // The light rows ride var(--color-neutral-0) (#ffffff, never flips);
  // inherited text flips light in dark mode, so name/amount were
  // ~1.14:1 and meta ~2.69:1 on the white card. The dark twin in
  // dark-contrast.css must carry both rows on the house dark surface
  // with explicit ink/muted tokens — no new hex, no important flag
  // (the dark-contrast important census is pinned elsewhere).
  assert.match(styles, /\.receipt-finder-row \{[^}]*background: var\(--color-neutral-0\)/, 'light finder row stays neutral-0');
  assert.match(styles, /\.receipt-history-row \{[^}]*background: var\(--color-neutral-0\)/, 'light history row stays neutral-0');
  const rowRule = darkCss.match(/\[data-theme="dark"\] :is\(\.receipt-finder-row, \.receipt-history-row\) \{([^}]*)\}/);
  assert.ok(rowRule, 'dark row rule exists for both rows');
  assert.match(rowRule[1], /background: var\(--dk-surface\)/, 'dark rows ride --dk-surface');
  assert.match(rowRule[1], /border-color: var\(--dk-line\)/, 'dark rows ride --dk-line border');
  assert.match(rowRule[1], /color: var\(--dk-ink\)/, 'dark row text rides --dk-ink');
  assert.ok(!rowRule[1].includes('!important'), 'no important flag spent');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(rowRule[1]), 'no new hex literal');
  const metaRule = darkCss.match(/\[data-theme="dark"\] :is\(\.receipt-finder-meta, \.receipt-history-meta\) \{([^}]*)\}/);
  assert.ok(metaRule, 'dark meta rule exists for both rows');
  assert.match(metaRule[1], /color: var\(--dk-muted\)/, 'dark meta rides --dk-muted');
});
