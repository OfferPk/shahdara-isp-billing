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

// CSS Phase 4 G22f2 (content-words slice 105): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22F2 = {
  'Distribution Preset:': 'تقسیم پری سیٹ:',
  'ODN Power Class:': 'ODN پاور کلاس:',
  'Field Scenario Preset:': 'فیلڈ منظرنامہ پری سیٹ:',
  'Fiber Glass Standard:': 'فائبر گلاس معیار:',
  'Optical Receiver (ONU / BONT Class):': 'آپٹیکل ریسیور (ONU / BONT کلاس):',
  'Optical Network Standard:': 'آپٹیکل نیٹ ورک معیار:',
  'Cleaver Equipment Model:': 'کلیور آلات ماڈل:',
  'Blade Carriage Height:': 'بلیڈ کیریج اونچائی:',
  'Span Topology Preset:': 'اسپین ٹوپولوجی پری سیٹ:',
  'Optical Link Name:': 'آپٹیکل لنک نام:'
};

const G22F2_ARIA = {
  'Close invoice modal': 'انوائس موڈل بند کریں',
  'Bill invoice preview': 'بل انوائس جائزہ',
  'Close ledger audit modal': 'لیجر آڈٹ موڈل بند کریں',
  'Audited monthly ledger table': 'آڈٹ شدہ ماہانہ لیجر جدول',
  'Close daily register modal': 'روزانہ رجسٹر موڈل بند کریں',
  'Select register date': 'رجسٹر تاریخ منتخب کریں'
};

test('G22f2: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22F2)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22f2: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22F2)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22f2: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22F2_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22f2: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand one hundred fifteen visible entries before this
  // slice, ten added here; six hundred aria
  // entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2015); // G22o1 slice 194 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22f2: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Close invoice modal');
  const meterEl = ariaEl('Select register date');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'انوائس موڈل بند کریں');
  assert.equal(meterEl.attrs['aria-label'], 'رجسٹر تاریخ منتخب کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Close invoice modal');
  assert.equal(meterEl.attrs['aria-label'], 'Select register date');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
