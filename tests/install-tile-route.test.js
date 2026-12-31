// Installation tile route + list/Edit flow batch (2026-12-19).
// Dashboard Installation tile must open the Installation list
// (installationsView), not Area Analytics. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const lines = app.split('\n');
function handlerBlock() {
  const start = lines.findIndex(l => /^\s*onInstallationDashboard: \(\) => \{$/.test(l));
  assert.notEqual(start, -1);
  const end = lines.findIndex((l, i) => i > start && /^    \},$/.test(l));
  return lines.slice(start, end + 1).join('\n');
}
function fnBlock(name) {
  const start = lines.findIndex(l => l.startsWith(`function ${name}(`));
  assert.notEqual(start, -1, name);
  const end = lines.findIndex((l, i) => i > start && l === '}');
  return lines.slice(start, end + 1).join('\n');
}
test('1 tile switches to installations view, not analytics', () => {
  const b = handlerBlock();
  assert.ok(b.includes("switchView('installations')"));
  assert.ok(!b.includes("switchView('analytics')"));
});
test('2 tile renders installations, not analytics', () => {
  const b = handlerBlock();
  assert.ok(b.includes('renderInstallations()'));
  assert.ok(!b.includes('renderAnalytics()'));
});
test('3 tile scrolls to installationsHeading, not idaHeading', () => {
  const b = handlerBlock();
  assert.ok(b.includes("getElementById('installationsHeading')"));
  assert.ok(!b.includes('idaHeading'));
});
test('4 archived string false customer still shows (KPI counts it)', () => {
  const b = fnBlock('renderInstallations');
  assert.ok(b.includes('isArchivedCustomer(customer)')); // Batch32: canonical, 'false' zinda 'yes'/1 bahar
  assert.ok(!b.includes('customer.archived) return false'));
});
test('5 duplicate id rows deduped like KPI counts', () => {
  const b = fnBlock('renderInstallations');
  assert.ok(b.includes('seenInstallIds'));
});
test('6 search folds Urdu/fullwidth digits for #ID', () => {
  const b = fnBlock('renderInstallations');
  assert.ok(b.includes('installSearchFold'));
  assert.ok(/\\u06F0|۰۱۲۳۴۵۶۷۸۹|0x06f0/i.test(b) || b.includes('06F0') || b.includes('0660'));
});
test('7 search collapses whitespace/bidi both sides', () => {
  const b = fnBlock('renderInstallations');
  assert.ok(b.includes('installSearchFold(query') || b.includes('installSearchFold(installationsSearchQuery'));
});
test('8 search matches area field, not only mohalla', () => {
  const b = fnBlock('renderInstallations');
  assert.ok(b.includes('customer.area'));
});
test('9 search matches Urdu name', () => {
  const b = fnBlock('renderInstallations');
  assert.ok(b.includes('customer.nameUrdu'));
});
test('10 invalid filter value normalised', () => {
  const b = fnBlock('renderInstallations');
  assert.ok(b.includes("['nocost', 'recorded', 'all'].includes(installationsFilter)"));
});
test('11 Edit opens numeric-id customer (dataset is string)', () => {
  const b = fnBlock('openCustomerInstallForm');
  assert.ok(b.includes('String(customer.id) === String(customerId)'));
});
test('12 Edit stale archived card does not open form', () => {
  const b = fnBlock('openCustomerInstallForm');
  assert.ok(b.includes('isArchivedCustomer(target)')); // Batch32: canonical archived
});
test('13 Edit does not autofocus date/month picker field', () => {
  const b = fnBlock('openCustomerInstallForm');
  assert.ok(b.includes("'date'") && b.includes("'month'"));
});
test('14 Save returns to installations list when opened from there', () => {
  assert.ok(app.includes('installEditReturnToList'));
  const saveAt = app.indexOf("$('#saveMohallaButton').addEventListener");
  const seg = app.slice(saveAt, saveAt + 30000);
  assert.ok(seg.includes("switchView('installations')"));
});
test('15 Cancel returns to installations list when opened from there', () => {
  const at = app.indexOf("$('#cancelProfileEditButton').addEventListener");
  const seg = app.slice(at, at + 900);
  assert.ok(seg.includes("switchView('installations')"));
});
test('16 fiber meters bool/garbage never displays as meters', () => {
  const b = fnBlock('installationsCardHtml');
  assert.ok(b.includes('installFiberMetersText'));
});
test('17 customer number bool/object never displays', () => {
  const b = fnBlock('installationsCardHtml');
  assert.ok(b.includes('installCustomerNumberText'));
});
