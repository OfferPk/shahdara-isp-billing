import{a as ze}from"./chunk-6LQJDAUB.js";import{Ar as Ot,B as Vt,Ba as ge,C as re,D as ce,E as de,Gg as ke,Hg as _e,Ic as Ae,Jq as Re,Lq as Me,Mc as Ee,Mq as Xt,Pm as Zt,Qm as Te,Rm as Ie,Sm as Pe,Sp as Be,Sq as s,Uq as Lt,Vq as Le,Wq as Jt,Xa as p,Xq as Oe,Yb as jt,Yc as De,Zc as Ne,ab as Wt,as as qe,b as Rt,bb as me,db as ye,eb as Mt,ec as we,gb as Ce,hb as be,lb as Yt,nb as xe,oa as pe,qa as ue,qb as $e,sa as he,sb as ve,tr as He,ua as fe,ub as Se,zr as Ke}from"./chunk-VDLOTTOI.js";var B=t=>String(t??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[a]),Fe=t=>String(t).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296)).replace(/[\u06f0-\u06f9\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-(a.charCodeAt(0)>=1776?1776:1632))),cn=t=>String(t??"").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,""),it=(t,a)=>{try{return t?.[a]}catch{return}},vt=t=>t===!0||t===1||typeof t=="string"&&["true","yes","y"].includes(t.trim().toLowerCase()),dn=new Set(["","-","—","unknown","tbd","n/a","na","null","undefined","none","نامعلوم","?"]),je=t=>{let a=cn(t).trim();return dn.has(a.toLowerCase().replace(/\u0640/g,""))?"":a},Tt=t=>{let a=null;if(typeof t=="number")a=Number.isFinite(t)?t:null;else if(typeof t=="string"){let e=Fe(t).replace(/\u066b/g,".").replace(/\u066c/g,",").trim();/^-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$/.test(e)&&(a=Number(e.replace(/,/g,"")))}return a===null||!Number.isFinite(a)||Math.abs(a)>1e14?null:Math.round(a)},Ft=t=>!!t&&typeof t=="object"&&!Array.isArray(t)&&!vt(it(t,"deleted")),pn=t=>{let a=typeof t=="string"?Fe(t).trim():"",e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e||Number(e[1])<1)return String(t??"");let n=new Date(Date.UTC(2e3,Number(e[2])-1,Number(e[3])));return n.setUTCFullYear(Number(e[1])),`${String(n.getUTCFullYear()).padStart(4,"0")}-${String(n.getUTCMonth()+1).padStart(2,"0")}-${String(n.getUTCDate()).padStart(2,"0")}`===a?new Intl.DateTimeFormat(void 0,{dateStyle:"medium",timeZone:"UTC"}).format(n):String(t??"")};function un(t,a=null){let e=null;try{e=a&&typeof it(a,"forMonth")=="function"?a:qe({customers:[t]})}catch{e=null}let n=0,i=new Set,o=it(t,"bills");for(let m of Array.isArray(o)?o:[]){let x=Lt(it(m,"month"));if(!x||i.has(x))continue;i.add(x);let A=null;try{A=e?.forMonth(it(t,"id"),x)}catch{A=null}let u=Tt(it(A,"balanceDueCents"));u!==null&&u>0&&(n+=u)}let d=null;try{d=Tt(Ot(t))}catch{try{let m={};for(let x of Object.keys(t??{}))m[x]=it(t,x);m.bills=[],d=Tt(Ot(m))}catch{d=null}}let h=d!==null&&d>0?d:0,c=n+h;return{billDuesCents:n,manualBaqayaCents:h,totalCents:c,billDues:n/100,manualBaqaya:h/100,total:c/100}}function Un(t){if(!Ft(t)||vt(it(t,"isFreeConnection")))return"";let a=0;try{a=Tt(Ot(t))??0}catch{a=0}return a<=0?"":`<span class="manual-baqaya-badge">${B(p("baqaya_card_badge",null,{amount:s(a/100)}))}</span>`}function Vn(t,a=null){if(!Ft(t)||vt(it(t,"archived"))||vt(it(t,"isFreeConnection")))return"";let e=un(t,a),n=`<button type="button" class="additional-pending-btn" data-additional-pending="${B(t.id)}" aria-label="${B(p("addpend_edit"))}">`;return e.manualBaqayaCents<=0?`<span class="additional-pending-controls">${n}${B(p("addpend_add"))}</button></span>`:`<span class="additional-pending-controls"><span class="additional-pending-total">${B(p("addpend_total_label",null,{amount:s(e.totalCents/100)}))}</span><span class="additional-pending-breakdown">${B(p("addpend_breakdown",null,{bill:s(e.billDuesCents/100),additional:s(e.manualBaqayaCents/100)}))}</span>${n}✎</button></span>`}function Wn(t){if(!Ft(t)||vt(it(t,"isFreeConnection")))return"";let a=0;try{a=Tt(Ot(t))??0}catch{a=0}return a<=0?"":`<article class="profile-summary-stat manual-baqaya-stat"><span>${B(p("baqaya_stat_label"))}</span><strong>${B(s(a/100))}</strong><small>${B(p("baqaya_stat_sub"))}</small></article>`}function hn(t){return t.remainingCents<=0?t.settledCents<=0&&(t.adjustedCents??0)>0?{key:"adjusted",label:p("baqaya_status_adjusted")}:{key:"paid",label:p("baqaya_status_paid")}:t.settledCents>0?{key:"partial",label:p("baqaya_status_partial")}:(t.adjustedCents??0)>0?{key:"adjusted_partial",label:p("baqaya_status_adjusted_partial")}:{key:"pending",label:p("baqaya_status_pending")}}function Yn(t,{archived:a=!1}={}){let e=Ke(t),n=e.reduce((d,h)=>{let c=Tt(h?.remainingCents);return d+(c!==null&&c>0?c:0)},0),i=Ft(t)&&!vt(a)&&!vt(it(t,"archived"))&&!vt(it(t,"isFreeConnection")),o=e.map(d=>{let h=hn(d),c=d.settledCents>0?`<small class="manual-baqaya-settled">${B(p("baqaya_entry_settled_part",null,{amount:s(d.settledCents/100)}))}</small>`:"",m=(d.adjustedCents??0)>0?`<small class="manual-baqaya-settled">${B(p("baqaya_entry_adjusted_part",null,{amount:s(d.adjustedCents/100)}))}</small>`:"",A=d.settledCents>0&&d.remainingCents>0?i?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${B(d.id)}">${B(p("baqaya_edit"))}</button></span><span class="manual-baqaya-locked">${B(p("baqaya_amount_locked_note"))}</span>`:`<span class="manual-baqaya-locked">${B(p("baqaya_locked_note"))}</span>`:d.settledCents>0?`<span class="manual-baqaya-locked">${B(p("baqaya_locked_note"))}</span>`:i?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${B(d.id)}">${B(p("baqaya_edit"))}</button><button type="button" class="text-button danger" data-remove-baqaya="${B(d.id)}">${B(p("baqaya_remove"))}</button></span>`:"";return`<li class="manual-baqaya-row">
      <span class="manual-baqaya-main"><strong>${B(s(d.amount))}</strong><small>${B(p("baqaya_entry_for",null,{date:pn(d.date)}))}</small>${je(d.note)?`<small class="manual-baqaya-note" dir="auto">${B(je(d.note))}</small>`:""}</span>
      <span class="manual-baqaya-side"><span class="manual-baqaya-status manual-baqaya-status-${h.key}">${B(h.label)}</span><strong>${B(p("baqaya_entry_remaining",null,{amount:s(d.remainingCents/100)}))}</strong>${c}${m}${A}</span>
    </li>`}).join("");return`<div class="manual-baqaya-heading"><h3>${B(p("baqaya_title"))}</h3>${i?`<button type="button" class="secondary-button" data-add-baqaya>${B(p("baqaya_add"))}</button>`:""}</div>
  ${n>0?`<p class="manual-baqaya-total">${B(p("baqaya_total_label",null,{amount:s(n/100)}))}</p>`:""}
  ${o?`<ul class="manual-baqaya-list">${o}</ul>`:`<p class="manual-baqaya-empty">${B(p("baqaya_empty"))}</p>`}
  <p class="manual-baqaya-hint">${B(p("baqaya_collect_hint"))}</p>`}var te="shahdara_daily_cash_handovers_v1",na=Object.freeze({cashInHand:"included",dailyClosing:"excluded",todayCard:"excluded"});function Xe(t){return String(t).replace(/[\u06f0-\u06f9]/g,a=>String(a.charCodeAt(0)-1776)).replace(/[\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-1632)).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296))}function ee(t){if(typeof t=="number")return Number.isFinite(t)&&t>=0?Math.round(t*100)/100:null;if(typeof t!="string")return null;let a=Xe(t.trim()).replace(/[,٬]/g,"");if(!/^\d+(\.\d{1,2})?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?Math.round(e*100)/100:null}function j(t){if(typeof t!="string")return"";let a=t.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,"").replace(/\s+/g," ").trim(),e=a.toLowerCase();return["","n/a","na","not set","not-set","notset","-","--","none","null","undefined"].includes(e)?"":a}function Ct(t){return Le(t)??""}function fn(t){if(typeof t!="string"||!/^\d{4}-\d{2}-\d{2}$/.test(t))return!1;let a=new Date(`${t}T00:00:00Z`);return!Number.isNaN(a.getTime())&&a.toISOString().slice(0,10)===t&&t.slice(0,4)!=="0000"}function gn(t){if(typeof t!="string")return t;let a=t.trimStart();return/^[=+\-@|%]/.test(a)&&!/^-\d+(\.\d+)?$/.test(a)?`'${t}`:t}function Ge(t){return typeof t=="string"&&j(t)?`s:${t.trim()}`:typeof t=="number"&&Number.isFinite(t)?`n:${t}`:""}function Nt(t){return!!t&&typeof t=="object"&&!Array.isArray(t)}function mn(t){if(typeof t=="number")return Number.isFinite(t)?Math.round(t*100)/100:null;if(typeof t!="string")return null;let a=Xe(t.trim()).replace(/[,٬]/g,"");if(!/^-?\d+(\.\d{1,2})?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?Math.round(e*100)/100:null}function Ue(t){let a=Be(t)!==null,e=a?mn(t?.amount):ee(t?.amount);return e===null||e===0||e<0&&!a?null:e}function rt(t){return j(t).toLowerCase().replace(/\s+/g," ")}function g(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function yt(t){return g(t)}function St(t=new Date){if(!t||isNaN(t.getTime()))return"";let a=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Karachi",year:"numeric",month:"2-digit",day:"2-digit"}),e=Object.fromEntries(a.formatToParts(t).filter(n=>n.type!=="literal").map(n=>[n.type,n.value]));return`${e.year}-${e.month}-${e.day}`}var Ve=new Map([["jazz cash","JazzCash"],["easy paisa","Easypaisa"],["naya pay","NayaPay"],["bank","Bank Transfer"],["نقد","Cash"],["کیش","Cash"],["ایزی پیسہ","Easypaisa"],["ایزی پیسا","Easypaisa"],["جاز کیش","JazzCash"],["جازکیش","JazzCash"],["بینک ٹرانسفر","Bank Transfer"],["راست","Raast"],["نیا پے","NayaPay"]]);function ne(t){let a=typeof t=="string"?t.replace(/\s+/g," ").trim():"";if(!a)return"Unspecified";let e=a.toLowerCase().replace(/[-_.]+/g," ").replace(/\s+/g," ").trim(),n=Re.find(i=>i.toLowerCase()===e);return n||(Ve.get(e)??Ve.get(a.toLowerCase())??a)}function Ht(t){return Me(ne(t))}function We(t,a=""){let e=j(t).toLowerCase(),n=j(a).toLowerCase();return e.includes("waseem")||n.includes("waseem")?"Waseem Abbasi Shop":e.includes("hassan")||n.includes("hassan")||e.includes("balla")||n.includes("balla")?"Hassan Balla Shop":Ht(t)?"Direct Field / Doorstep Cash":"Digital & Online Wallets"}function Ye(t,a=""){let e=j(a);if(e)return e;let n=j(t).toLowerCase();return n.includes("waseem")?"Waseem Abbasi":n.includes("hassan")||n.includes("balla")?"Hassan":Ht(t)?"Direct / Counter Till":"Online / Digital Settlement"}function wt(t={},a=new Date,e={}){let n=Ct(e?.selectedDate),i=fn(n)?n:St(a)||St(new Date),o=i.slice(0,7),[d,h]=o.split("-"),c=parseInt(d,10)||2026,m=parseInt(h,10)||10,x=new Date(c,m,0).getDate()||30,A=0,u=new Set;for(let b of Array.isArray(t?.customers)?t.customers:[]){if(!Nt(b)||Xt(b))continue;let C=Ge(b.id);if(C){if(u.has(C))continue;u.add(C)}for(let{month:et,bill:I}of Oe(b)){if(et!==o)continue;let Z=ee(I.dueAmount);Z!==null&&Z>0&&(A+=Math.round(Z*100))}}let l=Math.round(A/100),E=l>0?Math.round(l/x):0,f=0,S=0,q=0,P=0,_=new Map,F=new Map,M=new Map,O=new Map,U=[];for(let b of Array.isArray(t?.customers)?t.customers:[]){if(!Nt(b)||Xt(b))continue;let C=new Set,et=Array.isArray(b.bills)?b.bills:[];for(let I of et){if(!Nt(I))continue;let Z=Array.isArray(I.payments)?I.payments:[];for(let tt of Z)if(Nt(tt)&&!Rt(tt)&&Ct(tt.date)===i){let J=Ue(tt),D=Jt(tt);if(J!==null&&!(D&&C.has(D))){D&&C.add(D);let G=Math.round(J*100);f+=G,J>0&&S++;let nt=ne(j(tt.method)||"Cash"),lt=rt(nt),v=_.get(lt)||{name:nt,amount:0};_.set(lt,{name:v.name,amount:v.amount+J}),J>0&&F.set(lt,(F.get(lt)||0)+1);let y=Ht(nt);y?q+=G:P+=G;let w=We(nt,tt.paidBy),N=M.get(w)||{amount:0,count:0,isCash:y};M.set(w,{amount:N.amount+J,count:N.count+(J>0?1:0),isCash:y});let K=Ye(nt,tt.paidBy),z=rt(K),L=O.get(z)||{name:K,amount:0,count:0};O.set(z,{name:L.name,amount:L.amount+J,count:L.count+(J>0?1:0)}),U.push({id:tt.id,customerId:b.id,customerNumber:b.customerNumber,customerName:j(b.name)||"Subscriber",mohalla:j(b.mohalla)||j(b.zone)||"Shahdara",billMonth:Lt(I.month)??I.month,amount:J,method:nt,paidBy:j(tt.paidBy),date:Ct(tt.date),isCash:y,...J<0?{isReversal:!0}:{},shopName:w,collectorName:K})}}}}if(!U.some(b=>b.amount>0)&&Array.isArray(t?.billing)&&t.billing.length>0){let b=new Set;for(let C of t.billing){if(!Nt(C))continue;let et=Array.isArray(C.payments)?C.payments:C.amount&&Ct(C.date)===i?[C]:[];for(let I of et)if(!(!Nt(I)||Rt(I))&&Ct(I.date)===i){let Z=Ue(I),tt=Jt({...I,id:I.id||C.id}),J=tt?`${C.customerId||C.id||""}|${tt}`:null;if(Z!==null&&!(J&&b.has(J))){J&&b.add(J);let D=Math.round(Z*100);f+=D,Z>0&&S++;let G=ne(j(I.method)||j(I.paymentMethod)||j(C.paymentMethod)||"Cash"),nt=rt(G),lt=_.get(nt)||{name:G,amount:0};_.set(nt,{name:lt.name,amount:lt.amount+Z}),Z>0&&F.set(nt,(F.get(nt)||0)+1);let v=Ht(G);v?q+=D:P+=D;let y=j(I.paidBy)||j(I.collector)||j(I.collectorName)||j(C.collectorName),w=We(G,y),N=M.get(w)||{amount:0,count:0,isCash:v};M.set(w,{amount:N.amount+Z,count:N.count+(Z>0?1:0),isCash:v});let K=Ye(G,y),z=rt(K),L=O.get(z)||{name:K,amount:0,count:0};O.set(z,{name:L.name,amount:L.amount+Z,count:L.count+(Z>0?1:0)}),U.push({id:I.id||C.id,customerId:C.customerId||I.customerId||"",customerNumber:C.customerNumber||I.customerNumber||"",customerName:j(C.customerName)||j(I.customerName)||"Subscriber",mohalla:j(C.mohalla)||"Shahdara",billMonth:Lt(C.month)??C.month??o,amount:Z,method:G,paidBy:y,date:Ct(I.date),isCash:v,...Z<0?{isReversal:!0}:{},shopName:w,collectorName:K})}}}}let T=Math.round(f/100),k=Math.round(q/100),W=Math.round(P/100),ht=E>0?Math.round(T/E*100):T>0?100:0,bt=S>0?Math.round(T/S):0,ft=[..._.entries()].map(([b,C])=>({method:C.name,amount:C.amount,count:F.get(b)||0,percent:T>0?Math.round(C.amount/T*100):0,isCash:Ht(C.name)})).sort((b,C)=>C.amount-b.amount),xt=[...M.entries()].map(([b,C])=>({name:b,amount:C.amount,count:C.count,percent:T>0?Math.round(C.amount/T*100):0,isCash:C.isCash})).sort((b,C)=>C.amount-b.amount),Et=[...O.values()].map(b=>({name:b.name,amount:b.amount,count:b.count,percent:T>0?Math.round(b.amount/T*100):0})).sort((b,C)=>C.amount-b.amount),ct=0,$t=new Map,ot=[],H=new Set;for(let b of Array.isArray(t?.expenses)?t.expenses:[])if(Nt(b)&&Ct(b.date)===i){let C=ee(b.amount),et=Ge(b.id);if(C!==null&&C>0&&!(et&&H.has(et))){et&&H.add(et),ct+=Math.round(C*100);let I=j(b.category)||"General";$t.set(I,($t.get(I)||0)+C),ot.push({id:b.id,category:I,amount:C,notes:j(b.notes),date:b.date})}}let gt=Math.round(ct/100),Q=ot.length,$=[...$t.entries()].map(([b,C])=>({category:b,amount:C,count:ot.filter(et=>et.category===b).length,percent:gt>0?Math.round(C/gt*100):0})).sort((b,C)=>C.amount-b.amount),Y=k-gt,at=T-gt,dt=T>0?Math.round(k/T*100):0,kt=T>0?Math.round(W/T*100):0,pt=U.length?"reversal-only":"no-activity",ut=U.length?"Reversal Only Today":"No Activity Today";return S>0&&(ht>=100?(pt="exceeded",ut="Target Met (100%+)"):ht>=60?(pt="on-track",ut="On Track"):(pt="below-target",ut="Below Target")),{todayStr:i,currentMonth:o,todayCollected:T,todayCount:S,dailyTarget:E,targetAttainment:ht,averageTicket:bt,methods:ft,shops:xt,collectors:Et,cashCollected:k,digitalCollected:W,cashSharePct:dt,digitalSharePct:kt,todayExpenses:gt,todayExpenseCount:Q,expensesList:ot,expenseCategories:$,netCashInHand:Y,netDayBalance:at,receipts:U,closingStatus:pt,statusLabel:ut}}function Je(t,a=new Date,e={}){let n=wt(t,a,e),i=["💰 SHAHDARA ISP — DAILY REGISTER CLOSING",`Date: ${n.todayStr} PKT`,"-----------------------------------------",`• Total Collections Today: ${s(n.todayCollected)} (${n.todayCount} transactions)`,`• Daily Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• Average Ticket Size: ${s(n.averageTicket)}`,`• Closing Status: ${n.statusLabel}`,"","[ CASH RECONCILIATION & TILL ]",`• Physical Cash In: ${s(n.cashCollected)} (${n.cashSharePct}%)`,`• Digital / Online In: ${s(n.digitalCollected)} (${n.digitalSharePct}%)`,`• Expenses Paid Today: ${s(n.todayExpenses)} (${n.todayExpenseCount} items)`,`• 💵 Net Cash in Hand: ${s(n.netCashInHand)}`,`• 📊 Net Day Balance: ${s(n.netDayBalance)}`,"","[ PAYMENT METHODS TODAY ]"];if(n.methods.length>0?n.methods.forEach(o=>{i.push(`• ${o.method}: ${s(o.amount)} (${o.percent}%)`)}):i.push(`• No receipts recorded for ${n.todayStr}`),n.shops.length>0&&(i.push("","[ SHOP & COLLECTOR TOTALS ]"),n.shops.forEach(o=>{i.push(`• ${o.name}: ${s(o.amount)} (${o.count} receipts · ${o.percent}%)`)}),n.collectors.length>0)){let o=n.collectors.map(d=>`${d.name}: ${s(d.amount)} (${d.count})`).join(" | ");i.push(`• Collectors / Handlers: ${o}`)}return n.expensesList.length>0&&(i.push("","[ EXPENSES PAID TODAY ]"),n.expensesList.forEach(o=>{i.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),i.push("-----------------------------------------","Verified Local Device Register · Shahdara ISP"),i.join(`
`)}function yn(t,a=new Date,e={}){let n=wt(t,a,e),i=["*💰 شاہدرہ آئی ایس پی — یومیہ رجسٹر کلوزنگ*","*SHAHDARA ISP — DAILY REGISTER CLOSING*",`📅 تاریخ / Date: *${n.todayStr} PKT*`,"━━━━━━━━━━━━━━━━━━━━━━",`• کل وصولیاں / Collections: *${s(n.todayCollected)}* (${n.todayCount} رسیدیں / txs)`,`• یومیہ ٹارگٹ / Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• اوسط فی کسٹمر / Average Ticket: ${s(n.averageTicket)}`,`• یومیہ کیفیت / Status: *${n.statusLabel}*`,"","*💵 کیش اور دراز کا کھاتہ / Cash in Till*",`• نقد کیش وصولی / Cash In: *${s(n.cashCollected)}* (${n.cashSharePct}%)`,`• ڈیجیٹل و آن لائن / Digital In: *${s(n.digitalCollected)}* (${n.digitalSharePct}%)`,`• آج کے اخراجات / Expenses Paid: *${s(n.todayExpenses)}* (${n.todayExpenseCount} items)`,`• 🟢 *خالص نقد کیش دراز میں / Net Cash in Hand: ${s(n.netCashInHand)}*`,`• 📊 مجموعی یومیہ بیلنس / Net Day Balance: *${s(n.netDayBalance)}*`,"","*🏪 دوکان و کلیکشن پوائنٹس / Shops & Points*"];return n.shops.length>0?n.shops.forEach(o=>{i.push(`• ${o.name}: ${s(o.amount)} (${o.count} txs)`)}):i.push("• کوئی وصولی درج نہیں / No collections recorded"),n.expensesList.length>0&&(i.push("","*📋 آج کے ادا شدہ اخراجات / Expenses Paid*"),n.expensesList.forEach(o=>{i.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),i.push("━━━━━━━━━━━━━━━━━━━━━━","_تصدیق شدہ آف لائن رجسٹر · شاہدرہ نیٹ ورک_"),i.join(`
`)}function Cn(t){function a(n){return n==null?'""':`"${String(gn(n)).replace(/"/g,'""')}"`}let e=[];e.push(["SHAHDARA ISP — DAILY CASH REGISTER & CLOSING AUDIT"]),e.push(["Date",t.todayStr,"Month",t.currentMonth]),e.push(["Total Collections (PKR)",t.todayCollected,"Receipts Count",t.todayCount]),e.push(["Daily Target (PKR)",t.dailyTarget,"Target Attainment %",`${t.targetAttainment}%`]),e.push(["Physical Cash In (PKR)",t.cashCollected,"Digital Collections (PKR)",t.digitalCollected]),e.push(["Expenses Paid Today (PKR)",t.todayExpenses,"Net Cash in Hand (PKR)",t.netCashInHand]),e.push(["Net Day Balance (PKR)",t.netDayBalance,"Closing Status",t.statusLabel]),e.push([]),e.push(["--- PAYMENT METHODS & CHANNELS ---"]),e.push(["Method Name","Type","Amount (PKR)","Count","Share %"]);for(let n of t.methods??[])e.push([n.method,n.isCash?"Physical Cash":"Digital/Bank",n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- SHOP & POINT ATTRIBUTION ---"]),e.push(["Shop / Point Name","Amount (PKR)","Count","Share %"]);for(let n of t.shops??[])e.push([n.name,n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- OPERATING EXPENSES TODAY ---"]),e.push(["Expense ID","Date","Category","Amount (PKR)","Description / Notes"]);for(let n of t.expensesList??[])e.push([n.id,n.date,n.category,n.amount,n.notes]);(t.expensesList??[]).length===0&&e.push(["None",t.todayStr,"N/A",0,"No operational expenses recorded today"]),e.push([]),e.push(["--- CUSTOMER RECEIPTS RECORDED TODAY ---"]),e.push(["Customer #","Subscriber Name","Mohalla / Area","Bill Month","Amount (PKR)","Payment Method","Paid By / Collector","Shop Attribution"]);for(let n of t.receipts??[])e.push([n.customerNumber,n.customerName,n.mohalla,n.billMonth,n.amount,n.method,n.paidBy,n.shopName]);return(t.receipts??[]).length===0&&e.push(["N/A","No receipts","N/A","N/A",0,"N/A","N/A","N/A"]),"\uFEFF"+e.map(n=>n.map(a).join(",")).join(`\r
`)}function Ze(t,{format:a="a4",title:e="Shahdara ISP Daily Closing",ispName:n="Shahdara ISP Network Operations"}={}){return a==="pos"||a==="thermal"?`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${g(e)} - 80mm POS</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Courier New', Courier, monospace, sans-serif;
      font-size: 11px;
      line-height: 1.35;
      color: #000;
      background: #fff;
      margin: 0;
      padding: 4px;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .bold { font-weight: bold; }
    .divider { border-top: 1px dashed #000; margin: 6px 0; }
    .double-divider { border-top: 2px solid #000; margin: 6px 0; }
    .header h1 { font-size: 14px; margin: 0 0 2px 0; text-transform: uppercase; }
    .header p { margin: 1px 0; font-size: 10px; }
    .flex-row { display: flex; justify-content: space-between; margin: 2px 0; }
    .table { width: 100%; border-collapse: collapse; margin: 4px 0; }
    .table th { text-align: left; border-bottom: 1px solid #000; padding: 2px 0; font-size: 10px; }
    .table td { padding: 2px 0; font-size: 10px; }
    .highlight-box { border: 1px solid #000; padding: 4px; margin: 6px 0; text-align: center; }
    .highlight-val { font-size: 15px; font-weight: bold; }
    .signature-area { margin-top: 15px; text-align: center; font-size: 9px; }
  </style>
</head>
<body>
  <div class="header text-center">
    <h1 class="bold">${g(n)}</h1>
    <p class="bold">DAILY REGISTER CLOSING (روزنامچہ)</p>
    <p>Date: ${g(t.todayStr)} PKT</p>
    <p>Status: ${g(t.statusLabel)}</p>
  </div>

  <div class="divider"></div>

  <div class="flex-row">
    <span>Total Collections:</span>
    <span class="bold">${g(s(t.todayCollected))}</span>
  </div>
  <div class="flex-row">
    <span>Receipts Count:</span>
    <span>${t.todayCount} txs</span>
  </div>
  <div class="flex-row">
    <span>Daily Target:</span>
    <span>${g(s(t.dailyTarget))} (${t.targetAttainment}%)</span>
  </div>
  <div class="flex-row">
    <span>Average Ticket:</span>
    <span>${g(s(t.averageTicket))}</span>
  </div>

  <div class="divider"></div>

  <div class="bold" style="margin-bottom: 3px;">TILL & CASH RECONCILIATION:</div>
  <div class="flex-row">
    <span>• Physical Cash In:</span>
    <span class="bold">${g(s(t.cashCollected))}</span>
  </div>
  <div class="flex-row">
    <span>• Digital / Online In:</span>
    <span>${g(s(t.digitalCollected))}</span>
  </div>
  <div class="flex-row">
    <span>• Expenses Paid Today:</span>
    <span>-${g(s(t.todayExpenses))}</span>
  </div>

  <div class="highlight-box">
    <div style="font-size: 10px;">NET CASH IN HAND (DRAWER FLOAT)</div>
    <div class="highlight-val">${g(s(t.netCashInHand))}</div>
    <div style="font-size: 9px;">Net Day Balance: ${g(s(t.netDayBalance))}</div>
  </div>

  <div class="divider"></div>

  <div class="bold" style="margin-bottom: 3px;">SHOP / POINT BREAKDOWN:</div>
  ${(t.shops??[]).map(o=>`
    <div class="flex-row">
      <span>${g(o.name)}:</span>
      <span class="bold">${g(s(o.amount))} (${o.count})</span>
    </div>
  `).join("")}

  ${(t.expensesList??[]).length>0?`
    <div class="divider"></div>
    <div class="bold" style="margin-bottom: 3px;">EXPENSES PAID TODAY:</div>
    ${(t.expensesList??[]).map(o=>`
      <div class="flex-row">
        <span>${g(o.category)}:</span>
        <span>${g(s(o.amount))}</span>
      </div>
    `).join("")}
  `:""}

  <div class="double-divider"></div>

  <div class="signature-area">
    <p>Cashier / Drawer Checked: ________________</p>
    <p style="margin-top: 10px;">Manager / Proprietor Sign: ________________</p>
    <p style="margin-top: 6px; font-size: 8px;">Offline Local Device Record · Shahdara ISP</p>
  </div>
</body>
</html>`:`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${g(e)} - A4 Register Closing Statement</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 15mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 12px;
      color: #1e293b;
      background: #fff;
      margin: 0;
      padding: 0;
    }
    .header-table { width: 100%; border-bottom: 2px solid #0e5b4d; padding-bottom: 8px; margin-bottom: 12px; }
    .header-logo { font-size: 20px; font-weight: 800; color: #0e5b4d; margin: 0; }
    .header-subtitle { font-size: 11px; color: #64748b; margin: 2px 0 0 0; }
    .meta-box { text-align: right; font-size: 11px; color: #475569; }
    .kpi-grid { display: flex; gap: 8px; margin-bottom: 14px; }
    .kpi-card { flex: 1; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; background: #f8fafc; }
    .kpi-card.highlight { background: #f0fdf4; border-color: #86efac; }
    .kpi-label { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 700; margin-bottom: 2px; }
    .kpi-value { font-size: 16px; font-weight: 800; color: #0f172a; }
    .kpi-card.highlight .kpi-value { color: #0e5b4d; }
    .kpi-sub { font-size: 10px; color: #64748b; margin-top: 2px; }
    .section-title { font-size: 12px; font-weight: 700; color: #0e5b4d; margin: 12px 0 6px 0; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
    .side-by-side { display: flex; gap: 12px; margin-bottom: 10px; }
    .half-col { flex: 1; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 8px; }
    th { background: #f1f5f9; color: #334155; font-weight: 700; text-align: left; padding: 5px 8px; border: 1px solid #cbd5e1; }
    td { padding: 4px 8px; border: 1px solid #cbd5e1; }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 9px; font-weight: 700; }
    .badge-cash { background: #dcfce7; color: #166534; }
    .badge-digital { background: #dbeafe; color: #1e40af; }
    .signatures { display: flex; justify-content: space-between; margin-top: 30px; padding-top: 10px; }
    .sig-line { width: 45%; border-top: 1px solid #000; text-align: center; font-size: 10px; padding-top: 4px; }
  </style>
</head>
<body>
  <table class="header-table">
    <tr>
      <td>
        <h1 class="header-logo">${g(n)}</h1>
        <p class="header-subtitle">Executive Daily Cash Register &amp; Till Closing Statement (یومیہ روزنامچہ)</p>
      </td>
      <td class="meta-box">
        <div><strong>Closing Date:</strong> ${g(t.todayStr)} PKT</div>
        <div><strong>Register Month:</strong> ${g(t.currentMonth)}</div>
        <div><strong>Closing Status:</strong> ${g(t.statusLabel)}</div>
      </td>
    </tr>
  </table>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-label">Total Collections</div>
      <div class="kpi-value">${g(s(t.todayCollected))}</div>
      <div class="kpi-sub">${t.todayCount} total receipts</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Physical Cash In</div>
      <div class="kpi-value">${g(s(t.cashCollected))}</div>
      <div class="kpi-sub">${t.cashSharePct}% of day collections</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Expenses Paid Today</div>
      <div class="kpi-value" style="color: #b91c1c;">${g(s(t.todayExpenses))}</div>
      <div class="kpi-sub">${t.todayExpenseCount} expense vouchers</div>
    </div>
    <div class="kpi-card highlight">
      <div class="kpi-label">Net Cash in Hand (Till)</div>
      <div class="kpi-value">${g(s(t.netCashInHand))}</div>
      <div class="kpi-sub">Drawer physical balance</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Target Attainment</div>
      <div class="kpi-value">${t.targetAttainment}%</div>
      <div class="kpi-sub">Target: ${g(s(t.dailyTarget))}/day</div>
    </div>
  </div>

  <div class="side-by-side">
    <div class="half-col">
      <div class="section-title">Shop &amp; Channel Attribution</div>
      <table>
        <thead>
          <tr>
            <th>Shop / Method</th>
            <th>Type</th>
            <th class="text-right">Receipts</th>
            <th class="text-right">Amount (PKR)</th>
          </tr>
        </thead>
        <tbody>
          ${(t.shops??[]).map(o=>`
            <tr>
              <td><strong>${g(o.name)}</strong></td>
              <td><span class="badge ${o.isCash?"badge-cash":"badge-digital"}">${o.isCash?"Cash":"Online"}</span></td>
              <td class="text-right">${o.count}</td>
              <td class="text-right"><strong>${g(s(o.amount))}</strong></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>

    <div class="half-col">
      <div class="section-title">Today's Operating Expenses</div>
      <table>
        <thead>
          <tr>
            <th>Category</th>
            <th>Notes / Details</th>
            <th class="text-right">Amount (PKR)</th>
          </tr>
        </thead>
        <tbody>
          ${(t.expensesList??[]).length>0?(t.expensesList??[]).map(o=>`
            <tr>
              <td><strong>${g(o.category)}</strong></td>
              <td>${g(o.notes||"-")}</td>
              <td class="text-right" style="color: #b91c1c;"><strong>${g(s(o.amount))}</strong></td>
            </tr>
          `).join(""):`
            <tr>
              <td colspan="3" class="text-center" style="color: #64748b; padding: 10px;">No operational expenses paid today.</td>
            </tr>
          `}
        </tbody>
      </table>
    </div>
  </div>

  <div class="section-title">Customer Receipts Ledger (${t.todayCount} entries today)</div>
  <table>
    <thead>
      <tr>
        <th style="width: 50px;">Cust #</th>
        <th>Customer Name</th>
        <th>Area / Mohalla</th>
        <th>Bill Month</th>
        <th>Method</th>
        <th>Paid By / Collector</th>
        <th class="text-right">Amount (PKR)</th>
      </tr>
    </thead>
    <tbody>
      ${(t.receipts??[]).length>0?(t.receipts??[]).map(o=>`
        <tr>
          <td>#${o.customerNumber}</td>
          <td><strong>${g(o.customerName)}</strong></td>
          <td>${g(o.mohalla)}</td>
          <td>${g(o.billMonth)}</td>
          <td><span class="badge ${o.isCash?"badge-cash":"badge-digital"}">${g(o.method)}</span></td>
          <td>${g(o.paidBy||"-")}</td>
          <td class="text-right"><strong>${g(s(o.amount))}</strong></td>
        </tr>
      `).join(""):`
        <tr>
          <td colspan="7" class="text-center" style="color: #64748b; padding: 12px;">No payment receipts recorded for this date.</td>
        </tr>
      `}
    </tbody>
  </table>

  <div class="signatures">
    <div class="sig-line">
      Cashier / Till Reconciler Signature<br>
      <span style="font-size: 9px; color: #64748b;">(Verified physical cash in register drawer)</span>
    </div>
    <div class="sig-line">
      Proprietor / Operations Manager Signature<br>
      <span style="font-size: 9px; color: #64748b;">(Approved closing &amp; register ledger)</span>
    </div>
  </div>
</body>
</html>`}function bn(t){let n=t.todayCollected||0,i=t.cashCollected||0,o=t.digitalCollected||0,d=t.todayExpenses||0,h=t.netCashInHand,c=380,m=n>0?Math.max(2,Math.round(i/n*c)):0,x=n>0?Math.max(0,c-m):0,A=t.dailyTarget||1,u=Math.min(100,t.targetAttainment||0),l=Math.round(u/100*c),E=t.closingStatus==="exceeded"?"#10b981":t.closingStatus==="on-track"?"#3b82f6":t.closingStatus==="below-target"?"#f59e0b":"#94a3b8";return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 180" width="100%" class="daily-closing-svg" role="img" aria-label="Daily register closing visualization">
  <defs>
    <linearGradient id="dcCashGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
    <linearGradient id="dcDigitalGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#3b82f6"/>
      <stop offset="100%" stop-color="#2563eb"/>
    </linearGradient>
    <linearGradient id="dcCardGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="#f1f5f9"/>
    </linearGradient>
  </defs>

  <rect width="640" height="180" rx="10" fill="var(--card-bg, #ffffff)" stroke="var(--border-color, #e2e8f0)" stroke-width="1"/>

  <!-- Title & Date -->
  <text x="20" y="28" font-size="13" font-weight="700" fill="var(--text-primary, #0f172a)">Daily Register &amp; Till Status</text>
  <text x="20" y="44" font-size="11" fill="var(--text-muted, #64748b)">Date: ${yt(t.todayStr)} PKT · ${t.todayCount} Receipts</text>

  <!-- Right Till Telemetry Card -->
  <rect x="420" y="16" width="200" height="148" rx="8" fill="url(#dcCardGrad)" stroke="var(--border-color, #cbd5e1)" stroke-width="1"/>
  <text x="432" y="38" font-size="10" font-weight="700" fill="#64748b" letter-spacing="0.05em">NET CASH IN HAND (TILL)</text>
  <text x="432" y="66" font-size="18" font-weight="800" fill="${h>=0?"#0e5b4d":"#b91c1c"}">${yt(s(h))}</text>
  <text x="432" y="86" font-size="10" fill="#64748b">Physical cash left in drawer</text>

  <line x1="432" y1="96" x2="608" y2="96" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3,3"/>

  <text x="432" y="112" font-size="10" fill="#475569">Expenses Paid: <tspan font-weight="700" fill="#b91c1c">-${yt(s(d))}</tspan></text>
  <text x="432" y="128" font-size="10" fill="#475569">Net Day Balance: <tspan font-weight="700" fill="#0f172a">${yt(s(t.netDayBalance))}</tspan></text>
  
  <rect x="432" y="136" width="100" height="18" rx="4" fill="${E}" opacity="0.2"/>
  <text x="440" y="149" font-size="9" font-weight="700" fill="${E}">${yt(t.statusLabel)}</text>

  <!-- Collections Stacked Bar -->
  <text x="20" y="68" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">COLLECTIONS MIX (${yt(s(n))})</text>
  <rect x="20" y="76" width="${c}" height="20" rx="4" fill="#e2e8f0"/>
  ${n>0?`
    <rect x="20" y="76" width="${m}" height="20" rx="4" fill="url(#dcCashGrad)"/>
    <rect x="${20+m}" y="76" width="${x}" height="20" rx="4" fill="url(#dcDigitalGrad)"/>
  `:""}

  <!-- Legend -->
  <circle cx="25" cy="108" r="4" fill="#10b981"/>
  <text x="33" y="112" font-size="10" fill="var(--text-primary, #334155)">Cash In: ${yt(s(i))} (${t.cashSharePct}%)</text>

  <circle cx="210" cy="108" r="4" fill="#3b82f6"/>
  <text x="218" y="112" font-size="10" fill="var(--text-primary, #334155)">Digital / Online: ${yt(s(o))} (${t.digitalSharePct}%)</text>

  <!-- Benchmark Run Rate Gauge -->
  <text x="20" y="134" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">DAILY TARGET ATTAINMENT (${t.targetAttainment}%)</text>
  <rect x="20" y="142" width="${c}" height="10" rx="5" fill="#e2e8f0"/>
  <rect x="20" y="142" width="${l}" height="10" rx="5" fill="${E}"/>
  <text x="20" y="164" font-size="9" fill="var(--text-muted, #64748b)">Benchmark: ${yt(s(t.dailyTarget))}/day · ${t.todayCount} receipts</text>
</svg>`}function aa(t,a=new Date,e={}){let n=e.onToast,i=e.clipboard,o=typeof e.getState=="function"?e.getState:typeof t=="function"?t:()=>t,d=o()||t,h=e.getReferenceDate?e.getReferenceDate():a||new Date,c=wt(d,h),m=document.getElementById("dashboardDailyClosingValue"),x=document.getElementById("dashboardDailyClosingPeriod"),A=document.getElementById("dashboardClosingStatusBadge"),u=document.getElementById("quickActionDailyClosingSlip");m&&(m.textContent=c.todayCount>0?p("dash_closing_value",null,{amount:s(c.todayCollected),count:c.todayCount}):p("dash_no_payments")),x&&(c.todayCount>0||c.todayExpenses>0?x.textContent=p("dash_closing_target",null,{target:s(c.dailyTarget),pct:c.targetAttainment,cash:s(c.netCashInHand)}):x.textContent=p("dash_closing_target_alt",null,{target:s(c.dailyTarget),pct:c.targetAttainment}));let l={"no-activity":"dash_closing_status_no",exceeded:"dash_closing_status_met","on-track":"dash_closing_status_track","below-target":"dash_closing_status_below"};if(A){let E=l[c.closingStatus];A.textContent=E?p(E):c.statusLabel,A.className=`closing-badge badge-${c.closingStatus}`}u&&((u.dataset?u.dataset.wired:u.getAttribute?.("data-wired"))||(u.dataset?u.dataset.wired="true":u.setAttribute&&u.setAttribute("data-wired","true"),u.addEventListener("click",async()=>{let f=o()||t,q=Je(f,new Date),P=!1,_=i||(typeof navigator<"u"?navigator.clipboard:null);if(_&&typeof _.writeText=="function")try{await _.writeText(q),P=!0}catch{P=!1}if(!P&&typeof document<"u")try{let M=document.createElement("textarea");M.value=q,M.style.position="fixed",M.style.opacity="0",document.body.appendChild(M),M.select(),P=document.execCommand("copy"),document.body.removeChild(M)}catch{P=!1}typeof n=="function"&&n(P?p("dash_closing_copied"):p("dash_closing_ready"));let F=document.getElementById("dailyClosingModal");F&&typeof F.showModal=="function"&&!F.open&&F.showModal()})))}function xn(t=[],a=""){if(!Array.isArray(t))return[];let e=String(a||"").trim().toLowerCase();return e?t.filter(n=>{if(!n)return!1;let i=String(n.customerNumber||"").toLowerCase(),o=String(n.customerName||"").toLowerCase(),d=String(n.mohalla||"").toLowerCase(),h=String(n.billMonth||"").toLowerCase(),c=String(n.method||"").toLowerCase(),m=String(n.paidBy||"").toLowerCase(),x=String(n.amount||"");return i.includes(e)||o.includes(e)||d.includes(e)||h.includes(e)||c.includes(e)||m.includes(e)||x.includes(e)}):[...t]}function $n(t=[],a="customerNumber",e=!0){return Array.isArray(t)?[...t].sort((i,o)=>{let d=i?i[a]:void 0,h=o?o[a]:void 0;if(a==="customerNumber"||a==="amount"){let A=Number(d)||0,u=Number(h)||0;return e?A-u:u-A}let c=String(d||"").toLowerCase(),m=String(h||"").toLowerCase(),x=c.localeCompare(m);return e?x:-x}):[]}function It(t=typeof localStorage<"u"?localStorage:null,a=null){if(!t||typeof t.getItem!="function")return[];try{let e=t.getItem(te);if(!e)return[];let n=JSON.parse(e);return Array.isArray(n)?a?n.filter(i=>i&&i.date===a):n:[]}catch{return[]}}function Qt(t={},a,e="all"){let n=a||St(new Date),i=wt(t,new Date,{selectedDate:n}),o=(i.receipts||[]).filter(u=>u.isCash),d=new Map,h=u=>{let l=rt(u);l&&!d.has(l)&&d.set(l,j(u))};h("All Physical Cash / General Till"),(i.collectors||[]).forEach(u=>h(u.name)),(i.shops||[]).forEach(u=>{u.isCash&&h(u.name)});let c=rt(e),m=!e||c==="all"||c===rt("All Physical Cash / General Till"),x=o.filter(u=>m?!0:rt(u.collectorName)===c||rt(u.shopName)===c||rt(u.paidBy)===c),A=0;return x.forEach(u=>{A+=Math.round(Number(u.amount||0)*100)}),{date:n,collectorName:m?"All Physical Cash / General Till":e,expectedCash:Math.round(A/100),receiptCount:x.filter(u=>Number(u.amount)>0).length,receipts:x,availableCollectors:Array.from(d.values())}}function vn(t={},a=typeof localStorage<"u"?localStorage:null){if(!t.date)return{success:!1,error:"Handover date is required."};let e=(t.collectorName||"All Physical Cash / General Till").trim(),n=Math.max(0,Math.round(Number(t.countedCash||0)*100)/100),i=Math.max(0,Math.round(Number(t.expectedCash||0)*100)/100),o=Math.round((n-i)*100)/100,d=t.denominationCount!=null?ke(t.denominationCount):null,h="balanced";o<0?h="shortage":o>0&&(h="surplus");let c=a||(typeof localStorage<"u"?localStorage:null),m=It(c),x=m.findIndex(l=>Ct(l?.date)===Ct(t.date)&&rt(l?.collectorName)===rt(e)),A=new Date().toISOString();if(x>=0){let l=m[x];if(!t.correctionReason)return{success:!1,error:`Correction reason is mandatory. Handover for ${e} on ${t.date} was already signed off. Direct edits are forbidden; please provide a correction reason to record an audit log.`,existingRecord:l,requiresCorrectionReason:!0};let E={id:`corr-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,timestamp:A,previousCounted:l.countedCash,previousCountedCash:l.countedCash,previousExpectedCash:l.expectedCash,previousVariance:l.variance,previousStatus:l.status,newCounted:n,newCountedCash:n,newExpectedCash:i,newVariance:o,newStatus:h,reason:String(t.correctionReason||"Correction recorded").trim(),editedBy:String(t.handedOverTo||"Owner").trim()},f={...l,countedCash:n,expectedCash:i,variance:o,status:h,handedOverTo:String(t.handedOverTo||l.handedOverTo||"Owner").trim(),notes:String(t.notes||l.notes||"").trim(),lastModifiedAt:A,corrections:[...l.corrections||[],E]};if(d&&(f.denominationCount=d),m[x]=f,c&&typeof c.setItem=="function")try{c.setItem(te,JSON.stringify(m))}catch{}return{success:!0,record:f,handover:f,isCorrection:!0}}let u={id:`handover-${t.date}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,date:t.date,collectorName:e,expectedCash:i,countedCash:n,variance:o,status:h,handedOverTo:String(t.handedOverTo||"Owner").trim(),notes:String(t.notes||"").trim(),supervisorSignature:String(t.supervisorSignature||"").trim(),handedOverAt:A,corrections:[]};if(d&&(u.denominationCount=d),m.push(u),c&&typeof c.setItem=="function")try{c.setItem(te,JSON.stringify(m))}catch{}return{success:!0,record:u,handover:u,isCorrection:!1}}function Sn(t){if(!t)return"No handover record provided.";let a=["🤝 SHAHDARA ISP — CASH HANDOVER AUDIT",`Date: ${t.date} PKT`,`Collector / Handler: ${t.collectorName}`,`Handed Over To: ${t.handedOverTo||"Owner"}`,`Timestamp: ${t.handedOverAt||new Date().toISOString()}`,"-----------------------------------------",`• Expected Cash: PKR ${Number(t.expectedCash||0).toLocaleString()}`,`• Physical Counted: PKR ${Number(t.countedCash||0).toLocaleString()}`,`• Variance:      ${t.variance>=0?"+":""}PKR ${Number(t.variance||0).toLocaleString()} [${(t.status||"balanced").toUpperCase()}]`,t.notes?`• Notes: ${t.notes}`:null].filter(Boolean);return t.denominationCount&&(a.push("","[ DENOMINATION COUNT ]"),a.push(..._e(t.denominationCount).split(`
`))),Array.isArray(t.corrections)&&t.corrections.length>0&&(a.push("","[ AUDITED CORRECTION HISTORY ]"),t.corrections.forEach((e,n)=>{a.push(`${n+1}. At ${e.timestamp}: was PKR ${Number(e.previousCountedCash).toLocaleString()} (var: ${e.previousVariance}), corrected to PKR ${Number(e.newCountedCash).toLocaleString()} (var: ${e.newVariance})`),a.push(`   Reason: ${e.reason} · By: ${e.editedBy||"Owner"}`)})),a.push("-----------------------------------------","Tamper-Resistant Local Register · Shahdara ISP"),a.join(`
`)}function wn(t){if(!t)return"";let a=t.variance===0?"برابر / متوازن (Balanced)":t.variance<0?`کمی / شارٹیج (-PKR ${Math.abs(t.variance).toLocaleString()})`:`اضافی / سرپلس (+PKR ${t.variance.toLocaleString()})`,e=["*🤝 شاہدرہ آئی ایس پی — یومیہ کیش ہینڈ اوور و تصدیق*","*SHAHDARA ISP — CASH HANDOVER AUDIT*",`📅 تاریخ / Date: *${t.date} PKT*`,`👤 وصول کنندہ / Collector: *${t.collectorName}*`,`🏢 وصول شدہ برائے / Handed Over To: *${t.handedOverTo||"Owner"}*`,"━━━━━━━━━━━━━━━━━━━━━━",`• متوقع نقد کیش / Expected: *PKR ${Number(t.expectedCash||0).toLocaleString()}*`,`• گن کر وصول کیش / Counted: *PKR ${Number(t.countedCash||0).toLocaleString()}*`,`• فرق و پڑتال / Variance: *${a}*`,t.notes?`• تفصیلات / Notes: ${t.notes}`:null,`⏰ وقت تصدیق / Time: ${t.handedOverAt||""}`].filter(Boolean);return Array.isArray(t.corrections)&&t.corrections.length>0&&(e.push("","*📝 آڈٹ لاگ برائے درستگی / Correction Audit:*"),t.corrections.forEach((n,i)=>{e.push(`${i+1}. ${n.timestamp}: Counted PKR ${n.newCountedCash} (وجہ: ${n.reason})`)})),e.push("━━━━━━━━━━━━━━━━━━━━━━","_محفوظ آف لائن تصدیق · شاہدرہ نیٹ ورک_"),e.join(`
`)}function An(t,{title:a="Cash Handover Audit"}={}){return t?`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${g(a)} - ${g(t.date)}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: monospace, sans-serif; font-size: 11px; color: #000; padding: 4px; margin: 0 auto; max-width: 320px; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .bold { font-weight: bold; }
    .divider { border-top: 1px dashed #000; margin: 6px 0; }
    .row { display: flex; justify-content: space-between; margin: 3px 0; }
  </style>
</head>
<body>
  <div class="text-center bold" style="font-size: 14px;">SHAHDARA ISP NETWORK</div>
  <div class="text-center bold" style="font-size: 12px;">DAILY CASH HANDOVER SLIP</div>
  <div class="text-center" style="font-size: 9px; color: #475569;">(80mm thermal / A4 Register Statement)</div>
  <div class="divider"></div>
  <div class="row"><span>Date:</span><span class="bold">${g(t.date)}</span></div>
  <div class="row"><span>Collector:</span><span class="bold">${g(t.collectorName)}</span></div>
  <div class="row"><span>Received By:</span><span>${g(t.handedOverTo||"Owner")}</span></div>
  <div class="row"><span>Timestamp:</span><span>${g(t.handedOverAt?t.handedOverAt.slice(0,19).replace("T"," "):"")}</span></div>
  <div class="divider"></div>
  <div class="row"><span>Expected Cash:</span><span class="bold">PKR ${Number(t.expectedCash||0).toLocaleString()}</span></div>
  <div class="row"><span>Counted Cash:</span><span class="bold">PKR ${Number(t.countedCash||0).toLocaleString()}</span></div>
  <div class="row" style="font-size: 12px;"><span>Variance:</span><span class="bold">${t.variance>=0?"+":""}PKR ${Number(t.variance||0).toLocaleString()} (${g(t.status||"balanced")})</span></div>
  ${t.notes?`<div class="divider"></div><div><strong>Notes:</strong> ${g(t.notes)}</div>`:""}
  <div class="divider"></div>
  <div style="margin-top: 24px; display: flex; justify-content: space-between; font-size: 10px;">
    <div>Collector Signature: ____________</div>
    <div>Receiver Signature: ____________</div>
  </div>
  <div class="text-center" style="font-size: 9px; margin-top: 15px; color: #555;">Audited Local Closing · Non-Repudiable Entry</div>
</body>
</html>`:"<p>No handover record provided.</p>"}function sa(t,{referenceDate:a=new Date,onToast:e,onHandoverSaved:n}={}){let i=document.getElementById("dailyClosingModal");if(!i)return null;let o=document.getElementById("dailyClosingDateInput"),d=document.getElementById("dailyClosingPrevDateBtn"),h=document.getElementById("dailyClosingNextDateBtn"),c=document.getElementById("dailyClosingTodayDateBtn"),m=document.getElementById("dcKpiTotal"),x=document.getElementById("dcKpiCount"),A=document.getElementById("dcKpiCash"),u=document.getElementById("dcKpiDigital"),l=document.getElementById("dcKpiExpenses"),E=document.getElementById("dcKpiNetCash"),f=document.getElementById("dcKpiNetBalance"),S=document.getElementById("dcKpiAttainment"),q=document.getElementById("dailyClosingSvgContainer"),P=document.getElementById("dailyClosingShopsTableBody"),_=document.getElementById("dailyClosingExpensesTableBody"),F=document.getElementById("dailyClosingReceiptsTableBody"),M=document.getElementById("dailyClosingReceiptsEmpty"),O=document.getElementById("dailyClosingExpensesEmpty"),U="customerNumber",T=!0,k="",W=document.getElementById("dailyClosingReceiptsSearch"),ht=document.getElementById("dailyClosingReceiptsCount"),bt=document.getElementById("resetDailyClosingReceiptsBtn"),ft=i&&typeof i.querySelectorAll=="function"?i.querySelectorAll("th[data-sort-dcr]"):[],xt=document.getElementById("dcCopySlipBtn"),Et=document.getElementById("dcShareWhatsAppBtn"),ct=document.getElementById("dcPrintA4Btn"),$t=document.getElementById("dcPrintPosBtn"),ot=document.getElementById("dcExportCsvBtn"),H=document.getElementById("handoverCollectorSelect"),gt=document.getElementById("handoverExpectedCashDisplay"),Q=document.getElementById("handoverCountedCashInput"),$=document.getElementById("handoverVarianceBadge"),Y=document.getElementById("handoverToInput"),at=document.getElementById("handoverNotesInput"),dt=document.getElementById("handoverStatusBanner"),kt=document.getElementById("handoverCorrectionWrap"),pt=document.getElementById("handoverCorrectionReasonInput"),ut=document.getElementById("recordHandoverBtn"),b=document.getElementById("copyHandoverSlipBtn"),C=document.getElementById("shareHandoverWhatsAppBtn"),et=document.getElementById("printHandoverSlipBtn"),I=document.getElementById("closeDailyClosingModalBtn"),Z=document.getElementById("closeDailyClosingSecondaryBtn"),tt=document.getElementById("openDailyClosingModalBtn"),J=document.getElementById("quickActionDailyClosing"),D=o&&o.value?o.value:St(a);function G(){let v=typeof t=="function"?t():{},y=wt(v,new Date,{selectedDate:D});if(o&&(o.value=D),m&&(m.textContent=s(y.todayCollected)),x&&(x.textContent=`${y.todayCount} Receipts`),A&&(A.textContent=`${s(y.cashCollected)} (${y.cashSharePct}%)`),u&&(u.textContent=`${s(y.digitalCollected)} (${y.digitalSharePct}%)`),l&&(l.textContent=`-${s(y.todayExpenses)}`),E&&(E.textContent=s(y.netCashInHand),E.style.color=y.netCashInHand>=0?"#0e5b4d":"#b91c1c"),f&&(f.textContent=s(y.netDayBalance)),S&&(S.textContent=`${y.targetAttainment}% (${y.statusLabel})`),q&&(q.innerHTML=bn(y)),P&&(y.shops.length>0?P.innerHTML=y.shops.map(V=>`
          <tr>
            <td style="padding: 8px 10px; font-weight: 600;">${g(V.name)}</td>
            <td style="padding: 8px 10px; text-align: center;">
              <span class="badge ${V.isCash?"badge-cash":"badge-digital"}" style="padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; background: ${V.isCash?"#dcfce7":"#dbeafe"}; color: ${V.isCash?"#166534":"#1e40af"};">
                ${V.isCash?"Physical Cash":"Digital/Bank"}
              </span>
            </td>
            <td style="padding: 8px 10px; text-align: right;">${V.count}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700;">${g(s(V.amount))}</td>
            <td style="padding: 8px 10px; text-align: right; color: var(--muted);">${V.percent}%</td>
          </tr>
        `).join(""):P.innerHTML=`<tr><td colspan="5" class="dash-empty-cell dash-empty-cell-muted">No collections recorded on ${g(D)}.</td></tr>`),_&&(y.expensesList.length>0?(O&&(O.hidden=!0),_.innerHTML=y.expensesList.map(V=>`
          <tr>
            <td style="padding: 8px 10px; font-weight: 600; color: var(--ds-danger);">${g(V.category)}</td>
            <td style="padding: 8px 10px;">${g(V.notes||"-")}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: var(--ds-danger);">${g(s(V.amount))}</td>
          </tr>
        `).join("")):(O&&(O.hidden=!1),_.innerHTML="")),F){let V=xn(y.receipts,k),Bt=$n(V,U,T);if(ht&&(y.receipts.length===0?ht.textContent="0 Receipts":k?ht.textContent=`${V.length} of ${y.receipts.length} Receipts`:ht.textContent=`${y.receipts.length} Receipts`),bt&&(bt.style.display=k?"inline-block":"none"),ft&&ft.length&&ft.forEach(X=>{let Dt=X.getAttribute("data-sort-dcr"),mt=X.querySelector(".sort-indicator");Dt===U?(X.setAttribute("aria-sort",T?"ascending":"descending"),mt&&(mt.textContent=T?"▲":"▼")):(X.setAttribute("aria-sort","none"),mt&&(mt.textContent="⇅"))}),Bt.length>0)M&&(M.hidden=!0),F.innerHTML=Bt.map(X=>`
          <tr>
            <td style="padding: 8px 10px; font-family: monospace;">#${X.customerNumber}</td>
            <td style="padding: 8px 10px; font-weight: 600;">${g(X.customerName)}</td>
            <td style="padding: 8px 10px; color: var(--muted);">${g(X.mohalla)}</td>
            <td style="padding: 8px 10px; font-family: monospace;">${g(X.billMonth)}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: var(--green);">${g(s(X.amount))}</td>
            <td style="padding: 8px 10px;">
              <span class="badge ${X.isCash?"badge-cash":"badge-digital"}" style="padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; background: ${X.isCash?"#dcfce7":"#dbeafe"}; color: ${X.isCash?"#166534":"#1e40af"};">
                ${g(X.method)}
              </span>
            </td>
            <td style="padding: 8px 10px; color: var(--muted);">${g(X.paidBy||"-")}</td>
          </tr>
        `).join("");else{if(M)if(M.hidden=!1,y.receipts.length>0){M.innerHTML=`No receipts matching &ldquo;<strong>${g(k)}</strong>&rdquo; on this date. <button type="button" id="dailyClosingReceiptsClearInlineBtn" class="link-btn" style="background:none; border:none; color:var(--green); text-decoration:underline; cursor:pointer; font-size:11px; padding:0; margin-left:4px;">Clear search</button>`;let X=document.getElementById("dailyClosingReceiptsClearInlineBtn");X&&X.addEventListener("click",()=>{k="",W&&(W.value=""),G(),W&&W.focus()})}else M.textContent="No customer receipts recorded for this date.";F.innerHTML=""}}let w=H&&H.value||"All Physical Cash / General Till",N=Qt(v,D,w);if(H){let V=H.value,Bt=N.availableCollectors||["All Physical Cash / General Till"],X=Array.from(H.options||[]).map(Dt=>Dt.value);Bt.join("|")!==X.join("|")&&(H.innerHTML="",Bt.forEach(Dt=>{let mt=document.createElement("option");mt.value=Dt,mt.textContent=Dt,Dt===V&&(mt.selected=!0),H.appendChild(mt)}))}gt&&(gt.textContent=s(N.expectedCash));let K=H&&H.value||w,L=It(void 0,D).find(V=>V.collectorName===K);if(L){if(Q&&document.activeElement!==Q&&(Q.value=L.countedCash),Y&&document.activeElement!==Y&&(Y.value=L.handedOverTo||"Owner"),at&&document.activeElement!==at&&(at.value=L.notes||""),dt){dt.hidden=!1;let V=Array.isArray(L.corrections)?L.corrections.length:0;dt.innerHTML=`
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
            <span>🔒 <strong>Signed Off:</strong> ${g(L.handedOverAt?L.handedOverAt.slice(0,16).replace("T"," "):"")} to <strong>${g(L.handedOverTo||"Owner")}</strong></span>
            <span class="badge" style="background: ${L.status==="balanced"?"#dcfce7":L.status==="surplus"?"#e0f2fe":"#fee2e2"}; color: ${L.status==="balanced"?"#166534":L.status==="surplus"?"#0369a1":"#991b1b"}; font-weight: 700; padding: 2px 6px; border-radius: 4px;">
              Variance: ${L.variance>=0?"+":""}${g(s(L.variance))} (${g(L.status)})
            </span>
          </div>
          ${V>0?`<div style="font-size: 11px; color: var(--muted); margin-top: 4px;">📝 ${V} Audited Correction(s) logged on this handover.</div>`:""}
        `}kt&&(kt.hidden=!1),ut&&(ut.textContent="Record Handover Correction (Audited)")}else dt&&(dt.hidden=!0),kt&&(kt.hidden=!0),ut&&(ut.textContent="Sign Off & Record Handover");let _t=Number(Q?.value||0),Ut=Number(N.expectedCash||0),zt=Math.round((_t-Ut)*100)/100;$&&(zt===0?($.textContent="PKR 0 (Exact Match / متوازن)",$.style.background="#dcfce7",$.style.color="#166534"):zt<0?($.textContent=`-PKR ${Math.abs(zt).toLocaleString()} (Shortage / کیش کم ہے)`,$.style.background="#fee2e2",$.style.color="#991b1b"):($.textContent=`+PKR ${zt.toLocaleString()} (Surplus / کیش زیادہ ہے)`,$.style.background="#e0f2fe",$.style.color="#0369a1"))}function nt(){D=St(new Date),k="",W&&(W.value=""),G(),typeof i.showModal=="function"?i.showModal():i.setAttribute("open","")}function lt(){typeof i.close=="function"?i.close():i.removeAttribute("open")}return I&&I.addEventListener("click",lt),Z&&Z.addEventListener("click",lt),tt&&tt.addEventListener("click",nt),J&&J.addEventListener("click",nt),i.addEventListener("click",v=>{v.target===i&&lt()}),o&&o.addEventListener("change",()=>{o.value&&(D=o.value,G())}),d&&d.addEventListener("click",()=>{let v=new Date(`${D}T12:00:00+05:00`);v.setDate(v.getDate()-1),D=St(v),G()}),h&&h.addEventListener("click",()=>{let v=new Date(`${D}T12:00:00+05:00`);v.setDate(v.getDate()+1),D=St(v),G()}),c&&c.addEventListener("click",()=>{D=St(new Date),G()}),xt&&xt.addEventListener("click",async()=>{let v=typeof t=="function"?t():{},y=Je(v,new Date,{selectedDate:D});try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(y),e&&e("Daily closing slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),Et&&Et.addEventListener("click",()=>{let v=typeof t=="function"?t():{},y=yn(v,new Date,{selectedDate:D}),w=encodeURIComponent(y);window.open(`https://wa.me/?text=${w}`,"_blank"),e&&e("Opened WhatsApp daily closing briefing draft.")}),ct&&ct.addEventListener("click",()=>{let v=typeof t=="function"?t():{},y=wt(v,new Date,{selectedDate:D}),w=Ze(y,{format:"a4"}),N=window.open("","_blank");N&&(N.document.open(),N.document.write(w),N.document.close(),N.focus(),N.print())}),$t&&$t.addEventListener("click",()=>{let v=typeof t=="function"?t():{},y=wt(v,new Date,{selectedDate:D}),w=Ze(y,{format:"pos"}),N=window.open("","_blank");N&&(N.document.open(),N.document.write(w),N.document.close(),N.focus(),N.print())}),ot&&ot.addEventListener("click",()=>{let v=typeof t=="function"?t():{},y=wt(v,new Date,{selectedDate:D}),w=Cn(y),N=new Blob([w],{type:"text/csv;charset=utf-8;"}),K=URL.createObjectURL(N),z=document.createElement("a");z.href=K,z.download=`shahdara_daily_closing_${D}.csv`,document.body.appendChild(z),z.click(),document.body.removeChild(z),URL.revokeObjectURL(K),e&&e(`Exported daily closing CSV for ${D}`)}),W&&W.addEventListener("input",()=>{k=W.value||"",G()}),bt&&bt.addEventListener("click",()=>{k="",W&&(W.value=""),G(),W&&W.focus()}),ft&&ft.length&&ft.forEach(v=>{let y=()=>{let w=v.getAttribute("data-sort-dcr");w&&(U===w?T=!T:(U=w,T=w!=="amount"),G())};v.addEventListener("click",y),v.addEventListener("keydown",w=>{(w.key==="Enter"||w.key===" ")&&(w.preventDefault(),y())})}),H&&H.addEventListener("change",()=>{G()}),Q&&Q.addEventListener("input",()=>{let v=typeof t=="function"?t():{},y=H&&H.value||"All Physical Cash / General Till",w=Qt(v,D,y),N=Number(Q.value||0),K=Number(w.expectedCash||0),z=Math.round((N-K)*100)/100;$&&(z===0?($.textContent="PKR 0 (Exact Match / متوازن)",$.style.background="#dcfce7",$.style.color="#166534"):z<0?($.textContent=`-PKR ${Math.abs(z).toLocaleString()} (Shortage / کیش کم ہے)`,$.style.background="#fee2e2",$.style.color="#991b1b"):($.textContent=`+PKR ${z.toLocaleString()} (Surplus / کیش زیادہ ہے)`,$.style.background="#e0f2fe",$.style.color="#0369a1"))}),ut&&ut.addEventListener("click",()=>{let v=typeof t=="function"?t():{},y=H&&H.value||"All Physical Cash / General Till",w=Qt(v,D,y),N=Number(Q?.value||0),z=!!It(void 0,D).find(Ut=>Ut.collectorName===y),L=pt?pt.value.trim():"";if(z&&!L){e&&e("Please enter a correction reason before updating signed-off handover."),pt&&pt.focus();return}let _t=vn({date:D,collectorName:y,expectedCash:w.expectedCash,countedCash:N,handedOverTo:Y?Y.value.trim():"Owner",notes:at?at.value.trim():"",correctionReason:L,isCorrection:z});if(!_t.success)e&&e(_t.error||"Failed to record handover.");else{pt&&(pt.value=""),e&&e(_t.isCorrection?"Handover correction recorded and audited.":"Handover signed off successfully!"),G();try{typeof n=="function"&&n(_t)}catch{}}}),b&&b.addEventListener("click",async()=>{let v=H?H.value:"All Physical Cash / General Till",y=It(void 0,D),w=y.find(K=>K.collectorName===v)||y[0];if(!w){e&&e("No saved handover record to copy.");return}let N=Sn(w);try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(N),e&&e("Cash handover slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),C&&C.addEventListener("click",()=>{let v=H?H.value:"All Physical Cash / General Till",y=It(void 0,D),w=y.find(z=>z.collectorName===v)||y[0];if(!w){e&&e("No saved handover record to share.");return}let N=wn(w),K=encodeURIComponent(N);window.open(`https://wa.me/?text=${K}`,"_blank"),e&&e("Opened WhatsApp cash handover briefing draft.")}),et&&et.addEventListener("click",()=>{let v=H?H.value:"All Physical Cash / General Till",y=It(void 0,D),w=y.find(z=>z.collectorName===v)||y[0];if(!w){e&&e("No saved handover record to print.");return}let N=An(w),K=window.open("","_blank");K&&(K.document.open(),K.document.write(N),K.document.close(),K.focus(),K.print())}),{open:nt,close:lt,render:G}}var En=/^\d{4}-\d{2}$/,Dn=864e5,Nn=[31,28,31,30,31,30,31,31,30,31,30,31];function ae(t){return String(t).replace(/[۰-۹٠-٩０-９]/g,a=>{let e=a.charCodeAt(0);return e>=1776&&e<=1785?String(e-1776):e>=1632&&e<=1641?String(e-1632):String(e-65296)})}function Kt(t){if(typeof t!="string")return"";let a=ae(t.trim()),e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e)return"";let n=Number(e[1]),i=Number(e[2]),o=Number(e[3]);if(n<1||i<1||i>12)return"";let d=n%4===0&&n%100!==0||n%400===0,h=i===2&&d?29:Nn[i-1];return o>=1&&o<=h?a:""}function kn(t){if(typeof t!="string")return"";let a=ae(t.trim());if(!En.test(a))return"";let e=Number(a.slice(5,7));return Number(a.slice(0,4))>=1&&e>=1&&e<=12?a:""}function At(t){if(typeof t=="number")return Number.isFinite(t)&&Math.abs(t)<=Number.MAX_SAFE_INTEGER?t:null;if(typeof t!="string")return null;let a=ae(t.trim()).replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)&&Math.abs(e)<=Number.MAX_SAFE_INTEGER?e:null}function Qe(t){return Mt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim().toLowerCase()}function _n(t){return Mt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim()}function tn(t,a){let e=Kt(t),n=Kt(a);if(!e||!n)return null;let i=Date.parse(`${e}T00:00:00Z`),o=Date.parse(`${n}T00:00:00Z`);return!Number.isFinite(i)||!Number.isFinite(o)?null:Math.round((i-o)/Dn)}function en(t){return Math.round(t*10)/10}function Tn(t){let a=At(t);return a===null?0:a}function st(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function nn(t,a,e,n=new Date){let i=n instanceof Date&&!Number.isNaN(n.getTime())?n:new Date,o=me(i),d=kn(e)||o.slice(0,7),h=xe(Array.isArray(a)?a:[]),c=be(t,h,i),m=new Map(c.map(f=>[Qe(f.shop),Tn(f.unsettled)])),x=new Map,A=f=>{let S=Qe(f);return S?(x.has(S)||x.set(S,{shop:_n(f),collected:0,sharePct:null,unsettled:m.get(S)??0,oldestUnsettledDate:null,oldestUnsettledDays:null,unsettledWarning:!1,avgSettlementLagDays:null,settlementsInMonth:0,lagSamples:0}),x.get(S)):null};for(let f of c)A(f.shop);for(let f of Ce(t)){let S=A(f.shop);if(!S)continue;let q=Kt(f.date),P=At(f.amount);q&&q.slice(0,7)===d&&P!==null&&P!==0&&(S.collected+=P);let _=At(f.remaining);_!==null&&_>0&&q&&q<=o&&(!S.oldestUnsettledDate||q<S.oldestUnsettledDate)&&(S.oldestUnsettledDate=q)}let u=new Set;for(let f of h){if(!f||typeof f.shop!="string"||!f.shop)continue;let S=Kt(f.date);if(!S||S.slice(0,7)!==d)continue;let q=typeof f.id=="string"?f.id.trim().toLowerCase():"";if(q){if(u.has(q))continue;u.add(q)}let P=A(f.shop);if(!P)continue;P.settlementsInMonth+=1;let _=P._lagSum||0,F=P.lagSamples,M=new Set;for(let O of Array.isArray(f.allocations)?f.allocations:[]){let U=O?`${String(O.paymentId??"").trim().toLowerCase()}|${Kt(O.date)}|${At(O.amount)}`:"";if(U){if(M.has(U))continue;M.add(U)}let T=tn(S,O&&O.date);T===null||T<0||(_+=T,F+=1)}P._lagSum=_,P.lagSamples=F}let l=[...x.values()],E=l.reduce((f,S)=>f+S.collected,0);for(let f of l){if(f.sharePct=E>0?en(f.collected/E*100):null,f.oldestUnsettledDate){let S=tn(o,f.oldestUnsettledDate);f.oldestUnsettledDays=S===null?null:Math.max(0,S)}f.unsettledWarning=f.oldestUnsettledDays!==null&&f.oldestUnsettledDays>7,f.avgSettlementLagDays=f.lagSamples>0?en((f._lagSum||0)/f.lagSamples):null,delete f._lagSum}return l.sort((f,S)=>S.collected-f.collected||String(f.shop).localeCompare(String(S.shop))),{month:d,today:o,totalCollected:E,shops:l}}function an(t,a=null){let e=st(p("shopscore_title",a)),n=t&&Array.isArray(t.shops)?t.shops:[];if(n.length===0)return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><p>${st(p("shopscore_empty",a))}</p></article>`;let i=n.map(o=>{let d=m=>{let x=At(m);return x===null||x<0?"—":st(p("shopscore_days",a,{count:x}))},h=At(o.sharePct),c=h===null?"—":`${st(String(Math.min(100,Math.max(0,h))))}%`;return`
      <article class="shop-scorecard-card${o.unsettledWarning===!0?" shop-scorecard-card-warn":""}">
        <h4>${st(o.shop)}</h4>
        <p><span>${st(p("shopscore_collected",a))}</span><strong>${st(Wt(At(o.collected)))}</strong></p>
        <p><span>${st(p("shopscore_share",a))}</span><strong>${c}</strong></p>
        <p><span>${st(p("shopscore_unsettled",a))}</span><strong>${st(Wt(At(o.unsettled)))}</strong></p>
        <p><span>${st(p("shopscore_oldest",a))}</span><strong>${d(o.oldestUnsettledDays)}</strong></p>
        <p><span>${st(p("shopscore_lag",a))}</span><strong>${d(o.avgSettlementLagDays)}</strong></p>
        ${o.unsettledWarning===!0?`<p class="shop-scorecard-warn">⚠️ ${st(p("shopscore_warn",a))}</p>`:""}
      </article>`}).join("");return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><div class="shop-scorecard-cards">${i}</div><p class="shop-scorecard-note">${st(p("shopscore_note",a))}</p></article>`}var qt=/^\d{4}-\d{2}$/,In=/nayapay|bandwidth|upstream|field/i;var Pn="Direct Cash",Bn={"۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9","٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9"};function on(t){return typeof t=="string"?t.replace(/[۰-۹٠-٩]/g,a=>Bn[a]):t}function Pt(t){if(typeof t=="number")return Number.isFinite(t)?t:null;if(typeof t!="string")return null;let a=on(t).trim().replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?e:null}function se(t){return t===!0||t===1?!0:typeof t=="string"?["true","yes","1","voided","archived","deleted"].includes(t.trim().toLowerCase()):!1}function Rn(t){if(!t||typeof t!="object")return!1;if(se(t.voided)||se(t.archived)||se(t.deleted))return!0;let a=typeof t.status=="string"?t.status.trim().toLowerCase():"";return["voided","void","archived","deleted","cancelled","canceled"].includes(a)}function ln(t){if(typeof t!="string")return"";let a=on(t).trim(),e=a.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!e)return"";let n=Number(e[1]),i=Number(e[2]),o=Number(e[3]),d=new Date(Date.UTC(n,i-1,o));return d.getUTCFullYear()===n&&d.getUTCMonth()===i-1&&d.getUTCDate()===o?a:""}function sn(t){return String(t??"").replace(/[\r\n\u2028\u2029]+/g," ").replace(/\s+/g," ").trim()}function rn(t){let a=ln(t);return a?a.slice(0,7):""}function Mn(t){let a=ye(t?.method,t?.paidBy);return a?{channel:a,kind:"shop"}:ve(t?.method)?{channel:Se(t?.method),kind:"wallet"}:{channel:Pn,kind:"cash"}}function Ln(t,a){let e=new Map;for(let{payment:c}of Vt(t)){if(!c||typeof c!="object"||rn(c.date)!==a)continue;let{channel:m,kind:x}=Mn(c),A=`${x}:${m}`,u=Pt(c.amount);if(u===null||u<=0)continue;let l=e.get(A)??{channel:m,kind:x,amount:0,count:0};l.amount+=u,l.count+=1,e.set(A,l)}let n=[...e.values()],i=n.filter(c=>c.kind==="cash"),o=n.filter(c=>c.kind==="shop").sort((c,m)=>m.amount-c.amount||c.channel.localeCompare(m.channel)),d=$e.map(c=>e.get(`wallet:${c}`)).filter(Boolean),h=[...i,...o,...d];for(let c of n)h.includes(c)||h.push(c);return h.map(c=>({channel:c.channel,kind:c.kind,amount:R(c.amount),count:c.count}))}function Gt(t){let a=Pt(t);return a!==null&&a>0?a:0}function On(t,a){let e=0,n=0,i=0,o=0,d=Array.isArray(t?.customers)?t.customers:[];for(let h of d){let c=Array.isArray(h?.bills)?h.bills:[];for(let m of c)!m||m.month!==a||(e+=Gt(m.concessionAmount),n+=Gt(m.referralCreditAmount),i+=Gt(m.depositOffsetAmount),o+=Gt(m.feederHostCreditAmount))}return{concessionsTotal:R(e),referralCreditsTotal:R(n),depositOffsetsTotal:R(i),feederHostCreditsTotal:R(o)}}function ie(t){let a=t?.nonCashAdjustments??{};return{concessionsTotal:R(a.concessionsTotal),referralCreditsTotal:R(a.referralCreditsTotal),depositOffsetsTotal:R(a.depositOffsetsTotal),feederHostCreditsTotal:R(a.feederHostCreditsTotal)}}function le(t){return t.concessionsTotal+t.referralCreditsTotal+t.depositOffsetsTotal+t.feederHostCreditsTotal}function Hn(t,a){let e=0,n=0,i=0;for(let{payment:o}of Vt(t)){if(!o||typeof o!="object"||rn(o.date)!==a||Rt(o))continue;let d=He(o),h=Pt(o.amount),c=h===null?0:Math.round(h*100);n+=d,e+=Math.max(0,c-d),d>0&&(i+=1)}return{billCollections:R(e/100),ticketChargesCollected:R(n/100),ticketChargeReceiptCount:i}}function Kn(t,a){let e=0,n=0;for(let i of De(t)){if(i.billingType!=="billed"||i.status!=="Resolved"||!(i.billedAmount>0))continue;let o=String(i.resolvedAt||"").slice(0,7);if(!(!qt.test(o)||o>a)){if(i.chargePaid){let d=String(i.chargePaidAt||"").slice(0,7);if(!qt.test(d)||d<=a)continue}e+=i.billedAmount,n+=1}}return{ticketChargesPending:R(e),ticketChargesPendingCount:n}}function r(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function R(t){let a=Number(t||0);return Number.isFinite(a)?Math.round(a):0}function oe(t){if(!qt.test(String(t||"")))return"—";try{return new Intl.DateTimeFormat(void 0,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(`${t}-01T00:00:00Z`))}catch{return String(t)}}function qn(t,a,e={}){let n=qt.test(String(a||""))?String(a):"",i=Array.isArray(e.complaints)?e.complaints:[],o=Array.isArray(e.settlements)?e.settlements:[],d=Array.isArray(e.tickets)?e.tickets:[],h=Array.isArray(e.roznamchaDays)?e.roznamchaDays:[],c=e.notes&&typeof e.notes=="object"?e.notes:{},m=e.savedSnapshot&&typeof e.savedSnapshot=="object"?e.savedSnapshot:null,x=e.referenceDate instanceof Date?e.referenceDate:new Date;if(!n)return{month:"",validMonth:!1,collected:0,receiptCount:0,pendingArrears:0,arrearsBillCount:0,arrearsCutoff:"",arrearsPartial:!1,shopSettled:0,shopSettledCount:0,shopSettledByShop:[],collectionChannels:[],closingCashInHand:null,nonCashAdjustments:{concessionsTotal:0,referralCreditsTotal:0,depositOffsetsTotal:0,feederHostCreditsTotal:0},billCollections:0,ticketChargesCollected:0,ticketChargeReceiptCount:0,ticketChargesPending:0,ticketChargesPendingCount:0,expenses:0,expenseCount:0,expenseCategories:[],bandwidthFieldExpenses:0,profit:0,isLoss:!1,nasirShare:0,aqibShare:0,installationNet:0,installationSurplus:0,installationSubsidy:0,installationCount:0,installationRecordedCount:0,installationPartial:!1,installationCapexIncluded:!1,distributableProfit:0,totalComplaints:0,totalDowntime:0,areaOutageComplaints:0,areaOutageDowntime:0,topCauses:[],savedSnapshot:null,note:"",badDebtWrittenOff:0,badDebtCustomerCount:0};let u=de(t,n,x).summary||{},l=fe(t?.customers,n),E=e.includeInstallationCapexInSplit===!0,f=R(u.profit),S=E?f-R(l.subsidy):f,q=E?S>0?Math.round(S*ce):0:R(u.share),P=pe(e.charityReservePct),_=P>0?he(S,P):null,F=_?_.shareEach:q,M=Array.isArray(u.categoryBreakdown)?u.categoryBreakdown:[],O=M.filter($=>In.test(String($.category||""))).reduce(($,Y)=>$+R(Y.amount),0),U=re(t,n,x),T=new Set,k=o.filter($=>{if(!$||typeof $!="object"||Rn($))return!1;let Y=ln($.date);if(!Y||Y.slice(0,7)!==n)return!1;let at=Pt($.amount);if(at===null||at<=0)return!1;let dt=typeof $.id=="string"?$.id.trim():"";if(dt){if(T.has(dt))return!1;T.add(dt)}return!0}),W=new Map;for(let $ of k){let Y=Mt(String($.shop||""))||"Unknown shop",at=W.get(Y)??{shop:Y,amount:0,count:0};at.amount+=R(Pt($.amount)),at.count+=1,W.set(Y,at)}let ht=[...W.values()].sort(($,Y)=>Y.amount-$.amount),bt=Ln(t,n),ft=On(t,n),xt=Hn(t,n),Et=Kn(d,n),ct=Ee(t,h,n,o),$t=ct?{balance:R(ct.balance),monthEndDate:ct.monthEndDate,lastClosedDate:ct.lastClosedDate,monthEndClosed:ct.monthEndClosed===!0}:null,ot=e.badDebt&&typeof e.badDebt=="object"?e.badDebt:{},H=R(Number.isFinite(Number(ot.activeTotal))?Number(ot.activeTotal):0),gt=Number.isSafeInteger(Number(ot.activeCount))&&Number(ot.activeCount)>0?Number(ot.activeCount):0,Q=ze(i,n);return{month:n,validMonth:!0,collected:R(u.revenue),receiptCount:Number(u.receiptCount||0),pendingArrears:R(U.total),arrearsBillCount:Number(U.billCount||0),arrearsCutoff:String(U.cutoff||""),arrearsPartial:U.partial===!0,shopSettled:k.reduce(($,Y)=>$+R(Pt(Y.amount)),0),shopSettledCount:k.length,shopSettledByShop:ht,collectionChannels:bt,closingCashInHand:$t,nonCashAdjustments:ft,billCollections:xt.billCollections,ticketChargesCollected:xt.ticketChargesCollected,ticketChargeReceiptCount:xt.ticketChargeReceiptCount,ticketChargesPending:Et.ticketChargesPending,ticketChargesPendingCount:Et.ticketChargesPendingCount,expenses:R(u.expenses),expenseCount:Number(u.expenseCount||0),expenseCategories:M,bandwidthFieldExpenses:O,profit:f,isLoss:u.isLoss===!0,nasirShare:F,aqibShare:F,..._&&_.charityReserve>0?{charityReservePct:_.charityReservePct,charityReserve:_.charityReserve}:{},installationNet:R(l.net),installationSurplus:R(l.surplus),installationSubsidy:R(l.subsidy),installationCount:l.installCount,installationRecordedCount:l.recordedCount,installationPartial:l.hasPartial===!0,installationCapexIncluded:E,distributableProfit:_&&_.charityReserve>0?_.distributableProfit:S,totalComplaints:Number(Q.totalComplaints||0),totalDowntime:Number(Q.totalDowntime||0),areaOutageComplaints:Number(Q.areaOutageComplaints||0),areaOutageDowntime:Number(Q.areaOutageDowntime||0),topCauses:(Array.isArray(Q.byCause)?Q.byCause:[]).filter($=>Number($.incidents||0)>0).map($=>({category:$.category,incidents:$.incidents,totalDowntime:$.totalDowntime})),badDebtWrittenOff:H,badDebtCustomerCount:gt,savedSnapshot:m&&m.month===n?{savedAt:String(m.savedAt||""),collection:R(m.collection),pending:R(m.pending),profit:R(m.profit)}:null,note:Pe(c,n)}}function zn(t){if(!t||!t.validMonth)return"Owner Khata Closing: koi mahina muntakhib nahi.";let a=[`📕 Owner Khata Closing — ${oe(t.month)}`,`Total Bills Collected: ${s(t.collected)} (${t.receiptCount} receipts)`,`Pending Arrears: ${s(t.pendingArrears)}`,`Shop Cash Settled: ${s(t.shopSettled)} (${t.shopSettledCount} handovers)`,`Expenses: ${s(t.expenses)} (${t.expenseCount} entries)`,`NayaPay Bandwidth + Field Expenses: ${s(t.bandwidthFieldExpenses)}`,`Net Profit: ${s(t.profit)}${t.isLoss?" (loss)":""}`,`Nasir share (50%): ${s(t.nasirShare)} · Aqib share (50%): ${s(t.aqibShare)}`,`Complaints: ${t.totalComplaints} · Network Offline: ${t.totalDowntime} h (zone-wide: ${t.areaOutageComplaints} faults, ${t.areaOutageDowntime} h)`];if((t.ticketChargesCollected>0||t.ticketChargesPending>0)&&a.splice(2,0,`Ticket Charges Collected: ${s(t.ticketChargesCollected)}`,`Ticket Charges Pending: ${s(t.ticketChargesPending)}`),t.charityReserve>0){let n=a.findIndex(o=>o.startsWith("Nasir share")),i=`Charity / Sadqah & Emergency Reserve (${t.charityReservePct}%): ${s(t.charityReserve)} — set aside before the 50/50 split`;n>=0?a.splice(n,0,i):a.push(i)}if(t.closingCashInHand){let n=t.closingCashInHand;a.splice(2,0,`Closing Cash-in-Hand (Roznamcha): ${s(n.balance)}${n.monthEndClosed?` · drawer band ${n.monthEndDate}`:" · expected (mahina abhi band nahi hua)"}`)}Array.isArray(t.collectionChannels)&&t.collectionChannels.length&&a.splice(2,0,`Channel Split: ${t.collectionChannels.map(n=>`${sn(n.channel)} ${s(n.amount)}`).join(" · ")}`);let e=ie(t);return le(e)>0&&a.push(`Non-Cash Adjustments: Concessions ${s(e.concessionsTotal)} · Referral Credits ${s(e.referralCreditsTotal)} · Deposit Offsets ${s(e.depositOffsetsTotal)}${e.feederHostCreditsTotal>0?` · Feeder Host Credits ${s(e.feederHostCreditsTotal)}`:""}`),t.installationCount>0&&(t.installationSubsidy>0||t.installationSurplus>0)&&(a.push(t.installationNet>=0?`Installation surplus: ${s(t.installationSurplus)}`:`Installation subsidy (borne by the ISP): ${s(t.installationSubsidy)}`),t.installationCapexIncluded&&a.push(`Distributable profit (after installation subsidy): ${s(t.distributableProfit)}`)),t.badDebtWrittenOff>0&&a.push(`Bad Debt Written Off: ${s(t.badDebtWrittenOff)} (${t.badDebtCustomerCount} customer${t.badDebtCustomerCount===1?"":"s"})`),t.note&&a.push(`Owner note: ${sn(t.note)}`),a.push("Ye report sirf khulasa hai — is se koi bill, payment ya khata tabdeel nahi hota."),a.join(`
`)}function jn(t){if(!t||!t.validMonth)return"<!doctype html><html><body><p>No month selected.</p></body></html>";let a=t.expenseCategories.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),e=t.shopSettledByShop.map(c=>`<tr><td>${r(c.shop)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),n=(Array.isArray(t.collectionChannels)?t.collectionChannels:[]).map(c=>`<tr><td>${r(c.channel)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),i=t.topCauses.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.incidents))}</td><td>${r(String(c.totalDowntime))} h</td></tr>`).join(""),o=ie(t),d=le(o)>0?`<h2>Non-cash adjustments</h2>
  <div class="pair"><span>Concessions</span><strong>${r(s(o.concessionsTotal))}</strong></div>
  <div class="pair"><span>Referral credits</span><strong>${r(s(o.referralCreditsTotal))}</strong></div>
  <div class="pair"><span>Security deposit offsets</span><strong>${r(s(o.depositOffsetsTotal))}</strong></div>${o.feederHostCreditsTotal>0?`
  <div class="pair"><span>Feeder host bijli credits</span><strong>${r(s(o.feederHostCreditsTotal))}</strong></div>`:""}`:"",h=t.installationCount>0?`
  <div class="pair"><span>${t.installationNet>=0?"Net installation surplus":"Net installation subsidy (borne by the ISP)"} (${r(String(t.installationCount))} new installation${t.installationCount===1?"":"s"})</span><strong>${r(s(Math.abs(t.installationNet)))}</strong></div>${t.installationCapexIncluded?`
  <div class="pair"><span>Distributable profit (after installation subsidy)</span><strong>${r(s(t.distributableProfit))}</strong></div>`:""}`:"";return`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Owner Khata Closing — ${r(oe(t.month))}</title><style>
    body{font-family:system-ui,Arial,sans-serif;color:#111;max-width:720px;margin:24px auto;padding:0 16px}
    h1{font-size:20px}h2{font-size:16px;margin-top:24px;border-bottom:1px solid #ccc;padding-bottom:4px}
    table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 4px;border-bottom:1px solid #eee}td:last-child,th:last-child{text-align:right}
    .pair{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #eee}.note{background:#f6f6f6;padding:12px;border-radius:8px;white-space:pre-wrap}
    .foot{color:#555;font-size:12px;margin-top:24px}
  </style></head><body>
  <h1>📕 Monthly Business &amp; Network Health Report</h1>
  <p><strong>Shahdara ISP</strong> · ${r(oe(t.month))}</p>
  <h2>Financials</h2>
  <div class="pair"><span>Total Bills Collected (${r(String(t.receiptCount))} receipts)</span><strong>${r(s(t.collected))}</strong></div>
  <div class="pair"><span>Ticket Charges Collected${t.ticketChargeReceiptCount?` (${r(String(t.ticketChargeReceiptCount))} receipts)`:""}</span><strong>${r(s(t.ticketChargesCollected))}</strong></div>
  <div class="pair"><span>Pending Arrears${t.arrearsPartial?" (month still open)":""}</span><strong>${r(s(t.pendingArrears))}</strong></div>
  <div class="pair"><span>Ticket Charges Pending (month end${t.ticketChargesPendingCount?`, ${r(String(t.ticketChargesPendingCount))} tickets`:""})</span><strong>${r(s(t.ticketChargesPending))}</strong></div>
  <div class="pair"><span>Shop Cash Settled (${r(String(t.shopSettledCount))} handovers)</span><strong>${r(s(t.shopSettled))}</strong></div>
  <div class="pair"><span>Expenses (${r(String(t.expenseCount))} entries)</span><strong>${r(s(t.expenses))}</strong></div>
  <div class="pair"><span>NayaPay Bandwidth + Field Expenses (keyword-matched)</span><strong>${r(s(t.bandwidthFieldExpenses))}</strong></div>
  <div class="pair"><span>Net Profit${t.isLoss?" (loss)":""}</span><strong>${r(s(t.profit))}</strong></div>
  ${t.charityReserve>0?`<div class="pair"><span>Charity / Sadqah &amp; Emergency Reserve (${r(String(t.charityReservePct))}% — set aside before the 50/50 split)</span><strong>${r(s(t.charityReserve))}</strong></div>`:""}
  <div class="pair"><span>Nasir share (50% of positive profit)</span><strong>${r(s(t.nasirShare))}</strong></div>
  <div class="pair"><span>Aqib share (50% of positive profit)</span><strong>${r(s(t.aqibShare))}</strong></div>${h}
  ${e?`<h2>Shop cash settled by shop</h2><table><tr><th>Shop</th><th>Handovers</th><th>Amount</th></tr>${e}</table>`:""}
  ${n?`<h2>Collections by channel</h2><table><tr><th>Channel</th><th>Receipts</th><th>Amount</th></tr>${n}</table>`:""}
  ${t.closingCashInHand?`<div class="pair"><span>Closing Cash-in-Hand (Roznamcha) — ${t.closingCashInHand.monthEndClosed?`drawer closed ${r(t.closingCashInHand.monthEndDate)}`:"expected, month-end day not closed"}</span><strong>${r(s(t.closingCashInHand.balance))}</strong></div>`:""}
  ${d}
  ${a?`<h2>Expenses by category</h2><table><tr><th>Category</th><th>Entries</th><th>Amount</th></tr>${a}</table>`:""}
  <h2>Network reliability</h2>
  <div class="pair"><span>Total Complaints</span><strong>${r(String(t.totalComplaints))}</strong></div>
  <div class="pair"><span>Total Network Offline Hours</span><strong>${r(String(t.totalDowntime))} h</strong></div>
  <div class="pair"><span>Zone-wide faults</span><strong>${r(String(t.areaOutageComplaints))} faults · ${r(String(t.areaOutageDowntime))} h</strong></div>
  ${i?`<h2>Outages by cause</h2><table><tr><th>Cause</th><th>Incidents</th><th>Hours</th></tr>${i}</table>`:""}
  ${t.savedSnapshot?`<h2>Saved monthly closing</h2><div class="pair"><span>Saved at</span><strong>${r(t.savedSnapshot.savedAt)}</strong></div><div class="pair"><span>Saved collection / profit</span><strong>${r(s(t.savedSnapshot.collection))} / ${r(s(t.savedSnapshot.profit))}</strong></div>`:"<h2>Saved monthly closing</h2><p>No saved monthly closing snapshot for this month.</p>"}
  ${t.note?`<h2>Owner closing note</h2><div class="note">${r(t.note)}</div>`:""}
  <p class="foot">This report only summarizes the ledger — it never changes bills, payments, expenses, or customers. Pending Arrears counts unpaid balances on bills through this month, with payments counted through ${r(t.arrearsCutoff||"month end")}.</p>
  </body></html>`}function wa(t,{onToast:a}={}){let e=typeof document<"u"?document.getElementById("ownerKhataModal"):null;if(!e)return null;let n=l=>e.querySelector(`#${l}`),i=jt();function o(){let l=t(),E=(l.monthlyClosings??[]).find(f=>f.month===i)??null;return qn(l,i,{complaints:we(),settlements:Yt(),tickets:Ne(),notes:Zt(),roznamchaDays:Ae(),charityReservePct:ue().charityReservePct,savedSnapshot:E,includeInstallationCapexInSplit:ge().includeInstallationCapexInSplit})}function d(){let l=o(),E=n("ownerKhataSummaryLine");E&&(E.textContent=l.validMonth?`Collected ${s(l.collected)} · Arrears ${s(l.pendingArrears)} · Expenses ${s(l.expenses)} · Net profit ${s(l.profit)} · ${l.totalComplaints} complaints · ${l.totalDowntime} h offline`:"Choose a month to see its closing report.");let f=n("ownerKhataBody");if(f){let q=l.shopSettledByShop.map(k=>`<p><span>${r(k.shop)}</span><strong>${r(s(k.amount))}</strong><small> · ${r(String(k.count))} handovers</small></p>`).join(""),P=l.expenseCategories.map(k=>`<p><span>${r(k.category)}</span><strong>${r(s(k.amount))}</strong><small> · ${r(String(k.count))} entries</small></p>`).join(""),_=l.topCauses.map(k=>`<p><span>${r(k.category)}</span><strong>${r(String(k.incidents))} faults · ${r(String(k.totalDowntime))} h</strong></p>`).join(""),F=l.collectionChannels.map(k=>`<p><span>${r(k.kind==="cash"?p("khata2_channel_direct_cash"):k.channel)}</span><strong>${r(s(k.amount))}</strong><small> · ${r(p(k.count===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:k.count}))}</small></p>`).join(""),M=l.closingCashInHand?`<p><span>${r(p("khata2_cash_in_hand"))}</span><strong>${r(s(l.closingCashInHand.balance))}</strong><small> · ${r(l.closingCashInHand.monthEndClosed?p("khata2_cash_closed_through",null,{date:l.closingCashInHand.monthEndDate}):p("khata2_cash_expected"))}</small></p>`:"",O=ie(l),U=le(O)>0?`
          <p><span>${r(p("khata2_noncash_title"))}</span></p>
          <p><span>${r(p("khata2_noncash_concessions"))}</span><strong>${r(s(O.concessionsTotal))}</strong></p>
          <p><span>${r(p("khata2_noncash_referral"))}</span><strong>${r(s(O.referralCreditsTotal))}</strong></p>
          <p><span>${r(p("khata2_noncash_deposit"))}</span><strong>${r(s(O.depositOffsetsTotal))}</strong></p>${O.feederHostCreditsTotal>0?`
          <p><span>${r(p("khata2_noncash_feeder"))}</span><strong>${r(s(O.feederHostCreditsTotal))}</strong></p>`:""}`:"",T=l.charityReserve>0?`<p><span>${r(p("charity_reserve_label"))}</span><strong>${r(s(l.charityReserve))}</strong><small> · ${r(p("charity_reserve_share_note",null,{pct:l.charityReservePct}))}</small></p>`:"";f.innerHTML=`
        <article class="owner-khata-section"><h3>Financials</h3>
          <p><span>Total Bills Collected</span><strong>${r(s(l.collected))}</strong><small> · ${r(String(l.receiptCount))} receipts</small></p>
          <p><span>${r(p("khata2_ticket_collected"))}</span><strong>${r(s(l.ticketChargesCollected))}</strong>${l.ticketChargeReceiptCount?`<small> · ${r(p(l.ticketChargeReceiptCount===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:l.ticketChargeReceiptCount}))}</small>`:""}</p>
          <p><span>Pending Arrears</span><strong>${r(s(l.pendingArrears))}</strong><small> · ${r(String(l.arrearsBillCount))} bills · through ${r(l.arrearsCutoff||"month end")}${l.arrearsPartial?" (month still open)":""}</small></p>
          <p><span>${r(p("khata2_ticket_pending"))}</span><strong>${r(s(l.ticketChargesPending))}</strong>${l.ticketChargesPendingCount?`<small> · ${r(p(l.ticketChargesPendingCount===1?"khata2_ticket_sing":"khata2_ticket_plur",null,{count:l.ticketChargesPendingCount}))}</small>`:""}</p>
          <p><span>Shop Cash Settled</span><strong>${r(s(l.shopSettled))}</strong><small> · ${r(String(l.shopSettledCount))} handovers</small></p>
          ${q}
          ${F?`<p><span>${r(p("khata2_channels_title"))}</span></p>${F}`:""}
          ${U}
          <p><span>Expenses</span><strong>${r(s(l.expenses))}</strong><small> · ${r(String(l.expenseCount))} entries</small></p>
          <p><span>NayaPay Bandwidth + Field Expenses</span><strong>${r(s(l.bandwidthFieldExpenses))}</strong><small> · keyword-matched categories</small></p>
          ${P}
          <p><span>Net Profit${l.isLoss?" (loss)":""}</span><strong>${r(s(l.profit))}</strong></p>
          ${T}
          <p><span>Nasir share (50%)</span><strong>${r(s(l.nasirShare))}</strong></p>
          <p><span>Aqib share (50%)</span><strong>${r(s(l.aqibShare))}</strong></p>
          ${l.installationCount>0?`<p><span>${r(p(l.installationNet>=0?"capex_net_surplus":"capex_net_subsidy"))}</span><strong>${r(s(Math.abs(l.installationNet)))}</strong><small> · ${r(p("capex_install_count",null,{count:l.installationCount}))}${l.installationPartial?` · ${r(p("capex_partial_note"))}`:""}</small></p>`:""}
          ${l.installationCount>0&&l.installationCapexIncluded?`<p><span>${r(p("capex_distributable_profit"))}</span><strong>${r(s(l.distributableProfit))}</strong></p>`:""}
          ${l.installationCount>0&&!l.installationCapexIncluded?`<p><span>${r(p("capex_tracked_separately"))}</span></p>`:""}
          ${M}
        </article>
        ${an(nn(t(),Yt(),i))}
        <article class="owner-khata-section"><h3>Network reliability</h3>
          <p><span>Total Complaints</span><strong>${r(String(l.totalComplaints))}</strong></p>
          <p><span>Total Network Offline Hours</span><strong>${r(String(l.totalDowntime))} h</strong></p>
          <p><span>Zone-wide faults</span><strong>${r(String(l.areaOutageComplaints))} faults · ${r(String(l.areaOutageDowntime))} h</strong></p>
          ${_}
        </article>
        <article class="owner-khata-section"><h3>Saved monthly closing</h3>
          ${l.savedSnapshot?`<p><span>Saved at</span><strong>${r(l.savedSnapshot.savedAt)}</strong></p><p><span>Saved collection / profit</span><strong>${r(s(l.savedSnapshot.collection))} / ${r(s(l.savedSnapshot.profit))}</strong></p>`:"<p>No saved monthly closing snapshot for this month.</p>"}
        </article>
        <p class="owner-khata-footnote">This report only summarizes the ledger — it never changes bills, payments, expenses, or customers. Same month, same ledger → same numbers.</p>`}let S=n("ownerKhataNote");S&&(S.value=l.note)}let h=n("ownerKhataMonth");h&&(h.value=i,h.addEventListener("change",()=>{i=h.value||jt(),d()}));let c=n("ownerKhataSaveNoteBtn");c&&c.addEventListener("click",()=>{let l=n("ownerKhataNote"),E=Ie(Zt(),i,l?l.value:"");Te(E)?(a&&a("Closing note saved for this month."),d()):a&&a("Closing note could not be saved on this device.")});let m=n("ownerKhataPrintBtn");m&&m.addEventListener("click",()=>{let l=jn(o()),E=typeof window<"u"?window.open("","_blank"):null;if(!E){a&&a("Pop-up blocked — allow pop-ups, then tap Print again.");return}E.document.write(l),E.document.close(),E.focus()});let x=n("ownerKhataCopyBtn");x&&x.addEventListener("click",async()=>{let l=zn(o());try{typeof navigator<"u"&&navigator.clipboard&&navigator.clipboard.writeText?(await navigator.clipboard.writeText(l),a&&a("Closing summary copied — paste it into WhatsApp.")):a&&a("Copy is not available on this device.")}catch{a&&a("Copy failed — try again.")}});let A=n("ownerKhataCloseBtn");A&&A.addEventListener("click",()=>e.close());let u=typeof document<"u"?document.getElementById("openOwnerKhataModalBtn"):null;return u&&u.addEventListener("click",()=>{i=jt(),h&&(h.value=i),d(),e.showModal()}),{open(l={}){qt.test(String(l.month||""))&&(i=String(l.month)),h&&(h.value=i),d(),e.showModal()},refresh(){d()}}}export{un as a,Un as b,Vn as c,Wn as d,Yn as e,te as f,na as g,g as h,St as i,Ht as j,We as k,Ye as l,wt as m,aa as n,It as o,Qt as p,sa as q,r,qn as s,wa as t};
