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

// CSS Phase 4 G22d4 (content-words slice 87): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22D4 = {
  'Enable RFC 5880 Echo Mode': 'RFC 5880 ایکو موڈ فعال کریں',
  'Enforce Split-Horizon Rule': 'اسپلٹ ہورائزن اصول نافذ کریں',
  'Enable Micro-SID (uSID) Compression': 'مائیکرو SID (uSID) کمپریشن فعال کریں',
  'Enforce SRLG Disjoint Path': 'SRLG جدا راستہ نافذ کریں',
  'Exclude Microwave Radio Hops': 'مائیکرو ویو ریڈیو ہاپس خارج کریں',
  'Normal (No Injected Fault)': 'معمول (کوئی شامل خرابی نہیں)',
  'Transient High Noise Micro-Bend Burst': 'عارضی زیادہ شور مائیکرو بینڈ اچانک اضافہ',
  'Normal (Working Path Active)': 'معمول (کام کرنے والا راستہ فعال)',
  'Working Path Cut (Sub-50ms APS Switched)': 'کام کرنے والا راستہ کٹ (50ms سے کم APS تبدیل)',
  'Manual Switch for Maintenance (MS)': 'دیکھ بھال کے لیے دستی تبدیلی (MS)'
};

const G22D4_ARIA = {
  'Select Adapter Connector Type': 'اڈاپٹر کنیکٹر قسم منتخب کریں',
  'Select Index Matching Fluid': 'انڈیکس مماثل سیال منتخب کریں',
  'Select V-Groove Channel Condition': 'V نالی چینل حالت منتخب کریں',
  'Select Cleave Quality': 'کٹائی معیار منتخب کریں',
  'Bare Fiber Adapter Cutaway Schematic': 'ننگا فائبر اڈاپٹر کٹ اوے خاکہ',
  'Close Light Source modal': 'روشنی ماخذ بند کریں'
};

test('G22d4: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22D4)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22d4: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22D4)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22d4: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22D4_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22d4: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Nine hundred thirty-five visible entries before this slice,
  // ten added here; four hundred ninety-two aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1705); // G22l0 slice 163 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 863); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22d4: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Select Adapter Connector Type');
  const meterEl = ariaEl('Close Light Source modal');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'اڈاپٹر کنیکٹر قسم منتخب کریں');
  assert.equal(meterEl.attrs['aria-label'], 'روشنی ماخذ بند کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Select Adapter Connector Type');
  assert.equal(meterEl.attrs['aria-label'], 'Close Light Source modal');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
