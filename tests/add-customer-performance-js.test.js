import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validAppPerformanceDay,
  foldAppPerformanceFrequency,
  normalizeAppPerformanceNote,
  normalizeAppPerformanceNoteList,
  findAppPerformanceNote,
  recordAppPerformanceNote,
  appPerformanceNotesForScreen,
  appPerformanceScreens,
  appPerformanceCountsByScreen,
  appPerformanceSummaryText,
  appPerformanceNoteText,
  appPerformanceNoteHtml,
  appPerformanceNotesHtml,
  appPerformanceCsv,
} from '../app-performance-note.js';

function note(id, overrides = {}) {
  return {
    id,
    screen: 'Add Customer',
    device: 'Synthetic field phone',
    symptom: 'Save button responds slowly',
    date: '2026-11-06',
    frequency: 'often',
    ...overrides,
  };
}

test('1 Urdu and Arabic digit dates fold to strict ASCII', () => {
  assert.equal(validAppPerformanceDay('۲۰۲۶-۱۱-۰۶'), true);
  assert.equal(validAppPerformanceDay('٢٠٢٦-١١-٠٦'), true);
  assert.equal(normalizeAppPerformanceNote(note('APN-1', { date: '۲۰۲۶-۱۱-۰۶' })).date, '2026-11-06');
  assert.equal(normalizeAppPerformanceNote(note('APN-2', { date: '۲۰۲۶-۰۲-۳۰' })), null);
});

test('2 slash, non-padded and timed intake dates canonicalise; bad time refused', () => {
  assert.equal(normalizeAppPerformanceNote(note('APN-1', { date: '2026/11/6' })).date, '2026-11-06');
  assert.equal(normalizeAppPerformanceNote(note('APN-2', { date: '2026-11-6 09:30' })).date, '2026-11-06');
  assert.equal(normalizeAppPerformanceNote(note('APN-3', { date: '2026-11-06T25:99' })), null);
  assert.equal(normalizeAppPerformanceNote(note('APN-4', { date: '2026/2/30' })), null);
});

test('3 year 0000 is refused everywhere', () => {
  assert.equal(validAppPerformanceDay('0000-01-01'), false);
  assert.equal(normalizeAppPerformanceNote(note('APN-1', { date: '0000-01-01' })), null);
  assert.equal(appPerformanceCountsByScreen([note('APN-1')], '0000-01-01', '2026-11-30'), null);
});

test('4 zero-width, bidi and control-only fields are refused as empty', () => {
  assert.equal(normalizeAppPerformanceNote(note('APN-1', { screen: '\u200b\u202e' })), null);
  assert.equal(normalizeAppPerformanceNote(note('APN-1', { symptom: '\u2066\u0007' })), null);
  assert.equal(normalizeAppPerformanceNote(note('\u200b', {})), null);
  const clean = normalizeAppPerformanceNote(note('APN\u200b-1', { screen: 'Add\u202e Customer' }));
  assert.equal(clean.id, 'APN-1');
  assert.equal(clean.screen, 'Add Customer');
});

test('5 newlines collapse so text cannot forge a second entry line', () => {
  const clean = normalizeAppPerformanceNote(note('APN-1', {
    screen: 'Add\nCustomer',
    symptom: 'Slow save\r\nAPN-99 forged entry',
    device: 'Phone\nTablet',
  }));
  assert.equal(clean.screen, 'Add Customer');
  assert.equal(clean.symptom, 'Slow save APN-99 forged entry');
  assert.equal(appPerformanceNoteText(clean).includes('\n'), false);
});

test('6 duplicate id in case, Urdu-digit, separator or leading-zero spelling counts once', () => {
  const clean = normalizeAppPerformanceNoteList([
    note('APN-2'),
    note('apn-۲', { symptom: 'A different symptom entirely' }),
    note('APN 02', { symptom: 'Yet another symptom' }),
    note('APN-3', { symptom: 'Search is slow', screen: 'Customers' }),
  ]);
  assert.deepEqual(clean.map((entry) => entry.id), ['APN-2', 'APN-3']);
});

test('7 day-first and Urdu month intake dates canonicalise; impossible day refused', () => {
  assert.equal(normalizeAppPerformanceNote(note('APN-1', { date: '06/11/2026' })).date, '2026-11-06');
  assert.equal(normalizeAppPerformanceNote(note('APN-2', { date: '۶ نومبر ۲۰۲۶' })).date, '2026-11-06');
  assert.equal(normalizeAppPerformanceNote(note('APN-3', { date: '31/02/2026' })), null);
  assert.equal(validAppPerformanceDay('06-11-2026'), false);
});

test('8 screen aliases and Urdu screen names group and look up as one screen', () => {
  const list = [
    note('APN-1', { screen: 'Add Customer' }),
    note('APN-2', { screen: 'add-customer', symptom: 'Area picker is slow' }),
    note('APN-3', { screen: 'Add  Customers', symptom: 'Package picker is slow' }),
    note('APN-4', { screen: 'Customers', symptom: 'List scroll is slow' }),
    note('APN-5', { screen: 'کسٹمر شامل کریں', symptom: 'Urdu screen slow save' }),
  ];
  assert.deepEqual(appPerformanceScreens(list), ['Add Customer', 'Customers']);
  assert.equal(appPerformanceNotesForScreen(list, 'ADD_CUSTOMER').length, 4);
  assert.equal(appPerformanceNotesForScreen(list, 'کسٹمر شامل کریں').length, 4);
  assert.deepEqual(
    appPerformanceCountsByScreen(list, '2026-11-01', '2026-11-30'),
    [{ screen: 'Add Customer', count: 4 }, { screen: 'Customers', count: 1 }],
  );
});

test('9 archived, cancelled and opt-out notes never resurrect in views', () => {
  const list = [
    note('APN-1'),
    note('APN-2', { status: 'Archived.', symptom: 'Old slow save' }),
    note('APN-3', { status: 'opt-out', symptom: 'Opted out note' }),
    note('APN-4', { cancelled: true, symptom: 'Cancelled note' }),
    note('APN-5', { status: 'active', screen: 'Customers', symptom: 'List scroll is slow' }),
  ];
  assert.deepEqual(normalizeAppPerformanceNoteList(list).map((entry) => entry.id), ['APN-1', 'APN-5']);
  assert.match(appPerformanceSummaryText(list), /^2 app performance notes/);
  assert.equal(appPerformanceCsv(list).includes('Old slow save'), false);
  assert.equal(appPerformanceNotesHtml(list).includes('Opted out note'), false);
});

test('10 frequency variants and Urdu frequency words fold', () => {
  assert.equal(foldAppPerformanceFrequency('every-time'), 'every time');
  assert.equal(foldAppPerformanceFrequency('Always.'), 'every time');
  assert.equal(foldAppPerformanceFrequency('ہر بار'), 'every time');
  assert.equal(foldAppPerformanceFrequency('اکثر'), 'often');
  assert.equal(foldAppPerformanceFrequency('frequently'), 'often');
  assert.equal(foldAppPerformanceFrequency('کبھی کبھی'), 'sometimes');
  assert.equal(foldAppPerformanceFrequency('ایک بار'), 'once');
  assert.equal(foldAppPerformanceFrequency('daily'), 'once');
});

test('11 find and record accept id variants; archived record refused', () => {
  const list = [note('APN-2'), note(7, { screen: 'Customers', symptom: 'List scroll is slow' })];
  assert.equal(findAppPerformanceNote(list, 'apn-۲').id, 'APN-2');
  assert.equal(findAppPerformanceNote(list, '07').id, '7');
  assert.equal(recordAppPerformanceNote(list, note('apn 02', { symptom: 'Other symptom' })).length, 2);
  assert.equal(recordAppPerformanceNote(list, note('APN-9', { status: 'archived' })).length, 2);
  assert.equal(findAppPerformanceNote([...list, note('APN-9', { status: 'opt-out' })], 'APN-9'), null);
});

test('12 numeric id is kept; boolean and float ids refused; non-text device blanked', () => {
  assert.equal(normalizeAppPerformanceNote(note(42)).id, '42');
  assert.equal(normalizeAppPerformanceNote(note(0)).id, '0');
  assert.equal(normalizeAppPerformanceNote(note(true)), null);
  assert.equal(normalizeAppPerformanceNote(note(4.5)), null);
  assert.equal(normalizeAppPerformanceNote(note('APN-1', { device: true })).device, '');
  assert.equal(normalizeAppPerformanceNote(note('APN-1', { device: { name: 'Phone' } })).device, '');
});

test('13 CSV formula cells are neutralised in every column', () => {
  const csv = appPerformanceCsv([
    note('=APN-1', { screen: '+Add Customer', device: '@phone', symptom: '=2+2 slow', frequency: 'often' }),
    note('APN-2', { screen: 'Customers', symptom: '|calc slow', device: '%device' }),
  ]);
  const lines = csv.split('\n');
  assert.match(lines[1], /^'=APN-1,'\+Add Customer,'@phone,'=2\+2 slow,/);
  assert.match(lines[2], /,'%device,'\|calc slow,/);
});

test('14 CSV carriage return cannot forge an extra row', () => {
  const csv = appPerformanceCsv([note('APN-1', { symptom: 'Slow\rAPN-99,forged' })]);
  assert.equal(csv.includes('\r'), false);
  assert.equal(csv.split('\n').length, 2);
});

test('15 Urdu-digit phone numbers in device and symptom fold to ASCII', () => {
  const clean = normalizeAppPerformanceNote(note('APN-1', {
    device: 'Synthetic phone ۰۳۰۰۱۲۳۴۵۶۷',
    symptom: 'Callback ٠٣٠٠١٢٣٤٥٦٧ reported slow save',
  }));
  assert.equal(clean.device, 'Synthetic phone 03001234567');
  assert.match(clean.symptom, /03001234567/);
});

test('16 same-day notes order by natural id, APN-2 before APN-10', () => {
  const list = [
    note('APN-10', { symptom: 'Tenth note symptom' }),
    note('APN-2', { symptom: 'Second note symptom' }),
    note('APN-1', { symptom: 'First note symptom', date: '2026-11-07' }),
  ];
  assert.deepEqual(
    appPerformanceNotesForScreen(list, 'Add Customer').map((entry) => entry.id),
    ['APN-1', 'APN-2', 'APN-10'],
  );
});

test('17 HTML strips bidi overrides and still escapes markup and quotes', () => {
  const html = appPerformanceNoteHtml(note('APN-1', {
    screen: 'Add\u202e Customer',
    symptom: '<script>alert("x")</script> it\'s slow',
  }));
  assert.equal(html.includes('\u202e'), false);
  assert.match(html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt; it&#39;s slow/);
});

test('18 counts accept Urdu-digit and slash period bounds', () => {
  const list = [note('APN-1'), note('APN-2', { screen: 'Customers', symptom: 'List scroll is slow', date: '2026-11-20' })];
  assert.deepEqual(
    appPerformanceCountsByScreen(list, '۲۰۲۶/۱۱/۱', '2026/11/30'),
    [{ screen: 'Add Customer', count: 1 }, { screen: 'Customers', count: 1 }],
  );
  assert.equal(appPerformanceCountsByScreen(list, '2026/11/30', '2026/11/1'), null);
});

test('19 placeholder device spellings read as device not recorded', () => {
  for (const device of ['unknown', 'N/A', '-', 'نامعلوم', 'Device not recorded']) {
    const clean = normalizeAppPerformanceNote(note('APN-1', { device }));
    assert.equal(clean.device, '', device);
    assert.match(appPerformanceNoteText(clean), /Device not recorded/);
  }
  assert.equal(normalizeAppPerformanceNote(note('APN-1', { device: 'Synthetic phone' })).device, 'Synthetic phone');
});

test('20 summary counts duplicate id once, archived not at all, aliases as one screen', () => {
  const list = [
    note('APN-1'),
    note('apn-۱', { symptom: 'Different symptom same id' }),
    note('APN-8', { screen: 'add-customer', symptom: 'Area picker is slow' }),
    note('APN-9', { status: 'archived', screen: 'Customers', symptom: 'Archived slow list' }),
    note('APN-2', { screen: 'Customers', symptom: 'List scroll is slow' }),
  ];
  assert.equal(
    appPerformanceSummaryText(list),
    '3 app performance notes across 2 screens. Most reported: Add Customer (2).',
  );
});
