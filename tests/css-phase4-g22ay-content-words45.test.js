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

// CSS Phase 4 G22ay (content-words slice 45): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AY = {
  'Replacements for one customer': 'ایک گاہک کی تبدیلیاں',
  'All replacements': 'تمام تبدیلیاں',
  'Show replacements': 'تبدیلیاں دکھائیں',
  'Customer (when occupied)': 'گاہک (جب بھرا ہو)',
  'Cabinet reference': 'کیبنٹ حوالہ',
  'Show openings': 'کھلنے دکھائیں',
  'Referral': 'حوالہ کاری',
  'Visit date': 'دورے کی تاریخ',
  'Next step agreed': 'اگلا قدم طے',
  'Received by': 'وصول کنندہ'
};

const G22AY_ARIA = {
  'Underground Duct Hydraulic Pressure and Cable Jetting Friction Chart': 'زیر زمین ڈکٹ ہائیڈرالک دباؤ اور کیبل جیٹنگ رگڑ چارٹ',
  'OLT PON Port Dynamic Bandwidth Allocation and Latency Queue Chart': 'او ایل ٹی پی او این پورٹ متحرک بینڈوتھ تقسیم اور تاخیر قطار چارٹ',
  'Fusion Splicer Electrode Wear and Cleave Angle Chart': 'فیوژن اسپلائسر الیکٹروڈ گھساؤ اور کٹ زاویہ چارٹ',
  'Core IP Backbone BGP Peering and Route Flap Damping Chart': 'کور آئی پی بیک بون بی جی پی پیرنگ اور راستہ اتار چڑھاؤ دبانا چارٹ',
  'Downstream IPTV Multicast and Zapping Latency Chart': 'ڈاؤن اسٹریم آئی پی ٹی وی ملٹی کاسٹ اور چینل تبدیلی تاخیر چارٹ',
  'Edge DNS Resolution and DNSSEC Validation Chart': 'ایج ڈی این ایس حل اور ڈی این ایس سیک تصدیق چارٹ'
};

test('G22ay: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AY)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22ay: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AY)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22ay: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AY_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22ay: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Five hundred fifteen visible entries before this slice,
  // ten added here; two hundred forty aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 565); // G22bc slice 49 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 270); // G22bc slice 49 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22ay: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Underground Duct Hydraulic Pressure and Cable Jetting Friction Chart');
  const meterEl = ariaEl('Edge DNS Resolution and DNSSEC Validation Chart');
  const otherEl = ariaEl('Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'زیر زمین ڈکٹ ہائیڈرالک دباؤ اور کیبل جیٹنگ رگڑ چارٹ');
  assert.equal(meterEl.attrs['aria-label'], 'ایج ڈی این ایس حل اور ڈی این ایس سیک تصدیق چارٹ');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Underground Duct Hydraulic Pressure and Cable Jetting Friction Chart');
  assert.equal(meterEl.attrs['aria-label'], 'Edge DNS Resolution and DNSSEC Validation Chart');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
});
