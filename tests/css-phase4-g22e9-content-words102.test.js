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

// CSS Phase 4 G22e9 (content-words slice 102): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22E9 = {
  'Target Coherent DWDM Span:': 'ہدف مربوط DWDM اسپین:',
  'Optical Modulation Format:': 'آپٹیکل ماڈیولیشن فارمیٹ:',
  'DSP Adaptive Equalizer Algorithm:': 'DSP موافق ایکولائزر الگورتھم:',
  'Target RoCEv2 Cluster:': 'ہدف RoCEv2 کلسٹر:',
  'Link Transmission Speed:': 'لنک ترسیل رفتار:',
  'Protected Optical Span:': 'محفوظ آپٹیکل اسپین:',
  'Switching Mode (APS):': 'سوئچنگ موڈ (APS):',
  'Reversion Policy:': 'واپسی پالیسی:',
  'Message Content (Editable):': 'پیغام مواد (قابلِ ترمیم):',
  'Source (From):': 'ماخذ (سے):'
};

const G22E9_ARIA = {
  'Inspector Name': 'معائنہ کار کا نام',
  'Inspection Notes': 'معائنہ نوٹس',
  'Close Cleaning modal': 'صفائی موڈل بند کریں',
  'Select Cleaning Preset': 'صفائی پری سیٹ منتخب کریں',
  'Cleaning Location': 'صفائی مقام',
  'Connector': 'کنیکٹر'
};

test('G22e9: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22E9)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22e9: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22E9)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22e9: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22E9_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22e9: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand eighty-five visible entries before this slice,
  // ten added here; five hundred eighty-two aria entries
  // before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2025); // G22o2 slice 195 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22e9: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Inspector Name');
  const meterEl = ariaEl('Connector');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'معائنہ کار کا نام');
  assert.equal(meterEl.attrs['aria-label'], 'کنیکٹر');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Inspector Name');
  assert.equal(meterEl.attrs['aria-label'], 'Connector');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
