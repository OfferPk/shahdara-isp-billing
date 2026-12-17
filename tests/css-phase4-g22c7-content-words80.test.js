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

// CSS Phase 4 G22c7 (content-words slice 80): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22C7 = {
  'Field Route Sheet': 'فیلڈ روٹ شیٹ',
  'Field Work Orders': 'فیلڈ ورک آرڈر',
  'Sync Conflicts': 'سنک تنازعات',
  'Optical Signal Map': 'آپٹیکل سگنل نقشہ',
  'Van Stock Transfer': 'وین اسٹاک منتقلی',
  'Aerial Sag Hazards': 'ہوائی جھکاؤ خطرات',
  'OTDR Fiber Trace': 'OTDR فائبر ٹریس',
  'Tech GPS Radar': 'ٹیک GPS ریڈار',
  'Optical Power Meter': 'آپٹیکل پاور میٹر',
  'Fusion Splice Audit': 'فیوژن اسپلائس آڈٹ'
};

const G22C7_ARIA = {
  'Select Network Standard': 'نیٹ ورک معیار منتخب کریں',
  'Interactive Optical Return Loss Wave Schematic Visualizer': 'انٹرایکٹو آپٹیکل ریٹرن لاس ویو اسکیمیٹک ویژولائزر',
  'ODN Span and Connector Interface Parameters': 'ODN اسپین اور کنیکٹر انٹرفیس پیرامیٹرز',
  'ORL Inspection Metadata': 'ORL معائنہ میٹا ڈیٹا',
  'Recent optical return loss field audits': 'حالیہ آپٹیکل ریٹرن لاس فیلڈ آڈٹ',
  'Close Cleaver modal': 'کلیور بند کریں'
};

test('G22c7: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22C7)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22c7: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22C7)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22c7: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22C7_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22c7: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Eight hundred sixty-five visible entries before this slice,
  // ten added here; four hundred fifty aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2275); // G22q2 slice 215 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22c7: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Close Cleaver modal');
  const meterEl = ariaEl('Select Network Standard');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'کلیور بند کریں');
  assert.equal(meterEl.attrs['aria-label'], 'نیٹ ورک معیار منتخب کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Close Cleaver modal');
  assert.equal(meterEl.attrs['aria-label'], 'Select Network Standard');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
