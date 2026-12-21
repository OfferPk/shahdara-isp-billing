// Add Customer duplication/zone/greeting re-audit 2 — pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../duplication-check.js';
import * as Z from '../zone-suggestions.js';
import * as G from '../greeting-date.js';
const pair = (o = {}) => ({ id: 'DP-1', recordA: 'C-1', recordB: 'C-2', matchingFields: ['phone'], decision: 'open', ...o });
const check = (o = {}) => ({ id: 'DC-1', dateChecked: '2026-11-01', checkedBy: 'Pattern Fake', recordType: 'customer', pairs: [pair()], ...o });
const cust = (o = {}) => ({ zone: 'Side 1', mohalla: 'Bani', ...o });
const greet = (o = {}) => ({ id: 'GD-1', customer: 'Pattern Fake', kind: 'birthday', date: '2020-11-05', ...o });
const rec = (o = {}) => ({ id: 'C-1', name: 'Pattern Fake', phone: '03001234567', mohalla: 'Bani', ...o });
const getterArr = (good, extra) => {
  const a = extra ? [good, 'x', extra] : [good, 'x'];
  Object.defineProperty(a, '1', { get() { throw new Error('x'); } });
  return a;
};
const checks = [
  ['1 punctuated placeholder all modules', () =>
    D.normalizeDuplicationCheck(check({ checkedBy: '(unknown)' })) === null
    && D.normalizeDuplicationPair(pair({ recordA: '[not set]' })) === null
    && JSON.stringify(Z.zonesUnderArea([cust({ zone: '(unknown)' }), cust()], 'Bani')) === '["Side 1"]'
    && G.normalizeGreetingDate(greet({ customer: '(unknown)' })) === null
    && G.normalizeGreetingDate(greet({ draft: '(unknown)', sentDate: '(unknown)' }))?.draft === ''
    && D.normalizeDuplicationCheck(check({ checkedBy: '(Pattern Fake)' })) !== null],
  ['2 compound/star placeholder all modules', () =>
    D.normalizeDuplicationCheck(check({ checkedBy: 'not set yet' })) === null
    && D.normalizeDuplicationPair(pair({ matchingFields: ['***', '...'] })) === null
    && JSON.stringify(Z.zonesUnderArea([cust({ zone: 'no data' }), cust({ zone: '***' }), cust()], 'Bani')) === '["Side 1"]'
    && G.normalizeGreetingDate(greet({ customer: 'no name' })) === null
    && G.normalizeGreetingDate(greet({ draft: 'not recorded' }))?.draft === ''],
  ['3 shy/ALM clean all modules', () =>
    D.normalizeDuplicationCheck(check({ checkedBy: 'unk\u00adnown' })) === null
    && !D.normalizeDuplicationCheck(check({ checkedBy: '\u061cPattern Fake' })).checkedBy.includes('\u061c')
    && JSON.stringify(Z.zonesUnderArea([cust({ zone: '\u061cSide 2' }), cust({ zone: 'Side\u00ad 3' })], 'Bani')) === '["Side 2","Side 3"]'
    && G.normalizeGreetingDate(greet({ customer: 'unk\u00adnown' })) === null
    && G.normalizeGreetingDate(greet({ draft: '\u061c' }))?.draft === ''],
  ['4 canonical id hash/decimal/comma', () =>
    D.findDuplicationCheck([check({ id: '12' })], '# 12')?.id === '12'
    && D.findDuplicationCheck([check({ id: '1000' })], '1,000')?.id === '1000'
    && D.normalizeDuplicationPair(pair({ recordA: '#1', recordB: '1.0' })) === null
    && G.findGreetingDate([greet({ id: '12' })], '12.0')?.id === '12'
    && G.removeGreetingDate([greet({ id: '12' })], '#12').length === 0
    && D.decideDuplicationPair([check({ id: '1', pairs: [pair({ id: '2' })] })], '#1', '2.0', 'dismissed', 'same house', 'Pattern')[0].pairs[0].decision === 'dismissed'],
  ['5 numeric id, zero/bool refused', () =>
    D.normalizeDuplicationCheck(check({ id: 12 }))?.id === '12'
    && D.normalizeDuplicationCheck(check({ id: 0 })) === null
    && D.normalizeDuplicationCheck(check({ id: '0' })) === null
    && G.normalizeGreetingDate(greet({ id: 12 }))?.id === '12'
    && G.normalizeGreetingDate(greet({ id: true })) === null
    && D.findSuspectedDuplicatePairs([rec({ id: 1 }), rec({ id: 2 })])[0]?.recordA === '1'
    && D.findSuspectedDuplicatePairs([rec({ id: 1 }), rec({ id: '#1' })]).length === 0],
  ['6 gone both-fields state/isDeleted/deletedAt/archivedAt', () =>
    ['state', 'isDeleted', 'deletedAt', 'archivedAt'].every((k) => {
      const v = k === 'state' ? 'archived' : (k === 'isDeleted' ? true : '2026-01-01');
      const r = rec(); r[k] = v;
      const c = check(); c[k] = v;
      const z = cust({ zone: 'Side 9' }); z[k] = v;
      const g = greet(); g[k] = v;
      return D.findSuspectedDuplicatePairs([r, rec({ id: 'C-2' })]).length === 0
        && D.normalizeDuplicationCheck(c) === null
        && JSON.stringify(Z.zonesUnderArea([z, cust()], 'Bani')) === '["Side 1"]'
        && G.normalizeGreetingDate(g) === null;
    })],
  ['7 gone punctuated status/flag', () =>
    D.findSuspectedDuplicatePairs([rec({ status: '(archived)' }), rec({ id: 'C-2' })]).length === 0
    && JSON.stringify(Z.zonesUnderArea([cust({ zone: 'Side 9', archived: '(yes)' }), cust()], 'Bani')) === '["Side 1"]'
    && G.normalizeGreetingDate(greet({ deleted: '[true]' })) === null],
  ['8 enum/label shapes punctuated/shy/alias/plural/language', () =>
    D.foldDuplicationCheckRecordType('(customers)') === 'customer'
    && D.foldDuplicationPairDecision('[dismis\u00adsed]') === 'dismissed'
    && G.normalizeGreetingDate(greet({ kind: '(birth day)' }))?.kind === 'birthday'
    && G.normalizeGreetingDate(greet({ kind: 'connection anniversary' }))?.kind === 'anniversary'
    && /سالگرہ/.test(G.greetingDraft(greet(), 'Urdu script'))
    && /Janam din/.test(G.greetingDraft(greet(), 'Roman Urdu'))],
  ['9 date shapes unicode-minus/bracket/slash/dot/spaced', () =>
    D.validDuplicationCheckDay('2026\u221211\u221201') === true
    && D.normalizeDuplicationCheck(check({ dateChecked: '(2026/11/01)' }))?.dateChecked === '2026-11-01'
    && G.normalizeGreetingDate(greet({ date: '2020.11.05' }))?.date === '2020-11-05'
    && G.normalizeGreetingDate(greet({ sentDate: '2026 - 11 - 05.' }))?.sentDate === '2026-11-05'
    && G.upcomingGreetings([greet()], '(2026-11-03)').length === 1
    && G.markGreetingSent([greet()], 'GD-1', '2026/11/03')[0].sentDate === '2026-11-03'
    && D.validDuplicationCheckDay('2026-02-30') === false],
  ['10 matching fields punctuated/shy', () =>
    JSON.stringify(D.normalizeDuplicationPair(pair({ matchingFields: ['(phone)', '[name]', 'pho\u00adne'] })).matchingFields) === '["name","phone"]'
    && D.findSuspectedDuplicatePairs([rec(), rec({ id: 'C-2' })], ['(phone)']).length === 1],
  ['11 list getter element all modules', () =>
    D.normalizeDuplicationCheckList(getterArr(check())).length === 1
    && D.findSuspectedDuplicatePairs(getterArr(rec(), rec({ id: 'C-2' }))).length === 1
    && JSON.stringify(Z.zonesUnderArea(getterArr(cust(), cust({ zone: 'Side 2' })), 'Bani')) === '["Side 1","Side 2"]'
    && G.normalizeGreetingDateList(getterArr(greet())).length === 1],
  ['12 single object lists', () =>
    D.normalizeDuplicationCheck(check({ pairs: pair() }))?.pairs.length === 1
    && D.normalizeDuplicationCheckList(check()).length === 1
    && JSON.stringify(Z.zonesUnderArea(cust(), 'Bani')) === '["Side 1"]'
    && G.normalizeGreetingDateList(greet()).length === 1],
  ['13 identity accent fold all modules', () =>
    D.findSuspectedDuplicatePairs([rec(), rec({ id: 'C-2', name: 'Patter\u0301n Fake', phone: '03009998887' })], ['name', 'mohalla']).length === 1
    && JSON.stringify(Z.zonesUnderArea([cust({ zone: 'Sidé 1' }), cust({ zone: 'Side 1' })], 'Bani')) === '["Sidé 1"]'
    && G.greetingForCustomer([greet()], 'Patter\u0301n Fake').length === 1
    && G.upsertGreetingDate([greet()], greet({ id: 'GD-2', customer: 'Patter\u0301n Fake' })).length === 1],
  ['14 CSV pipe formula guard', () =>
    D.duplicationCheckCsv([check({ checkedBy: '|cmd', pairs: [pair({ decision: 'dismissed', reason: '|cmd' })] })]).includes("'|cmd")
    && G.greetingCsv([greet({ customer: '|Pattern Fake', draft: '|cmd' })]).includes("'|")],
  ['15 zone label prefix/bracket stored clean', () =>
    JSON.stringify(Z.zonesUnderArea([cust({ zone: 'Zone: Side 1' }), cust({ zone: '(Side 2)' }), cust({ zone: 'Side 1' })], 'Bani')) === '["Side 1","Side 2"]'],
  ['16 sentYear shapes + sent placeholder compound', () =>
    G.normalizeGreetingDate(greet({ sentYear: '(2026)' }))?.sentYear === 2026
    && G.normalizeGreetingDate(greet({ sentYear: '2,026' }))?.sentYear === 2026
    && G.normalizeGreetingDate(greet({ sentYear: '2026.0' }))?.sentYear === 2026
    && G.normalizeGreetingDate(greet({ sentDate: 'no data', sentYear: 'no data' }))?.sentDate === ''
    && G.upcomingGreetings([greet({ sentYear: '(2026)' })], '2026-11-03').length === 0
    && G.normalizeGreetingDate(greet({ sentYear: '0x7e9' })) === null],
  ['17 matchingFields getter element', () =>
    D.normalizeDuplicationPair(pair({ matchingFields: getterArr('phone') }))?.matchingFields.join() === 'phone'],
  ['18 phone extension strip', () =>
    D.findSuspectedDuplicatePairs([rec({ phone: '0300 1234567 ext 9' }), rec({ id: 'C-2' })]).length === 1
    && D.findSuspectedDuplicatePairs([rec({ phone: '03001234567 x9' }), rec({ id: 'C-2' })]).length === 1],
  ['19 suspected placeholder field values never match', () =>
    D.findSuspectedDuplicatePairs(
      [rec({ name: '(unknown)', phone: '03001111111' }), rec({ id: 'C-2', name: '[unknown]', phone: '03002222222' })],
      ['name', 'mohalla']).length === 0
    && D.findSuspectedDuplicatePairs(
      [rec({ name: 'no data', phone: '03001111111' }), rec({ id: 'C-2', name: 'no data', phone: '03002222222' })],
      ['name', 'mohalla']).length === 0],
  ['20 zone placeholder area offers all', () =>
    JSON.stringify(Z.zonesUnderArea([cust(), cust({ zone: 'Side 2', mohalla: 'Other' })], '(unknown)')) === '["Side 1","Side 2"]'
    && JSON.stringify(Z.zonesUnderArea([cust()], 'no data')) === '["Side 1"]'],
];
for (const [name, fn] of checks) {
  test(name, () => { assert.equal(fn(), true); });
}
