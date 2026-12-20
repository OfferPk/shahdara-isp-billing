// Customers profile trio re-audit JS batch: 20 guards.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../profile-quick-actions.js';
import * as S from '../profile-sections.js';
import * as V from '../profile-verification-tick.js';
function check(n, name, fn) { test(`${n} ${name}`, () => assert.ok(fn())); }
const tick = (o = {}) => ({ id: 'T1', customerId: 'C1', verifiedBy: 'Dummy Staff', verifiedDate: '2026-11-01', fieldsChecked: ['name'], ...o });

check(1, 'quick fullwidth key', () => Q.isProfileQuickActionKey('ｐａｙｍｅｎｔ') && Q.profileQuickActionTarget('ｂａｌａｎｃｅ')?.kind === 'header-strip');
check(2, 'quick tatweel/zero-width key', () => Q.isProfileQuickActionKey('pay\u0640ment') && Q.isProfileQuickActionKey('pay\u200bment'));
check(3, 'quick fullwidth placeholder label', () => { const h = Q.profileQuickActionsRowHtml('C1', { payment: 'ｎ／ａ', heading: 'ｎｕｌｌ' }); return h.includes('Record payment') && h.includes('aria-label="Quick actions"'); });
check(4, 'quick urdu/tbd placeholder label', () => { const h = Q.profileQuickActionsRowHtml('C1', { payment: 'نامعلوم', fault: 'tbd' }); return h.includes('Record payment') && h.includes('New fault note'); });
check(5, 'quick separator/punctuation key variant', () => Q.isProfileQuickActionKey('pay-ment') && Q.isProfileQuickActionKey('pay ment') && Q.profileQuickActionTarget('balance.')?.kind === 'header-strip');
check(6, 'quick placeholder customer id refused', () => Q.profileQuickActionsRowHtml('ｎ／ａ') === '' && Q.profileQuickActionsRowHtml('unknown') === '');
check(7, 'quick labels throwing getter', () => { const labels = {}; Object.defineProperty(labels, 'heading', { get() { throw new Error('x'); } }); Object.defineProperty(labels, 'payment', { get() { throw new Error('x'); } }); const h = Q.profileQuickActionsRowHtml('C1', labels); return h.includes('Quick actions') && h.includes('Record payment'); });

check(8, 'section fullwidth/tatweel key', () => S.profileSectionOpenFor('C1', {}, 'ｃｕｓｔｏｍｅｒ') === true && S.profileSectionOpenFor('C1', {}, 'cust\u0640omer') === true);
check(9, 'section placeholder heading/summary/edit', () => { const h = S.profileDetailSectionHtml({ key: 'customer', heading: 'ｎｕｌｌ', summary: 'نامعلوم', editLabel: 'tbd', body: '<p>x</p>' }); return !h.includes('ｎｕｌｌ') && !h.includes('نامعلوم') && !h.includes('profile-section-edit'); });
check(10, 'section canonical customer id', () => { const m = S.withProfileSectionOpen({}, '012', 'history', true); return S.profileSectionOpenFor(12, m, 'history') === true && S.profileSectionOpenFor('１２', m, 'history') === true; });
check(11, 'section map throwing getter', () => { const bad = {}; Object.defineProperty(bad, 'C1', { enumerable: true, get() { throw new Error('x'); } }); bad.C2 = { history: true }; const m = S.withProfileSectionOpen(bad, 'C2', 'network', true); return S.profileSectionOpenFor('C2', m, 'network') === true; });
check(12, 'section openFor throwing getter', () => { const entry = {}; Object.defineProperty(entry, 'history', { get() { throw new Error('x'); } }); return S.profileSectionOpenFor('C1', { C1: entry }, 'history') === false; });
check(13, 'section detail throwing getter', () => { const input = { key: 'customer', body: '<p>x</p>' }; Object.defineProperty(input, 'heading', { get() { throw new Error('x'); } }); const h = S.profileDetailSectionHtml(input); return h.includes('profile-detail-section'); });
check(14, 'section tatweel/zero-width id same entry', () => { const m = S.withProfileSectionOpen({}, 'C\u06401', 'history', true); return S.profileSectionOpenFor('C1', m, 'history') === true && S.profileSectionOpenFor('C\u200b1', m, 'history') === true; });

check(15, 'tick placeholder/disguised verifier refused', () => ['unknown', 'N/A', 'نامعلوم', '\u0640\u061c', 'tbd'].every((s) => V.normalizeProfileVerificationTick(tick({ verifiedBy: s })) === null));
check(16, 'tick placeholder id/customer refused', () => V.normalizeProfileVerificationTick(tick({ id: 'N/A' })) === null && V.normalizeProfileVerificationTick(tick({ customerId: 'ｎｕｌｌ' })) === null);
check(17, 'tick absurd date refused, disguised date folds', () => V.normalizeProfileVerificationTick(tick({ verifiedDate: '9999-01-01' })) === null && V.normalizeProfileVerificationTick(tick({ verifiedDate: '0001-01-01' })) === null && V.normalizeProfileVerificationTick(tick({ verifiedDate: '2026\u0640-11\u200b-01' }))?.verifiedDate === '2026-11-01');
check(18, 'tick tatweel field and id lookup', () => V.cleanProfileVerificationTickFields(['na\u0640me', 'pack\u200bage']).join() === 'name,package' && V.hasProfileVerificationTick([tick()], 'C\u06401') === true);
check(19, 'tick canonical id lookup', () => V.hasProfileVerificationTick([tick({ customerId: 'C001' })], 'C1') === true && V.hasProfileVerificationTick([tick({ customerId: 'C-01' })], 'C 01') === true);
check(20, 'tick throwing getters', () => {
  const bad = tick(); Object.defineProperty(bad, 'verifiedBy', { get() { throw new Error('x'); } });
  const cust = {}; Object.defineProperty(cust, 'id', { get() { throw new Error('x'); } });
  const labels = {}; Object.defineProperty(labels, 'heading', { get() { throw new Error('x'); } });
  return V.normalizeProfileVerificationTickList([bad, tick({ id: 'T2', customerId: 'C2' })]).length === 1
    && V.profileVerificationTickSectionHtml(cust, [], labels).includes('profile-verification-tick');
});
