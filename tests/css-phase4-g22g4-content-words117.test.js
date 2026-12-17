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

// CSS Phase 4 G22g4 (content-words slice 117): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22G4 = {
  'BFA Test Setup Preset:': 'BFA ٹیسٹ سیٹ اپ پیش سیٹ:',
  'Adapter Connector Type:': 'اڈاپٹر کنیکٹر قسم:',
  'Index Matching Medium (IMF):': 'انڈیکس میچنگ میڈیم (IMF):',
  'V-Groove Bed Condition:': 'V-گروو بیڈ حالت:',
  'Fiber End-Face Cleave Quality:': 'فائبر سرے کی سطح کلیو معیار:',
  'Field Notes / Observations:': 'فیلڈ نوٹس / مشاہدات:',
  'Bare Glass Strip Length (Target: 12.0 mm):': 'ننگی شیشہ پٹی لمبائی (ہدف: 12.0 ملی میٹر):',
  'Fiber Clamp Retention Force (Min: 2.0 N):': 'فائبر کلیمپ روک قوت (کم از کم: 2.0 N):',
  'SLS Injection Preset:': 'SLS انجیکشن پیش سیٹ:',
  'Modulation / Carrier Mode:': 'ماڈیولیشن / کیریئر موڈ:'
};

const G22G4_ARIA = {
  'Close subscriber quick profile': 'صارف فوری پروفائل بند کریں',
  'Billing Correctness and Ledger Reconciliation QA Suite': 'بلنگ درستگی اور کھاتا مفاہمت QA سوٹ',
  'Filter discrepancies': 'اختلافات چھانٹیں',
  'Database Data Integrity and Safe Repair Suite': 'ڈیٹا بیس ڈیٹا سالمیت اور محفوظ مرمت سوٹ',
  'Filter integrity findings': 'سالمیت نتائج چھانٹیں',
  'Monthly Collection vs Target Performance': 'ماہانہ وصولی بمقابلہ ہدف کارکردگی'
};

test('G22g4: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22G4)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22g4: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22G4)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22g4: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22G4_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22g4: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand two hundred thirty-five visible entries before
  // this slice, ten added here; six hundred seventy-two aria
  // entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1895); // G22m9 slice 182 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 863); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22g4: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Close subscriber quick profile');
  const meterEl = ariaEl('Monthly Collection vs Target Performance');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'صارف فوری پروفائل بند کریں');
  assert.equal(meterEl.attrs['aria-label'], 'ماہانہ وصولی بمقابلہ ہدف کارکردگی');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Close subscriber quick profile');
  assert.equal(meterEl.attrs['aria-label'], 'Monthly Collection vs Target Performance');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
