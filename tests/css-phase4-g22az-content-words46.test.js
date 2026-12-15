import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ARIA_LABEL_TEXT_UR,
  TRANSLATIONS,
  VISIBLE_TEXT_UR,
  translateVisibleElements,
  translateVisibleText
} from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

// CSS Phase 4 G22az (content-words slice 46): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AZ = {
  'Delivered date': 'حوالگی تاریخ',
  'All performance notes': 'تمام کارکردگی نوٹس',
  'Actions for next week': 'اگلے ہفتے کے اقدامات',
  'Counted by': 'گننے والا',
  'Expense': 'خرچ',
  'Mark seen': 'دیکھا ہوا نشان لگائیں',
  'Visitor name': 'مہمان کا نام',
  'Show overdue': 'تاخیر شدہ دکھائیں',
  'Show targets': 'اہداف دکھائیں',
  'Notes for one staff member': 'ایک عملے کے رکن کے نوٹس'
};

const G22AZ_ARIA = {
  'DWDM Optical Channel Transponder OSNR Budget Chart': 'ڈی ڈبلیو ڈی ایم آپٹیکل چینل ٹرانسپونڈر او ایس این آر بجٹ چارٹ',
  'Optical Supervisory Channel Telemetry and Transponder Loopback Chart': 'آپٹیکل نگران چینل ٹیلی میٹری اور ٹرانسپونڈر لوپ بیک چارٹ',
  'Metro Ethernet QinQ and LACP Trunk Saturation Chart': 'میٹرو ایتھرنیٹ کیو ان کیو اور ایل اے سی پی ٹرنک بھراؤ چارٹ',
  'Carrier SyncE and IEEE 1588v2 PTP Clock Synchronization Chart': 'کیریئر سنک ای اور آئی ای ای ای پی ٹی پی گھڑی ہم آہنگی چارٹ',
  'ROADM Flex-Grid WSS Dynamic Rerouting Chart': 'آر او اے ڈی ایم فلیکس گرڈ ڈبلیو ایس ایس متحرک راستہ تبدیلی چارٹ',
  'SFP Micro-OTDR Optical Reflectometry Trace Chart': 'ایس ایف پی مائیکرو او ٹی ڈی آر آپٹیکل عکاسی پیمائش نقش چارٹ'
};

test('G22az: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AZ)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22az: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AZ)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22az: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AZ_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22az: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Five hundred twenty-five visible entries before this slice,
  // ten added here; two hundred forty-six aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 565); // G22bc slice 49 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 270); // G22bc slice 49 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22az: the switch-time pass translates the new aria-labels and restores English', () => {
  const ariaEl = label => {
    const attrs = { 'aria-label': label };
    return {
      dataset: {}, children: [], childNodes: [], textContent: '',
      querySelectorAll: () => [],
      getAttribute: name => (name in attrs ? attrs[name] : null),
      setAttribute: (name, value) => { attrs[name] = value; },
      hasAttribute: name => name in attrs,
      attrs
    };
  };
  const closeEl = ariaEl('DWDM Optical Channel Transponder OSNR Budget Chart');
  const meterEl = ariaEl('SFP Micro-OTDR Optical Reflectometry Trace Chart');
  const otherEl = ariaEl('Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'ڈی ڈبلیو ڈی ایم آپٹیکل چینل ٹرانسپونڈر او ایس این آر بجٹ چارٹ');
  assert.equal(meterEl.attrs['aria-label'], 'ایس ایف پی مائیکرو او ٹی ڈی آر آپٹیکل عکاسی پیمائش نقش چارٹ');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'DWDM Optical Channel Transponder OSNR Budget Chart');
  assert.equal(meterEl.attrs['aria-label'], 'SFP Micro-OTDR Optical Reflectometry Trace Chart');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
});
