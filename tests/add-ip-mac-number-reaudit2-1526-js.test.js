// Add Customer IP/MAC/number-change re-audit 2 — pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../ipv4-validation.js';
import * as M from '../mac-oui-lookup.js';
import * as N from '../number-change-log.js';
const base = { id:'NCL-1', customerId:'CUST-1', oldNumber:'03012345678', newNumber:'03019876543', changeDate:'2026-11-06', recordedBy:'Saad', annotations:[] };
const checks = [
  ['1 punctuated placeholder ip+number', () =>
    I.ipv4HintState('(unknown)').empty === true
    && I.ipv4HintState('[not set]').empty === true
    && N.normalizeNumberChangeEntry({ ...base, id:'(unknown)' }) === null
    && N.normalizeNumberChangeEntry({ ...base, recordedBy:'(unknown)' })?.recordedBy === ''
    && N.normalizeNumberChangeEntry({ ...base, annotations:[{ text:'(unknown)', date:'2026-11-07' }] })?.annotations.length === 0
    && N.normalizeNumberChangeEntry({ ...base, recordedBy:'(Saad)' })?.recordedBy === '(Saad)'],
  ['2 compound/star placeholder ip+number', () =>
    I.ipv4HintState('not set yet').empty === true
    && I.ipv4HintState('to be confirmed').empty === true
    && I.ipv4HintState('***').empty === true
    && I.ipv4HintState('no ip').empty === true
    && N.normalizeNumberChangeEntry({ ...base, id:'not set yet' }) === null
    && N.normalizeNumberChangeEntry({ ...base, recordedBy:'to be confirmed' })?.recordedBy === ''
    && N.normalizeNumberChangeEntry({ ...base, annotations:[{ text:'not recorded', date:'2026-11-07' }, { text:'***', date:'2026-11-07' }] })?.annotations.length === 0],
  ['3 extended invisible clean all modules', () =>
    I.isValidIpv4('192.168.1.1\u034f') === true
    && I.isValidIpv4('192\ufe0f.168.1.1') === true
    && M.macOuiVendor('C8:3A:35:11:22:33\u034f') === 'Tenda'
    && N.normalizeNumberChangeEntry({ ...base, oldNumber:'0301\u034f2345678' })?.oldNumber === '03012345678'
    && N.normalizeNumberChangeEntry({ ...base, recordedBy:'\u061dSaad' })?.recordedBy === 'Saad'],
  ['4 ip bracket/label/trailing paste shapes', () =>
    I.isValidIpv4('[192.168.1.1]') === true
    && I.isValidIpv4('(192.168.1.1)') === true
    && I.isValidIpv4('IP: 192.168.1.1') === true
    && I.isValidIpv4('192.168.1.1.') === true
    && I.isValidIpv4('192.168.1.1,') === true
    && I.ipv4HintState('[192.168.1]').tip === true],
  ['5 ip dot-like/comma separator variants', () =>
    I.isValidIpv4('192\u2024168\u20241\u20241') === true
    && I.isValidIpv4('192\u00b7168\u00b71\u00b71') === true
    && I.isValidIpv4('192\u30fb168\u30fb1\u30fb1') === true
    && I.isValidIpv4('192,168,1,1') === true],
  ['6 digit scripts fold all modules', () =>
    I.isValidIpv4('\u0967\u096f\u0968.\u0967\u096c\u096e.\u0967.\u0967') === true
    && M.normalizeMacHex('\u0966\u096e:11:22:33:44:55') === '081122334455'
    && N.numberChangeDigits('\u0966\u0969\u0966\u0967\u0968\u0969\u096a\u096b\u096c\u096d\u096e') === '3012345678'],
  ['7 ip placeholder address not valid', () =>
    I.isValidIpv4('0.0.0.0') === false
    && I.isValidIpv4('255.255.255.255') === false
    && I.ipv4HintState('0.0.0.0').empty === true
    && I.isValidIpv4('192.168.1.1') === true],
  ['8 mac bracket/label/trailing paste shapes', () =>
    M.macOuiVendor('[C8:3A:35:11:22:33]') === 'Tenda'
    && M.macOuiVendor('(C8:3A:35:11:22:33)') === 'Tenda'
    && M.macOuiVendor('MAC: C8:3A:35:11:22:33') === 'Tenda'
    && M.macOuiVendor('C8:3A:35:11:22:33.') === 'Tenda'
    && M.macOuiVendor('C8:3A:35:11:22:33,') === 'Tenda'],
  ['9 mac separator variants', () =>
    M.macOuiVendor('C8,3A,35,11,22,33') === 'Tenda'
    && M.macOuiVendor('C8/3A/35/11/22/33') === 'Tenda'
    && M.macOuiVendor('C8_3A_35_11_22_33') === 'Tenda'
    && M.macOuiVendor('C8;3A;35;11;22;33') === 'Tenda'
    && M.macOuiVendor('C8\ufe583A\ufe5835\ufe5811\ufe5822\ufe5833') === 'Tenda'
    && M.macOuiVendor('C83A\u00b73511\u00b72233') === 'Tenda'],
  ['10 mac multicast is not a device address', () =>
    M.isFullMacAddress('01:00:5E:00:00:01') === false
    && M.macOuiPrefix('01:00:5E:00:00:01') === null
    && M.isRandomizedMac('01:00:5E:00:00:01') === false
    && M.isFullMacAddress('C8:3A:35:11:22:33') === true],
  ['11 number numeric id/customer/numbers', () => {
    const a = N.normalizeNumberChangeEntry({ ...base, id:12, customerId:34 });
    const b = N.normalizeNumberChangeEntry({ ...base, oldNumber:3012345678, newNumber:3019876543 });
    return a?.id === '12' && a?.customerId === '34'
      && b?.oldNumber === '3012345678' && b?.newNumber === '3019876543'
      && N.normalizeNumberChangeEntry({ ...base, id:0 }) === null
      && N.normalizeNumberChangeEntry({ ...base, id:true }) === null;
  }],
  ['12 number canonical id hash/zero-pad/decimal', () =>
    N.numberChangesForCustomer([base], '# cust-001').length === 1
    && N.annotateNumberChangeEntry([base], '# ncl-001', 'Confirmed', '2026-11-07')[0]?.annotations.length === 1
    && N.normalizeNumberChangeList([base, { ...base, id:'NCL-001' }]).length === 1
    && N.numberChangesForCustomer([{ ...base, customerId:'12' }], '12.0').length === 1],
  ['13 number date bracket/unicode-minus/spaced/datetime canonical', () =>
    N.normalizeNumberChangeEntry({ ...base, changeDate:'[2026-11-06]' })?.changeDate === '2026-11-06'
    && N.normalizeNumberChangeEntry({ ...base, changeDate:'2026\u221211\u221206' })?.changeDate === '2026-11-06'
    && N.normalizeNumberChangeEntry({ ...base, changeDate:'2026 - 11 - 06' })?.changeDate === '2026-11-06'
    && N.normalizeNumberChangeEntry({ ...base, changeDate:'2026-11-06T10:00:00Z' })?.changeDate === '2026-11-06'
    && N.numberForCustomerOnDate([base], 'CUST-1', '[2026-11-06]') === base.newNumber
    && N.isStrictNumberChangeDate('2026/11/06') === false],
  ['14 number phone extension and trunk-zero core', () =>
    N.numberChangeDigits('+92 301 2345678 ext 89') === '3012345678'
    && N.numberChangeDigits('03012345678 x123') === '3012345678'
    && N.numberChangeDigits('+92 (0)301 2345678') === '3012345678'
    && N.normalizeNumberChangeEntry({ ...base, newNumber:'+92 (0)301 2345678' }) === null],
  ['15 number gone fields refused', () =>
    N.normalizeNumberChangeEntry({ ...base, isDeleted:true }) === null
    && N.normalizeNumberChangeEntry({ ...base, deletedAt:'2026-11-07' }) === null
    && N.normalizeNumberChangeEntry({ ...base, status:'(deleted)' }) === null
    && N.currentNumberForCustomer([base, { ...base, id:'NCL-2', oldNumber:base.newNumber, newNumber:'03011111111', changeDate:'2026-11-07', archivedAt:'2026-11-08' }], 'CUST-1') === base.newNumber
    && N.normalizeNumberChangeEntry({ ...base, deletedAt:'', status:'active' }) !== null],
  ['16 number single-object list and annotation', () =>
    N.normalizeNumberChangeList(base).length === 1
    && N.normalizeNumberChangeEntry({ ...base, annotations:{ text:'Confirmed', date:'2026-11-07' } })?.annotations.length === 1
    && N.normalizeNumberChangeList({}).length === 0],
  ['17 number field aliases', () => {
    const a = N.normalizeNumberChangeEntry({ id:'NCL-1', customer_id:'CUST-1', old_number:base.oldNumber, new_number:base.newNumber, change_date:base.changeDate, recorded_by:'Saad' });
    const b = N.normalizeNumberChangeEntry({ ...base, annotations:[{ note:'Confirmed', notedDate:'2026-11-07' }] });
    return a?.customerId === 'CUST-1' && a?.recordedBy === 'Saad' && b?.annotations[0]?.text === 'Confirmed';
  }],
  ['18 accent-fold annotation and identity dedupe', () =>
    N.normalizeNumberChangeEntry({ ...base, annotations:[
      { text:'Caf\u00e9 confirmed', date:'2026-11-07' },
      { text:'cafe confirmed', date:'2026-11-07' },
    ] })?.annotations.length === 1
    && N.numberChangesForCustomer([{ ...base, customerId:'CUST-\u00e91' }], 'cust-e1').length === 1],
  ['19 number customer alias/numeric html', () =>
    N.numberChangeLogSectionHtml({ customerId:'CUST-1' }, [base]).includes('Current number: 03019876543')
    && N.numberChangeLogSectionHtml({ id:1 }, [{ ...base, customerId:'1' }]).includes('Current number: 03019876543')
    && N.numberChangeLogSectionHtml({ customer_id:'CUST-1' }, [base]).includes('Current number: 03019876543')],
  ['20 number formula-leading values refused/guarded', () =>
    N.normalizeNumberChangeEntry({ ...base, newNumber:'=03019876543' }) === null
    && N.normalizeNumberChangeEntry({ ...base, oldNumber:'|03012345678' }) === null
    && N.numberChangeRowText(base).startsWith('03019876543')],
];
for (const [name, fn] of checks) {
  test(name, () => { assert.equal(fn(), true); });
}
