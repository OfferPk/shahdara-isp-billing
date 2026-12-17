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

// CSS Phase 4 G22e3 (content-words slice 96): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22E3 = {
  'Monitored MC-LAG Trunk:': 'نگرانی شدہ MC-LAG ٹرنک:',
  'Failure / Stress Scenario:': 'ناکامی / دباؤ کا منظر:',
  'Chassis View Perspective:': 'چیسس منظر کا زاویہ:',
  'ICCP Keepalive Interval:': 'ICCP کیپ الائیو وقفہ:',
  'Monitored Border Gateway:': 'نگرانی شدہ بارڈر گیٹ وے:',
  'DDoS Threat Vector:': 'DDoS خطرے کا رخ:',
  'Disseminated Flowspec Rule:': 'پھیلایا گیا فلوسپیک اصول:',
  'Pump Injection Scheme:': 'پمپ انجیکشن منصوبہ:',
  'Pump Laser Wavelength:': 'پمپ لیزر طول موج:',
  'Monitored SR-TE Tunnel:': 'نگرانی شدہ SR-TE سرنگ:'
};

const G22E3_ARIA = {
  'Reference Power P_ref': 'حوالہ پاور P_ref',
  'TRC Verification Loss': 'TRC تصدیقی نقصان',
  'Measured Link Rx Power': 'ناپی گئی لنک Rx پاور',
  'Calibration Notes': 'کیلیبریشن نوٹس',
  'Close Ribbon Separator modal': 'ربن الگ کرنے والا موڈل بند کریں',
  'Select Ribbon Breakout Preset': 'ربن بریک آؤٹ پری سیٹ منتخب کریں'
};

test('G22e3: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22E3)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22e3: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22E3)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22e3: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22E3_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22e3: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand twenty-five visible entries before this slice,
  // ten added here; five hundred forty-six aria entries
  // before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2015); // G22o1 slice 194 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22e3: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Reference Power P_ref');
  const meterEl = ariaEl('Select Ribbon Breakout Preset');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'حوالہ پاور P_ref');
  assert.equal(meterEl.attrs['aria-label'], 'ربن بریک آؤٹ پری سیٹ منتخب کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Reference Power P_ref');
  assert.equal(meterEl.attrs['aria-label'], 'Select Ribbon Breakout Preset');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
