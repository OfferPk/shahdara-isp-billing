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

// CSS Phase 4 G22e2 (content-words slice 95): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22E2 = {
  'Grandmaster GNSS Lock:': 'گرینڈ ماسٹر GNSS لاک:',
  'Telecom PTP Profile:': 'ٹیلی کام PTP پروفائل:',
  'ROADM Optical Node:': 'ROADM آپٹیکل نوڈ:',
  'Wavelength Carrier Channel:': 'طول موج کیریئر چینل:',
  'Fiber Ring Span Condition:': 'فائبر رنگ اسپین حالت:',
  'WSS Switching Mode:': 'WSS سوئچنگ موڈ:',
  'Monitored SFP Transceiver Port:': 'نگرانی شدہ SFP ٹرانسیور پورٹ:',
  'Operating Wavelength:': 'عملی طول موج:',
  'Probe Pulse Width:': 'پروب پلس چوڑائی:',
  'Fiber Link Condition Preset:': 'فائبر لنک حالت پری سیٹ:'
};

const G22E2_ARIA = {
  'Drop Retention Graphical Display': 'ڈراپ ریٹینشن تصویری ڈسپلے',
  'Close Reference Jumpers modal': 'حوالہ جمپرز موڈل بند کریں',
  'Select Referencing Preset': 'حوالہ پری سیٹ منتخب کریں',
  'Select Referencing Method': 'حوالہ طریقہ منتخب کریں',
  'Select Launch Jumper': 'لانچ جمپر منتخب کریں',
  'Select Tail Jumper': 'ٹیل جمپر منتخب کریں'
};

test('G22e2: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22E2)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22e2: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22E2)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22e2: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22E2_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22e2: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand fifteen visible entries before this slice,
  // ten added here; five hundred forty aria entries
  // before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2415); // G22q2 slice 215 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22e2: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Drop Retention Graphical Display');
  const meterEl = ariaEl('Select Launch Jumper');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'ڈراپ ریٹینشن تصویری ڈسپلے');
  assert.equal(meterEl.attrs['aria-label'], 'لانچ جمپر منتخب کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Drop Retention Graphical Display');
  assert.equal(meterEl.attrs['aria-label'], 'Select Launch Jumper');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
