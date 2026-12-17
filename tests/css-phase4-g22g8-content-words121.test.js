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

// CSS Phase 4 G22g8 (content-words slice 121): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22G8 = {
  'Senior Splicer / Jointer:': 'سینئر سپلائسر / جوائنٹر:',
  'Mid-Span Splicing Notes:': 'درمیانی حصہ سپلائسنگ نوٹس:',
  'Power Logger Telemetry Preset:': 'پاور لاگر ٹیلی میٹری پیش سیٹ:',
  'Optical Wavelength:': 'آپٹیکل طول موج:',
  'Sampling Rate:': 'نمونہ شرح:',
  'ONT Rx Sensitivity (dBm):': 'ONT Rx حساسیت (dBm):',
  'Telemetry Samples (dBm, comma separated):': 'ٹیلی میٹری نمونے (dBm، کوما سے الگ):',
  'Inspector / Lead:': 'انسپکٹر / لیڈ:',
  'Drop Retention Preset:': 'ڈراپ گرفت پیش سیٹ:',
  'Drop Cable Construction:': 'ڈراپ کیبل ساخت:'
};

const G22G8_ARIA = {
  'Close owner PIN dialog': 'مالک PIN ڈائیلاگ بند کریں',
  'Close advance payment dialog': 'پیشگی ادائیگی ڈائیلاگ بند کریں',
  'Close payment proof dialog': 'ادائیگی ثبوت ڈائیلاگ بند کریں',
  'Close saved receipt image dialog': 'محفوظ رسید تصویر ڈائیلاگ بند کریں',
  'Close receipt history dialog': 'رسید تاریخ ڈائیلاگ بند کریں',
  'Customers holding advance': 'پیشگی رقم رکھنے والے گاہک'
};

test('G22g8: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22G8)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22g8: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22G8)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22g8: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22G8_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22g8: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand two hundred seventy-five visible entries before
  // this slice, ten added here; six hundred ninety-six aria
  // entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2075); // G22o7 slice 200 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22g8: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Close owner PIN dialog');
  const meterEl = ariaEl('Customers holding advance');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'مالک PIN ڈائیلاگ بند کریں');
  assert.equal(meterEl.attrs['aria-label'], 'پیشگی رقم رکھنے والے گاہک');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Close owner PIN dialog');
  assert.equal(meterEl.attrs['aria-label'], 'Customers holding advance');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
