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

// CSS Phase 4 G22j1 (content-words slice 144): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22J1 = {
  'Continuous Feeder Span Length:': 'مسلسل فیڈر اسپین لمبائی:',
  'Shahdara Span Route Preset:': 'شاہدرہ اسپین راستہ پیش سیٹ:',
  'Ambient Temp (°C):': 'ماحولی درجہ حرارت (°C):',
  'Cleave Length Delta (µm):': 'کلیو لمبائی فرق (µm):',
  'Subscriber Name / Account:': 'صارف نام / اکاؤنٹ:',
  'Fast Connector Model:': 'فاسٹ کنیکٹر ماڈل:',
  'Interface Polish Standard:': 'انٹرفیس پالش معیار:',
  'Index-Matching Gel Condition:': 'انڈیکس مماثل جیل حالت:',
  'Fiber Cleave Gap Spacing (µm):': 'فائبر کلیو خلا فاصلہ (µm):',
  'Tensile Proof Load (Newtons):': 'تناؤ ثبوت بوجھ (نیوٹن):'
};

const G22J1_ARIA = {
  'How Saad\'s salary is calculated': 'سعد کی تنخواہ کیسے گنی جاتی ہے',
  'Saad attendance dates for selected month': 'منتخب مہینے کی سعد حاضری تاریخیں',
  'Umair workdays for selected month': 'منتخب مہینے کے عمیر کام دن',
  'Promise follow-up filters': 'وعدہ پیروی چھانٹ',
  'Promises list': 'وعدوں کی فہرست',
  'Close welcome slip': 'خوش آمدید پرچی بند کریں'
};

test('G22j1: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22J1)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22j1: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22J1)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22j1: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22J1_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22j1: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand five hundred five visible entries
  // before this slice, ten added here; eight hundred
  // thirty-four aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2225); // G22q2 slice 215 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22j1: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Promise follow-up filters');
  const meterEl = ariaEl('Close welcome slip');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'وعدہ پیروی چھانٹ');
  assert.equal(meterEl.attrs['aria-label'], 'خوش آمدید پرچی بند کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Promise follow-up filters');
  assert.equal(meterEl.attrs['aria-label'], 'Close welcome slip');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
