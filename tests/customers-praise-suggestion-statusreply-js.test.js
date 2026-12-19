/**
 * customers-praise-suggestion-statusreply-js.test.js — Customers
 * praise/suggestion/status-reply JS batch (20 fixes).
 * Placeholder, duplicate, Urdu-digit, year-0000 and CSV-formula
 * guards. Synthetic pattern-fake data only.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validPraiseLogDate, normalizePraiseLogList, praiseLogsForCustomer, praiseLogCsv,
} from '../praise-log.js';
import {
  validSuggestionDate, normalizeSuggestion, normalizeSuggestionList, suggestionCsv,
} from '../suggestion-log.js';
import {
  validStatusReplyDate, buildStatusReply, statusReplySentText,
} from '../status-reply.js';

const praise = (o = {}) => ({ id: 'p1', customer: 'Fake Ahmed', date: '2026-11-04', description: 'Fast repair', subject: 'Collector', ...o });
const sugg = (o = {}) => ({ id: 's1', customer: 'cust-1', text: 'Night package', category: 'package', date: '2026-11-04', status: 'noted', ...o });
const tick = (o = {}) => ({ id: 't1', customerId: 'cust-1', category: 'no_connection', status: 'open', reportedDate: '2026-11-04', ...o });

test('P1 praise year 0000 is not a date', () => {
  assert.equal(validPraiseLogDate('0000-01-01'), false);
});
test('P2 praise Urdu-digit date folds to canonical', () => {
  assert.equal(normalizePraiseLogList([praise({ date: '۲۰۲۶-۱۱-۰۴' })])[0].date, '2026-11-04');
});
test('P3 praise placeholder id/customer dropped', () => {
  assert.equal(normalizePraiseLogList([praise({ id: '-' }), praise({ id: 'p2', customer: 'unknown' })]).length, 0);
});
test('P4 praise duplicate id case-variant kept once', () => {
  assert.equal(normalizePraiseLogList([praise(), praise({ id: 'P1' })]).length, 1);
});
test('P5 praise CSV formula guard', () => {
  assert.ok(!praiseLogCsv([praise({ description: '=cmd' })]).includes('"=cmd"'));
});
test('P6 praise customer extra spaces still match', () => {
  assert.equal(praiseLogsForCustomer([praise({ customer: 'Fake  Ahmed' })], 'Fake Ahmed').length, 1);
});
test('P7 praise punctuation-only description dropped', () => {
  assert.equal(normalizePraiseLogList([praise({ description: '...' })]).length, 0);
});
test('S1 suggestion year 0000 rejected', () => {
  assert.equal(validSuggestionDate('0000-01-01'), null);
});
test('S2 suggestion Urdu-digit date folds', () => {
  assert.equal(normalizeSuggestion(sugg({ date: '۲۰۲۶-۱۱-۰۴' })).date, '2026-11-04');
});
test('S3 suggestion placeholder id/customer refused', () => {
  assert.equal(normalizeSuggestion(sugg({ id: 'n/a' })), null);
  assert.equal(normalizeSuggestion(sugg({ customer: '-' })), null);
});
test('S4 suggestion duplicate ids in list kept once', () => {
  assert.equal(normalizeSuggestionList([sugg(), sugg()]).length, 1);
});
test('S5 suggestion category/status case folds', () => {
  const out = normalizeSuggestion(sugg({ category: 'Package', status: 'NOTED' }));
  assert.equal(out.category, 'package');
  assert.equal(out.status, 'noted');
});
test('S6 suggestion CSV formula guard', () => {
  assert.ok(!suggestionCsv([sugg({ text: '=cmd' })]).split('\n')[1].includes(',=cmd'));
});
test('S7 suggestion placeholder fulfilled link cleared', () => {
  assert.equal(normalizeSuggestion(sugg({ status: 'adopted', adoptedNote: 'done', fulfilledLink: '-' })).fulfilledLink, '');
});
test('R1 status-reply year 0000 rejected', () => {
  assert.equal(validStatusReplyDate('0000-01-01'), null);
});
test('R2 status-reply Urdu-digit date folds', () => {
  assert.equal(validStatusReplyDate('۲۰۲۶-۱۱-۰۴'), '2026-11-04');
});
test('R3 status-reply placeholder customer id is null', () => {
  assert.equal(buildStatusReply({ customerId: '-' }), null);
});
test('R4 status-reply duplicate ticket id listed once', () => {
  assert.equal(buildStatusReply({ customerId: 'cust-1', tickets: [tick(), tick()] }).items.length, 1);
});
test('R5 status-reply ticket status case folds', () => {
  assert.equal(buildStatusReply({ customerId: 'cust-1', tickets: [tick({ status: 'Open' })] }).items.length, 1);
});
test('R6 status-reply junk sentAt never shown as a date', () => {
  assert.ok(!statusReplySentText([{ customerId: 'cust-1', sentAt: 'junkjunkjunk' }]).includes('junkjunkju'));
});
