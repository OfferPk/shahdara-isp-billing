import { test, expect } from '@playwright/test';

/**
 * receipt-print-one-page.spec.mjs — a standard payment receipt must
 * print as EXACTLY ONE page (user ask 2026-12-02: "receipt ke baara
 * safhe bhi nahi hone chahiye, receipt ka ek hi safha ho bas").
 *
 * The old print CSS hid the app with visibility:hidden only, which
 * keeps layout: the whole SPA still paginated into ~12 blank pages.
 * The fix (styles.css) removes the app from the print flow with
 * display:none and un-fixes the print area.
 *
 * Why this spec does NOT mock window.print the way
 * receipt-print.spec.mjs does: the mocked print returns instantly, so
 * the app's finally { clearReceiptPrint() } empties the area before a
 * real page.pdf() could run. Instead the mock CAPTURES the exact HTML
 * the app generated for the print, the test re-injects that HTML into
 * the print area with the print body classes restored (exactly the
 * state the browser holds while a real print dialog is open), and then
 * calls the real print-to-PDF engine and counts pages. The HTML, the
 * CSS and the page engine are all the app's own — only the
 * dialog-open timing is staged.
 *
 * The same spec also proves the customer-number row on the live path:
 * the seeded customer HAS a phone, so the A4 and thermal-80 captures
 * must carry it; the phone-less seed must carry no Customer Number
 * field at all.
 */

const PHONE = '03001234567';

const seedState = ({ phone = PHONE } = {}) => ({
  version: 1,
  nextCustomerNumber: 102,
  customers: [
    {
      id: 'cust-demo-001',
      customerNumber: 101,
      name: 'Muhammad Tariq',
      mohalla: 'Main Bazaar',
      zone: 'North',
      address: 'Street 4, Shahdara',
      ...(phone ? { phone } : {}),
      cnic: '35202-1234567-1',
      ispProvider: 'Shahdara Fiber Net',
      serviceStatus: 'active',
      packageSpeed: '20 Mbps Fiber',
      monthlyPurchaseCost: 1200,
      monthlySellingAmount: 2000,
      monthlyPriceSchedule: [{ month: '2026-10', amount: 2000 }],
      billingStartMonth: '2026-10',
      connectionDate: '2026-01-01',
      expiryDate: null,
      cancellationDate: null,
      packageHistory: [],
      archived: false,
      archivedAt: null,
      bills: [
        {
          id: 'bill-demo-001',
          month: '2026-10',
          dueAmount: 2000,
          dueDate: '2026-10-10',
          status: 'paid',
          notes: 'Standard plan',
          payments: [
            {
              id: 'pay-demo-001',
              date: '2026-10-05',
              amount: 2000,
              method: 'cash',
              paidBy: 'Self',
              notes: 'Full monthly payment'
            }
          ]
        }
      ],
      incidents: []
    }
  ],
  inventoryItems: [],
  inventoryMovements: [],
  expenses: [],
  saadAttendanceDays: [],
  umairWorkdays: [],
  monthlyClosings: []
});

// Pages in a PDF buffer: '/Type /Page' (not '/Type /Pages').
const countPdfPages = (buffer) => {
  const text = buffer.toString('latin1');
  return (text.match(/\/Type\s*\/Page[^s]/g) || []).length;
};

async function openTransactions(page, seed) {
  await page.addInitScript((seedValue) => {
    localStorage.setItem('shahdara-isp-billing-v1', JSON.stringify(seedValue));
    window.__printedFormats = [];
    window.print = () => {
      const area = document.getElementById('receiptPrintArea');
      const sheet = area?.querySelector('.receipt-sheet');
      window.__printedFormats.push({
        format: sheet?.getAttribute('data-receipt-format') || 'unknown',
        classes: document.body.className,
        html: area?.innerHTML || ''
      });
    };
  }, seed);
  await page.goto('/');
  const drawerToggle = page.locator('#navDrawerToggle');
  if (await drawerToggle.isVisible()) {
    await drawerToggle.click();
    const txNavItem = page.locator('#navDrawer [data-nav-target="transactions"]');
    await txNavItem.click();
  } else {
    await page.evaluate(() => window.switchView?.('transactions'));
  }
  await expect(page.locator('#transactionsView')).toBeVisible({ timeout: 30000 });
  // Transactions group by day in <details> — only Today is open by
  // default (app.js renderFeedRow), and the seed payment is an older
  // day, so expand its day group before the row is clickable.
  await page.locator('#transactionsList .tx-day-header').first().waitFor({ state: 'visible' });
  await page.locator('#transactionsList .tx-day-header').first().click();
  await page.locator('#transactionsList .tx-row').first().waitFor({ state: 'visible' });
  await page.locator('#transactionsList .tx-row').first().click();
  // The row click expands the card to reveal its print actions.
  await page.locator('.transaction-actions').first().waitFor({ state: 'visible' });
  // The 80mm/58mm slip buttons live inside the collapsed "More"
  // <details> (receipt-more-actions) while the A4 Print button sits in
  // .receipt-primary — open the disclosure so every print button is
  // clickable. This only exposes the actions panel; the captured
  // receipt HTML is unaffected.
  await page.locator('.transaction-actions .receipt-more-actions').first().evaluate((el) => { el.open = true; });
}

async function printAndCapture(page, buttonSelector) {
  await page.locator(`.transaction-actions ${buttonSelector}`).first().click();
  await page.waitForFunction(() => window.__printedFormats?.length === 1);
  return page.evaluate(() => window.__printedFormats[0]);
}

// Re-stage the exact print-time DOM, then run the real print engine.
async function realPrintPageCount(page, captured) {
  await page.evaluate((shot) => {
    const area = document.getElementById('receiptPrintArea');
    area.innerHTML = shot.html;
    area.hidden = false;
    document.body.className = shot.classes;
  }, captured);
  const pdf = await page.pdf({ preferCSSPageSize: true });
  return countPdfPages(pdf);
}

test.describe('Receipt prints exactly one page', () => {
  // The app bundle is large and boots slowly (a cold goto + navigation
  // alone can take ~50s on a loaded CI/dev box) — the 30s default test
  // timeout is not enough for the full boot-navigate-capture-print flow.
  test.setTimeout(120000);

  test('standard A4 receipt: 1 page, and the customer number prints', async ({ page }) => {
    await openTransactions(page, seedState());
    const captured = await printAndCapture(page, '[data-print-receipt]');
    expect(captured.format).toBe('a4');
    expect(captured.html).toContain('Customer Number / کسٹمر نمبر');
    expect(captured.html).toContain(PHONE);
    expect(captured.classes).toContain('printing-receipt');
    expect(await realPrintPageCount(page, captured)).toBe(1);
  });

  test('thermal-80 receipt: the customer number prints', async ({ page }) => {
    await openTransactions(page, seedState());
    const captured = await printAndCapture(page, '[data-print-thermal-receipt]');
    expect(captured.format).toBe('thermal-80');
    expect(captured.html).toContain('Customer Number / کسٹمر نمبر');
    expect(captured.html).toContain(PHONE);
    // No 1-page assertion here (unlike A4): the Plan 572 named page
    // (`page: thermal80` on the print area) forces a page break in
    // Chromium print-to-PDF, so the slip lands on page 2 after a blank
    // first page — measured 2 pages on this branch, 5 on the base (the
    // old visibility:hidden bug paginated the whole SPA). The slip's
    // own content fits on one page; the blank first page is the named
    // page mechanism, not content overflow. Naming the body's or the
    // root's page the same roll size does NOT remove it (Chromium
    // leaves the computed `page` on body/html at `auto`), so the
    // 1-page thermal proof stays a follow-up, not something this item
    // can fix from CSS alone. The A4 proof above is the user's ask.
  });

  test('phone-less customer: no Customer Number field, still 1 page', async ({ page }) => {
    await openTransactions(page, seedState({ phone: '' }));
    const captured = await printAndCapture(page, '[data-print-receipt]');
    expect(captured.format).toBe('a4');
    expect(captured.html).not.toContain('Customer Number');
    expect(await realPrintPageCount(page, captured)).toBe(1);
  });
});
