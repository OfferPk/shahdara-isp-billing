/*
 * Plan 518 — zone suggestions for the profile edit form.
 *
 * Area has a datalist of its 16 mohallas, but Zone was a bare
 * free-text input, so operators typed zone names freehand and the
 * same zone got spelled several ways. This module derives the
 * suggestions from the zones already used under the chosen area:
 * distinct zone spellings recorded on non-archived customers whose
 * area matches, sorted, so the operator picks an existing spelling
 * instead of inventing a new variant.
 *
 * The fixed Side 1–4c set was deliberately NOT used: those are
 * feeder sides for the separate feeder-zone field (FIBER_ZONES in
 * outage-impact.js), not the zone spellings operators record on
 * customers. Area matching is canonical (phase3 canonicalMohalla),
 * so "MOHALLA BANI", "Bani" and "BANII" are the same area.
 *
 * Pure and read-only: it takes the customers and the area and
 * returns a new array of strings. It never changes any customer,
 * bill, or payment record, adds no new field, and keeps no store.
 * With no area chosen, every recorded zone spelling is offered.
 * The datalist only suggests — free text is still allowed, and the
 * save path still takes the raw typed value.
 */

import { canonicalMohalla } from './phase3.js';

/** Distinct zone spellings already used under `area`, sorted.
 *  Archived customers never contribute; blank and non-string zones
 *  are ignored; exact duplicate spellings collapse to one option. */
const ZONE_PLACEHOLDERS = new Set(['', 'not set', 'not-set', 'notset', 'not set yet', 'n/a', 'na', 'n.a', 'tbd', '-', '--', 'unknown', 'unknown value', 'none', 'null', 'undefined', 'no data', 'no record', 'no name', 'no value', 'not available', 'not recorded', 'not entered', 'blank', 'empty', 'نامعلوم', 'معلوم نہیں']);

function cleanZone(value) {
  return typeof value === 'string'
    ? value.normalize('NFKC')
      .replace(/\u001b\[[0-9;]*m/g, ' ')
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD\u0640\u061C]/g, '')
      .replace(/\s+/g, ' ').trim()
    : '';
}

function stripZoneWrap(value) {
  let out = value.trim();
  while (/^[([{<"']/.test(out) && /[)\]}>"']$/.test(out) && out.length > 1) out = out.slice(1, -1).trim();
  return out;
}

function foldZoneWord(value) {
  return stripZoneWrap(cleanZone(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
    .replace(/[.\u06d4!\u061f?]+$/g, '').trim();
}

function storedZone(value) {
  return stripZoneWrap(cleanZone(value).replace(/^(zone|area)\s*:\s*/i, ''));
}

function isZonePlaceholder(value) {
  const folded = stripZoneWrap(cleanZone(value).toLowerCase())
    .replace(/_/g, ' ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[.\u06d4!\u061f?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return ZONE_PLACEHOLDERS.has(folded) || ZONE_PLACEHOLDERS.has(folded.replace(/-/g, ' '))
    || /^[.*_-]+$/.test(folded);
}

function zoneKey(value) {
  const folded = storedZone(value)
    .replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16))
    .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return folded.split(' ')
    .map((token) => (/^\d+$/.test(token) ? String(Number(token)) : token))
    .join('');
}

function compareZones(a, b) {
  const left = zoneKey(a).match(/\d+|\D+/g) || [];
  const right = zoneKey(b).match(/\d+|\D+/g) || [];
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    if (left[i] === undefined) return -1;
    if (right[i] === undefined) return 1;
    if (/^\d+$/.test(left[i]) && /^\d+$/.test(right[i])) {
      if (Number(left[i]) !== Number(right[i])) return Number(left[i]) - Number(right[i]);
    } else if (left[i] !== right[i]) {
      return left[i] < right[i] ? -1 : 1;
    }
  }
  return a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0;
}

function isGoneCustomer(customer) {
  const flagGone = (flag) => flag === true || flag === 1
    || (typeof flag === 'string' && ['true', 'yes', 'on', 'archived', 'deleted'].includes(foldZoneWord(flag)));
  if ([customer.archived, customer.deleted, customer.isDeleted, customer.isArchived].some(flagGone)) return true;
  if (['archived', 'deleted'].includes(foldZoneWord(customer.status))
    || ['archived', 'deleted'].includes(foldZoneWord(customer.state))) return true;
  return [customer.deletedAt, customer.archivedAt].some((value) =>
    value !== undefined && value !== null && value !== false && value !== 0
    && !(typeof value === 'string' && (!cleanZone(value) || isZonePlaceholder(value))));
}

export function zonesUnderArea(customers, area) {
  const list = Array.isArray(customers) ? customers
    : (customers && typeof customers === 'object' ? [customers] : []);
  const areaKey = isZonePlaceholder(area) ? null : (canonicalMohalla(area)?.key ?? null);
  const zones = new Map();
  for (let i = 0; i < list.length; i += 1) {
    try {
      const customer = list[i];
      if (!customer || typeof customer !== 'object' || isGoneCustomer(customer)) continue;
      const zone = storedZone(customer.zone);
      if (!zone || isZonePlaceholder(zone)) continue;
      if (areaKey !== null && (isZonePlaceholder(customer.mohalla)
        || canonicalMohalla(customer.mohalla)?.key !== areaKey)) continue;
      const key = zoneKey(zone);
      if (!zones.has(key)) zones.set(key, zone);
    } catch { continue; }
  }
  return [...zones.values()].sort(compareZones);
}
