// Written installation fee amount graph (Chief, 2026-12-25):
// Rs 20,000 / Rs 15,000 / Rs 10,000 users, baqi Others, usi section
// mein jahan tamam fees likhi ja chuki hain. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  installationFeeAmountGraph,
  installationFeeQueueHtml,
  installationFeeQueueProgress,
  createInstallationFeeQueue,
} from '../installation-dashboard.js';

const seed = () => ([
  { id: 'cust-a', name: 'Pattern Fake A', connectionFee: 20000 },
  { id: 'cust-b', name: 'Pattern Fake B', connectionFee: 20000 },
  { id: 'cust-c', name: 'Pattern Fake C', connectionFee: 15000 },
  { id: 'cust-d', name: 'Pattern Fake D', connectionFee: 10000 },
  { id: 'cust-e', name: 'Pattern Fake E', connectionFee: 8000 },
  { id: 'cust-f', name: 'Pattern Fake F', connectionFee: 0 },
  { id: 'cust-g', name: 'Pattern Fake G', connectionFee: null },
  { id: 'cust-h', name: 'Pattern Fake H', connectionFee: 20000, archived: true },
  { id: 'cust-i', name: 'Pattern Fake I', connectionFee: '15,000' },
]);

test('1 buckets gintee exact: 20000, 15000, 10000, baqi Others', () => {
  const g = installationFeeAmountGraph(seed());
  assert.deepEqual(g.buckets.map((b) => [b.key, b.count, b.total]), [
    ['20000', 2, 40000],
    ['15000', 2, 30000],
    ['10000', 1, 10000],
    ['others', 2, 8000],
  ]);
  assert.equal(g.totalUsers, 7);
  assert.equal(g.totalFees, 88000);
});

test('2 ginti kul written fees aur total raqam se match karti hai', () => {
  const p = installationFeeQueueProgress(seed());
  const g = installationFeeAmountGraph(seed());
  assert.equal(g.buckets.reduce((s, b) => s + b.count, 0), p.written);
  assert.equal(g.totalUsers, p.written);
  assert.equal(g.totalFees, p.totalFees);
  assert.equal(g.buckets.reduce((s, b) => s + b.share, 0), 100);
});

test('3 khaali category bhi 0 ke saath nazar aati hai, koi written na ho to graph nahi', () => {
  const g = installationFeeAmountGraph([
    { id: 'cust-a', name: 'Pattern Fake A', connectionFee: 5000 },
  ]);
  assert.deepEqual(g.buckets.map((b) => b.count), [0, 0, 0, 1]);
  assert.deepEqual(g.buckets.map((b) => b.share), [0, 0, 0, 100]);
  const html = installationFeeQueueHtml({
    customers: [{ id: 'cust-a', name: 'Pattern Fake A', connectionFee: null }],
    session: createInstallationFeeQueue([{ id: 'cust-a', name: 'Pattern Fake A', connectionFee: null }]),
    lang: 'en',
  });
  assert.equal(html.includes('ifnw-graph'), false);
});

test('4 graph written section mein hai, English labels aur totals saaf', () => {
  const customers = seed();
  const html = installationFeeQueueHtml({
    customers, session: createInstallationFeeQueue(customers), lang: 'en',
  });
  const graphAt = html.indexOf('ifnw-graph');
  assert.ok(graphAt > html.indexOf('Fees already written (7)'));
  assert.ok(graphAt < html.indexOf('ifnw-written-row'));
  for (const label of ['Rs 20,000', 'Rs 15,000', 'Rs 10,000', 'Others', '2 users', 'Total written users: <strong>7</strong>', 'Rs 88,000']) {
    assert.ok(html.includes(label), label);
  }
  assert.equal((html.match(/data-ifnw-graph-bucket=/g) || []).length, 4);
});

test('5 Urdu graph: salees labels, RTL, ginti wahi', () => {
  const customers = seed();
  const html = installationFeeQueueHtml({
    customers, session: createInstallationFeeQueue(customers), lang: 'ur',
  });
  assert.ok(html.includes('لکھی فیس رقم کے حساب سے'));
  assert.ok(html.includes('دیگر'));
  assert.ok(html.includes('کل لکھی فیس والے صارف'));
  assert.ok(html.includes('dir="rtl" lang="ur"'));
  assert.ok(html.includes('Rs 88,000'));
});

test('6 duplicate id ek hi fee, junk fee written nahi, input mutate nahi hota', () => {
  const customers = [
    { id: 'cust-a', name: 'Pattern Fake A', connectionFee: 20000 },
    { id: 'CUST-A', name: 'Pattern Fake A2', connectionFee: 10000 },
    { id: 'cust-b', name: 'Pattern Fake B', connectionFee: 'abc' },
    { id: 'cust-c', name: 'Pattern Fake C', connectionFee: -500 },
  ];
  const before = JSON.stringify(customers);
  const g = installationFeeAmountGraph(customers);
  assert.deepEqual(g.buckets.map((b) => b.count), [0, 0, 1, 0]);
  assert.equal(JSON.stringify(customers), before);
});
