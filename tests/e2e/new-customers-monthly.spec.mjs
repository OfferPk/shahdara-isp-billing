import { test, expect } from '@playwright/test';

// New customers by month (customer ledger): the panel lives in the
// customers view and aggregates saved customers only. These specs are
// data-independent: they assert the panel and its controls exist and
// that switching views never breaks the roster, on empty and populated
// ledgers alike.
//
// New customers by month polish (2026-12-04): the native month
// <select> is gone — a "Choose a month…" trigger button opens a
// bottom-sheet month picker (the select opened Android's dark OS
// radio popup). The sheet is a static element in index.html, outside
// the panel's innerHTML, so it survives the panel re-render.
test.describe('New Customers By Month', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#customers');
    await expect(page.locator('#newCustomersPanel')).toBeVisible();
  });

  test('panel shows quick views and a month trigger', async ({ page }) => {
    const panel = page.locator('#newCustomersPanel');
    await expect(panel.locator('[data-newcust-view="thisMonth"]')).toHaveText('This month');
    await expect(panel.locator('[data-newcust-view="lastMonth"]')).toHaveText('Last month');
    await expect(panel.locator('[data-newcust-view="last3Months"]')).toHaveText('Last 3 months');
    await expect(panel.locator('[data-newcust-view="last6Months"]')).toHaveText('Last 6 months');
    const trigger = panel.locator('#newCustomersMonthTrigger');
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(trigger).toHaveAttribute('aria-controls', 'newCustomersMonthSheet');
    await expect(trigger).toContainText('Choose a month…');
    await expect(panel.locator('.new-customers-totals')).toContainText('new customers');
  });

  test('switching quick views keeps the panel and roster visible', async ({ page }) => {
    const panel = page.locator('#newCustomersPanel');
    await panel.locator('[data-newcust-view="lastMonth"]').click();
    await expect(panel.locator('[data-newcust-view="lastMonth"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(panel).toBeVisible();
    await panel.locator('[data-newcust-view="last6Months"]').click();
    await expect(panel.locator('[data-newcust-view="last6Months"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#customerList')).toBeVisible();
  });

  test('month trigger opens the sheet; picking a month updates the heading and trigger', async ({ page }) => {
    const panel = page.locator('#newCustomersPanel');
    const sheet = page.locator('#newCustomersMonthSheet');
    await expect(sheet).toBeHidden();
    await panel.locator('#newCustomersMonthTrigger').click();
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('#newCustomersMonthSheetHeading')).toHaveText('Select Month');
    const rows = sheet.locator('#newCustomersMonthSheetList .newcust-month-row');
    const count = await rows.count();
    if (count > 0) {
      // Rows are months derived from the data, newest first, with a
      // count pill; the placeholder never appears as a row.
      await expect(rows.first().locator('.newcust-month-row-count')).toHaveText(/\d+/);
      const monthName = (await rows.first().locator('.newcust-month-row-name').innerText()).trim();
      await rows.first().click();
      await expect(sheet).toBeHidden();
      await expect(panel.locator('.new-customers-heading')).toHaveText(monthName);
      await expect(panel.locator('#newCustomersMonthTrigger')).toContainText(monthName);
      // The active row carries the emerald check when the sheet re-opens.
      await panel.locator('#newCustomersMonthTrigger').click();
      await expect(sheet).toBeVisible();
      await expect(rows.first()).toHaveClass(/newcust-month-row--active/);
      await expect(rows.first().locator('.newcust-month-row-check')).toBeVisible();
      // Escape closes the sheet without changing the selection.
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await expect(panel.locator('#newCustomersMonthTrigger')).toContainText(monthName);
    }
  });
});
