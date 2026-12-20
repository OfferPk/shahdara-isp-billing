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
const ZONE_PLACEHOLDERS = new Set(['', 'not set', 'not-set', 'notset', 'n/a', 'na', 'n.a', 'tbd', '-', '--', 'unknown', 'none', 'null', 'undefined', 'نامعلوم', 'معلوم نہیں']);

function cleanZone(value) {
  return typeof value === 'string'
    ? value.normalize('NFKC')
      .replace(/\u001b\[[0-9;]*m/g, ' ')
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD\u0640]/g, '')
      .replace(/\s+/g, ' ').trim()
    : '';
}

function foldZoneWord(value) {
  return cleanZone(value).toLowerCase().replace(/[.\u06d4!\u061f?]+$/g, '');
}

function isZonePlaceholder(value) {
  const folded = cleanZone(value).toLowerCase()
    .replace(/_/g, '-')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[.\u06d4!\u061f?]+$/g, '')
    .trim();
  return ZONE_PLACEHOLDERS.has(folded);
}

function zoneKey(value) {
  const folded = cleanZone(value)
    .replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16))
    .toLowerCase()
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
  const flagged = [customer.archived, customer.deleted].some((flag) =>
    flag === true || flag === 1 || (typeof flag === 'string' && ['true', 'yes', 'on', 'archived', 'deleted'].includes(foldZoneWord(flag))));
  return flagged || ['archived', 'deleted'].includes(foldZoneWord(customer.status));
}

export function zonesUnderArea(customers, area) {
  const list = Array.isArray(customers) ? customers : [];
  const areaKey = canonicalMohalla(area)?.key ?? null;
  const zones = new Map();
  for (const customer of list) {
    try {
      if (!customer || typeof customer !== 'object' || isGoneCustomer(customer)) continue;
      const zone = cleanZone(customer.zone);
      if (!zone || isZonePlaceholder(zone)) continue;
      if (areaKey !== null && canonicalMohalla(customer.mohalla)?.key !== areaKey) continue;
      const key = zoneKey(zone);
      if (!zones.has(key)) zones.set(key, zone);
    } catch { continue; }
  }
  return [...zones.values()].sort(compareZones);
}
