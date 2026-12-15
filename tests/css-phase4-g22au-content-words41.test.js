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

// CSS Phase 4 G22au (content-words slice 41): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AU = {
  'Goal id': 'ہدف شناخت',
  'Filter by year': 'سال کے مطابق چھانٹیں',
  'From date': 'آغاز تاریخ',
  'To date': 'اختتام تاریخ',
  'Promised date': 'وعدہ تاریخ',
  'Record an expiry note': 'میعاد ختم نوٹ درج کریں',
  'Paid date': 'ادا شدہ تاریخ',
  'Refund reference': 'واپسی حوالہ',
  'Age as of date': 'تاریخ کے مطابق عمر',
  'Date effective': 'مؤثر تاریخ'
};

const G22AU_ARIA = {
  'Pin Thermal Cycling QA to favorites': 'تھرمل سائیکلنگ QA پسندیدہ میں پن کریں',
  'Search payments by name, phone, amount, reference, or receipt number': 'نام، فون، رقم، حوالہ یا رسید نمبر سے ادائیگیاں تلاش کریں',
  'Quick filters': 'فوری چھانٹ',
  'Recent receipts': 'حالیہ رسیدیں',
  'Sort transactions': 'لین دین ترتیب دیں',
  'All recorded payments': 'تمام درج شدہ ادائیگیاں'
};

test('G22au: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AU)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22au: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AU)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22au: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AU_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22au: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Four hundred seventy-five visible entries before this slice,
  // ten added here; two hundred sixteen aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 565); // G22bc slice 49 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 270); // G22bc slice 49 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22au: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Pin Thermal Cycling QA to favorites');
  const meterEl = ariaEl('All recorded payments');
  const otherEl = ariaEl('Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'تھرمل سائیکلنگ QA پسندیدہ میں پن کریں');
  assert.equal(meterEl.attrs['aria-label'], 'تمام درج شدہ ادائیگیاں');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Pin Thermal Cycling QA to favorites');
  assert.equal(meterEl.attrs['aria-label'], 'All recorded payments');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
});
