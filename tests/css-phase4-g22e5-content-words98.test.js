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

// CSS Phase 4 G22e5 (content-words slice 98): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22E5 = {
  'Target Carrier Ethernet Service:': 'ہدف کیریئر ایتھرنیٹ سروس:',
  'CIR (Mbps):': 'CIR شرح (Mbps):',
  'EIR (Mbps):': 'EIR اضافی شرح (Mbps):',
  'CBS (KB):': 'CBS برسٹ سائز (KB):',
  'EBS (KB):': 'EBS اضافی برسٹ (KB):',
  'Color Marking Mode:': 'رنگ نشان دہی کا طریقہ:',
  'Target Metro Fiber Ring:': 'ہدف میٹرو فائبر رنگ:',
  'Simulated Failed Fiber Span:': 'نقلی ناکام فائبر اسپین:',
  'Defect Detection Mechanism:': 'خرابی شناخت کا نظام:',
  'WTR Timer (Wait-to-Restore Minutes):': 'WTR ٹائمر (بحالی انتظار منٹ):'
};

const G22E5_ARIA = {
  'Select Target Core': 'ہدف کور منتخب کریں',
  'Fan-out Kit': 'فین آؤٹ کٹ',
  'Ribbon Separator Graphical Schematic': 'ربن الگ کنندہ گرافک خاکہ',
  'Close Mechanical Splice modal': 'مکینیکل اسپلائس بند کریں',
  'Select Mechanical Splice Preset': 'مکینیکل اسپلائس پری سیٹ منتخب کریں',
  'Select Splice Element Type': 'اسپلائس عنصر کی قسم منتخب کریں'
};

test('G22e5: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22E5)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22e5: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22E5)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22e5: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22E5_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22e5: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand forty-five visible entries before this slice,
  // ten added here; five hundred fifty-eight aria entries
  // before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2065); // G22o6 slice 199 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22e5: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Select Target Core');
  const meterEl = ariaEl('Select Splice Element Type');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'ہدف کور منتخب کریں');
  assert.equal(meterEl.attrs['aria-label'], 'اسپلائس عنصر کی قسم منتخب کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Select Target Core');
  assert.equal(meterEl.attrs['aria-label'], 'Select Splice Element Type');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
