// Dues price-notice/category-tag/daily-summary/payer-name re-audit:
// 20 counted fixes. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../price-notices.js';
import * as C from '../transaction-category-tag.js';
import * as D from '../daily-entry-summary.js';
import * as Y from '../transaction-payer-name.js';
const notice=(o={})=>({id:'N-1',packageKey:'5mbps-500gb',packageLabel:'5Mbps',oldCents:200000,newCents:250000,effectiveDate:'2026-12-01',reason:'Upgrade',status:'draft',...o});
