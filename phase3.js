import { isVoidedPayment } from './payment-void-audit.js';

export const EXPENSE_CATEGORIES = Object.freeze([
  'Nayatel bill','Electricity','Salary — Saad','Salary — Umair','Cable','ONU','Routers','Charger','Repairs','OLT','Tools','RADIUS server bill','Other expenses'
]);
export const INVENTORY_CATEGORIES = Object.freeze(['ONU','Router','Fiber cable','Connector','Adapter / power supply','Other']);
export const INVENTORY_STATES = Object.freeze(['available','installed','damaged','returned']);
export const PHASE3_SCHEMA_VERSION = 1;
export const PAYROLL_RULES_EFFECTIVE_DATE = '2026-09-30';
export const SAAD_BASE_MONTHLY_SALARY = 15000;
export const SAAD_PER_ELIGIBLE_CUSTOMER_MONTHLY = 200;
export const UMAIR_PER_LOGGED_WORKDAY = 1000;
const makeId = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const cents = value => Math.round(Number(value || 0) * 100);
const money = value => Number((value / 100).toFixed(2));
const nonblank = value => value !== null && value !== undefined && value !== '';
const foldDigits = value => String(value ?? '')
  .replace(/[\u06f0-\u06f9]/g, ch => String(ch.charCodeAt(0) - 0x06f0))
  .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660));
const cleanPhase3Text = value => String(value ?? '')
  .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '');
const isPlaceholderPhase3Text = value => {
  const text = cleanPhase3Text(value).trim().toLowerCase();
  return !text || /^(todo|tbd|fixme|lorem( ipsum)?|placeholder|undefined|null|nan|xxx+|n\/?a|-+)$/.test(text);
};
// Strict money fold: Urdu/Arabic digits and thousand separators are how
// amounts arrive; boolean/hex/array/object are never money.
const foldMoney = value => {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return NaN;
  const folded = foldDigits(value).replace(/[,\u066c\s]/g, '').replace(/\u066b/g, '.');
  if (!/^-?\d+(\.\d+)?$/.test(folded)) return NaN;
  return Number(folded);
};
const asArray = value => (Array.isArray(value) ? value : []);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const monthOf = value => typeof value === 'string' && DATE_RE.test(value) ? value.slice(0,7) : '';
const validDate = value => {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value;
};
const dateInZone = (date, opts) => Object.fromEntries(new Intl.DateTimeFormat('en-CA',{...opts,timeZone:'Asia/Karachi'}).formatToParts(date).filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));
export function pktDate(date = new Date()) {
  const parsed = date instanceof Date ? date : new Date(date);
  const safe = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  const p=dateInZone(safe,{year:'numeric',month:'2-digit',day:'2-digit'});
  return `${p.year}-${p.month}-${p.day}`;
}
export function pktMonth(date = new Date()) { return monthOf(pktDate(date)); }
export function addMonths(month, delta) {
  const folded = foldDigits(month).trim();
  if (!MONTH_RE.test(folded)) throw new Error('Choose a valid PKT calendar month.');
  const step = typeof delta === 'string' ? Number(foldDigits(delta).trim()) : delta;
  if (!Number.isInteger(step)) throw new Error('Month step must be a whole number.');
  const [year,number]=folded.split('-').map(Number);
  const index=year*12+number-1+step;
  return `${Math.floor(index/12)}-${String(index%12+1).padStart(2,'0')}`;
}
export function sixMonths(referenceDate = new Date()) { const current=pktMonth(referenceDate); return Array.from({length:6},(_,i)=>addMonths(current,i-5)); }
export function monthEnd(month) { if (!MONTH_RE.test(month)) throw new Error('Choose a valid PKT calendar month.'); const [year,number]=month.split('-').map(Number); return `${month}-${String(new Date(Date.UTC(year,number,0)).getUTCDate()).padStart(2,'0')}`; }
function requireDate(value,label='Date') { const date=String(value??''); if(!validDate(date)) throw new Error(`${label} must be a valid Pakistan local date.`); return date; }
function requireMonth(value) { const month=String(value??''); if(!MONTH_RE.test(month)) throw new Error('Choose a valid PKT calendar month.'); return month; }
function requireText(value,max,label,required=true) { const text=String(value??'').trim(); if(required&&!text) throw new Error(`${label} is required.`); if(text.length>max) throw new Error(`${label} must be ${max} characters or fewer.`); return text; }
function requireAmount(value,{allowZero=false,label='Amount'}={}) {
  if(!nonblank(value)&&allowZero) return null;
  const number=foldMoney(value);
  if(!Number.isFinite(number)||number<(allowZero?0:0.01)) throw new Error(`${label} must be ${allowZero?'zero or greater':'greater than zero'}.`);
  return Number(number.toFixed(2));
}
function monthLastDayToday(referenceDate) { return pktDate(referenceDate); }

export function addInventoryItem(state, fields, referenceDate = new Date()) {
  const name=requireText(fields.name,100,'Item name');
  const category=INVENTORY_CATEGORIES.includes(fields.category)?fields.category:(()=>{throw new Error('Choose a valid inventory category.');})();
  const unit=requireText(fields.unit,24,'Unit of measure');
  const minimumStock=requireAmount(fields.minimumStock??0,{allowZero:true,label:'Minimum stock'});
  const unitCost=requireAmount(fields.unitCost,{allowZero:true,label:'Acquisition cost'});
  const createdDate=nonblank(fields.createdDate)?requireDate(fields.createdDate,'Recorded date'):pktDate(referenceDate);
  const notes=requireText(fields.notes??'',1000,'Notes',false);
  const item={id:makeId(),name,category,unit,minimumStock,unitCost,createdDate,notes};
  return {...state,inventoryItems:[...(state.inventoryItems??[]),item]};
}
export function updateInventoryItem(state,itemId,fields,referenceDate=new Date()) {
  const items=state.inventoryItems??[]; const current=items.find(item=>item.id===itemId); if(!current) throw new Error('Inventory item not found.');
  const next={...current,
    name:Object.hasOwn(fields,'name')?requireText(fields.name,100,'Item name'):current.name,
    category:Object.hasOwn(fields,'category')?(INVENTORY_CATEGORIES.includes(fields.category)?fields.category:(()=>{throw new Error('Choose a valid inventory category.');})()):current.category,
    unit:Object.hasOwn(fields,'unit')?requireText(fields.unit,24,'Unit of measure'):current.unit,
    minimumStock:Object.hasOwn(fields,'minimumStock')?requireAmount(fields.minimumStock,{allowZero:true,label:'Minimum stock'}):current.minimumStock,
    unitCost:Object.hasOwn(fields,'unitCost')?requireAmount(fields.unitCost,{allowZero:true,label:'Acquisition cost'}):current.unitCost,
    notes:Object.hasOwn(fields,'notes')?requireText(fields.notes,1000,'Notes',false):current.notes,
    updatedDate:pktDate(referenceDate)};
  return {...state,inventoryItems:items.map(item=>item.id===itemId?next:item)};
}
// Deterministic total order (M3): date, then createdAt, then the movement's
// position in the recorded trail (insertion sequence). The final tie-break
// must never be the random movement id: same-timestamp movements used to
// order differently run to run, intermittently failing the stock-trail
// check below with "Insufficient available stock".
function orderMovements(movements) { return movements.map((movement,index)=>({movement,index})).sort((a,b)=>a.movement.date.localeCompare(b.movement.date)||(a.movement.createdAt??'').localeCompare(b.movement.createdAt??'')||a.index-b.index).map(entry=>entry.movement); }
function applyToBalances(balances,movement) {
  const from=movement.fromState??null,to=movement.toState;
  if(from!==null) balances[from]=(balances[from]??0)-Number(movement.quantity);
  if(to!==null) balances[to]=(balances[to]??0)+Number(movement.quantity);
}
export function inventoryBalances(itemId,state,throughDate='9999-12-31') {
  const balance=Object.fromEntries(INVENTORY_STATES.map(status=>[status,0]));
  for(const movement of orderMovements(state.inventoryMovements??[])) if(movement.itemId===itemId&&movement.date<=throughDate) applyToBalances(balance,movement);
  return balance;
}
function movementStates(type,fields) {
  if(type==='receive') return {fromState:null,toState:'available'};
  if(type==='install'||type==='issue') return {fromState:'available',toState:'installed'};
  if(type==='return') return {fromState:'installed',toState:'returned'};
  if(type==='damage') { if(!['available','installed','returned'].includes(fields.fromState)) throw new Error('Choose the current status of damaged equipment.'); return {fromState:fields.fromState,toState:'damaged'}; }
  if(type==='correction') { const from=fields.fromState||null,to=fields.toState||null; if(from&&!INVENTORY_STATES.includes(from)) throw new Error('Choose a valid correction source status.'); if(to&&!INVENTORY_STATES.includes(to)) throw new Error('Choose a valid correction destination status.'); if(from===to) throw new Error('A stock correction must change the recorded status or quantity.'); if(!String(fields.notes??'').trim()) throw new Error('A note is required for stock corrections.'); return {fromState:from,toState:to}; }
  throw new Error('Choose receive, install/issue, return, damage, or correction.');
}
export function addStockMovement(state,fields,referenceDate=new Date()) {
  const item=(state.inventoryItems??[]).find(row=>row.id===fields.itemId); if(!item) throw new Error('Choose an existing inventory item.');
  const type=String(fields.type??''); const quantity=requireAmount(fields.quantity,{label:'Quantity'}); const date=requireDate(fields.date,'Movement date');
  const {fromState,toState}=movementStates(type,fields);
  if(fields.customerId && !state.customers?.some(customer=>customer.id===fields.customerId)) throw new Error('The selected customer does not exist.');
  if(toState==='installed'&&fields.customerId===undefined) fields={...fields,customerId:''};
  const assignedCustomer=fields.customerId?state.customers?.find(customer=>customer.id===fields.customerId):null;
  const movement={id:makeId(),itemId:item.id,date,type,quantity,fromState,toState,customerId:fields.customerId||'',customerNumberSnapshot:assignedCustomer?.customerNumber??null,customerNameSnapshot:assignedCustomer?.name??'',notes:requireText(fields.notes??'',1000,'Notes',false),createdAt:new Date(referenceDate).toISOString()};
  const candidate=[...(state.inventoryMovements??[]),movement];
  // Backdated movements are accepted only when the complete dated trail remains physically possible.
  const balances=Object.fromEntries(INVENTORY_STATES.map(status=>[status,0]));
  for(const entry of orderMovements(candidate.filter(row=>row.itemId===item.id))) {
    applyToBalances(balances,entry);
    if(INVENTORY_STATES.some(status=>balances[status]<-0.000001)) throw new Error(`Insufficient ${entry.fromState??'source'} stock on ${entry.date}; correct the movement trail first.`);
  }
  return {...state,inventoryMovements:candidate};
}
export function deleteStockMovement(state,movementId) {
  const movements=state.inventoryMovements??[]; if(!movements.some(row=>row.id===movementId)) throw new Error('Stock movement not found.');
  const next={...state,inventoryMovements:movements.filter(row=>row.id!==movementId)};
  const ids=new Set(next.inventoryItems?.map(item=>item.id)??[]);
  for(const id of ids) { const balance=inventoryBalances(id,next); if(INVENTORY_STATES.some(status=>balance[status]<-0.000001)) throw new Error('This movement cannot be deleted because later recorded movements depend on it. Correct the trail instead.'); }
  return next;
}
export function inventorySummary(state) {
  const items=state.inventoryItems??[], movements=state.inventoryMovements??[];
  const groups=Object.fromEntries(INVENTORY_CATEGORIES.map(category=>[category,{category,available:0,installed:0,damaged:0,returned:0,itemCount:0}]));
  let availableValueCents=0,missingCostItems=0,lowStockItems=0,totalAvailable=0;
  const rows=items.map(item=>{ const balance=inventoryBalances(item.id,state); const hasMovements=movements.some(movement=>movement.itemId===item.id); const available=Math.max(0,balance.available); const unitCost=nonblank(item.unitCost)?Number(item.unitCost):null;
    totalAvailable+=available; if(groups[item.category]) { const group=groups[item.category]; group.available+=available; group.installed+=Math.max(0,balance.installed); group.damaged+=Math.max(0,balance.damaged); group.returned+=Math.max(0,balance.returned); group.itemCount++; }
    if(hasMovements&&Number(item.minimumStock)>0&&available<=Number(item.minimumStock)) lowStockItems++;
    if(unitCost===null) missingCostItems++; else availableValueCents+=cents(unitCost*available);
    return {...item,available,hasMovements,installed:Math.max(0,balance.installed),damaged:Math.max(0,balance.damaged),returned:Math.max(0,balance.returned),value:unitCost===null?null:money(cents(unitCost*available))};
  });
  return {hasItemDefinitions:items.length>0,hasMovements:movements.length>0,itemCount:items.length,totalAvailable,
    onuStock:groups.ONU.available,routerStock:groups.Router.available,fiberCable:groups['Fiber cable'].available,connectors:groups.Connector.available,adaptersPowerSupplies:groups['Adapter / power supply'].available,
    installed:rows.reduce((sum,row)=>sum+row.installed,0),damaged:rows.reduce((sum,row)=>sum+row.damaged,0),returned:rows.reduce((sum,row)=>sum+row.returned,0),lowStockItems,availableValue:money(availableValueCents),missingCostItems,groups:Object.values(groups),items:rows,
    movements:orderMovements(movements).reverse().map(movement=>({...movement,itemName:items.find(item=>item.id===movement.itemId)?.name??'Unknown item',unit:items.find(item=>item.id===movement.itemId)?.unit??''}))};
}

export function addExpense(state,fields,referenceDate=new Date()) {
  const date=requireDate(fields.date,'Payment date'); const category=EXPENSE_CATEGORIES.includes(fields.category)?fields.category:(()=>{throw new Error('Choose a valid expense category.');})();
  const amount=requireAmount(fields.amount,{label:'Expense amount'}); const notes=requireText(fields.notes??'',1000,'Notes',false);
  const area=nonblank(fields.area)?requireText(fields.area,100,'Area / Mohalla',false):(nonblank(fields.mohalla)?requireText(fields.mohalla,100,'Area / Mohalla',false):'');
  const expense={id:makeId(),date,amount,category,notes,area,createdAt:new Date(referenceDate).toISOString()};
  return {...state,expenses:[...(state.expenses??[]),expense]};
}
export function updateExpense(state,expenseId,fields,referenceDate=new Date()) {
  const entries=state.expenses??[]; if(!entries.some(row=>row.id===expenseId)) throw new Error('Expense entry not found.');
  const next=entries.map(row=>row.id!==expenseId?row:{...row,
    date:Object.hasOwn(fields,'date')?requireDate(fields.date,'Payment date'):row.date,
    category:Object.hasOwn(fields,'category')?(EXPENSE_CATEGORIES.includes(fields.category)?fields.category:(()=>{throw new Error('Choose a valid expense category.');})()):row.category,
    amount:Object.hasOwn(fields,'amount')?requireAmount(fields.amount,{label:'Expense amount'}):row.amount,
    area:Object.hasOwn(fields,'area')?(nonblank(fields.area)?requireText(fields.area,100,'Area / Mohalla',false):''):(Object.hasOwn(fields,'mohalla')?(nonblank(fields.mohalla)?requireText(fields.mohalla,100,'Area / Mohalla',false):''):(row.area??'')),
    notes:Object.hasOwn(fields,'notes')?requireText(fields.notes,1000,'Notes',false):row.notes,updatedAt:new Date(referenceDate).toISOString()});
  return {...state,expenses:next};
}
export function deleteExpense(state,expenseId) { const entries=state.expenses??[]; if(!entries.some(row=>row.id===expenseId)) throw new Error('Expense entry not found.'); return {...state,expenses:entries.filter(row=>row.id!==expenseId)}; }

function addUniquePayrollDate(state,key,value,label) {
  const date=requireDate(value,label),entries=state[key]??[];
  if(entries.includes(date)) return state;
  return {...state,[key]:[...entries,date].sort()};
}
function removePayrollDate(state,key,value,label) {
  const date=requireDate(value,label),entries=state[key]??[];
  if(!entries.includes(date)) throw new Error(`${label} entry not found.`);
  return {...state,[key]:entries.filter(entry=>entry!==date)};
}
export function addSaadAttendanceDay(state,date) { return addUniquePayrollDate(state,'saadAttendanceDays',date,'Attendance date'); }
export function removeSaadAttendanceDay(state,date) { return removePayrollDate(state,'saadAttendanceDays',date,'Attendance'); }
export function addUmairWorkday(state,date) { return addUniquePayrollDate(state,'umairWorkdays',date,'Work date'); }
export function removeUmairWorkday(state,date) { return removePayrollDate(state,'umairWorkdays',date,'Workday'); }
export function buildManualPayrollSummary(state,month) {
  requireMonth(month);
  const attendanceDays=[...new Set(asArray(state?.saadAttendanceDays).filter(date=>validDate(date)&&monthOf(date)===month))].sort();
  const umairWorkdays=[...new Set(asArray(state?.umairWorkdays).filter(date=>validDate(date)&&monthOf(date)===month))].sort();
  return {month,attendanceDays,attendanceDayCount:attendanceDays.length,umairWorkdays,umairWorkdayCount:umairWorkdays.length,
    umairMonthlyExpense:umairWorkdays.length*UMAIR_PER_LOGGED_WORKDAY};
}

function normalizedText(value) { return cleanPhase3Text(value).normalize('NFKC').replace(/\s+/gu,' ').trim(); }
function comparisonKey(value) { return normalizedText(value).toLowerCase().normalize('NFKC'); }
function readableLabel(value) {
  const readableWord=word=>{
    const letters=word.match(/\p{L}/gu)??[];
    if(letters.length>=2&&letters.length<=3&&letters.every(letter=>letter===letter.toLocaleUpperCase('en-US')))return word;
    const chars=Array.from(word); if(!chars.length)return word;
    return chars[0].toLocaleUpperCase('en-US')+chars.slice(1).join('').toLocaleLowerCase('en-US');
  };
  return normalizedText(value).split(' ').map(word=>word.split(/([-–—/])/u).map(part=>/^[-–—/]$/u.test(part)?part:readableWord(part)).join('')).join(' ');
}
export function canonicalLocation(value) {
  const text=normalizedText(value); return text?{key:comparisonKey(text),label:readableLabel(text)}:null;
}
/** Default mohallas for Shahdara (owner-provided 2026-10-28), exactly as the
 *  owner wrote them. These are the suggestions offered wherever a mohalla is
 *  entered, and the standard spellings every variant folds into. END POINT
 *  is the 16th mohalla (Sharafat 76, owner decision 2026-11-12): Haweli
 *  and End Point are one mohalla, displayed as entry #12 "HAWELI OR END
 *  POINT" in the numbered order. "MOHALLA end side farm house" is a
 *  different place and stays separate. */
export const DEFAULT_MOHALLAS = Object.freeze(['CHARYAA','GANGALL','KISHTII','BARRIAN','THALII','CHAMYAAA','PALALIYAA','MALLA','NAKAR','BANII','SODAA','PULL SIDE','JABBIYAA','MOHALLA CHUDRIYAA','MOHALLA end side farm house','END POINT']);
/** Known spelling variants (stripped, lowercased) that fold into a default
 *  mohalla. Only evidenced variants live here: the old suggestion list wrote
 *  single-i KISHTI/CHAMYAA and "MOHALAA BANI", while the owner's list uses
 *  double-i KISHTII/CHAMYAAA and BANII. Charyaa and Chamyaa are SEPARATE
 *  mohallas (owner-confirmed 2026-11-11) — charyaa never folds to CHAMYAAA.
 *  JABBIYAAA is the same mohalla as JABBIYAA (owner-confirmed 2026-11-11),
 *  so it folds to JABBIYAA. The two "Orient School" spellings found in
 *  stored customer areas fold to one "Orient School". Anything else keeps
 *  its own key. */
const MOHALLA_ALIASES = Object.freeze({ bani:'BANII', kishti:'KISHTII', chamyaa:'CHAMYAAA', jabbiyaaa:'JABBIYAA', palaliya:'PALALIYAA', 'orien school':'Orient School', 'orient scholl':'Orient School' });
/** The spelling-variant map, exported for the mohalla seed item and any
 *  other grouping that must fold stored variants to one canonical name. */
export { MOHALLA_ALIASES };
function stripMohallaPrefix(text) { const stripped=normalizedText(text).replace(/^(?:mohalla|mohalaa)\s+/iu,''); return stripped||normalizedText(text); }
/** Canonical mohalla for grouping, filtering and saving: the leading generic
 *  "Mohalla" word is not part of a mohalla's identity, so "MOHALLA BANI",
 *  "Bani" and "BANII" all resolve to the same BANII entry, and every other
 *  name keeps its own key. Returns {key,label,stored} or null when blank.
 *  label is the readable form used on cards; stored is the owner's standard
 *  spelling for saves (the input itself, trimmed, when it matches nothing). */
export function canonicalMohalla(value) {
  const text=normalizedText(value); if(!text||isPlaceholderPhase3Text(text))return null;
  const stripped=stripMohallaPrefix(text),key=comparisonKey(stripped);
  // Aliases win over the default list: a stored spelling variant folds
  // to its canonical mohalla before the default-list match runs.
  // (Charyaa is NOT an alias: it is its own mohalla and matches the
  // default list's CHARYAA entry directly, never CHAMYAAA.)
  const canonical=MOHALLA_ALIASES[key]??DEFAULT_MOHALLAS.find(name=>comparisonKey(stripMohallaPrefix(name))===key);
  if(canonical)return {key:comparisonKey(stripMohallaPrefix(canonical)),label:readableLabel(canonical),stored:canonical};
  return {key,label:readableLabel(stripped),stored:text};
}

/** The user's fixed numbered mohalla order (Dues Recovery Overhaul;
 *  Mohalla Numbering reuses this same order app-wide, never a second
 *  one): 1 CHARYAA … 12 HAWELI OR END POINT. A mohalla not in the
 *  list sorts after #12. Keys are canonicalMohalla keys; spelling
 *  variants that canonicalise to the same mohalla share a rank
 *  (CHAMYAA/CHAMYAAA, THALI/THALII, BANI/BANII — the aliases above
 *  fold BANI and CHAMYAA to BANII/CHAMYAAA). Haweli and End Point
 *  are ONE entry #12; "end side farm house" stays separate
 *  (Sharafat 76) and sorts after #12.
 *
 *  This order lives HERE, not in owner-insights.js: form-validation.js
 *  (roster sort, area counts) needs the comparator, and importing it
 *  from owner-insights.js closed an import cycle
 *  (form-validation → owner-insights → core → … → form-validation)
 *  that the bundle-precache-integrity ratchet caught. phase3.js
 *  imports only payment-void-audit.js, so this home is cycle-free;
 *  owner-insights.js re-exports the four names, so existing importers
 *  keep working unchanged. */
export const RECOVERY_MOHALLA_ORDER=Object.freeze([
  {number:1,label:'CHARYAA',keys:['charyaa']},
  {number:2,label:'GANGALL',keys:['gangall']},
  {number:3,label:'BARRIAN',keys:['barrian']},
  {number:4,label:'CHAMYAA',keys:['chamyaa','chamyaaa']},
  {number:5,label:'MALLA',keys:['malla']},
  {number:6,label:'PALALIYAA',keys:['palaliyaa']},
  {number:7,label:'THALI',keys:['thali','thalii']},
  {number:8,label:'NAKAR',keys:['nakar']},
  {number:9,label:'BANI',keys:['bani','banii']},
  {number:10,label:'JABBIYAA',keys:['jabbiyaa']},
  {number:11,label:'SODAA',keys:['sodaa']},
  {number:12,label:'HAWELI OR END POINT',keys:['haweli','end point','endpoint','end-point','haweli or end point']},
]);
export function recoveryMohallaRank(area) {
  const canon=canonicalMohalla(area);
  const key=canon?.key??null;
  if(!key)return null;
  const entry=RECOVERY_MOHALLA_ORDER.find(row=>row.keys.includes(key));
  return entry?{number:entry.number,label:entry.label}:null;
}

/** Mohalla Numbering — one comparator for every mohalla-ordered list
 *  in the app, built on the same RECOVERY_MOHALLA_ORDER above (never
 *  a second order): the numbered 1–12 first, in order; a mohalla not
 *  in the list (KISHTII, PULL SIDE, CHUDRIYAA, "end side farm
 *  house", …) after #12, alphabetically by canonical label; a blank
 *  or unrecorded area last. Accepts raw spellings, canonical labels
 *  and canonical keys alike — recoveryMohallaRank canonicalises. */
export function compareMohallaAreas(a, b) {
  const ra=recoveryMohallaRank(a);
  const rb=recoveryMohallaRank(b);
  const na=ra?ra.number:Number.POSITIVE_INFINITY;
  const nb=rb?rb.number:Number.POSITIVE_INFINITY;
  if(na!==nb)return na-nb;
  const la=canonicalMohalla(a)?.label??'';
  const lb=canonicalMohalla(b)?.label??'';
  if(!la&&!lb)return 0;
  if(!la)return 1;
  if(!lb)return -1;
  return la.localeCompare(lb);
}

/** Mohalla Numbering — the caller's own mohalla list (DEFAULT_MOHALLAS
 *  or a local copy) in the numbered display order: the 12 first, in
 *  order, then every unlisted entry in its original relative order
 *  (stable sort). The input is never mutated. Spellings are kept
 *  exactly as passed, so THALII still matches THALII customers. */
export function sortMohallaNamesByNumberedOrder(names) {
  const list=Array.isArray(names)?[...names]:[];
  return list.sort((a,b)=>{
    const ra=recoveryMohallaRank(a)?.number??Number.POSITIVE_INFINITY;
    const rb=recoveryMohallaRank(b)?.number??Number.POSITIVE_INFINITY;
    return ra-rb;
  });
}

export function canonicalPackage(value) {
  const text=foldDigits(normalizedText(value)); if(!text)return null;
  const bundle=text.match(/^(\d+)\s*mbps\s*\/\s*(\d+)\s*gb$/iu);
  if(bundle)return{key:`${Number(bundle[1])}mbps/${Number(bundle[2])}gb`,label:`${Number(bundle[1])} Mbps / ${Number(bundle[2])}GB`};
  // "Unlimited" plans fold to one label per speed, whatever the stored
  // spelling ("15Mbps Unlimited", "15 Mbps Unlimited", "15mbps-unlimited",
  // "15mbps unlimited", "29 Mbps Unlimited"). The word "Unlimited" is what
  // folds — hyphens alone never merge names (see the Silver Plan pin).
  // 15 and 29 Mbps have no capped plan in the catalogue (BILL_PACKAGES holds
  // only '15mbps-unlimited' and '29mbps-unlimited'), so a bare "15 Mbps" or
  // "29 Mbps" is that same package and folds here too — the user-confirmed
  // 15 Mbps / 15 Mbps Unlimited merge (Reports Compare, 2026-11-24), extended
  // to 29 Mbps by the 2026-12-02 user decision adding the 29 Mbps tier.
  // Other bare speeds keep their plain label: their capped plans exist, so
  // "5 Mbps" must not become Unlimited.
  const unlimited=text.match(/^(\d+)\s*[- ]?mbps\s*[- ]?unlimited$/iu);
  if(unlimited)return{key:`${Number(unlimited[1])}mbps-unlimited`,label:`${Number(unlimited[1])} Mbps Unlimited`};
  const speed=text.match(/^(\d+)\s*mbps$/iu);
  if(speed&&(Number(speed[1])===15||Number(speed[1])===29))return{key:`${Number(speed[1])}mbps-unlimited`,label:`${Number(speed[1])} Mbps Unlimited`};
  return speed?{key:`${Number(speed[1])}mbps`,label:`${Number(speed[1])} Mbps`}:{key:comparisonKey(text),label:readableLabel(text)};
}
function subscriptionExclusionReason(customer,onDate) {
  const date=typeof onDate==='string'?onDate:pktDate(onDate),month=monthOf(date);
  if(customer.archived===true)return 'archived';
  if(customer.cancellationDate&&customer.cancellationDate<=date)return 'cancelled';
  if(customer.expiryDate&&customer.expiryDate<date)return 'expired';
  if(customer.connectionDate&&customer.connectionDate>date)return 'notYetEffective';
  if(MONTH_RE.test(String(customer.billingStartMonth??''))&&customer.billingStartMonth>month)return 'notYetEffective';
  if(!canonicalPackage(customer.packageSpeed))return 'packageNotSet';
  if(priceForMonth(customer,month)===null) {
    const futureRate=(customer.monthlyPriceSchedule??[]).some(entry=>MONTH_RE.test(String(entry.effectiveMonth??''))&&entry.effectiveMonth>month&&Number.isFinite(Number(entry.amount))&&Number(entry.amount)>0);
    return futureRate?'notYetEffective':'priceNotSet';
  }
  return null;
}
export function isActiveSubscription(customer,onDate) { return subscriptionExclusionReason(customer,onDate)===null; }
export function areaLabel(customer) {
  const area=canonicalLocation(customer.area)||canonicalLocation(customer.mohalla);
  return area?`Area: ${area.label}`:'Area not set';
}
function uniqueCustomerRows(customers) {
  const seen=new Set();
  return asArray(customers).filter(customer=>customer&&typeof customer==='object').filter((customer,index)=>{
    const key=customer?.id!==undefined&&customer?.id!==null&&String(customer.id)!==''?`id:${customer.id}`:customer?.customerNumber!==undefined?`number:${customer.customerNumber}`:`row:${index}`;
    if(seen.has(key))return false; seen.add(key); return true;
  });
}
function billRevision(bill) {
  const correction=[...(bill.amountHistory??[])].map(entry=>String(entry.changedAt??'')).sort().at(-1)??'';
  return [String(bill.updatedAt??''),correction,String(bill.createdAt??'')].sort().at(-1)??'';
}
function uniqueBillsForCustomer(customer) {
  const byMonth=new Map();
  for(const [index,bill] of asArray(customer?.bills).entries()) {
    if(!bill||typeof bill!=='object')continue;
    const key=MONTH_RE.test(String(bill.month??''))?`month:${bill.month}`:`row:${bill.id??index}`;
    const current=byMonth.get(key),revision=billRevision(bill);
    if(!current||revision>current.revision||(revision===current.revision&&String(bill.id??'').localeCompare(String(current.bill.id??''))>0))byMonth.set(key,{bill,revision});
  }
  return [...byMonth.values()].map(entry=>entry.bill);
}
// Exported for SISP-51: the Owner Khata channel split enumerates the exact
// same payment set as partner revenue, so the split always sums to it.
// FU4: SISP-34 voided payments are skipped here, at the shared source —
// a voided receipt is history, not collected cash, so partner revenue,
// the Owner Khata split, phase-3 analytics and area collections all
// exclude it (the allocation engine, Doctor and shop settlement already
// did; the P&L family now agrees with them).
export function paymentEntries(state) { return allBills(state).flatMap(({customer,bill})=>asArray(bill.payments).filter(payment=>payment&&typeof payment==='object'&&!isVoidedPayment(payment)).map(payment=>({customer,bill,payment}))); }
function allBills(state) { return uniqueCustomerRows(state?.customers).flatMap(customer=>uniqueBillsForCustomer(customer).map(bill=>({customer,bill}))); }
function dateThrough(referenceDate,month) { const end=monthEnd(month); const today=pktDate(referenceDate); return end>today?today:end; }
export function outstandingAtMonthEnd(state,month,referenceDate=new Date()) {
  const cutoff=dateThrough(referenceDate,month); let totalCents=0,billCount=0; const byCustomer=new Map();
  for(const customer of uniqueCustomerRows(state?.customers)) {
    const bills=uniqueBillsForCustomer(customer).filter(bill=>MONTH_RE.test(bill.month)&&bill.month<=month).sort((a,b)=>a.month.localeCompare(b.month));
    let pendingCredit=0,customerCents=0;
    for(const bill of bills) {
      const due=foldMoney(bill.dueAmount); if(!Number.isFinite(due)||due<=0) continue; billCount++;
      let remaining=cents(due); const credit=Math.min(remaining,pendingCredit); remaining-=credit; pendingCredit-=credit;
      const payments=asArray(bill.payments).filter(payment=>payment&&typeof payment==='object'&&!isVoidedPayment(payment)&&validDate(payment.date)&&payment.date<=cutoff&&foldMoney(payment.amount)>0).sort((a,b)=>a.date.localeCompare(b.date)||String(a.id).localeCompare(String(b.id)));
      for(const payment of payments) { const value=cents(foldMoney(payment.amount)); const applied=Math.min(value,remaining); remaining-=applied; pendingCredit+=value-applied; }
      customerCents+=remaining;
    }
    totalCents+=customerCents; byCustomer.set(customer.id,money(customerCents));
  }
  return {total:money(totalCents),byCustomer,cutoff,month,partial:month===pktMonth(referenceDate),billCount};
}
function priceForMonth(customer,month) {
  const schedule=(customer.monthlyPriceSchedule??[]).filter(entry=>typeof entry.effectiveMonth==='string'&&entry.effectiveMonth<=month).sort((a,b)=>a.effectiveMonth.localeCompare(b.effectiveMonth));
  const allSchedule=customer.monthlyPriceSchedule??[];
  const amount=schedule.at(-1)?.amount??(allSchedule.length?null:customer.monthlySellingAmount);
  return nonblank(amount)&&Number.isFinite(Number(amount))&&Number(amount)>0?Number(amount):null;
}
function hasSubscriptionInMonth(customer,month) {
  const start=`${month}-01`,end=monthEnd(month);
  if(customer.archived&&String(customer.archivedAt??'').slice(0,10)<=end) return false;
  if(customer.connectionDate&&customer.connectionDate>end) return false;
  if(customer.expiryDate&&customer.expiryDate<start) return false;
  if(customer.cancellationDate&&customer.cancellationDate<=end) return false;
  return priceForMonth(customer,month)!==null;
}
function serviceRevenueByCustomerMonth(state,month) {
  const map=new Map(); for(const {customer,bill} of allBills(state)) if(bill.month===month&&nonblank(bill.dueAmount)&&Number.isFinite(Number(bill.dueAmount))&&Number(bill.dueAmount)>0) map.set(customer.id,money(cents(bill.dueAmount))); return map;
}
function churnDate(customer) { return customer.cancellationDate || (customer.archived===true ? String(customer.archivedAt??'').slice(0,10) : ''); }
function countDate(rows,field,month) { return rows.filter(row=>monthOf(row[field])===month).length; }
function actualCashByMonth(state,month) { return paymentEntries(state).filter(({payment})=>monthOf(payment.date)===month).reduce((sum,row)=>sum+Number(row.payment.amount||0),0); }
function validIncidentMonth(incident) { return typeof incident.reportedAt==='string'?incident.reportedAt.slice(0,7):''; }

function locationPath(customer) {
  const explicitArea=canonicalMohalla(customer.area),mohalla=canonicalMohalla(customer.mohalla),area=explicitArea??mohalla;
  const separateMohalla=explicitArea&&mohalla&&explicitArea.key!==mohalla.key?mohalla:null;
  return {area,separateMohalla,zone:canonicalLocation(customer.zone)};
}
function newSummaryGroup(label,key,level,parentArea='',depth=0) {
  return {area:label,key,level,parentArea,depth,customerCount:0,activeCustomers:0,online:0,offline:0,notSet:0,billedRevenueCents:0,outstandingCents:0,complaints:0,newConnections:0,hasBilledRevenue:false,hasBillHistory:false};
}
function addSummaryCustomer(group,customer,active,revenueMap,outstanding,billHistoryCustomerIds,currentMonth) {
  group.customerCount++; if(active)group.activeCustomers++;
  if(!customer.archived&&customer.serviceStatus==='active')group.online++; else if(!customer.archived&&customer.serviceStatus==='offline')group.offline++; else if(!customer.archived)group.notSet++;
  if(revenueMap.has(customer.id)){group.billedRevenueCents+=cents(revenueMap.get(customer.id));group.hasBilledRevenue=true;}
  const due=outstanding.byCustomer.get(customer.id)??0; group.outstandingCents+=cents(due);
  if(billHistoryCustomerIds.has(customer.id))group.hasBillHistory=true;
  group.complaints+=(customer.incidents??[]).length;
  if(monthOf(customer.connectionDate)===currentMonth)group.newConnections++;
}
function finalizeSummaryGroup(group,includedInAreaRollup=false) {
  const billedRevenue=money(group.billedRevenueCents),outstandingAmount=money(group.outstandingCents);
  return {...group,billedRevenue,outstanding:outstandingAmount,excludedSubscriptions:group.customerCount-group.activeCustomers,
    onlineDenominator:group.online+group.offline,onlinePercent:group.online+group.offline?Number((group.online/(group.online+group.offline)*100).toFixed(1)):null,
    hasBilledRevenue:group.hasBilledRevenue===true,hasBillHistory:group.hasBillHistory===true,
    // Insights D8: ARPU rounds to whole rupees (the cent-level round kept
    // two decimals, e.g. 1873.42); package rows keep their own rounding.
    arpu:group.activeCustomers&&group.hasBilledRevenue?money(Math.round(group.billedRevenueCents/group.activeCustomers/100)*100):null,includedInAreaRollup};
}
function sortedGroups(map) { return [...map.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([,value])=>value); }

export function buildPhase3Analytics(state,referenceDate=new Date()) {
  const currentMonth=pktMonth(referenceDate),months=sixMonths(referenceDate),today=pktDate(referenceDate);
  // Subscriber Count & Tab Isolation (D1): the area summary is a CURRENT
  // roster snapshot, so archived profiles are filtered at the population —
  // every derived column (Profiles, active subscriptions, excluded, revenue,
  // outstanding, complaints, new connections) then agrees on the same live
  // roster. Archived profiles keep their bills/payments in the ledger; only
  // this analytics population excludes them.
  const customerRows=uniqueCustomerRows((state.customers??[]).filter(customer=>!customer.archived)),bills=allBills(state),payments=paymentEntries(state),expenses=state.expenses??[],incidents=customerRows.flatMap(customer=>(customer.incidents??[]).map(incident=>({customer,incident}))),areas=new Map();
  const billHistoryCustomerIds=new Set(bills.filter(({bill})=>bill.month<=currentMonth&&nonblank(bill.dueAmount)&&Number.isFinite(Number(bill.dueAmount))&&Number(bill.dueAmount)>0).map(({customer})=>customer.id));
  const revenueMap=serviceRevenueByCustomerMonth({customers:customerRows},currentMonth),outstanding=outstandingAtMonthEnd({customers:customerRows},currentMonth,referenceDate);
  const exclusionCounts={archived:0,cancelled:0,expired:0,notYetEffective:0,packageNotSet:0,priceNotSet:0};
  let activeConfiguredSubscriptions=0;
  const packageMap=new Map();
  const getPackage=customer=>{
    const canonical=canonicalPackage(customer.packageSpeed),key=canonical?.key??'__package_not_set__';
    if(!packageMap.has(key))packageMap.set(key,{package:canonical?.label??'Package not set',packageKey:key,customers:0,activeCustomers:0,excludedSubscriptions:0,billedRevenueCents:0,outstandingCents:0,newSubscriptions:0,expired:0,churn:0,hasBilledRevenue:false,hasBillHistory:false,exclusionCounts:{}});
    return packageMap.get(key);
  };
  for(const customer of customerRows) {
    const reason=subscriptionExclusionReason(customer,today),active=reason===null;
    if(active)activeConfiguredSubscriptions++; else exclusionCounts[reason]=(exclusionCounts[reason]??0)+1;
    const packageGroup=getPackage(customer); packageGroup.customers++; if(active)packageGroup.activeCustomers++;
    else {packageGroup.excludedSubscriptions++;packageGroup.exclusionCounts[reason]=(packageGroup.exclusionCounts[reason]??0)+1;}
    if(revenueMap.has(customer.id)){packageGroup.billedRevenueCents+=cents(revenueMap.get(customer.id));packageGroup.hasBilledRevenue=true;}
    packageGroup.outstandingCents+=cents(outstanding.byCustomer.get(customer.id)??0);
    if(billHistoryCustomerIds.has(customer.id))packageGroup.hasBillHistory=true;
    if(monthOf(customer.connectionDate)===currentMonth)packageGroup.newSubscriptions++;
    if(monthOf(customer.expiryDate)===currentMonth)packageGroup.expired++;
    if(monthOf(churnDate(customer))===currentMonth)packageGroup.churn++;

    const path=locationPath(customer);
    if(!path.area)continue;
    if(!areas.has(path.area.key))areas.set(path.area.key,{summary:newSummaryGroup(`Area: ${path.area.label}`,path.area.key,'area'),zones:new Map(),mohallas:new Map()});
    const area=areas.get(path.area.key); addSummaryCustomer(area.summary,customer,active,revenueMap,outstanding,billHistoryCustomerIds,currentMonth);
    let zoneMap=area.zones,zoneParent=area.summary.area,depth=1;
    if(path.separateMohalla) {
      if(!area.mohallas.has(path.separateMohalla.key))area.mohallas.set(path.separateMohalla.key,{summary:newSummaryGroup(`Mohalla: ${path.separateMohalla.label}`,path.separateMohalla.key,'mohalla',area.summary.area,1),zones:new Map()});
      const mohallaGroup=area.mohallas.get(path.separateMohalla.key); addSummaryCustomer(mohallaGroup.summary,customer,active,revenueMap,outstanding,billHistoryCustomerIds,currentMonth);
      zoneMap=mohallaGroup.zones; zoneParent=mohallaGroup.summary.area; depth=2;
    }
    const zoneKey=path.zone?.key??'__zone_not_set__';
    if(!zoneMap.has(zoneKey))zoneMap.set(zoneKey,newSummaryGroup(path.zone?`Zone: ${path.zone.label}`:'Zone not set',zoneKey,'zone',zoneParent,depth));
    addSummaryCustomer(zoneMap.get(zoneKey),customer,active,revenueMap,outstanding,billHistoryCustomerIds,currentMonth);
  }
  const areaRows=[];
  for(const area of sortedGroups(areas)) {
    areaRows.push(finalizeSummaryGroup(area.summary));
    for(const zone of sortedGroups(area.zones))areaRows.push(finalizeSummaryGroup(zone,true));
    for(const mohalla of sortedGroups(area.mohallas)) {
      areaRows.push(finalizeSummaryGroup(mohalla.summary,true));
      for(const zone of sortedGroups(mohalla.zones))areaRows.push(finalizeSummaryGroup(zone,true));
    }
  }
  const packageRows=[...packageMap.values()].sort((a,b)=>a.packageKey==='__package_not_set__'?1:b.packageKey==='__package_not_set__'?-1:a.packageKey.localeCompare(b.packageKey)).map(row=>{
    const billedRevenue=money(row.billedRevenueCents),outstandingAmount=money(row.outstandingCents);
    return {...row,billedRevenue,outstanding:outstandingAmount,hasBilledRevenue:row.hasBilledRevenue===true,hasBillHistory:row.hasBillHistory===true,
      arpu:row.activeCustomers&&row.hasBilledRevenue?money(Math.round(row.billedRevenueCents/row.activeCustomers)):null};
  });
  const unassignedProfiles=customerRows.filter(customer=>!locationPath(customer).area),unassignedArea={profiles:unassignedProfiles.length,
    activeConfiguredSubscriptions:unassignedProfiles.filter(customer=>subscriptionExclusionReason(customer,today)===null).length,
    withZone:unassignedProfiles.filter(customer=>!!canonicalLocation(customer.zone)).length,withoutZone:unassignedProfiles.filter(customer=>!canonicalLocation(customer.zone)).length,
    namedAreaProfilesWithoutZone:customerRows.filter(customer=>locationPath(customer).area&&!canonicalLocation(customer.zone)).length};
  const currentBilledRevenueCents=[...revenueMap.values()].reduce((sum,amount)=>sum+cents(amount),0);
  const currentServiceMonthArpu={billedRevenue:revenueMap.size?money(currentBilledRevenueCents):null,billSnapshotCount:revenueMap.size,
    activeSubscriptions:activeConfiguredSubscriptions,excludedSubscriptions:customerRows.length-activeConfiguredSubscriptions,excludedByReason:exclusionCounts,
    // Insights D8: whole-rupee ARPU, matching the area roll-ups above.
    arpu:activeConfiguredSubscriptions&&revenueMap.size?money(Math.round(currentBilledRevenueCents/activeConfiguredSubscriptions/100)*100):null};

  const revenueCollection=months.map(month=>{const matchingBills=bills.filter(({bill})=>bill.month===month&&nonblank(bill.dueAmount)&&Number(bill.dueAmount)>0);const matchingPayments=payments.filter(({payment})=>monthOf(payment.date)===month);return {month,billedRevenue:matchingBills.length?matchingBills.reduce((sum,row)=>sum+Number(row.bill.dueAmount),0):null,cashCollection:matchingPayments.length?matchingPayments.reduce((sum,row)=>sum+Number(row.payment.amount||0),0):null,billCount:matchingBills.length,receiptCount:matchingPayments.length};});
  const incomeExpense=months.map(month=>{const matchingPayments=payments.filter(({payment})=>monthOf(payment.date)===month);const matchingExpenses=expenses.filter(row=>monthOf(row.date)===month);return {month,income:matchingPayments.length?matchingPayments.reduce((sum,row)=>sum+Number(row.payment.amount||0),0):null,expenses:matchingExpenses.length?matchingExpenses.reduce((sum,row)=>sum+Number(row.amount||0),0):null,incomeCount:matchingPayments.length,expenseCount:matchingExpenses.length};});
  const monthEndOutstanding=months.map(month=>({...outstandingAtMonthEnd(state,month,referenceDate),month}));
  const growth=months.map(month=>{const end=month===currentMonth?today:monthEnd(month);const matching=customerRows.filter(customer=>monthOf(customer.connectionDate)===month);const newConnections=matching.length?matching.length:null;const knownDated=customerRows.filter(customer=>customer.connectionDate&&customer.connectionDate<=end);const cumulativeKnownActive=knownDated.length?knownDated.filter(customer=>{const ended=churnDate(customer);return !ended||ended>end;}).filter(customer=>!customer.expiryDate||customer.expiryDate>=end).length:null;return {month,newConnections,cumulativeKnownActive};});
  const onlineCount=customerRows.filter(customer=>!customer.archived&&customer.serviceStatus==='active').length,offlineCount=customerRows.filter(customer=>!customer.archived&&customer.serviceStatus==='offline').length,notSetCount=customerRows.filter(customer=>!customer.archived&&!['active','offline'].includes(customer.serviceStatus)).length;
  const knownUndated=customerRows.filter(customer=>!customer.connectionDate).length;
  const targetMonth=addMonths(currentMonth,1),targetStart=`${targetMonth}-01`;
  let forecastCents=0,forecastCustomers=0,forecastMissingPrice=0;
  for(const customer of customerRows) {
    if(customer.archived||customer.cancellationDate&&customer.cancellationDate<=targetStart||customer.connectionDate&&customer.connectionDate>targetStart||customer.expiryDate&&customer.expiryDate<targetStart) continue;
    const price=priceForMonth(customer,targetMonth); if(price===null){forecastMissingPrice++;continue;} forecastCents+=cents(price);forecastCustomers++;
  }
  const lastSixIncidents=incidents.filter(({incident})=>months.includes(validIncidentMonth(incident)));
  const networkIssues=months.map(month=>({month,count:lastSixIncidents.filter(({incident})=>validIncidentMonth(incident)===month).length}));
  return {currentMonth,currentMonthPartial:true,months,asOf:today,areaRows,packageRows,unassignedArea,currentServiceMonthArpu,
    revenueCollection,hasRevenueRecords:revenueCollection.some(row=>row.billCount>0||row.receiptCount>0),incomeExpense,hasIncomeRecords:incomeExpense.some(row=>row.incomeCount>0),hasExpenseRecords:incomeExpense.some(row=>row.expenseCount>0),monthEndOutstanding,
    growth,hasConnectionDates:customerRows.some(customer=>validDate(customer.connectionDate)),knownUndatedConnections:knownUndated,growthCumulativeIsPartial:knownUndated>0,onlineOffline:{online:onlineCount,offline:offlineCount,notSet:notSetCount,denominator:onlineCount+offlineCount,onlinePercent:onlineCount+offlineCount?Number((onlineCount/(onlineCount+offlineCount)*100).toFixed(1)):null},
    forecast:{month:targetMonth,amount:money(forecastCents),customersIncluded:forecastCustomers,missingPrice:forecastMissingPrice},networkIssues,incidentCount:incidents.length,
    totalBills:bills.filter(({bill})=>nonblank(bill.dueAmount)&&Number(bill.dueAmount)>0).length,totalPayments:payments.length,totalExpenses:expenses.length,
    currentBilledRevenue:revenueMap.size?money(currentBilledRevenueCents):0,currentOutstanding:outstanding.total};
}

export const PARTNER_SHARE_RATE = 0.5;
const wholeRupees = value => Math.round(Number(value || 0));
function partnerMonthSummary(revenueRaw, expensesRaw, receiptCount, expenseCount) {
  const revenue = wholeRupees(revenueRaw);
  const expenses = wholeRupees(expensesRaw);
  const profit = revenue - expenses;
  const share = profit > 0 ? Math.round(profit * PARTNER_SHARE_RATE) : 0;
  return { revenue, expenses, profit, share, isLoss: profit < 0, receiptCount, expenseCount };
}
export function buildPartnerShareReport(state, selectedMonth, referenceDate = new Date()) {
  const payments = paymentEntries(state);
  const expenses = [...(state.expenses ?? [])];
  const currentMonth = pktMonth(referenceDate);
  const monthsSet = new Set([currentMonth]);
  for (const { payment } of payments) { const month = monthOf(payment.date); if (month) monthsSet.add(month); }
  for (const row of expenses) { const month = monthOf(row.date); if (month) monthsSet.add(month); }
  const months = [...monthsSet].sort().reverse();
  const month = MONTH_RE.test(String(selectedMonth ?? '')) ? String(selectedMonth) : currentMonth;
  const byMonth = new Map();
  const summarize = monthKey => {
    if (!byMonth.has(monthKey)) {
      const monthPayments = payments.filter(({ payment }) => monthOf(payment.date) === monthKey);
      const monthExpenses = expenses.filter(row => monthOf(row.date) === monthKey);
      const revenueRaw = monthPayments.reduce((sum, { payment }) => sum + Number(payment.amount || 0), 0);
      const expensesRaw = monthExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0);
      const summary = partnerMonthSummary(revenueRaw, expensesRaw, monthPayments.length, monthExpenses.length);
      const categories = new Map();
      for (const row of monthExpenses) {
        const category = String(row.category ?? '').trim() || 'Uncategorized';
        const entry = categories.get(category) ?? { category, amount: 0, count: 0 };
        entry.amount += Number(row.amount || 0); entry.count += 1;
        categories.set(category, entry);
      }
      const categoryBreakdown = [...categories.values()]
        .map(entry => ({ ...entry, amount: wholeRupees(entry.amount) }))
        .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
      byMonth.set(monthKey, { month: monthKey, ...summary, categoryBreakdown });
    }
    return byMonth.get(monthKey);
  };
  const summary = summarize(month);
  const previousMonth = summarize(addMonths(month, -1));
  const history = months.map(key => summarize(key));
  const allTime = history.reduce((total, row) => ({
    revenue: total.revenue + row.revenue, expenses: total.expenses + row.expenses, profit: total.profit + row.profit,
    share: total.share + row.share, receiptCount: total.receiptCount + row.receiptCount, expenseCount: total.expenseCount + row.expenseCount,
  }), { revenue: 0, expenses: 0, profit: 0, share: 0, receiptCount: 0, expenseCount: 0 });
  return { month, currentMonth, months, summary, previousMonth, allTime, history,
    basis: 'Revenue is actual saved receipts grouped by payment date (PKT calendar month). Expenses are all dated recorded expenses grouped by payment date, across every recorded category — no category list is hardcoded. Profit = revenue − expenses; partner share = 50% of profit when profit is positive, otherwise 0 and the loss is shown. Amounts are whole rupees. This report records nothing.' };
}

function rangeMonths(startDate,endDate) {
  const start=requireDate(startDate,'Start date'),end=requireDate(endDate,'End date');
  if(start>end)throw new Error('Start date must be on or before the end date.');
  return {start,end,startMonth:monthOf(start),endMonth:monthOf(end)};
}
function dateWithin(value,start,end) { return validDate(value)&&value>=start&&value<=end; }
function areaDescriptors(path,includeUnspecifiedZone=true) {
  const output=[];
  if(!path.area)return[{id:'unassigned',area:'Area not set',key:'__area_not_set__',rootArea:'Area not set',level:'unassigned',parentArea:'',depth:0}];
  const areaId=`area:${path.area.key}`,areaLabelText=`Area: ${path.area.label}`;
  output.push({id:areaId,area:areaLabelText,key:path.area.key,rootArea:areaLabelText,level:'area',parentArea:'',depth:0});
  let parentId=areaId,parentLabel=areaLabelText,depth=1;
  if(path.separateMohalla) {
    parentId=`mohalla:${path.area.key}:${path.separateMohalla.key}`;parentLabel=`Mohalla: ${path.separateMohalla.label}`;
    output.push({id:parentId,area:parentLabel,key:path.separateMohalla.key,rootArea:areaLabelText,level:'mohalla',parentArea:areaLabelText,depth:1});depth=2;
  }
  if(path.zone||includeUnspecifiedZone) {
    const zoneKey=path.zone?.key??'__zone_not_set__',zoneLabel=path.zone?`Zone: ${path.zone.label}`:'Zone not set';
    output.push({id:`zone:${parentId}:${zoneKey}`,area:zoneLabel,key:zoneKey,rootArea:areaLabelText,level:'zone',parentArea:parentLabel,depth});
  }
  return output;
}
function packageLabelForSavedBill(customer,bill,currentMonth) {
  const saved=String(bill?.packageSnapshot?.label??'').trim();
  if(saved)return canonicalPackage(saved)?.label??readableLabel(saved);
  const history=(customer.packageHistory??[]).filter(row=>validDate(row.date)&&row.date.slice(0,7)<=bill.month).sort((a,b)=>b.date.localeCompare(a.date));
  if(history.length&&String(history[0].newPackage??'').trim())return canonicalPackage(history[0].newPackage)?.label??readableLabel(history[0].newPackage);
  if(bill.month===currentMonth&&String(customer.packageSpeed??'').trim())return canonicalPackage(customer.packageSpeed)?.label??readableLabel(customer.packageSpeed);
  return null;
}

/** Build date-filtered area/zone figures. Historical groupings use today's saved location assignment because location history is not stored. */
export function buildAreaIntelligence(state,{startDate,endDate},referenceDate=new Date()) {
  const range=rangeMonths(startDate,endDate),today=pktDate(referenceDate);
  if(range.end>today)throw new Error('End date cannot be later than today in Pakistan time.');
  const customers=uniqueCustomerRows(state.customers??[]),customerById=new Map(customers.map(customer=>[customer.id,customer])),groups=new Map(),customerGroupIds=new Map();
  const ensureGroup=descriptor=>{
    if(!groups.has(descriptor.id))groups.set(descriptor.id,{...descriptor,customerIds:new Set(),billedCents:0,billCount:0,billedCustomerIds:new Set(),collectedCents:0,receiptCount:0,outstandingCents:0,outstandingBillCount:0,expenseCents:0,expenseCount:0});
    return groups.get(descriptor.id);
  };
  for(const customer of customers) {
    const descriptors=areaDescriptors(locationPath(customer)),ids=[];
    for(const descriptor of descriptors){const group=ensureGroup(descriptor);group.customerIds.add(customer.id);ids.push(group.id);}
    customerGroupIds.set(customer.id,ids);
  }
  const bills=allBills({customers}),billHistoryByCustomer=new Map();
  for(const {customer,bill} of bills) {
    if(!MONTH_RE.test(String(bill.month??'')))continue;
    if(bill.month<=range.endMonth&&nonblank(bill.dueAmount)&&Number.isFinite(Number(bill.dueAmount))&&Number(bill.dueAmount)>0)billHistoryByCustomer.set(customer.id,(billHistoryByCustomer.get(customer.id)??0)+1);
    if(bill.month<range.startMonth||bill.month>range.endMonth||!nonblank(bill.dueAmount)||!Number.isFinite(Number(bill.dueAmount))||Number(bill.dueAmount)<=0)continue;
    for(const id of customerGroupIds.get(customer.id)??[]){const group=groups.get(id);group.billedCents+=cents(bill.dueAmount);group.billCount++;group.billedCustomerIds.add(customer.id);}
  }
  const cutoff=new Date(`${range.end}T23:59:59+05:00`),outstanding=outstandingAtMonthEnd({customers},range.endMonth,cutoff);
  for(const group of groups.values())for(const customerId of group.customerIds){group.outstandingCents+=cents(outstanding.byCustomer.get(customerId)??0);group.outstandingBillCount+=billHistoryByCustomer.get(customerId)??0;}
  for(const {customer,payment} of paymentEntries({customers}))if(dateWithin(payment.date,range.start,range.end)) {
    for(const id of customerGroupIds.get(customer.id)??[]){const group=groups.get(id);group.collectedCents+=cents(payment.amount);group.receiptCount++;}
  }
  const expenses=(state.expenses??[]).filter(expense=>dateWithin(expense.date,range.start,range.end));
  const locationExpenses=expenses.filter(expense=>canonicalLocation(expense.area)||canonicalLocation(expense.mohalla)||canonicalLocation(expense.zone));
  const unallocatedExpenseCount=expenses.length-locationExpenses.length;
  for(const expense of locationExpenses) {
    const path=locationPath(expense),descriptors=areaDescriptors(path,false);
    for(const descriptor of descriptors){const group=groups.get(descriptor.id);if(!group)continue;group.expenseCents+=cents(expense.amount);group.expenseCount++;}
  }
  const currentRosterStatus=range.end===today;
  const rows=[...groups.values()].map(group=>{
    const billedAmount=group.billCount?money(group.billedCents):null;
    const collectedAmount=group.receiptCount||group.billCount||locationExpenses.length?money(group.collectedCents):null;
    const outstandingAmount=group.outstandingBillCount?money(group.outstandingCents):null;
    const expensesAvailable=group.expenseCount>0,areaExpenses=expensesAvailable?money(group.expenseCents):null;
    const customerValue=group.billedCustomerIds.size?money(Math.round(group.billedCents/group.billedCustomerIds.size)):null;
    const activeCustomers=currentRosterStatus?[...group.customerIds].filter(id=>{const customer=customerById.get(id);return customer&&!customer.archived&&customer.serviceStatus==='active';}).length:null;
    const estimatedProfit=expensesAvailable&&collectedAmount!==null?money(cents(collectedAmount)-cents(areaExpenses)):null;
    return {...group,customerIds:undefined,billedCustomerIds:undefined,
      totalCustomers:group.customerIds.size,activeCustomers,activeCustomerSource:currentRosterStatus?`current manual status as of ${today}`:'not captured for this historical date',
      billedAmount,collectedAmount,outstanding:outstandingAmount,collectionRate:group.billedCents?Number((group.collectedCents/group.billedCents*100).toFixed(1)):null,
      averageCustomerValue:customerValue,expenses:areaExpenses,estimatedProfit,
      expensesSource:expensesAvailable?'Only expenses with an explicit saved area/mohalla/zone tag; unallocated business expenses are excluded.':locationExpenses.length?'No explicitly tagged expense entry for this area/zone in the selected range.':'Not recorded for an area/zone; whole-business expenses are not allocated.',
      estimatedProfitBasis:estimatedProfit===null?(locationExpenses.length?'Not estimated: no explicit expense allocation is recorded for this area/zone in the selected range.':'Not estimated because explicit area/zone expense attribution is unavailable.'):'Estimate = receipt-date cash collected − explicitly area/zone-tagged expenses; unallocated whole-business expenses are excluded, so this is not full accounting profit.'};
  }).sort((a,b)=>a.rootArea?.localeCompare(b.rootArea??'')||a.depth-b.depth||a.area.localeCompare(b.area));
  return {startDate:range.start,endDate:range.end,startMonth:range.startMonth,endMonth:range.endMonth,asOf:range.end,
    rows,hasAreaExpenseAttribution:locationExpenses.length>0,locationExpenseCount:locationExpenses.length,unallocatedExpenseCount,
    basis:{customers:'Customer counts use the current saved roster and saved location assignments; historical area/customer snapshots are not available.',activeCustomers:currentRosterStatus?'Current manual Active status, shown as of today; it is not network monitoring.':'Historical area-level active status is unavailable because no dated area/zone status snapshot is stored.',billing:'Positive saved bill snapshots grouped by service month; all bill months touching the selected date range are included in full.',collection:'Actual saved receipts grouped by their payment date within the selected date range.',outstanding:`Reconstructed from saved priced bills due through ${range.endMonth} and receipt dates through ${range.end}; no saved area-level month-close balance snapshot exists.`,collectionRate:'Actual receipt-date collections during the selected date range divided by saved billing for the service months touching that range; may exceed 100%.',averageCustomerValue:'Selected-range saved billing divided by distinct customers with a priced bill in those service months.',expenses:locationExpenses.length?'Only explicit saved area/mohalla/zone expense tags are included; unallocated expenses are not spread across locations.':'No explicitly area/zone-tagged expense entries are recorded in this date range.',profit:'Estimated only when this area/zone has an explicit expense allocation; collection less tagged expenses, with unallocated whole-business expenses excluded.'}};
}

/** SISP-129: per-zone provisioned bandwidth + revenue-per-Mbps yield, derived
 *  from the CURRENT roster (bandwidth is a current-state figure; it is never
 *  date-filtered like the financial rows above). Grouping is the exact same
 *  locationPath + areaDescriptors derivation buildAreaIntelligence uses, so
 *  every row id matches an Area Intelligence row id one-for-one and parent
 *  rows include their child rows (never add parent + child totals).
 *  "Subscribers" here = customers who are not archived. Speeds come ONLY from
 *  the injected resolver (the app passes mikrotik-generator's
 *  resolvePackageSpeedMbps): a customer whose package speed cannot be
 *  resolved contributes 0 Mbps and is counted in unresolvedSpeedCount —
 *  a speed is never guessed from a free-text label in this module. Revenue is
 *  the injected price resolver (the app passes billing-cycle's
 *  applicablePriceForMonth) summed over the current PKT month — i.e. monthly
 *  package revenue from recorded rates; FREE connections always contribute
 *  Rs 0 revenue (they are never billed) while their resolvable speed still
 *  counts as provisioned. Rounding: provisioned Mbps to 2 decimals, average
 *  speed to 1 decimal, yield to whole PKR. avgSpeedMbps / yieldPkrPerMbps are
 *  null (rendered "—") whenever provisioned Mbps is 0, so no Infinity/NaN can
 *  surface. Groups whose customers are all archived produce no row at all.
 *  Pure derivation: state is never mutated. */
export function buildZoneBandwidthYield(state, referenceDate = new Date(), resolvers = {}) {
  const speedOf = typeof resolvers?.speedMbpsFor === 'function' ? resolvers.speedMbpsFor : () => null;
  const priceOf = typeof resolvers?.priceForMonth === 'function' ? resolvers.priceForMonth : () => null;
  const month = pktMonth(referenceDate);
  const groups = new Map();
  for (const customer of uniqueCustomerRows(state?.customers ?? [])) {
    if (!customer || customer.archived === true) continue;
    const rawSpeed = Number(speedOf(customer));
    const speed = Number.isFinite(rawSpeed) && rawSpeed > 0 ? rawSpeed : null;
    const rawPrice = customer.isFreeConnection === true ? 0 : Number(priceOf(customer, month));
    const revenueCents = Number.isFinite(rawPrice) && rawPrice > 0 ? cents(rawPrice) : 0;
    for (const descriptor of areaDescriptors(locationPath(customer))) {
      let group = groups.get(descriptor.id);
      if (!group) { group = { ...descriptor, subscribers: 0, provisionedRaw: 0, unresolvedSpeedCount: 0, revenueCents: 0 }; groups.set(descriptor.id, group); }
      group.subscribers++;
      if (speed !== null) group.provisionedRaw += speed; else group.unresolvedSpeedCount++;
      group.revenueCents += revenueCents;
    }
  }
  const rows = [...groups.values()].map(group => {
    const provisionedMbps = Number(group.provisionedRaw.toFixed(2));
    const monthlyRevenue = money(group.revenueCents);
    return { id: group.id, area: group.area, key: group.key, rootArea: group.rootArea, level: group.level, parentArea: group.parentArea, depth: group.depth,
      subscribers: group.subscribers, provisionedMbps, unresolvedSpeedCount: group.unresolvedSpeedCount, monthlyRevenue,
      avgSpeedMbps: provisionedMbps > 0 ? Number((group.provisionedRaw / group.subscribers).toFixed(1)) : null,
      yieldPkrPerMbps: provisionedMbps > 0 ? Math.round(monthlyRevenue / group.provisionedRaw) : null };
  }).sort((a, b) => a.rootArea?.localeCompare(b.rootArea ?? '') || a.depth - b.depth || a.area.localeCompare(b.area));
  return { month, rows, byId: new Map(rows.map(row => [row.id, row])) };
}

/** Group flat area-intelligence rows into one card group per root area for the
 *  narrow-screen card layout. The table's "Zone not set" rows are never cards:
 *  their customer count folds into the parent section as withoutZoneCustomers
 *  (parent totals already include those customers, so nothing is lost). The
 *  area → mohalla → zone hierarchy is preserved by nesting zones under the
 *  section named by their parentArea, independent of the caller's row order
 *  (the table's sort can interleave rows). Input rows are never mutated. */
export function groupAreaIntelligenceCards(rows) {
  const groups = [], byRoot = new Map();
  for (const row of rows ?? []) {
    const rootKey = row.rootArea ?? 'Area not set';
    if (!byRoot.has(rootKey)) { const group = { rootArea: rootKey, root: null, sections: [], noZoneRows: [] }; byRoot.set(rootKey, group); groups.push(group); }
    const group = byRoot.get(rootKey);
    if (row.area === 'Zone not set') { group.noZoneRows.push(row); continue; }
    if (row.level === 'area' || row.level === 'unassigned') group.root = { level: row.level, label: row.area, row, withoutZoneCustomers: 0, children: [] };
    else group.sections.push({ level: row.level, label: row.area, parentLabel: row.parentArea, row, withoutZoneCustomers: 0, children: [] });
  }
  for (const group of groups) {
    const byLabel = new Map();
    if (group.root) byLabel.set(group.root.label, group.root);
    for (const section of group.sections) if (section.level === 'mohalla') byLabel.set(section.label, section);
    const top = [];
    for (const section of group.sections) {
      if (section.level === 'mohalla') { top.push(section); continue; }
      const parent = byLabel.get(section.parentLabel);
      if (parent) parent.children.push(section); else top.push(section);
    }
    const attachNoZone = (label, count) => {
      const walk = sections => {
        for (const section of sections) {
          if (section.label === label) { section.withoutZoneCustomers += count; return true; }
          if (walk(section.children)) return true;
        }
        return false;
      };
      if (group.root && group.root.label === label) { group.root.withoutZoneCustomers += count; return true; }
      return walk(top);
    };
    let orphanWithoutZoneCustomers = 0;
    for (const row of group.noZoneRows) if (!attachNoZone(row.parentArea, row.totalCustomers ?? 0)) orphanWithoutZoneCustomers += row.totalCustomers ?? 0;
    group.children = top; group.orphanWithoutZoneCustomers = orphanWithoutZoneCustomers;
    delete group.sections; delete group.noZoneRows;
  }
  return groups;
}

/** Area-summary phone cards: one card per area/mohalla/zone row, with every
 *  summary-table column as a labeled line. The values reuse the table's exact
 *  display strings (same fallbacks, same formatter passed in by the caller),
 *  so a card can never disagree with its table row; only the layout changes.
 *  The first column (area / mohalla / zone) becomes the card header, the other
 *  nine columns become labeled metric lines, in table order. Input rows are
 *  never mutated. */
export function buildAreaSummaryCards(rows, hasConnectionDates, formatAmount) {
  const format = typeof formatAmount === 'function' ? formatAmount : value => String(value ?? '');
  const input = rows ?? [];
  // A 'Zone not set' child card duplicates its roll-up when the area has no
  // named zones — the roll-up already includes the unzoned subset. When the
  // area HAS named zones the child is a genuine subset with different figures
  // and is kept. The table still renders every row; only the cards drop it.
  const namedZoneParents = new Set(input.filter(row => row.level === 'zone' && row.area !== 'Zone not set' && row.parentArea).map(row => row.parentArea));
  const visible = input.filter(row => !(row.area === 'Zone not set' && !namedZoneParents.has(row.parentArea)));
  return visible.map(row => {
    const level = row.level === 'mohalla' ? 'Mohalla' : row.level === 'zone' ? 'Zone' : 'Area';
    const label = row.area === 'Zone not set' ? 'Not set' : String(row.area ?? '').replace(/^(?:Area|Mohalla|Zone):\s*/, '');
    const context = row.parentArea ? `Within ${String(row.parentArea).replace(/^(?:Area|Mohalla|Zone):\s*/, '')}` : 'Area roll-up';
    return { level, label, context, metrics: [
      { label: 'Profiles', value: String(row.customerCount ?? 0) },
      { label: 'Active configured subscriptions', value: String(row.activeCustomers ?? 0) },
      { label: 'Service-month billed', value: row.hasBilledRevenue ? format(row.billedRevenue) : 'No bill snapshots' },
      { label: 'Outstanding', value: row.hasBillHistory ? format(row.outstanding) : 'No bill entries' },
      { label: 'Excluded from ARPU', value: String(row.excludedSubscriptions ?? 0) },
      { label: 'Online % (n/N)', value: row.onlinePercent === null || row.onlinePercent === undefined ? `Not set (${row.online ?? 0}/${row.onlineDenominator ?? 0})` : `${row.onlinePercent}% (${row.online ?? 0}/${row.onlineDenominator ?? 0})` },
      { label: 'Incidents', value: String(row.complaints ?? 0) },
      { label: 'New connections', value: hasConnectionDates ? String(row.newConnections ?? 0) : 'Not set' },
      { label: 'ARPU · billed / active', value: row.arpu === null || row.arpu === undefined ? 'Not set' : format(row.arpu) },
    ] };
  });
}

/** Group saved service-month bill snapshots by recorded package labels for a date range. */
export function buildPackageRevenue(state,{startDate,endDate},referenceDate=new Date()) {
  const range=rangeMonths(startDate,endDate),today=pktDate(referenceDate);
  if(range.end>today)throw new Error('End date cannot be later than today in Pakistan time.');
  const currentMonth=pktMonth(referenceDate),groups=new Map();let unrecordedPackageBills=0,pricedBillCount=0;
  for(const {customer,bill} of allBills(state)) {
    if(!MONTH_RE.test(String(bill.month??''))||bill.month<range.startMonth||bill.month>range.endMonth||!nonblank(bill.dueAmount)||!Number.isFinite(Number(bill.dueAmount))||Number(bill.dueAmount)<=0)continue;
    pricedBillCount++;
    const label=packageLabelForSavedBill(customer,bill,currentMonth)??'Package not recorded';
    if(label==='Package not recorded')unrecordedPackageBills++;
    const key=comparisonKey(label);if(!groups.has(key))groups.set(key,{package:label,revenueCents:0,billCount:0,customerIds:new Set()});
    const group=groups.get(key);group.revenueCents+=cents(bill.dueAmount);group.billCount++;group.customerIds.add(customer.id);
  }
  const rows=[...groups.values()].map(row=>({package:row.package,revenue:money(row.revenueCents),billCount:row.billCount,customers:row.customerIds.size}))
    .sort((a,b)=>b.revenue-a.revenue||a.package.localeCompare(b.package));
  return {startDate:range.start,endDate:range.end,startMonth:range.startMonth,endMonth:range.endMonth,rows,pricedBillCount,unrecordedPackageBills,
    basis:'Positive saved bill price snapshots grouped by service month; package labels use a saved bill snapshot or dated package history. Current package settings are not backfilled into older months.'};
}

export function validatePhase3State(source) {
  const itemIds=new Set(),movementIds=new Set(),expenseIds=new Set();
  const validateDateEntries=(entries,label)=>{
    if(!Array.isArray(entries??[]))throw new Error(`Backup ${label} entries must be a list.`);
    return [...new Set((entries??[]).map(date=>requireDate(date,label)))].sort();
  };
  const inventoryItems=(source.inventoryItems??[]).map((item,index)=>{
    if(!item||typeof item.id!=='string'||!item.id||itemIds.has(item.id))throw new Error(`Inventory item ${index+1} has an invalid or duplicate ID.`);itemIds.add(item.id);
    requireText(item.name,100,'Item name'); if(!INVENTORY_CATEGORIES.includes(item.category))throw new Error('Backup contains an invalid inventory category.');requireText(item.unit,24,'Unit of measure');
    requireAmount(item.minimumStock??0,{allowZero:true,label:'Minimum stock'});requireAmount(item.unitCost,{allowZero:true,label:'Acquisition cost'});requireDate(item.createdDate,'Item date'); if(item.updatedDate)requireDate(item.updatedDate,'Item update date');requireText(item.notes??'',1000,'Notes',false);return {...item};
  });
  const inventoryMovements=(source.inventoryMovements??[]).map((movement,index)=>{
    if(!movement||typeof movement.id!=='string'||!movement.id||movementIds.has(movement.id))throw new Error(`Inventory movement ${index+1} has an invalid or duplicate ID.`);movementIds.add(movement.id);
    if(!itemIds.has(movement.itemId))throw new Error('Backup stock movement refers to a missing inventory item.');requireDate(movement.date,'Movement date');requireAmount(movement.quantity,{label:'Quantity'});
    if(!INVENTORY_STATES.includes(movement.toState)&&movement.toState!==null)throw new Error('Backup contains an invalid stock destination.');if(!INVENTORY_STATES.includes(movement.fromState)&&movement.fromState!==null)throw new Error('Backup contains an invalid stock source.');requireText(movement.notes??'',1000,'Notes',false);return {...movement};
  });
  const expenses=(source.expenses??[]).map((expense,index)=>{
    if(!expense||typeof expense.id!=='string'||!expense.id||expenseIds.has(expense.id))throw new Error(`Expense ${index+1} has an invalid or duplicate ID.`);expenseIds.add(expense.id);requireDate(expense.date,'Payment date');requireAmount(expense.amount,{label:'Expense amount'});if(!EXPENSE_CATEGORIES.includes(expense.category))throw new Error('Backup contains an invalid expense category.');requireText(expense.notes??'',1000,'Notes',false);if(nonblank(expense.area))requireText(expense.area,100,'Expense area',false);return {...expense};
  });
  const saadAttendanceDays=validateDateEntries(source.saadAttendanceDays,'Attendance date');
  const umairWorkdays=validateDateEntries(source.umairWorkdays,'Work date');
  return {inventoryItems,inventoryMovements,expenses,saadAttendanceDays,umairWorkdays};
}
export const phase3Validation = Object.freeze({validDate,validMonthString:value=>typeof value==='string'&&MONTH_RE.test(value)});
