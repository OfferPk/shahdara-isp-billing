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

// CSS Phase 4 G22h1 (content-words slice 124): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22H1 = {
  'Peel Force (N):': 'چھیلنے قوت (N):',
  'Residue Matrix (µm):': 'باقیات میٹرکس (µm):',
  'Target Core Extraction:': 'ہدف کور نکالنا:',
  'Furcation / Tubing Kit:': 'فرکیشن / ٹیوبنگ کٹ:',
  'Area / Distribution Node:': 'علاقہ / تقسیم نوڈ:',
  'Splice Technician:': 'اسپلائس ٹیکنیشن:',
  'Mechanical Splice Preset:': 'مکینیکل اسپلائس پیش سیٹ:',
  'Splice Element Type:': 'اسپلائس عنصر قسم:',
  'Index Matching Gel State:': 'انڈیکس میچنگ جیل حالت:',
  'Fiber 1 Cleave Angle (°):': 'فائبر 1 کلیو زاویہ (°):'
};

const G22H1_ARIA = {
  'Filter by lineman': 'لائن مین کے مطابق فلٹر',
  'Analytics month': 'تجزیات مہینہ',
  'Claim month': 'کلیم مہینہ',
  'Box connector polish': 'باکس کنیکٹر پالش',
  'New splitter port': 'نیا اسپلٹر پورٹ',
  'Cable label': 'کیبل لیبل'
};

test('G22h1: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22H1)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22h1: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22H1)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22h1: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22H1_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22h1: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand three hundred five visible entries before
  // this slice, ten added here; seven hundred fourteen aria
  // entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1565); // G22j6 slice 149 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 863); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22h1: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Filter by lineman');
  const meterEl = ariaEl('Cable label');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'لائن مین کے مطابق فلٹر');
  assert.equal(meterEl.attrs['aria-label'], 'کیبل لیبل');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Filter by lineman');
  assert.equal(meterEl.attrs['aria-label'], 'Cable label');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
