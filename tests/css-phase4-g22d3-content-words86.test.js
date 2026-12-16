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

// CSS Phase 4 G22d3 (content-words slice 86): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22D3 = {
  'Base (1.0x)': 'بنیاد (1.0x)',
  'SBU (Solar-Battery-Utility)': 'SBU (شمسی-بیٹری-یوٹیلیٹی)',
  'SUB (Solar-Utility-Battery Assist)': 'SUB (شمسی-یوٹیلیٹی-بیٹری مدد)',
  'Island (Off-Grid Blackout Mode)': 'جزیرہ (گرڈ سے باہر بلیک آؤٹ موڈ)',
  'Reach Horizon (Pressure)': 'رسائی حد (دباؤ)',
  'Inject Primary Link Cut (Trigger FRR)': 'بنیادی لنک کٹ شامل کریں (FRR چلائیں)',
  'Color-Aware (Inspect 802.1p/DEI)': 'رنگ آگاہ (802.1p/DEI جانچیں)',
  'Color-Blind (Uncolored Ingress)': 'رنگ نابینا (بے رنگ داخلی)',
  'None (All Spans Normal / Healthy)': 'کوئی نہیں (تمام اسپین معمول / صحت مند)',
  'Enable Control Word (CW - 4B)': 'کنٹرول لفظ فعال کریں (CW - 4B)'
};

const G22D3_ARIA = {
  'Select OTDR Launch Preset': 'OTDR لانچ پری سیٹ منتخب کریں',
  'Select Pulse Width': 'پلس چوڑائی منتخب کریں',
  'Select Fiber Type': 'فائبر قسم منتخب کریں',
  'OTDR Launch Trace Waveform': 'OTDR لانچ ٹریس موج شکل',
  'Close Bare Fiber Adapter modal': 'ننگا فائبر اڈاپٹر بند کریں',
  'Select Bare Fiber Adapter Preset': 'ننگا فائبر اڈاپٹر پری سیٹ منتخب کریں'
};

test('G22d3: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22D3)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22d3: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22D3)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22d3: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22D3_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22d3: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Nine hundred twenty-five visible entries before this slice,
  // ten added here; four hundred eighty-six aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1595); // G22j9 slice 152 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 863); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22d3: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Select OTDR Launch Preset');
  const meterEl = ariaEl('Close Bare Fiber Adapter modal');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'OTDR لانچ پری سیٹ منتخب کریں');
  assert.equal(meterEl.attrs['aria-label'], 'ننگا فائبر اڈاپٹر بند کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Select OTDR Launch Preset');
  assert.equal(meterEl.attrs['aria-label'], 'Close Bare Fiber Adapter modal');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
