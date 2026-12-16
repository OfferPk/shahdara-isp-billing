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

// CSS Phase 4 G22i9 (content-words slice 142): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22I9 = {
  'Joint Location / Enclosure:': 'جوائنٹ مقام / انکلوژر:',
  'Precision Cleaver Model:': 'درست کلیور ماڈل:',
  'Blade Channel (1-16):': 'بلیڈ چینل (1-16):',
  'Cleaves on Channel:': 'چینل پر کلیو:',
  'Anvil Scoring Height:': 'اینول اسکورنگ اونچائی:',
  'Cleave Angle θ (Deg):': 'کلیو زاویہ θ (ڈگری):',
  'Surface Morphology Defect:': 'سطحی ساخت خرابی:',
  'Certified Specialist:': 'تصدیق شدہ ماہر:',
  'Field / Enclosure Location:': 'فیلڈ / انکلوژر مقام:',
  'Technician Metrology Notes:': 'ٹیکنیشن پیمائش نوٹس:'
};

const G22I9_ARIA = {
  'Worklist telemetry chart': 'کام فہرست ٹیلی میٹری چارٹ',
  'Search worklist': 'کام فہرست تلاش کریں',
  'Filter by area': 'علاقے کے مطابق چھانٹیں',
  'Select collection period': 'وصولی مدت منتخب کریں',
  'Filter collection channel': 'وصولی چینل چھانٹیں',
  'Search collectors': 'وصول کنندگان تلاش کریں'
};

test('G22i9: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22I9)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22i9: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22I9)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22i9: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22I9_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22i9: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand four hundred eighty-five visible entries
  // before this slice, ten added here; eight hundred
  // twenty-two aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1615); // G22k1 slice 154 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 863); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22i9: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Worklist telemetry chart');
  const meterEl = ariaEl('Search collectors');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'کام فہرست ٹیلی میٹری چارٹ');
  assert.equal(meterEl.attrs['aria-label'], 'وصول کنندگان تلاش کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Worklist telemetry chart');
  assert.equal(meterEl.attrs['aria-label'], 'Search collectors');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
