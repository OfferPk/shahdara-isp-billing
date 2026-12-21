// Customers profile error-jump/field-save/header-strip re-audit 2 pin.
// Pattern-fake only; no real customer data. Stored IDs/shapes unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../profile-field-save.js';
import * as H from '../profile-header-strip.js';
import * as E from '../profile-error-jump.js';
function check(n,name,fn){ test(`${n}. ${name}`,()=>{ assert.ok(fn()); }); }
const dirty=(cust,ctrl)=>F.dirtyProfileFieldKeys(cust,[ctrl],null);
const checks = [
 ['F1 word-joiner/variation id value checkbox-word cleaned', () =>
   F.canonicalProfileFieldId('pho\u2060neInput') === 'phoneInput'
   && F.profileFieldSaveEntry('profileNameInput', { type: 'text', value: 'Ah\u2060mad\ufe0f' }).value === 'Ahmad'
   && F.profileCheckboxChecked('tr\u2060ue') === true],
 ['F2 word-joiner/variation control type recognised', () =>
   F.profileFieldSaveEntry('prefersSmsCheckbox', { type: 'check\u2060box', checked: true }).value === true
   && F.profileFieldSaveEntry('wifiPasswordInput', { type: 'pass\ufe0fword', value: 'a\u0640b' }).value === 'a\u0640b'],
 ['F3 compound placeholder dirty missing, real compound dirty', () =>
   dirty({ name: 'N/A - unknown' }, { id: 'profileNameInput', type: 'text', value: '' }).length === 0
   && dirty({ name: 'unknown' }, { id: 'profileNameInput', type: 'text', value: 'none / tbd' }).length === 0
   && dirty({ name: 'Dummy - Staff' }, { id: 'profileNameInput', type: 'text', value: '' }).includes('name')],
 ['F4 compound placeholder save emptied, real and password kept', () =>
   F.profileFieldSaveEntry('profileNameInput', { type: 'text', value: 'N/A - unknown' }).value === ''
   && F.profileFieldSaveEntry('profileNameInput', { type: 'text', value: 'Dummy - Staff' }).value === 'Dummy - Staff'
   && F.profileFieldSaveEntry('wifiPasswordInput', { type: 'password', value: 'N/A - unknown' }).value === 'N/A - unknown'],
 ['F5 dot/slash stored date dirty-equal, impossible dirty', () =>
   dirty({ connectionDate: '2026.01.05' }, { id: 'connectionDateInput', type: 'date', value: '2026-01-05' }).length === 0
   && dirty({ connectionDate: '2026/01/06' }, { id: 'connectionDateInput', type: 'date', value: '2026-01-06' }).length === 0
   && dirty({ connectionDate: '2026.02.30' }, { id: 'connectionDateInput', type: 'date', value: '2026-02-28' }).includes('connectionDate')],
 ['F6 month-name stored date dirty-equal, impossible dirty', () =>
   dirty({ connectionDate: '5 Jan 2026' }, { id: 'connectionDateInput', type: 'date', value: '2026-01-05' }).length === 0
   && dirty({ connectionDate: '31 Feb 2026' }, { id: 'connectionDateInput', type: 'date', value: '2026-02-28' }).includes('connectionDate')],
 ['F7 datetime impossible offset/seconds dirty, valid equal', () =>
   dirty({ connectionDate: '2026-01-05T10:00+99:99' }, { id: 'connectionDateInput', type: 'date', value: '2026-01-05' }).includes('connectionDate')
   && dirty({ connectionDate: '2026-01-05T10:00:99' }, { id: 'connectionDateInput', type: 'date', value: '2026-01-05' }).includes('connectionDate')
   && dirty({ connectionDate: '2026-01-05T10:00+05:00' }, { id: 'connectionDateInput', type: 'date', value: '2026-01-05' }).length === 0],
 ['F8 currency-marked amount dirty-equal, leading-zero not figure', () =>
   dirty({ monthlySellingAmount: 2000 }, { id: 'monthlySellingAmountInput', type: 'text', value: 'PKR 2,000' }).length === 0
   && dirty({ monthlySellingAmount: 2000 }, { id: 'monthlySellingAmountInput', type: 'text', value: 'Rs. 2000/-' }).length === 0
   && dirty({ phone: '300' }, { id: 'phoneInput', type: 'text', value: '0300' }).includes('phone')],
 ['F9 absurd numeric save refused, safe kept', () =>
   F.profileFieldSaveEntry('monthlySellingAmountInput', { type: 'number', value: 1e21 }).value === ''
   && F.profileFieldSaveEntry('monthlySellingAmountInput', { type: 'number', value: 9007199254740993 }).value === ''
   && F.profileFieldSaveEntry('monthlySellingAmountInput', { type: 'number', value: 2000 }).value === '2000'],
 ['F10 stored alias placeholder entries dropped in dirty', () =>
   dirty({ searchAliases: ['N/A - unknown', 'Dum\u2060my', 'unknown'] }, { id: 'searchAliasesInput', type: 'text', value: 'Dummy' }).length === 0],
 ['H11 word-joiner/variation label and name cleaned', () =>
   H.buildProfileHeaderStrip({ outstanding: 0, packageLabel: 'Fib\u2060er 20' }).packageLabel === 'Fiber 20'
   && H.buildProfileHeaderStrip({ outstanding: 0, customerName: 'Dum\ufe0fmy' }).customerName === 'Dummy'],
 ['H12 compound placeholder label name labels fallback, real kept', () => {
   const s = H.buildProfileHeaderStrip({ outstanding: 100, packageLabel: 'N/A - unknown', customerName: 'none / tbd' });
   return s.packageLabel === 'Not set' && s.customerName === ''
     && H.buildProfileHeaderStrip({ outstanding: 0, packageLabel: 'Fiber - 20' }).packageLabel === 'Fiber - 20'
     && H.profileHeaderStripText(s, undefined, { dues: 'N/A - unknown' }).includes('Total dues');
 }],
 ['H13 dot/slash date canonical, impossible null', () =>
   H.validProfileHeaderStripDay('2026.01.05') === '2026-01-05'
   && H.buildProfileHeaderStrip({ outstanding: 0, lastPayment: { amount: 100, date: '2026/01/05' } }).lastPayment.date === '2026-01-05'
   && H.validProfileHeaderStripDay('2026.02.30') === null],
 ['H14 month-name date canonical, impossible null', () =>
   H.validProfileHeaderStripDay('5 Jan 2026') === '2026-01-05'
   && H.validProfileHeaderStripDay('Jan 5, 2026') === '2026-01-05'
   && H.validProfileHeaderStripDay('31 Feb 2026') === null],
 ['H15 currency-marked amount canonical, damaged refused', () =>
   H.buildProfileHeaderStrip({ outstanding: 'PKR 1,000' })?.duesCents === 100000
   && H.buildProfileHeaderStrip({ outstanding: 'Rs. 1000/-' })?.duesCents === 100000
   && H.buildProfileHeaderStrip({ outstanding: 'PKR 1 2 3' }) === null],
 ['H16 zero customer id refused, 036 kept', () =>
   H.buildProfileHeaderStrip({ outstanding: 0, customerId: '0' }).customerId === ''
   && H.buildProfileHeaderStrip({ outstanding: 0, customerId: 0 }).customerId === ''
   && H.buildProfileHeaderStrip({ outstanding: 0, customerId: '036' }).customerId === '036'],
 ['H17 gone last payment excluded, active kept', () =>
   H.buildProfileHeaderStrip({ outstanding: 0, lastPayment: { amount: 100, date: '2026-01-05', status: 'voided' } }).lastPayment === null
   && H.buildProfileHeaderStrip({ outstanding: 0, lastPayment: { amount: 100, date: '2026-01-05', state: 'refunded' } }).lastPayment === null
   && H.buildProfileHeaderStrip({ outstanding: 0, lastPayment: { amount: 100, date: '2026-01-05', status: 'active' } }).lastPayment.amountCents === 10000],
 ['H18 compound placeholder formatter fallback', () => {
   const s = H.buildProfileHeaderStrip({ outstanding: 100, nextDueDate: '2026-01-05' });
   return H.profileHeaderStripText(s, () => 'N/A - unknown').includes('PKR 100')
     && H.profileHeaderStripHtml(s, undefined, {}, () => 'none / tbd').includes('2026-01-05');
 }],
 ['H19 word-joiner formatter fallback and labels cleaned', () => {
   const s = H.buildProfileHeaderStrip({ outstanding: 100 });
   return H.profileHeaderStripText(s, () => ' \u2060\ufe0f ').includes('PKR 100')
     && H.profileHeaderStripText(s, undefined, { dues: 'Total\u2060 dues' }).includes('Total dues');
 }],
 ['E20 compound placeholder suffix jumps, placeholder-only form', () =>
   E.resolveProfileErrorTarget('contributors - unknown').kind === 'contributors'
   && E.resolveProfileErrorTarget('phoneInput - unknown').id === 'phoneInput'
   && E.resolveProfileErrorTarget('N/A - unknown').kind === 'form'
   && E.profileErrorBannerClearsOnInput('contributors', { inContributors: 'true' }) === false],
];
checks.forEach(([name,fn],i)=>check(i+1,name,fn));
