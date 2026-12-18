// Installation mikrotik-generator + router-credentials JS batch pins.
// Pattern-fake data only; no real customer, credential or network value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeRouterOs, derivePppoeUsername, resolvePackageSpeedMbps,
  formatRateLimitMbps, isValidYmd, hasFutureWaada,
  buildCustomerMikrotikSnippet, buildDefaulterLockScript,
  buildDefaulterRestoreScript, buildExpiredHoldResumeScript,
  buildSpeedBoostSnippet
} from '../mikrotik-generator.js';
import {
  normalizeRouterAdminPort, routerCredentialsOf, maskSecret,
  buildWifiDetailsWhatsAppDraft, resolveWifiWhatsAppAction
} from '../router-credentials.js';

const cust = (o = {}) => ({
  id: 'c-1', customerNumber: 42, name: 'Test Customer 34',
  packageSpeed: '5Mbps / 150GB', pppoeUsername: 'user42',
  pppoePassword: 'pw-test-1', staticIp: '192.168.1.50',
  macAddress: 'AA:BB:CC:DD:EE:FF', ...o
});
const noCommandLine = script => !script.split('\n').some(l => l.trim().startsWith('/system'));

test('1 header comment: stored name newline cannot become a command', () => {
  assert.ok(noCommandLine(buildCustomerMikrotikSnippet(cust({ name: 'Evil\n/system reboot' }))));
  assert.ok(noCommandLine(buildCustomerMikrotikSnippet(cust({ id: 'x\n/system reboot' }))));
});

test('2 static IP is strict IPv4 before unquoted paste', () => {
  const s = buildCustomerMikrotikSnippet(cust({ staticIp: '1.2.3.4\n/system reboot' }));
  assert.ok(noCommandLine(s));
  assert.ok(!s.split('\n').some(l => l.startsWith('/queue simple add')));
  assert.match(s, /not a valid IPv4/);
  assert.ok(!buildCustomerMikrotikSnippet(cust({ staticIp: '999.1.1.1' })).includes('/ip arp add'));
  assert.match(buildCustomerMikrotikSnippet(cust()), /target=192\.168\.1\.50\/32/);
});

test('3 MAC is validated and canonicalised before unquoted paste', () => {
  const s = buildCustomerMikrotikSnippet(cust({ macAddress: 'AA:BB\n/system reboot' }));
  assert.ok(noCommandLine(s) && !s.includes('/ip arp add'));
  assert.match(buildCustomerMikrotikSnippet(cust({ macAddress: 'aa-bb-cc-dd-ee-ff' })),
    /mac-address=AA:BB:CC:DD:EE:FF/);
});

test('4 RouterOS $ interpolation is escaped in quoted values', () => {
  assert.equal(escapeRouterOs('pa$$word$x'), 'pa\\$\\$word\\$x');
});

test('5 control and bidi characters flatten in quoted values', () => {
  assert.ok(!/[\u0000-\u001f\u2028\u2029\u202e]/.test(escapeRouterOs('a\u0000b\u2028c\td\u202e')));
});

test('6 stored username: whitespace folded, junk ignored, capped', () => {
  assert.equal(derivePppoeUsername({ pppoeUsername: 'a b\nc' }), 'a-b-c');
  assert.equal(derivePppoeUsername({ pppoeUsername: {}, customerNumber: 7 }), 'cust-7');
  assert.equal(derivePppoeUsername({ pppoeUsername: 'x'.repeat(200) }).length, 64);
});

test('7 derived username: positive number only, Urdu/string digits fold', () => {
  assert.equal(derivePppoeUsername({ customerNumber: -5 }), 'cust-unknown');
  assert.equal(derivePppoeUsername({ customerNumber: 0 }), 'cust-unknown');
  assert.equal(derivePppoeUsername({ customerNumber: '۴۲' }), 'cust-42');
  assert.equal(derivePppoeUsername({ customerNumber: '42' }), 'cust-42');
});

test('8 package speed: negative/exponent/grouped junk refused, Urdu read, cap', () => {
  assert.equal(resolvePackageSpeedMbps({ packageSpeed: '-5 Mbps' }), null);
  assert.equal(resolvePackageSpeedMbps({ packageSpeed: '1e3 Mbps' }), null);
  assert.equal(resolvePackageSpeedMbps({ packageSpeed: '1,000 Mbps' }), null);
  assert.equal(resolvePackageSpeedMbps({ packageSpeed: '۵ Mbps' }), 5);
  assert.equal(resolvePackageSpeedMbps({ packageSpeed: '99999 Mbps' }), null);
  assert.equal(resolvePackageSpeedMbps({ packageSpeed: '10 Mbps' }), 10);
});

test('9 rate format: bool/hex/tiny/huge refused, no exponent notation', () => {
  assert.equal(formatRateLimitMbps(true), null);
  assert.equal(formatRateLimitMbps('0x10'), null);
  assert.equal(formatRateLimitMbps(0.0000001), null);
  assert.equal(formatRateLimitMbps(1e21), null);
  assert.equal(formatRateLimitMbps(2.5), '2.5M');
  assert.equal(formatRateLimitMbps('۵'), '5M');
});

test('10 dates: year 0000 refused, Urdu-digit Waada still protects', () => {
  assert.equal(isValidYmd('0000-01-01'), false);
  assert.equal(hasFutureWaada({ promiseDate: '۲۰۲۷-۰۱-۰۱' }, '2026-12-19'), true);
  assert.equal(hasFutureWaada({ promiseDate: '2027-01-01' }, '۲۰۲۶-۱۲-۱۹'), true);
});

test('11 snippet admin port: bool/hex refused, Urdu digits read', () => {
  assert.ok(!buildCustomerMikrotikSnippet(cust({ routerAdminPort: true })).includes('admin port 1 '));
  assert.ok(!buildCustomerMikrotikSnippet(cust({ routerAdminPort: '0x1F90' })).includes('admin port 8080'));
  assert.match(buildCustomerMikrotikSnippet(cust({ routerAdminPort: '۸۰۸۰' })), /admin port 8080/);
});

test('12 lock script dedupes and never locks deleted/archived', () => {
  const r = buildDefaulterLockScript(
    [cust(), cust(), cust({ id: 'c-2', pppoeUsername: 'user43', deleted: true }),
     cust({ id: 'c-3', pppoeUsername: 'user44', archived: true })],
    { todayStr: '2026-12-19' });
  assert.equal(r.locked.length, 1);
  assert.equal(r.skippedDeleted.length, 2);
  assert.ok(!r.script.includes('user43') || r.script.includes('Excluded (deleted/archived'));
});

test('13 restore script dedupes and skips deleted', () => {
  const r = buildDefaulterRestoreScript(
    [cust(), cust(), cust({ id: 'c-2', pppoeUsername: 'user43', deleted: true })]);
  assert.equal(r.restored.length, 1);
});

test('14 expired-hold resume dedupes and skips gone records', () => {
  const held = { paused: true, pauseStartDate: '2026-12-01', autoResumeDate: '2026-12-10' };
  const r = buildExpiredHoldResumeScript(
    [cust(held), cust(held), cust({ ...held, id: 'c-9', deleted: true })],
    { todayStr: '2026-12-19' });
  assert.equal(r.resumed.length, 1);
  assert.equal(r.skipped.length, 2);
});

test('15 speed boost: fields validated, expiry cannot inject', () => {
  const bad = buildSpeedBoostSnippet(cust(),
    { boostMbps: true, durationDays: -3, startDate: 'x', expiryDate: 'y' });
  assert.ok(!bad.includes('max-limit='));
  const inj = buildSpeedBoostSnippet(cust(),
    { boostMbps: 10, durationDays: 7, startDate: '2026-12-19', expiryDate: '2026-12-26\n/system reboot' });
  assert.ok(noCommandLine(inj) && !inj.includes('max-limit='));
  const ok = buildSpeedBoostSnippet(cust(),
    { boostMbps: 10, durationDays: 7, startDate: '2026-12-19', expiryDate: '2026-12-26' });
  assert.match(ok, /max-limit=10M\/10M/);
});

test('16 password: non-string ignored, stored placeholder still warns', () => {
  const s = buildCustomerMikrotikSnippet(cust({ pppoePassword: {} }));
  assert.ok(!s.includes('[object Object]') && s.includes('CHANGE-ME'));
  assert.match(buildCustomerMikrotikSnippet(cust({ pppoePassword: 'CHANGE-ME' })), /TODO: no PPPoE password/);
});

test('17 admin port normalize: bool/hex/array refused, Urdu read', () => {
  assert.equal(normalizeRouterAdminPort(true), null);
  assert.equal(normalizeRouterAdminPort('0x1F90'), null);
  assert.equal(normalizeRouterAdminPort([8080]), null);
  assert.equal(normalizeRouterAdminPort('۸۰۸۰'), 8080);
  assert.equal(normalizeRouterAdminPort('8080'), 8080);
  assert.equal(normalizeRouterAdminPort(80.5), null);
});

test('18 vault fields: surrogate-safe cap, controls stripped, junk blank', () => {
  const creds = routerCredentialsOf({ wifiSsid: 'x'.repeat(63) + '😀😀', wifiPassword: 'a\u202eb\u0000c' });
  assert.ok(creds.wifiSsid.isWellFormed());
  assert.ok(!/[\u202e\u0000]/.test(creds.wifiPassword));
  assert.equal(routerCredentialsOf({ wifiSsid: {} }).wifiSsid, '');
});

test('19 invisible-only vault values read as unset', () => {
  const creds = routerCredentialsOf({ wifiSsid: '\u200b\u200b', wifiPassword: '\u200b' });
  assert.equal(creds.hasWifiDetails, false);
  assert.equal(maskSecret('\u200b'), '');
  assert.equal(maskSecret('pw-test'), '••••••••');
});

test('20 deleted/archived customer gets no Wi-Fi WhatsApp draft', () => {
  const base = { wifiSsid: 'TestNet', wifiPassword: 'pw-test', phone: '03001234567' };
  assert.equal(buildWifiDetailsWhatsAppDraft({ ...base, deleted: true }), null);
  assert.equal(resolveWifiWhatsAppAction({ ...base, archived: true }).type, 'unavailable');
  assert.ok(buildWifiDetailsWhatsAppDraft(base)?.url.startsWith('https://wa.me/'));
});
