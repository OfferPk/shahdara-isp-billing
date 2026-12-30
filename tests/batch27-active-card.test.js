import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Batch27 Dashboard (Chief, 2026-12-30): blue Active Subscribers
// card phone par tang tha — title harf harf toot raha tha, number
// do satron mein, detail tang, khaali jagah zyada. Qaida pin hai:
// card poori chauraai, title ek satar, number ek satar, detail
// saaf, padding Cash in Hand wali. Style module-inject hai,
// dashboard.css achhoota hai. Pattern-fake number hi istemal hota
// hai — asal screenshot number test mein kabhi nahi.
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const moduleSource = readFileSync(
  new URL('../dashboard-install-pending.js', import.meta.url), 'utf8');

function activeCardHtml() {
  const start = index.indexOf('id="kpiCardActive"');
  assert.ok(start >= 0, 'blue card maujood hai');
  return index.slice(index.lastIndexOf('<div', start), start + 1600);
}

test('batch27 active card: inline tangi wala grid-column gaya, ids barqarar', () => {
  const card = activeCardHtml();
  assert.ok(!card.includes('grid-column:auto'),
    'inline grid-column card ko aadhi chauraai mein rok raha tha');
  assert.ok(card.includes('flex-direction:column'));
  assert.ok(card.includes('justify-content:center'));
  for (const id of [
    'dashboardActiveCustomers', 'dashboardActiveCustomersPeriod', 'kpiActiveBarFill'
  ]) {
    assert.ok(card.includes(`id="${id}"`), `id barqarar: ${id}`);
  }
  assert.ok(card.includes('data-i18n="dash_card_active"'), 'title i18n barqarar');
  // Number ek satar: inline nowrap pin hai.
  const valueTag = card.slice(card.indexOf('id="dashboardActiveCustomers"'));
  assert.ok(valueTag.includes('white-space:nowrap'), 'number nowrap hai');
});

test('batch27 active card: module-inject style title/number wrap qaida pin karta hai', () => {
  const start = moduleSource.indexOf("style.id = 'batch27-active-card'");
  assert.ok(start >= 0, 'batch27 style inject maujood hai');
  const style = moduleSource.slice(start, start + 1800);
  // Phone par poori chauraai, Cash in Hand wali padding.
  assert.ok(style.includes('@media (max-width:899px)'));
  assert.ok(style.includes(
    '#kpiCardActive.home-kpi-card.kpi-card-active{grid-column:1/-1;'
    + 'padding:10px 12px;padding-inline-end:12px;'));
  // Title ek satar, lafz kabhi nahi tootta.
  assert.ok(style.includes(
    '#kpiCardActive .home-kpi-label{white-space:nowrap;overflow:visible;'
    + 'text-overflow:clip;overflow-wrap:normal;word-break:normal;'));
  // Number ek satar, lafz kabhi nahi tootta.
  assert.ok(style.includes(
    '#kpiCardActive .home-kpi-val{white-space:nowrap;overflow:visible;'
    + 'text-overflow:clip;overflow-wrap:normal;word-break:normal}'));
  // Detail poori chauraai mein saaf, lafz ke darmiyan nahi tootti.
  assert.ok(style.includes(
    '#kpiCardActive .home-kpi-sub{white-space:normal;overflow:visible;'
    + 'text-overflow:clip;overflow-wrap:break-word;word-break:normal;'));
  assert.ok(style.includes(
    '#kpiCardActive .home-kpi-strip-right{align-items:flex-start;'
    + 'text-align:start;'));
  // Tangi wali overflow-wrap:anywhere is card par nahi hai.
  assert.ok(!style.includes('overflow-wrap:anywhere'),
    'title/number tornay wali anywhere wrap wapas nahi aayi');
  // Cash in Hand card ki padding bhi 10px 12px hai — unchaai barabar.
  const cashStart = index.indexOf('id="kpiCardCash"');
  assert.ok(cashStart >= 0);
  assert.ok(index.slice(cashStart, cashStart + 500).includes('padding:10px 12px'),
    'Cash in Hand padding 10px 12px hai');
});
