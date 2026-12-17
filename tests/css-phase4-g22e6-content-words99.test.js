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

// CSS Phase 4 G22e6 (content-words slice 99): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22E6 = {
  'Target Leased Line Circuit:': 'ہدف لیزڈ لائن سرکٹ:',
  'CCM / Probe Transmission Interval:': 'CCM / پروب ترسیل وقفہ:',
  'Target Pseudowire Circuit:': 'ہدف سیوڈو وائر سرکٹ:',
  'Target BFD Peering Session:': 'ہدف BFD پیئرنگ سیشن:',
  'Target VPLS Network Instance:': 'ہدف VPLS نیٹ ورک انسٹنس:',
  'Monitored Fiber Route:': 'زیر نگرانی فائبر راستہ:',
  'Target CGNAT Pool:': 'ہدف CGNAT پول:',
  'Port-Block Size (Ports/Sub):': 'پورٹ بلاک سائز (پورٹس/سب):',
  'Target OLT Chassis:': 'ہدف OLT چیسس:',
  'Cascaded Split Ratio:': 'درجہ وار تقسیم تناسب:'
};

const G22E6_ARIA = {
  'Select Index Matching Gel State': 'انڈیکس میچنگ جیل حالت منتخب کریں',
  'Fiber 1 Cleave Angle': 'فائبر 1 کٹاؤ زاویہ',
  'Fiber 2 Cleave Angle': 'فائبر 2 کٹاؤ زاویہ',
  'Butt Gap Microns': 'بٹ خلا مائیکرون',
  'Tensile Pull Newtons': 'کھچاؤ قوت نیوٹن',
  'Splice Notes': 'اسپلائس نوٹس'
};

test('G22e6: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22E6)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22e6: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22E6)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22e6: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22E6_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22e6: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand fifty-five visible entries before this slice,
  // ten added here; five hundred sixty-four aria entries
  // before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1955); // G22n5 slice 188 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22e6: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Select Index Matching Gel State');
  const meterEl = ariaEl('Splice Notes');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'انڈیکس میچنگ جیل حالت منتخب کریں');
  assert.equal(meterEl.attrs['aria-label'], 'اسپلائس نوٹس');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Select Index Matching Gel State');
  assert.equal(meterEl.attrs['aria-label'], 'Splice Notes');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
