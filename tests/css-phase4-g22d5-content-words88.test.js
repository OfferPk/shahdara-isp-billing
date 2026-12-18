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

// CSS Phase 4 G22d5 (content-words slice 88): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22D5 = {
  'OTU Loss of Frame (LOF)': 'OTU فریم کا نقصان (LOF)',
  'OTU Loss of Multiframe (LOM)': 'OTU ملٹی فریم کا نقصان (LOM)',
  'ODU Alarm Indication Signal (AIS)': 'ODU الارم اشارہ سگنل (AIS)',
  'ODU Open Connection (OCI)': 'ODU کھلا کنکشن (OCI)',
  'ODU Locked Maintenance (LCK)': 'ODU مقفل دیکھ بھال (LCK)',
  'Lockout of Protection (LO)': 'حفاظت کی بندش (LO)',
  'Catastrophic Dual Fiber Cut (Outage)': 'تباہ کن دوہرا فائبر کٹ (بندش)',
  'eBGP (External BGP with AS-Override)': 'eBGP (AS اوور رائڈ کے ساتھ بیرونی BGP)',
  'OSPF (RFC 4577 with Sham-Link)': 'OSPF (RFC 4577 شیم لنک کے ساتھ)',
  'Static Routes with Microsecond BFD': 'مائیکرو سیکنڈ BFD کے ساتھ جامد راستے'
};

const G22D5_ARIA = {
  'Select Light Source Preset': 'روشنی ماخذ پری سیٹ منتخب کریں',
  'Select Laser Wavelength': 'لیزر طول موج منتخب کریں',
  'Select Modulation Mode': 'ماڈیولیشن موڈ منتخب کریں',
  'Select Bulkhead Connector': 'بلک ہیڈ کنیکٹر منتخب کریں',
  'Stabilized Light Source Telemetry and Waveform': 'مستحکم روشنی ماخذ ٹیلی میٹری اور لہر شکل',
  'Close Talk Set modal': 'ٹاک سیٹ بند کریں'
};

test('G22d5: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22D5)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22d5: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22D5)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22d5: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22D5_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22d5: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Nine hundred forty-five visible entries before this slice,
  // ten added here; four hundred ninety-eight aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2325); // G22q2 slice 215 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22d5: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Select Light Source Preset');
  const meterEl = ariaEl('Close Talk Set modal');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'روشنی ماخذ پری سیٹ منتخب کریں');
  assert.equal(meterEl.attrs['aria-label'], 'ٹاک سیٹ بند کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Select Light Source Preset');
  assert.equal(meterEl.attrs['aria-label'], 'Close Talk Set modal');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
