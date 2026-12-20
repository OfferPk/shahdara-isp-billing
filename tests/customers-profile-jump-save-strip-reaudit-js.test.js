// Customers profile error-jump/field-save/header-strip re-audit pin.
// Pattern-fake only; no real customer data. Old/stored IDs unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../profile-field-save.js';
import * as H from '../profile-header-strip.js';
import * as E from '../profile-error-jump.js';
function check(n,name,fn){ test(`${n}. ${name}`,()=>{ assert.ok(fn()); }); }
const checks = [
 ['F1 fullwidth id', () => F.canonicalProfileFieldId('ｐｈｏｎｅＩｎｐｕｔ') === 'phoneInput'
   && F.profileFieldSaveEntry('ｐｈｏｎｅＩｎｐｕｔ', { type: 'text', value: '0300' })?.key === 'phone'],
 ['F2 tatweel/ALM id+value', () => F.canonicalProfileFieldId('pho\u0640ne\u061cInput') === 'phoneInput'
   && F.profileFieldSaveEntry('profileNameInput', { type: 'text', value: 'Ah\u0640mad\u00ad' }).value === 'Ahmad'
   && F.profileFieldSaveEntry('wifiPasswordInput', { type: 'password', value: 'a\u0640b' }).value === 'a\u0640b'],
 ['F3 dot/slash id', () => F.canonicalProfileFieldId('phone.input') === 'phoneInput'
   && F.canonicalProfileFieldId('phone/input') === 'phoneInput'],
 ['F4 fullwidth checkbox', () => F.profileFieldSaveEntry('prefersSmsCheckbox', { type: 'ｃｈｅｃｋｂｏｘ', checked: true }).value === true
   && F.profileCheckboxChecked('ｔｒｕｅ') === true && F.profileCheckboxChecked('tr\u0640ue') === true
   && F.profileCheckboxChecked('ہاں') === true],
 ['F5 throwing getters field-save', () => {
   const bad = {}; Object.defineProperty(bad, 'type', { get() { throw new Error('x'); } });
   Object.defineProperty(bad, 'value', { get() { throw new Error('x'); } });
   const entry = F.profileFieldSaveEntry('profileNameInput', bad);
   const cust = {}; Object.defineProperty(cust, 'name', { get() { throw new Error('x'); } });
   const dirty = F.dirtyProfileFieldKeys(cust, [{ id: 'profileNameInput', type: 'text', value: 'B' }], null);
   return entry.key === 'name' && entry.value === '' && dirty.includes('name');
 }],
 ['F6 dirty fullwidth/tatweel/placeholder', () =>
   F.dirtyProfileFieldKeys({ name: 'Ahmad' }, [{ id: 'profileNameInput', type: 'text', value: 'Ａｈｍａｄ' }], null).length === 0
   && F.dirtyProfileFieldKeys({ name: 'unknown' }, [{ id: 'profileNameInput', type: 'text', value: '' }], null).length === 0
   && F.dirtyProfileFieldKeys({ name: 'نامعلوم' }, [{ id: 'profileNameInput', type: 'text', value: 'ｎ／ａ' }], null).length === 0],
 ['F7 dirty lakh/Urdu grouping', () =>
   F.dirtyProfileFieldKeys({ monthlySellingAmount: 100000 }, [{ id: 'monthlySellingAmountInput', type: 'text', value: '1,00,000' }], null).length === 0
   && F.dirtyProfileFieldKeys({ monthlySellingAmount: 2000.5 }, [{ id: 'monthlySellingAmountInput', type: 'text', value: '۲٬۰۰۰٫۵۰' }], null).length === 0],
 ['F8 dirty absurd date/time', () =>
   F.dirtyProfileFieldKeys({ connectionDate: '9999-01-01T10:00' }, [{ id: 'connectionDateInput', type: 'date', value: '9999-01-01' }], null).includes('connectionDate')
   && F.dirtyProfileFieldKeys({ connectionDate: '2026-01-01T99:99' }, [{ id: 'connectionDateInput', type: 'date', value: '2026-01-01' }], null).includes('connectionDate')
   && F.dirtyProfileFieldKeys({ connectionDate: '2026-01-01T10:00' }, [{ id: 'connectionDateInput', type: 'date', value: '2026-01-01' }], null).length === 0],
 ['H9 placeholder variants', () =>
   H.buildProfileHeaderStrip({ outstanding: 0, packageLabel: 'tbd' }).packageLabel === 'Not set'
   && H.buildProfileHeaderStrip({ outstanding: 0, packageLabel: 'نامعلوم' }).packageLabel === 'Not set'
   && H.buildProfileHeaderStrip({ outstanding: 0, packageLabel: 'ｎ／ａ', customerName: 'tbd' }).customerName === ''
   && H.profileHeaderStripText(H.buildProfileHeaderStrip({ outstanding: 100 }), undefined, { dues: 'ｎｕｌｌ' }).includes('Total dues')],
 ['H10 tatweel/notset label', () =>
   H.buildProfileHeaderStrip({ outstanding: 0, packageLabel: 'Fib\u0640er 20' }).packageLabel === 'Fiber 20'
   && H.buildProfileHeaderStrip({ outstanding: 0, packageLabel: 'notset' }).packageLabel === 'Not set'
   && H.buildProfileHeaderStrip({ outstanding: 0, packageLabel: 'ｎｏｔ ｓｅｔ' }).packageLabel === 'Not set'],
 ['H11 absurd/disguised date', () =>
   H.validProfileHeaderStripDay('9999-01-01') === null
   && H.validProfileHeaderStripDay('0001-01-01') === null
   && H.validProfileHeaderStripDay('2026-01-05T10:00+99:99') === null
   && H.validProfileHeaderStripDay('2026\u0640-01\u200b-05') === '2026-01-05'],
 ['H12 amount lakh/Urdu/damaged-space', () =>
   H.buildProfileHeaderStrip({ outstanding: '1,00,000' })?.duesCents === 10000000
   && H.buildProfileHeaderStrip({ outstanding: '۲٬۰۰۰٫۵۰' })?.duesCents === 200050
   && H.buildProfileHeaderStrip({ outstanding: '1 2 3' }) === null
   && H.buildProfileHeaderStrip({ outstanding: '1 000' })?.duesCents === 100000],
 ['H13 throwing getters header', () => {
   const input = { outstanding: 100 };
   Object.defineProperty(input, 'packageLabel', { get() { throw new Error('x'); } });
   const strip = H.buildProfileHeaderStrip(input);
   const labels = {}; Object.defineProperty(labels, 'dues', { get() { throw new Error('x'); } });
   const badStrip = { dues: 0, packageLabel: 'Fiber' };
   Object.defineProperty(badStrip, 'duesCents', { get() { throw new Error('x'); } });
   return strip.packageLabel === 'Not set'
     && H.profileHeaderStripText(strip, undefined, labels).includes('Total dues')
     && H.profileHeaderStripText(badStrip).includes('unavailable')
     && H.profileHeaderStripHtml(badStrip) === '';
 }],
 ['H14 formatter forge/placeholder', () => {
   const strip = H.buildProfileHeaderStrip({ outstanding: 100, nextDueDate: '2026-01-05' });
   return !H.profileHeaderStripText(strip, () => 'PKR \u202e100').includes('\u202e')
     && H.profileHeaderStripText(strip, () => 'unknown').includes('PKR 100')
     && !H.profileHeaderStripHtml(strip, undefined, {}, () => '2026\u202e-01-05').includes('\u202e');
 }],
 ['H15 absurd numeric id', () => {
   const s = H.buildProfileHeaderStrip({ customerId: 1e21, customerName: 9007199254740993, outstanding: 0, packageLabel: 123 });
   return s.customerId === '' && s.customerName === '' && s.packageLabel === '123'
     && H.buildProfileHeaderStrip({ customerId: 123, outstanding: 0 }).customerId === '123';
 }],
 ['E16 fullwidth contributors', () =>
   E.resolveProfileErrorTarget('ｃｏｎｔｒｉｂｕｔｏｒｓ').kind === 'contributors'
   && E.resolveProfileErrorTarget('ｃｏｎｔｒｉｂｕｔｏｒｓｅｄｉｔｏｒ').kind === 'contributors'],
 ['E17 tatweel/dot contributors', () =>
   E.resolveProfileErrorTarget('contribu\u0640tors.editor').kind === 'contributors'
   && E.resolveProfileErrorTarget('contributors/editor').kind === 'contributors'],
 ['E18 throwing input getters', () => {
   const a = {}; Object.defineProperty(a, 'id', { get() { throw new Error('x'); } });
   const b = {}; Object.defineProperty(b, 'inContributors', { get() { throw new Error('x'); } });
   return E.profileErrorBannerClearsOnInput('phoneInput', a) === false
     && E.profileErrorBannerClearsOnInput('contributors', b) === false;
 }],
 ['E19 fullwidth/tatweel field error', () =>
   E.resolveProfileErrorTarget('ｐｈｏｎｅＩｎｐｕｔ').id === 'phoneInput'
   && E.profileErrorBannerClearsOnInput('phoneInput', { id: 'pho\u0640neInput' }) === true],
 ['E20 placeholder error + flag variants', () =>
   E.resolveProfileErrorTarget('ｎ／ａ').kind === 'form'
   && E.profileErrorBannerClearsOnInput('نامعلوم', { inContributors: true }) === false
   && E.profileErrorBannerClearsOnInput('contribu\u0640tors', { inContributors: true }) === true
   && E.profileErrorBannerClearsOnInput('contributors', { inContributors: 'true' }) === false],
];
checks.forEach(([name,fn],i)=>check(i+1,name,fn));
