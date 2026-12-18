import test from 'node:test';
import assert from 'node:assert/strict';

// Customers list profile completion / per-field save / error-jump JS
// batch. Pattern-fake data only; no real customer data.
import {
  isProfileFieldFilled, countProfileCompletionFromControls, profileCompletionBar,
} from '../profile-completion.js';
import { profileFieldSaveEntry, dirtyProfileFieldKeys } from '../profile-field-save.js';
import { resolveProfileErrorTarget, profileErrorBannerClearsOnInput } from '../profile-error-jump.js';

const ctrl = (id, type, value, checked = false) => ({ id, type, value, checked });

test('1 completion: invisible/forge-only and forge-wrapped placeholder unfilled', () => {
  assert.equal(isProfileFieldFilled('\u200b\u200e\u200f'), false);
  assert.equal(isProfileFieldFilled('\u200eNot set\u200f'), false);
  assert.equal(isProfileFieldFilled('Ali\u200b Raza'), true);
});

test('2 completion: placeholder variants unfilled', () => {
  for (const value of ['not  set', 'not-set', 'Not set.', '-', '—', 'null', 'undefined', 'n/a']) {
    assert.equal(isProfileFieldFilled(value), false, value);
  }
  assert.equal(isProfileFieldFilled('Shahdara'), true);
});

test('3 completion: garbage non-iterable controls read 0/68, never throw', () => {
  assert.equal(countProfileCompletionFromControls({}).filled, 0);
  assert.equal(countProfileCompletionFromControls(42).total, 68);
  assert.equal(countProfileCompletionFromControls('phoneInput').filled, 0);
});

test('4 completion: control id/type variants map through the same map', () => {
  const counted = countProfileCompletionFromControls([
    ctrl(' phoneInput ', 'tel', '0300-0000000'),
    ctrl('cnicInput', ' CHECKBOX ', '', true),
  ]);
  assert.equal(counted.filled, 2);
});

test('5 completion: a filled duplicate is not erased by a blank duplicate', () => {
  const counted = countProfileCompletionFromControls([
    ctrl('phoneInput', 'tel', '0300-0000000'),
    ctrl('phoneInput', 'tel', ''),
  ]);
  assert.equal(counted.filled, 1);
});

test('6 completion bar: string/Urdu/grouped counts, garbage refused', () => {
  assert.equal(profileCompletionBar('۳۴', '68').percent, 50);
  assert.equal(profileCompletionBar('1,000', '2,000').percent, 50);
  assert.equal(profileCompletionBar('0x10', 68).percent, 0);
  assert.equal(profileCompletionBar([34], 68).percent, 0);
  assert.equal(profileCompletionBar('1e2', 68).percent, 0);
});

test('7 field save: forge ids never build a patch', () => {
  for (const id of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
    assert.equal(profileFieldSaveEntry(id, ctrl(id, 'text', 'x')), null, id);
  }
});

test('8 field save: id variant maps, non-string id is null', () => {
  assert.deepEqual(
    profileFieldSaveEntry(' phoneInput ', ctrl('phoneInput', 'tel', '0300-0000000')),
    { key: 'phone', value: '0300-0000000' },
  );
  assert.equal(profileFieldSaveEntry(['phoneInput'], ctrl('phoneInput', 'tel', 'x')), null);
  assert.equal(profileFieldSaveEntry({ toString: () => 'phoneInput' }, ctrl('phoneInput', 'tel', 'x')), null);
});

test('9 field save: garbage control null, checkbox type variant is boolean', () => {
  assert.equal(profileFieldSaveEntry('phoneInput', []), null);
  assert.equal(profileFieldSaveEntry('phoneInput', 'x'), null);
  assert.deepEqual(
    profileFieldSaveEntry('prefersSmsCheckbox', { type: ' Checkbox ', checked: true }),
    { key: 'prefersSms', value: true },
  );
  assert.deepEqual(
    profileFieldSaveEntry('prefersSmsCheckbox', { type: 'checkbox', checked: 'true' }),
    { key: 'prefersSms', value: false },
  );
});

test('10 field save: numeric value, bidi strip non-password only', () => {
  assert.deepEqual(
    profileFieldSaveEntry('monthlySellingAmountInput', ctrl('x', 'number', 2000)),
    { key: 'monthlySellingAmount', value: '2000' },
  );
  assert.deepEqual(
    profileFieldSaveEntry('phoneInput', ctrl('x', 'tel', '\u200e0300-0000000')),
    { key: 'phone', value: '0300-0000000' },
  );
  assert.deepEqual(
    profileFieldSaveEntry('wifiPasswordInput', ctrl('x', 'password', '\u200epass-1')),
    { key: 'wifiPassword', value: '\u200epass-1' },
  );
});

test('11 dirty: garbage/duplicate/forge controls invent nothing', () => {
  assert.deepEqual(dirtyProfileFieldKeys({ phone: '0300-0000000' }, {}, null), []);
  assert.deepEqual(dirtyProfileFieldKeys({ phone: '0300-0000000' }, 42, null), []);
  assert.deepEqual(dirtyProfileFieldKeys({ phone: '0300-0000000' }, [
    ctrl('phoneInput', 'tel', '0300-0000001'),
    ctrl('phoneInput', 'tel', '0300-0000001'),
    ctrl('__proto__', 'text', 'x'),
    ctrl('constructor', 'text', 'x'),
  ], null), ['phone']);
});

test('12 dirty: Urdu digits fold to the stored figure, password exempt', () => {
  assert.deepEqual(dirtyProfileFieldKeys({ phone: '03000000000' },
    [ctrl('phoneInput', 'tel', '۰۳۰۰۰۰۰۰۰۰۰')], null), []);
  assert.deepEqual(dirtyProfileFieldKeys({ phone: '03000000000' },
    [ctrl('phoneInput', 'tel', '۰۳۰۰۰۰۰۰۰۰۱')], null), ['phone']);
  assert.deepEqual(dirtyProfileFieldKeys({ wifiPassword: 'pass123' },
    [ctrl('wifiPasswordInput', 'password', 'pass۱۲۳')], null), ['wifiPassword']);
});

test('13 dirty: grouped/trailing-zero figure is the stored figure', () => {
  assert.deepEqual(dirtyProfileFieldKeys({ monthlySellingAmount: 2000 },
    [ctrl('monthlySellingAmountInput', 'number', '2,000')], null), []);
  assert.deepEqual(dirtyProfileFieldKeys({ monthlySellingAmount: 2000 },
    [ctrl('monthlySellingAmountInput', 'number', '2000.00')], null), []);
  assert.deepEqual(dirtyProfileFieldKeys({ monthlySellingAmount: 2000 },
    [ctrl('monthlySellingAmountInput', 'number', '2000.50')], null), ['monthlySellingAmount']);
});

test('14 dirty: date-only control matches the stored ISO datetime date', () => {
  assert.deepEqual(dirtyProfileFieldKeys({ connectionDate: '2026-01-15T00:00:00.000Z' },
    [ctrl('connectionDateInput', 'date', '2026-01-15')], null), []);
  assert.deepEqual(dirtyProfileFieldKeys({ connectionDate: '2026-01-15T00:00:00.000Z' },
    [ctrl('connectionDateInput', 'date', '2026-01-16')], null), ['connectionDate']);
});

test('15 dirty: stored alias array joins with blank/garbage entries dropped', () => {
  assert.deepEqual(dirtyProfileFieldKeys({ searchAliases: ['Haji', '', null, 'School', {}] },
    [ctrl('searchAliasesInput', 'text', 'Haji, School')], null), []);
});

test('16 dirty: stored checkbox variants read as booleans', () => {
  assert.deepEqual(dirtyProfileFieldKeys({ paused: 'true', prefersSms: 1 }, [
    ctrl('pauseBillingCheckbox', 'checkbox', 'on', true),
    ctrl('prefersSmsCheckbox', 'checkbox', 'on', true),
  ], null), []);
  assert.deepEqual(dirtyProfileFieldKeys({ paused: 'false' },
    [ctrl('pauseBillingCheckbox', 'checkbox', 'on', true)], null), ['paused']);
});

test('17 dirty: whitespace/forge equivalence, password exempt', () => {
  assert.deepEqual(dirtyProfileFieldKeys({ name: 'Ali Raza' },
    [ctrl('profileNameInput', 'text', 'Ali  \u200eRaza ')], null), []);
  assert.deepEqual(dirtyProfileFieldKeys({ wifiPassword: 'old pass' },
    [ctrl('wifiPasswordInput', 'password', 'old  pass')], null), ['wifiPassword']);
});

test('18 dirty: a garbage open snapshot never falsely cleans an edit', () => {
  assert.deepEqual(dirtyProfileFieldKeys({ phone: '0300-0000000' },
    [ctrl('phoneInput', 'tel', '')], { phoneInput: 'garbage' }), ['phone']);
  assert.deepEqual(dirtyProfileFieldKeys({ phone: '0300-0000000' },
    [ctrl('phoneInput', 'tel', '')], { phoneInput: [] }), ['phone']);
});

test('19 error jump: id variants canonicalise to the exact control', () => {
  assert.deepEqual(resolveProfileErrorTarget(' phoneInput '), { kind: 'field', id: 'phoneInput' });
  assert.deepEqual(resolveProfileErrorTarget('PHONEINPUT'), { kind: 'field', id: 'phoneInput' });
  assert.deepEqual(resolveProfileErrorTarget('\u200ephoneInput'), { kind: 'field', id: 'phoneInput' });
  assert.deepEqual(resolveProfileErrorTarget(' Contributors '), { kind: 'contributors' });
  assert.deepEqual(resolveProfileErrorTarget(['phoneInput']), { kind: 'form' });
  assert.deepEqual(resolveProfileErrorTarget('__proto__'), { kind: 'form' });
});

test('20 error banner: clears on variant input, form-level never clears', () => {
  assert.equal(profileErrorBannerClearsOnInput('phoneInput', { id: ' phoneInput ' }), true);
  assert.equal(profileErrorBannerClearsOnInput(' phoneInput ', { id: 'PHONEINPUT' }), true);
  assert.equal(profileErrorBannerClearsOnInput('contributors', { inContributors: true }), true);
  assert.equal(profileErrorBannerClearsOnInput('contributors', { inContributors: 'true' }), false);
  assert.equal(profileErrorBannerClearsOnInput('', { id: 'phoneInput' }), false);
  assert.equal(profileErrorBannerClearsOnInput('phoneInput', 'phoneInput'), false);
});
