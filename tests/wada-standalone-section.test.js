// Standalone Wada section — pure stats over the Collection Promises store.
// Pattern-FAKE fixtures only (no real customer data).
import test from 'node:test';
import assert from 'node:assert/strict';

import { summarizeWadaPromises, wadaPromiseBucket } from '../wada-stats.js';

const TODAY = '2026-12-08';
const fake = (overrides) => ({
  id: 'px',
  customerId: 'cx',
  customerName: 'Test Customer',
  promisedDate: '2026-12-08',
  promisedAmount: 1000,
  status: 'pending',
  fulfilledAt: null,
  ...overrides
});

test('bucket: fulfilled on the promised date is on-time', () => {
  assert.equal(wadaPromiseBucket(fake({ status: 'fulfilled', promisedDate: '2026-12-01', fulfilledAt: '2026-12-01T09:00:00.000Z' }), TODAY), 'onTime');
});

test('bucket: fulfilled before the promised date is on-time', () => {
  assert.equal(wadaPromiseBucket(fake({ status: 'fulfilled', promisedDate: '2026-12-05', fulfilledAt: '2026-12-03T09:00:00.000Z' }), TODAY), 'onTime');
});

test('bucket: fulfilled after the promised date is late-kept', () => {
  assert.equal(wadaPromiseBucket(fake({ status: 'fulfilled', promisedDate: '2026-12-02', fulfilledAt: '2026-12-05T09:00:00.000Z' }), TODAY), 'late');
});

test('bucket: fulfilled with no fulfilledAt counts as on-time (late needs evidence)', () => {
  assert.equal(wadaPromiseBucket(fake({ status: 'fulfilled', fulfilledAt: null }), TODAY), 'onTime');
});

test('bucket: pending before today is broken, today is today, after is upcoming', () => {
  assert.equal(wadaPromiseBucket(fake({ promisedDate: '2026-12-07' }), TODAY), 'broken');
  assert.equal(wadaPromiseBucket(fake({ promisedDate: '2026-12-08' }), TODAY), 'today');
  assert.equal(wadaPromiseBucket(fake({ promisedDate: '2026-12-09' }), TODAY), 'upcoming');
});

test('bucket: cancelled stays cancelled regardless of date', () => {
  assert.equal(wadaPromiseBucket(fake({ status: 'cancelled', promisedDate: '2026-12-01' }), TODAY), 'cancelled');
  assert.equal(wadaPromiseBucket(fake({ status: 'cancelled', promisedDate: '2026-12-20' }), TODAY), 'cancelled');
});

test('summarize: six lists + % over fulfilled and broken only', () => {
  const list = [
    fake({ id: 'p1', promisedDate: '2026-12-01', status: 'fulfilled', fulfilledAt: '2026-12-01T10:00:00.000Z' }),
    fake({ id: 'p2', promisedDate: '2026-12-02', status: 'fulfilled', fulfilledAt: '2026-12-05T10:00:00.000Z' }),
    fake({ id: 'p3', promisedDate: '2026-12-03' }),
    fake({ id: 'p4', promisedDate: '2026-12-08' }),
    fake({ id: 'p5', promisedDate: '2026-12-20' }),
    fake({ id: 'p6', promisedDate: '2026-12-04', status: 'cancelled' }),
    fake({ id: 'p7', promisedDate: '2026-12-06', status: 'fulfilled', fulfilledAt: null })
  ];
  const s = summarizeWadaPromises(list, TODAY);
  assert.equal(s.onTime.length, 2);
  assert.equal(s.late.length, 1);
  assert.equal(s.broken.length, 1);
  assert.equal(s.today.length, 1);
  assert.equal(s.upcoming.length, 1);
  assert.equal(s.cancelled.length, 1);
  assert.equal(s.fulfilled.length, 3);
  assert.equal(s.pending.length, 3);
  assert.equal(s.total, 7);
  assert.equal(s.decidedTotal, 4);
  assert.equal(s.percentKept, 75);
});

test('summarize: % is null when nothing has decided yet', () => {
  assert.equal(summarizeWadaPromises([], TODAY).percentKept, null);
  assert.equal(summarizeWadaPromises([fake({ promisedDate: '2026-12-20' })], TODAY).percentKept, null);
  assert.equal(summarizeWadaPromises([fake({ promisedDate: '2026-12-01', status: 'cancelled' })], TODAY).percentKept, null);
});

test('summarize: all kept is 100, none kept is 0', () => {
  assert.equal(summarizeWadaPromises([fake({ promisedDate: '2026-12-01', status: 'fulfilled', fulfilledAt: '2026-12-01T10:00:00.000Z' })], TODAY).percentKept, 100);
  assert.equal(summarizeWadaPromises([fake({ promisedDate: '2026-12-01' })], TODAY).percentKept, 0);
});

test('summarize: does not mutate the input list', () => {
  const list = [fake({ id: 'p1' }), fake({ id: 'p2', status: 'fulfilled', fulfilledAt: '2026-12-08T10:00:00.000Z' })];
  const snapshot = JSON.stringify(list);
  summarizeWadaPromises(list, TODAY);
  assert.equal(JSON.stringify(list), snapshot);
});

test('summarize: non-array input behaves as empty', () => {
  const s = summarizeWadaPromises(null, TODAY);
  assert.equal(s.total, 0);
  assert.equal(s.percentKept, null);
});
