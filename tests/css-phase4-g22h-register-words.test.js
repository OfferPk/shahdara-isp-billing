import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  TRANSLATIONS,
  VISIBLE_TEXT_UR,
  translateVisibleElements,
  translateVisibleText
} from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

// CSS Phase 4 G22h (content-words slice 4): register/audit words from the
// G22f census join the exact-match visible-text map, and the switch-time
// pass now reaches labels, table headers and options, where those screens
// carry their words. Map entries are not TRANSLATIONS keys, so i18n parity
// does not move.
const G22H = {
  'Customer': 'گاہک',
  'Remove': 'حذف کریں',
  'Remove id': 'حذف کے لیے شناخت',
  'Remove entry id': 'حذف کے لیے اندراج شناخت',
  'Remove note id': 'حذف کے لیے نوٹ شناخت',
  'Remove record id': 'حذف کے لیے ریکارڈ شناخت',
  'Filter by customer': 'گاہک سے منتخب کریں',
  'Verdict': 'فیصلہ',
  'Export JSON': 'JSON برآمد کریں',
  'All customers': 'تمام گاہک'
};

test('G22h: every migrated register/audit word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22H)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22h: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22H)) {
    assert.ok(html.includes(`>${en} <`) || html.includes(`>${en}<`),
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22h: visible map grew by exactly the migrated group, parity unmoved', () => {
  // One hundred five entries before this slice, ten added here; the G22i
  // slice added ten more form/table words on top, the G22k slice ten
  // more label/header words after that, and the G22l slice ten more
  // button/label words after that, and the G22n slice ten more
  // answer/section words after that, and the G22o slice ten more
  // census label/header words after that.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1115); // G22f1 slice 104 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22h: the switch-time pass reaches label, th and option text and restores English', () => {
  const source = read('nav-language.js');
  assert.ok(source.includes("'button, summary, h1, h2, h3, h4, label, th, option'"),
    'translateVisibleElements selector covers label/th/option');

  const leaf = text => ({
    dataset: {}, children: [], childNodes: [], textContent: text,
    querySelectorAll: () => []
  });
  const labelText = { nodeType: 3, nodeValue: 'Remove id ' };
  const input = leaf('');
  const label = {
    dataset: {}, children: [input], childNodes: [labelText, { nodeType: 1 }],
    textContent: 'Remove id ', querySelectorAll: () => [input]
  };
  const th = leaf('Verdict');
  const option = leaf('All customers');
  const button = leaf('Export JSON');
  const elements = [label, th, option, button];
  const container = {
    querySelectorAll: selector => (selector.includes('[placeholder]') || selector.startsWith('input')
      ? [] : elements)
  };

  translateVisibleElements('ur', container);
  assert.equal(labelText.nodeValue, 'حذف کے لیے شناخت ');
  assert.equal(th.textContent, 'فیصلہ');
  assert.equal(option.textContent, 'تمام گاہک');
  assert.equal(button.textContent, 'JSON برآمد کریں');

  translateVisibleElements('en', container);
  assert.equal(labelText.nodeValue, 'Remove id ');
  assert.equal(th.textContent, 'Verdict');
  assert.equal(option.textContent, 'All customers');
  assert.equal(button.textContent, 'Export JSON');
});
