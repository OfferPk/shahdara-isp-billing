// Slot 3 Quick Collect re-audit pins: receipt-preferences + receipt-script.
// Pattern-fake dummy data only; no stored record, receipt number,
// schema or counter is touched. Each test pins one counted fix.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeReceiptLang, sanitizeReceiptChannel, receiptChannelPreference,
  prefersSmsForChannel,
} from '../receipt-preferences.js';
import {
  sanitizeReceiptScript, receiptScriptLabel, urduReceiptLabel,
  applyReceiptScript,
} from '../receipt-script.js';

test('1 tatweel/ALM/bidi-isolate marks clean in stored prefs, case pin stands', () => {
  assert.equal(sanitizeReceiptLang('ur\u0640du'), 'urdu');
  assert.equal(sanitizeReceiptLang('\u061curdu\u2066'), 'urdu');
  assert.equal(sanitizeReceiptChannel('wa\u2069_png'), 'wa_png');
  assert.equal(sanitizeReceiptLang('URDU'), null);
});

test('2 lang aliases agree with receipt-script spellings, roman-urdu corrupt', () => {
  assert.equal(sanitizeReceiptLang('nastaliq'), 'urdu');
  assert.equal(sanitizeReceiptLang('urdu-script'), 'urdu');
  assert.equal(sanitizeReceiptLang('urd'), 'urdu');
  assert.equal(sanitizeReceiptLang('eng'), 'english');
  assert.equal(sanitizeReceiptLang('ur-pk'), 'urdu');
  assert.equal(sanitizeReceiptLang('roman-urdu'), null);
});

test('3 channel separator decoration names the same channel', () => {
  assert.equal(sanitizeReceiptChannel('wa__png'), 'wa_png');
  assert.equal(sanitizeReceiptChannel('_wa_png'), 'wa_png');
  assert.equal(sanitizeReceiptChannel('wa_png_'), 'wa_png');
  assert.equal(sanitizeReceiptChannel('wa/png'), 'wa_png');
  assert.equal(sanitizeReceiptChannel('pigeon'), null);
});

test('4 thermal fullwidth digits and mm spelling, thermal-80 corrupt', () => {
  assert.equal(sanitizeReceiptChannel('thermal-\uFF15\uFF18'), 'thermal_58');
  assert.equal(sanitizeReceiptChannel('thermal 58mm'), 'thermal_58');
  assert.equal(sanitizeReceiptChannel('thermal-80'), null);
  assert.equal(sanitizeReceiptChannel('thermal_80'), null);
});

test('5 legacy flag spellings 1/y/on and marked true mean sms', () => {
  assert.equal(receiptChannelPreference({ prefersSms: '1' }), 'sms');
  assert.equal(receiptChannelPreference({ prefersSms: 'y' }), 'sms');
  assert.equal(receiptChannelPreference({ prefersSms: 'on' }), 'sms');
  assert.equal(receiptChannelPreference({ prefersSms: '\u2066true\u2069' }), 'sms');
  assert.equal(receiptChannelPreference({ prefersSms: 'false' }), null);
  assert.equal(receiptChannelPreference({ prefersSms: 'off' }), null);
  assert.equal(receiptChannelPreference({ prefersSms: 0 }), null);
});

test('6 fullwidth stored values fold, throwing getter never crashes', () => {
  assert.equal(sanitizeReceiptLang('\uFF55\uFF52\uFF44\uFF55'), 'urdu');
  assert.equal(sanitizeReceiptChannel('\uFF57\uFF41\uFF3F\uFF50\uFF4E\uFF47'), 'wa_png');
  const evil = { preferredReceiptChannel: 'wa_png' };
  Object.defineProperty(evil, 'prefersSms', { get() { throw new Error('x'); } });
  assert.equal(receiptChannelPreference(evil), 'wa_png');
});

test('7 prefersSmsForChannel fallback spellings, explicit channel wins', () => {
  assert.equal(prefersSmsForChannel(null, '1'), true);
  assert.equal(prefersSmsForChannel(null, '\u061cyes'), true);
  assert.equal(prefersSmsForChannel('wa_png', 'on'), false);
  assert.equal(prefersSmsForChannel(null, 'no'), false);
});

test('8 script aliases and marks sanitize, ajnabi null', () => {
  assert.equal(sanitizeReceiptScript('urdu_script'), 'urdu');
  assert.equal(sanitizeReceiptScript('urdu script'), 'urdu');
  assert.equal(sanitizeReceiptScript('roman-urdu'), 'roman');
  assert.equal(sanitizeReceiptScript('roman_urdu'), 'roman');
  assert.equal(sanitizeReceiptScript('ur\u0640du'), 'urdu');
  assert.equal(sanitizeReceiptScript('klingon'), null);
});

test('9 corrupt script label is neutral, unset pin stands', () => {
  assert.equal(receiptScriptLabel('klingon'), 'Not chosen');
  assert.equal(receiptScriptLabel(null), 'Roman Urdu');
  assert.equal(receiptScriptLabel('roman'), 'Roman Urdu');
  assert.equal(receiptScriptLabel('urdu'), 'Urdu script');
});

test('10 label whitespace/tatweel decoration still matches', () => {
  assert.equal(urduReceiptLabel('Name  /  \u0635\u0627\u0631\u0641'), '\u0635\u0627\u0631\u0641');
  assert.equal(urduReceiptLabel('Name\u00A0/\u00A0\u0635\u0627\u0631\u0641'), '\u0635\u0627\u0631\u0641');
  assert.equal(urduReceiptLabel('Name / \u0635\u0627\u0631\u0640\u0641'), '\u0635\u0627\u0631\u0641');
  assert.equal(urduReceiptLabel('Dummy Label'), null);
});

test('11 label with trailing colon (ASCII/fullwidth) still maps', () => {
  assert.equal(urduReceiptLabel('Kist:'), '\u0642\u0633\u0637');
  assert.equal(urduReceiptLabel('Name / \u0635\u0627\u0631\u0641\uFF1A'), '\u0635\u0627\u0631\u0641');
  assert.equal(urduReceiptLabel('Dummy:'), null);
});

test('12 uppercase DT/STRONG translate, tag case and value preserved', () => {
  const out = applyReceiptScript('<DT><STRONG>Kist:</STRONG></DT><dd>Dummy 1/3</dd>', 'urdu');
  assert.ok(out.includes('<DT><STRONG>\u0642\u0633\u0637:</STRONG></DT>'));
  assert.ok(out.includes('<dd>Dummy 1/3</dd>'));
});

test('13 span-wrapped label translates, span preserved', () => {
  const out = applyReceiptScript('<dt><span class="x">Kist:</span></dt><dd>Dummy</dd>', 'urdu');
  assert.ok(out.includes('<dt><span class="x">\u0642\u0633\u0637:</span></dt>'));
});

test('14 prefix dash/space variants, variable part verbatim', () => {
  const out = applyReceiptScript(
    '<dt>Kist1/3:</dt><dt>Hamsaya - Dummy Name:</dt><dt>Bill offset - Dummy:</dt>', 'urdu');
  assert.ok(out.includes('<dt>\u0642\u0633\u0637 1/3:</dt>'));
  assert.ok(out.includes('<dt>\u06C1\u0645\u0633\u0627\u06CC\u06C1 \u2014 Dummy Name:</dt>'));
  assert.ok(out.includes('<dt>\u0628\u0644 \u062A\u0635\u0641\u06CC\u06C1 \u2014 Dummy:</dt>'));
});

test('15 article dir=ltr/lang=en corrected to rtl/ur, idempotent', () => {
  const art = '<article dir="ltr" lang="en" class="receipt-sheet"><dt>Kist:</dt></article>';
  const once = applyReceiptScript(art, 'urdu');
  assert.ok(once.includes('dir="rtl"') && once.includes('lang="ur"'));
  assert.ok(!once.includes('dir="ltr"'));
  assert.equal(applyReceiptScript(once, 'urdu'), once);
});

test('16 every receipt-sheet article marked, other article untouched', () => {
  const out = applyReceiptScript(
    '<article class="receipt-sheet"></article><article class="other"></article>'
    + '<article class="receipt-sheet a4-receipt"></article>', 'urdu');
  assert.equal((out.match(/receipt-urdu-script/g) || []).length, 2);
  assert.ok(out.includes('<article class="other"></article>'));
});

test('17 attribute value containing > does not break article marking', () => {
  const out = applyReceiptScript(
    '<article data-note="a>b" class="receipt-sheet"><dt>Kist:</dt></article>', 'urdu');
  assert.ok(out.includes('data-note="a>b"'));
  assert.ok(out.includes('receipt-urdu-script') && out.includes('dir="rtl"'));
});

test('18 dt attribute value containing > still translates, attr preserved', () => {
  const out = applyReceiptScript('<dt data-note="a>b">Kist:</dt><dd>Dummy</dd>', 'urdu');
  assert.ok(out.includes('<dt data-note="a>b">\u0642\u0633\u0637:</dt>'));
  assert.ok(out.includes('<dd>Dummy</dd>'));
});
