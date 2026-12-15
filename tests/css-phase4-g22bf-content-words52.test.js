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

// CSS Phase 4 G22bf (content-words slice 52): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BF = {
  'Not recorded': 'درج نہیں',
  'Clear Logs': 'لاگز صاف کریں',
  'Clear History': 'تاریخچہ صاف کریں',
  'Subscriber Name': 'صارف کا نام',
  'Location Area': 'مقام علاقہ',
  'Count': 'تعداد',
  'Due Date': 'مقررہ تاریخ',
  'Filters': 'فلٹرز',
  'Lineman': 'لائن مین',
  'Splitter box': 'اسپلٹر باکس'
};

const G22BF_ARIA = {
  'About the inbound enquiry log': 'آنے والی استفسار لاگ کے بارے میں',
  'About the customer equipment deposit register': 'گاہک سامان جمع رجسٹر کے بارے میں',
  'About the temporary loan equipment tracker': 'عارضی قرض سامان ٹریکر کے بارے میں',
  'How the job cost sheet works': 'کام لاگت شیٹ کیسے کام کرتی ہے',
  'How the warranty return log works': 'وارنٹی واپسی لاگ کیسے کام کرتا ہے',
  'How the equipment recovery queue works': 'سامان واپسی قطار کیسے کام کرتی ہے'
};

test('G22bf: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BF)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22bf: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22BF)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22bf: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BF_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22bf: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Five hundred eighty-five visible entries before this slice,
  // ten added here; two hundred eighty-two aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 865); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 450); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22bf: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('About the inbound enquiry log');
  const meterEl = ariaEl('How the equipment recovery queue works');
  const otherEl = ariaEl('Interactive Optical Return Loss Wave Schematic Visualizer');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'آنے والی استفسار لاگ کے بارے میں');
  assert.equal(meterEl.attrs['aria-label'], 'سامان واپسی قطار کیسے کام کرتی ہے');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'About the inbound enquiry log');
  assert.equal(meterEl.attrs['aria-label'], 'How the equipment recovery queue works');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer');
});
