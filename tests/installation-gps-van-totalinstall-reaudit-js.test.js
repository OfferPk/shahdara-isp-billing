import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../nav-gps-tracking.js';
import * as V from '../nav-van-inventory.js';
import * as T from '../total-install-animation.js';
const store = (init = {}) => { let m = { ...init }; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; }, _m: m }; };
const getter = (obj, key) => Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('getter boom'); } });
const node = G.SHAHDARA_FIELD_NODES[0];
const c = (name, fn) => test(name, () => { assert.equal(fn(), true); });

c('1 gps fullwidth haversine/bearing/geofence, getter node, absurd radius clamp', () => {
  const a = G.haversineDistanceMeters('３１．６２１５', '７４．２８２０', '３１．６２２５', '７４．２８３０');
  const b = G.calculateBearingDegrees('３１．６２１５', '７４．２８２０', '３１．６３２５', '７４．２８２０');
  const d = G.evaluateNodeGeofence(node.lat, node.lng, node, '７５');
  const badNode = getter({ ...node }, 'lat');
  let e; let ok = true; try { e = G.evaluateNodeGeofence(node.lat, node.lng, badNode); } catch { ok = false; }
  const f = G.evaluateNodeGeofence(node.lat, node.lng, node, 999999);
  return a > 100 && a < 200 && b >= 0 && b < 10 && d.thresholdMeters === 75 && d.isInside === true
    && ok && e.isInside === false && f.thresholdMeters === 5000;
});
c('2 gps nearest fullwidth input, getter node skipped alone', () => {
  const bad = getter({ id: 'bad', lng: 74.282, radiusMeters: 60 }, 'lat');
  const a = G.findNearestFieldNode('３１．６２１５', '７４．２８２０', [bad, node]);
  const b = G.findNearestFieldNode(node.lat, node.lng, [getter({}, 'lat')]);
  return a.node && a.node.id === node.id && a.isWithinGeofence === true && b.node === null;
});
c('3 gps store canonical duplicate, placeholder id kept, getter save alone', () => {
  const s = store({ [G.GPS_BREADCRUMBS_STORAGE_KEY]: JSON.stringify([
    { id: 'fix-1', lat: 31.62, lng: 74.28 }, { id: 'ｆｉｘ-１', lat: 31.63, lng: 74.29 },
    { id: 'n/a', lat: 31.62, lng: 74.28 }, { id: 'n/a', lat: 31.621, lng: 74.281 }]) });
  const g = G.getGpsBreadcrumbsStore(s);
  const s2 = store();
  const badPt = getter({ lng: 74.28 }, 'lat');
  const saved = G.saveGpsBreadcrumbsStore([badPt, { id: 'x-1', lat: 31.62, lng: 74.28 }, { id: 'ｘ-１', lat: 31.63, lng: 74.29 }], s2);
  const after = G.getGpsBreadcrumbsStore(s2);
  return g.length === 3 && g[0].id === 'fix-1' && saved === true && after.length === 1 && after[0].id === 'x-1';
});
c('4 gps record fullwidth, placeholder fallback, absurd speed, getter fields', () => {
  const s = store();
  const a = G.recordGpsBreadcrumb({ lat: '３１．６２１５', lng: '７４．２８２０', accuracy: '１２', speed: '１８．５', heading: '１４５', batteryLevel: '８２', technicianId: 'n/a', activeOrderId: 'unknown' }, s);
  const b = G.recordGpsBreadcrumb({ lat: 31.62, lng: 74.28, accuracy: 10, speed: 99999, technicianId: 'a' }, s);
  const fix = getter({ lat: 31.62, lng: 74.28, accuracy: 10 }, 'speed');
  let d; let ok = true; try { d = G.recordGpsBreadcrumb(fix, s); } catch { ok = false; }
  const badLat = getter({ lng: 74.28 }, 'lat');
  let e; try { e = G.recordGpsBreadcrumb(badLat, s); } catch { ok = false; }
  return a.success && a.point.accuracy === 12 && a.point.speed === 18.5 && a.point.heading === 145
    && a.point.batteryLevel === 82 && a.point.technicianId === 'TECH-SHAH-01' && a.point.activeOrderId === null
    && b.success && b.point.speed === null && b.point.technicianId === 'a'
    && ok && d.success && d.point.speed === null && e.success === false;
});
c('5 gps metrics canonical duplicate, written flag, fullwidth, absurd speed, getter', () => {
  const bad = getter({ lng: 74.282 }, 'lat');
  const m = G.calculateBreadcrumbMetrics([
    { id: 'p-1', lat: 31.6215, lng: 74.282, speed: '２０', batteryLevel: '９０', isInsideGeofence: 'true.', timestamp: '2026-01-01T00:00:00Z' },
    { id: 'ｐ-１', lat: 31.6215, lng: 74.282, speed: 20, batteryLevel: 90, isInsideGeofence: 'true.' },
    { id: 'p-2', lat: 31.6225, lng: 74.283, speed: 99999, isInsideGeofence: 'false.' },
    { id: 'p-3', lat: 31.6235, lng: 74.284, speed: 10, batteryLevel: '７０', isInsideGeofence: 'maybe', timestamp: '2026-01-01T00:10:00Z' },
    bad]);
  return m.totalFixes === 3 && m.geofenceEncounters === 1 && m.averageSpeedKmh === 15
    && m.batteryDrainPercent === 20 && m.durationMinutes === 10;
});
c('6 gps share placeholder, fullwidth, absurd accuracy, getter, Urdu/single', () => {
  const fix = getter({ lat: 31.6215, lng: 74.282, technicianId: 'n/a', accuracy: '１２' }, 'batteryLevel');
  let a; let ok = true; try { a = G.generateTechnicianLocationShare(fix, node, 'unknown'); } catch { ok = false; }
  const b = G.generateTechnicianLocationShare({ lat: 31.6215, lng: 74.282, technicianId: 'علی', accuracy: 99999, batteryLevel: '８５' }, node, 'a');
  return ok && a.includes('Field Lineman') && a.includes('General Patrol') && a.includes('±12m') && a.includes('N/A')
    && b.includes('علی') && b.includes('GPS Standard') && b.includes('85%') && b.includes('*Work Order:* a');
});
c('7 gps svg fullwidth size, getter point, absurd heading', () => {
  const bad = getter({ lng: 74.282 }, 'lat');
  let svg; let ok = true;
  try { svg = G.renderMobileGpsBreadcrumbsSvg([bad, { lat: 31.6215, lng: 74.282, heading: 99999 }], { width: '４２０', height: '２６０' }); } catch { ok = false; }
  const opts = getter({ height: 260 }, 'width');
  let svg2; try { svg2 = G.renderMobileGpsBreadcrumbsSvg([], opts); } catch { ok = false; }
  return ok && svg.includes('viewBox="0 0 420 260"') && svg.includes('rotate(0)') && !svg.includes('NaN')
    && svg2.includes('viewBox="0 0 420 260"');
});
c('8 van store canonical ids, duplicate, fullwidth/absurd qty, canonical override', () => {
  const s = store({ [V.VEHICLE_STORAGE_KEY]: JSON.stringify({
    transfers: [
      { id: 'tx-1', sourceVehicleId: 'ｗａｒｅｈｏｕｓｅ', destVehicleId: 'ｖａｎ-０１', itemId: 'ｏｎｕ-ｇｐｏｎ', quantity: '３' },
      { id: 'ｔｘ-１', sourceVehicleId: 'warehouse', destVehicleId: 'van-01', itemId: 'onu-gpon', quantity: 2 },
      { id: 'tx-2', sourceVehicleId: 'warehouse', destVehicleId: 'van-02', itemId: 'onu-gpon', quantity: 999999 }],
    vehicleStockOverrides: { 'ｖａｎ-０１_ｏｎｕ-ｇｐｏｎ': '５', 'van-02_onu-gpon': 999999, 'n/a': 3 } }) });
  const g = V.getVehicleInventoryStore(s);
  return g.transfers.length === 2 && g.transfers[0].sourceVehicleId === 'warehouse'
    && g.transfers[0].destVehicleId === 'van-01' && g.transfers[0].itemId === 'onu-gpon'
    && g.transfers[0].quantity === 3 && g.transfers[1].quantity === 10000
    && g.vehicleStockOverrides['van-01_onu-gpon'] === 5
    && g.vehicleStockOverrides['van-02_onu-gpon'] === 10000
    && g.vehicleStockOverrides['n/a'] === undefined;
});
c('9 van save refuse empty wipe, getter store, sanitized save', () => {
  const s = store({ [V.VEHICLE_STORAGE_KEY]: JSON.stringify({ transfers: [{ id: 'a', sourceVehicleId: 'warehouse', destVehicleId: 'van-01', itemId: 'onu-gpon', quantity: 2 }], vehicleStockOverrides: {} }) });
  const wipe = V.saveVehicleInventoryStore({ transfers: [], vehicleStockOverrides: {} }, s);
  const bad = getter({ vehicleStockOverrides: {} }, 'transfers');
  let gSave; let ok = true; try { gSave = V.saveVehicleInventoryStore(bad, s); } catch { ok = false; }
  const after = V.getVehicleInventoryStore(s);
  const s2 = store();
  const saved = V.saveVehicleInventoryStore({ transfers: [{ id: 'b', sourceVehicleId: 'ｗａｒｅｈｏｕｓｅ', destVehicleId: 'ｖａｎ-０２', itemId: 'ｏｎｕ-ｇｐｏｎ', quantity: 999999 }], vehicleStockOverrides: { 'ｖａｎ-０２_ｏｎｕ-ｇｐｏｎ': 999999 } }, s2);
  const g2 = V.getVehicleInventoryStore(s2);
  return wipe === false && ok && gSave === false && after.transfers.length === 1
    && saved === true && g2.transfers[0].destVehicleId === 'van-02' && g2.transfers[0].quantity === 10000
    && g2.vehicleStockOverrides['van-02_onu-gpon'] === 10000;
});
c('10 van transfer canonical ids, fullwidth qty, placeholder, getter', () => {
  const s = store();
  const a = V.recordVehicleTransfer({ sourceVehicleId: 'ｗａｒｅｈｏｕｓｅ', destVehicleId: 'ｖａｎ-０１', itemId: 'ｏｎｕ-ｇｐｏｎ', quantity: '３', transferNote: 'n/a', authorizedBy: 'unknown' }, s);
  const input = getter({ sourceVehicleId: 'warehouse', destVehicleId: 'van-02', itemId: 'onu-gpon', quantity: 1 }, 'transferNote');
  let b; let ok = true; try { b = V.recordVehicleTransfer(input, s); } catch { ok = false; }
  const badQty = getter({ sourceVehicleId: 'warehouse', destVehicleId: 'van-02', itemId: 'onu-gpon' }, 'quantity');
  let d; try { d = V.recordVehicleTransfer(badQty, s); } catch { ok = false; }
  const amb = V.recordVehicleTransfer({ sourceVehicleId: 'van-01/van-02', destVehicleId: 'van-01', itemId: 'onu-gpon', quantity: 1 }, s);
  return a && a.quantity === 3 && a.transferNote === '' && a.authorizedBy === 'Duty Dispatcher'
    && ok && b && b.transferNote === '' && d === null && amb === null;
});
c('11 van transfer cap canonical source, absurd qty no phantom', () => {
  const s = store();
  const tr = V.recordVehicleTransfer({ sourceVehicleId: 'ｖａｎ-０１', destVehicleId: 'ｖａｎ-０２', itemId: 'ｏｎｕ-ｇｐｏｎ', quantity: 999999 }, s);
  const dest = V.calculateVehicleStock({}, 'van-02', s);
  const src = V.calculateVehicleStock({}, 'van-01', s);
  return tr && tr.quantity === 6
    && dest.stockRows.find(r => r.hardware.id === 'onu-gpon').onHand === 12
    && src.stockRows.find(r => r.hardware.id === 'onu-gpon').onHand === 0
    && src.vehicleStatus === 'depleted';
});
c('12 van stock canonical vehicle, canonical/fullwidth/absurd override', () => {
  const s = store({ [V.VEHICLE_STORAGE_KEY]: JSON.stringify({ transfers: [], vehicleStockOverrides: {
    'ｖａｎ-０２_ｏｎｕ-ｇｐｏｎ': '０', 'van-02_onu-xpon-wifi': 999999 } }) });
  const m = V.calculateVehicleStock({}, 'ｖａｎ-０２', s);
  const amb = V.calculateVehicleStock({}, 'van-01/van-02', s);
  const row = m.stockRows.find(r => r.hardware.id === 'onu-gpon');
  const row2 = m.stockRows.find(r => r.hardware.id === 'onu-xpon-wifi');
  return m.vehicle.id === 'van-02' && row.onHand === 0 && row.itemStatus === 'depleted'
    && row2.onHand === 10000 && Number.isFinite(m.totalValuePkr) && amb.vehicle.id === 'van-01';
});
c('13 van svg getter row, fullwidth, written optimal rejected, placeholder, absurd', () => {
  const badRow = getter({ hardware: { name: 'X', unit: 'pcs' } }, 'onHand');
  const vehicle = getter({ code: 'V1', licensePlate: 'X', primarySector: 'S', technician: 'T' }, 'name');
  let svg; let ok = true;
  try {
    svg = V.renderVehicleInventorySvg({ vehicle, vehicleStatus: 'OPTIMAL.', statusLabel: 'n/a', lowStockCount: '１', depletedCount: '１',
      stockRows: [badRow,
        { hardware: { name: 'n/a', unit: 'unknown' }, onHand: '０', minSafe: '４', itemStatus: 'OPTIMAL.', itemValue: '０', fillRatio: '９' },
        { hardware: { name: 'ONU<script>', unit: 'pcs' }, onHand: 999999, minSafe: 4, itemStatus: 'optimal', itemValue: 999999999, fillRatio: 9 }] });
  } catch { ok = false; }
  return ok && !svg.includes('<script>') && !svg.includes('n/a') && svg.includes('Unknown item')
    && svg.includes('10000') && svg.includes('#ef4444') && !svg.includes('NaN');
});
c('14 van receipt canonical, fullwidth, placeholder, absurd, getter, modal getter', () => {
  const tr = getter({ id: 'n/a', sourceVehicleId: 'ｗａｒｅｈｏｕｓｅ', destVehicleId: 'ｖａｎ-０１', itemId: 'ｏｎｕ-ｇｐｏｎ', quantity: '３', authorizedBy: 'unknown' }, 'transferNote');
  let r; let ok = true; try { r = V.generateVehicleTransferReceipt(tr); } catch { ok = false; }
  const r2 = V.generateVehicleTransferReceipt({ id: 'tx-9', sourceVehicleId: 'warehouse', destVehicleId: 'van-01', itemId: 'onu-gpon', quantity: 999999, transferNote: 'علی نوٹ', authorizedBy: 'a' });
  const opts = getter({}, 'getState');
  let modal; try { modal = V.setupVehicleTransferModal(opts); } catch { ok = false; }
  return ok && r.includes('Central Shahdara Base Depot') && r.includes('Van 1') && r.includes('Quantity   : 3 pcs')
    && r.includes('Transfer Ref: [N/A]') && r.includes('Duty Dispatcher')
    && r2.includes('Quantity   : 10000 pcs') && r2.includes('علی نوٹ') && r2.includes('Approved By: a')
    && modal && typeof modal.open === 'function';
});

// Total-install helpers
const el = (text = '') => { const classes = new Set(); const attrs = {}; return { textContent: text, dataset: {}, style: {}, classList: { add: x => classes.add(x), contains: x => classes.has(x) }, getAttribute: n => n in attrs ? attrs[n] : null, setAttribute: (n, v) => { attrs[n] = String(v); } }; };
const mkDoc = (vals = {}) => {
  const els = { totalInstallationSection: el(), totalInstallCollected: el(vals.collected ?? '15,000'),
    totalInstallWritten: el(vals.written ?? '2 / 3'), totalInstallNotWritten: el(vals.notWritten ?? '1'),
    totalInstallProgressFill: el(), totalInstallProgressTrack: el() };
  els.totalInstallProgressTrack.setAttribute('aria-valuenow', vals.pct ?? '67');
  if (vals.els) Object.assign(els, vals.els);
  return { els, getElementById: id => els[id] ?? null };
};
const mkIO = () => { let cb = null; return { IO: class { constructor(fn) { cb = fn; } observe() {} disconnect() {} }, trigger: e => cb && cb(e) }; };
const mkRaf = () => { let id = 0; const pending = new Map(); return { pending,
  raf: fn => { const i = ++id; pending.set(i, fn); return i; },
  cancel: i => pending.delete(i),
  flush: ts => { const fns = [...pending.values()]; pending.clear(); fns.forEach(fn => fn(ts)); } }; };
const setup = (d, io, r, extra = {}) => T.setupTotalInstallAnimation({ document: { getElementById: d.getElementById }, IntersectionObserver: io.IO, requestAnimationFrame: r.raf, cancelAnimationFrame: r.cancel, ...extra });

c('15 total collected fullwidth animates, placeholder/absurd skipped', () => {
  T.resetTotalInstallAnimationForTests();
  const d = mkDoc({ collected: '１５，０００' }); const io = mkIO(), r = mkRaf(); setup(d, io, r);
  io.trigger([{ isIntersecting: true }]); r.flush(0); const mid = d.els.totalInstallCollected.textContent; r.flush(700);
  T.resetTotalInstallAnimationForTests();
  const d2 = mkDoc({ collected: 'n/a' }); const io2 = mkIO(), r2 = mkRaf(); setup(d2, io2, r2);
  io2.trigger([{ isIntersecting: true }]); r2.flush(0); r2.flush(700);
  T.resetTotalInstallAnimationForTests();
  const d3 = mkDoc({ collected: '999999999999' }); const io3 = mkIO(), r3 = mkRaf(); setup(d3, io3, r3);
  io3.trigger([{ isIntersecting: true }]); r3.flush(0); const mid3 = d3.els.totalInstallCollected.textContent; r3.flush(700);
  return mid === '0' && d.els.totalInstallCollected.textContent === '１５，０００'
    && d2.els.totalInstallCollected.textContent === 'n/a' && mid3 === '999999999999';
});
c('16 total written fullwidth slash animates, getter cell alone', () => {
  T.resetTotalInstallAnimationForTests();
  const d = mkDoc({ written: '６ ／ １０' }); const io = mkIO(), r = mkRaf(); setup(d, io, r);
  io.trigger([{ isIntersecting: true }]); r.flush(0); const mid = d.els.totalInstallWritten.textContent; r.flush(700);
  T.resetTotalInstallAnimationForTests();
  const badWritten = getter(el(), 'textContent');
  const d2 = mkDoc({ els: { totalInstallWritten: badWritten } }); const io2 = mkIO(), r2 = mkRaf();
  let ok = true; try { setup(d2, io2, r2); io2.trigger([{ isIntersecting: true }]); r2.flush(0); r2.flush(700); } catch { ok = false; }
  return mid === '0 / １０' && d.els.totalInstallWritten.textContent === '６ ／ １０'
    && ok && d2.els.totalInstallCollected.textContent === '15,000';
});
c('17 total notWritten fullwidth, progress fullwidth/placeholder', () => {
  T.resetTotalInstallAnimationForTests();
  const d = mkDoc({ notWritten: '５', pct: '６７．５' }); const io = mkIO(), r = mkRaf(); setup(d, io, r);
  io.trigger([{ isIntersecting: true }]); r.flush(0); const mid = d.els.totalInstallNotWritten.textContent; r.flush(700);
  const bar = d.els.totalInstallProgressFill.style.width;
  const d2 = mkDoc({ pct: 'n/a' }); T.setupTotalInstallAnimation({ document: { getElementById: d2.getElementById } });
  return mid === '0' && d.els.totalInstallNotWritten.textContent === '５' && bar === '67.5%'
    && d2.els.totalInstallProgressFill.style.width === undefined;
});
c('18 total IO getter entry, observe throwing fallback', () => {
  T.resetTotalInstallAnimationForTests();
  const d = mkDoc(); const io = mkIO(), r = mkRaf(); setup(d, io, r);
  const badEntry = getter({}, 'isIntersecting');
  let ok = true; try { io.trigger([badEntry]); io.trigger([{ isIntersecting: true }]); r.flush(0); r.flush(700); } catch { ok = false; }
  T.resetTotalInstallAnimationForTests();
  const d2 = mkDoc();
  class BadObserve { constructor(fn) { this.fn = fn; } observe() { throw new Error('observe fail'); } }
  try { T.setupTotalInstallAnimation({ document: { getElementById: d2.getElementById }, IntersectionObserver: BadObserve }); } catch { ok = false; }
  return ok && d.els.totalInstallCollected.textContent === '15,000'
    && d2.els.totalInstallProgressFill.style.width === '67%';
});
c('19 total throwing cell setter, getter raf', () => {
  T.resetTotalInstallAnimationForTests();
  const collected = el('15,000');
  let sets = 0;
  Object.defineProperty(collected, 'textContent', { get() { return '15,000'; }, set() { sets++; throw new Error('setter boom'); } });
  const d = mkDoc({ els: { totalInstallCollected: collected } }); const io = mkIO(), r = mkRaf();
  let ok = true; try { setup(d, io, r); io.trigger([{ isIntersecting: true }]); r.flush(0); r.flush(700); } catch { ok = false; }
  T.resetTotalInstallAnimationForTests();
  const d2 = mkDoc(); const io2 = mkIO(), r2 = mkRaf();
  const env = { document: { getElementById: d2.getElementById }, IntersectionObserver: io2.IO, cancelAnimationFrame: r2.cancel };
  getter(env, 'requestAnimationFrame');
  try { T.setupTotalInstallAnimation(env); io2.trigger([{ isIntersecting: true }]); } catch { ok = false; }
  return ok && sets > 0 && d.els.totalInstallWritten.textContent === '2 / 3'
    && d2.els.totalInstallCollected.textContent === '15,000';
});
c('20 total cancel getter env, absurd ts, dataset getter', () => {
  T.resetTotalInstallAnimationForTests();
  const d = mkDoc(); const io = mkIO(), r = mkRaf(); setup(d, io, r);
  io.trigger([{ isIntersecting: true }]); r.flush(-999999); const mid = d.els.totalInstallCollected.textContent;
  let ok = true;
  const env = {}; getter(env, 'cancelAnimationFrame');
  try { T.cancelTotalInstallCountUp(env); } catch { ok = false; }
  r.flush(Infinity);
  const section = getter(el(), 'dataset');
  const d2 = mkDoc({ els: { totalInstallationSection: section } });
  try { T.setupTotalInstallAnimation({ document: { getElementById: d2.getElementById } }); } catch { ok = false; }
  return ok && mid === '0' && d.els.totalInstallCollected.textContent === '15,000'
    && d2.els.totalInstallProgressFill.style.width === '67%';
});

