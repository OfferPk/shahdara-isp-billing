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

// CSS Phase 4 G22d1 (content-words slice 84): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22D1 = {
  'SC/APC Green Clean (-65 dB)': 'SC/APC سبز صاف (-65 dB)',
  'SC/UPC Blue Clean (-50 dB)': 'SC/UPC نیلا صاف (-50 dB)',
  'Dust / Grease Contaminated (-26 dB)': 'گرد / چکنائی آلودہ (-26 dB)',
  'APC in UPC Mismatch (-18 dB)': 'UPC میں APC بے میل (-18 dB)',
  'Uncapped Open End (-14.7 dB)': 'بغیر ڈھکن کھلا سرا (-14.7 dB)',
  'SC/UPC (Ultra Physical Contact - Blue)': 'SC/UPC (انتہائی جسمانی رابطہ - نیلا)',
  'FC/UPC (Screw-Threaded Metallic)': 'FC/UPC (پیچ دار دھاتی)',
  'SC/UPC (Blue)': 'SC/UPC (نیلا)',
  'SC/APC (Green)': 'SC/APC (سبز)',
  'Remove version id': 'نسخہ شناخت ہٹائیں'
};

const G22D1_ARIA = {
  'Live Fiber Identifier Schematic and LCD': 'لائیو فائبر شناخت خاکہ اور LCD',
  'Close MPO modal': 'MPO بند کریں',
  'Select MPO Topology Preset': 'MPO ساخت پری سیٹ منتخب کریں',
  'Select Polarity Method': 'قطبیت طریقہ منتخب کریں',
  'Select Fiber Count': 'فائبر تعداد منتخب کریں',
  'Select End A Gender': 'سرا A قسم منتخب کریں'
};

test('G22d1: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22D1)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22d1: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22D1)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22d1: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22D1_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22d1: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Nine hundred five visible entries before this slice,
  // ten added here; four hundred seventy-four aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2285); // G22q2 slice 215 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22d1: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Live Fiber Identifier Schematic and LCD');
  const meterEl = ariaEl('Close MPO modal');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'لائیو فائبر شناخت خاکہ اور LCD');
  assert.equal(meterEl.attrs['aria-label'], 'MPO بند کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Live Fiber Identifier Schematic and LCD');
  assert.equal(meterEl.attrs['aria-label'], 'Close MPO modal');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
