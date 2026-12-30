import{a as He}from"./chunk-DIAE2XVF.js";import{B as Vt,Ba as ge,C as re,D as ce,E as de,Gg as ke,Hg as Te,Ic as Ae,Mc as De,Mq as s,Pm as Zt,Pq as Re,Qm as _e,Rm as Ie,Sm as Pe,Sp as Be,Tr as Oe,Xa as u,Yb as qt,Yc as Ee,Zc as Ne,ab as Wt,b as le,bb as me,db as ye,eb as Rt,ec as we,gb as Ce,hb as be,kr as Me,lb as Yt,nb as xe,oa as pe,qa as ue,qb as $e,qr as Le,rr as Mt,sa as he,sb as ve,ua as fe,ub as Se}from"./chunk-JE3KYXEK.js";var P=t=>String(t??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[a]),Xt=t=>String(t).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296)).replace(/[\u06f0-\u06f9\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-(a.charCodeAt(0)>=1776?1776:1632))),en=t=>String(t??"").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,""),ot=(t,a)=>{try{return t?.[a]}catch{return}},Ct=t=>t===!0||t===1||typeof t=="string"&&["true","yes","y"].includes(t.trim().toLowerCase()),nn=new Set(["","-","—","unknown","tbd","n/a","na","null","undefined","none","نامعلوم","?"]),Ke=t=>{let a=en(t).trim();return nn.has(a.toLowerCase().replace(/\u0640/g,""))?"":a},_t=t=>{let a=null;if(typeof t=="number")a=Number.isFinite(t)?t:null;else if(typeof t=="string"){let e=Xt(t).replace(/\u066b/g,".").replace(/\u066c/g,",").trim();/^-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$/.test(e)&&(a=Number(e.replace(/,/g,"")))}return a===null||!Number.isFinite(a)||Math.abs(a)>1e14?null:Math.round(a)},zt=t=>!!t&&typeof t=="object"&&!Array.isArray(t)&&!Ct(ot(t,"deleted")),an=t=>{let a=typeof t=="string"?Xt(t).trim():"",e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e||Number(e[1])<1)return String(t??"");let n=new Date(Date.UTC(2e3,Number(e[2])-1,Number(e[3])));return n.setUTCFullYear(Number(e[1])),`${String(n.getUTCFullYear()).padStart(4,"0")}-${String(n.getUTCMonth()+1).padStart(2,"0")}-${String(n.getUTCDate()).padStart(2,"0")}`===a?new Intl.DateTimeFormat(void 0,{dateStyle:"medium",timeZone:"UTC"}).format(n):String(t??"")};function sn(t,a=null){let e=null;try{e=a&&typeof ot(a,"forMonth")=="function"?a:Oe({customers:[t]})}catch{e=null}let n=0,l=new Set,o=ot(t,"bills");for(let y of Array.isArray(o)?o:[]){let b=ot(y,"month"),k=typeof b=="string"?Xt(b).trim():"",p=/^(\d{4})-(\d{1,2})$/.exec(k);if(!p||Number(p[1])<1||Number(p[2])<1||Number(p[2])>12)continue;let i=`${p[1]}-${String(Number(p[2])).padStart(2,"0")}`;if(l.has(i))continue;l.add(i);let w=null;try{w=e?.forMonth(ot(t,"id"),i)}catch{w=null}let h=_t(ot(w,"balanceDueCents"));h!==null&&h>0&&(n+=h)}let d=null;try{d=_t(Mt(t))}catch{try{let y={};for(let b of Object.keys(t??{}))y[b]=ot(t,b);y.bills=[],d=_t(Mt(y))}catch{d=null}}let f=d!==null&&d>0?d:0,c=n+f;return{billDuesCents:n,manualBaqayaCents:f,totalCents:c,billDues:n/100,manualBaqaya:f/100,total:c/100}}function Hn(t){if(!zt(t)||Ct(ot(t,"isFreeConnection")))return"";let a=0;try{a=_t(Mt(t))??0}catch{a=0}return a<=0?"":`<span class="manual-baqaya-badge">${P(u("baqaya_card_badge",null,{amount:s(a/100)}))}</span>`}function Kn(t,a=null){if(!zt(t)||Ct(ot(t,"archived"))||Ct(ot(t,"isFreeConnection")))return"";let e=sn(t,a),n=`<button type="button" class="additional-pending-btn" data-additional-pending="${P(t.id)}" aria-label="${P(u("addpend_edit"))}">`;return e.manualBaqayaCents<=0?`<span class="additional-pending-controls">${n}${P(u("addpend_add"))}</button></span>`:`<span class="additional-pending-controls"><span class="additional-pending-total">${P(u("addpend_total_label",null,{amount:s(e.totalCents/100)}))}</span><span class="additional-pending-breakdown">${P(u("addpend_breakdown",null,{bill:s(e.billDuesCents/100),additional:s(e.manualBaqayaCents/100)}))}</span>${n}✎</button></span>`}function qn(t){if(!zt(t)||Ct(ot(t,"isFreeConnection")))return"";let a=0;try{a=_t(Mt(t))??0}catch{a=0}return a<=0?"":`<article class="profile-summary-stat manual-baqaya-stat"><span>${P(u("baqaya_stat_label"))}</span><strong>${P(s(a/100))}</strong><small>${P(u("baqaya_stat_sub"))}</small></article>`}function on(t){return t.remainingCents<=0?t.settledCents<=0&&(t.adjustedCents??0)>0?{key:"adjusted",label:u("baqaya_status_adjusted")}:{key:"paid",label:u("baqaya_status_paid")}:t.settledCents>0?{key:"partial",label:u("baqaya_status_partial")}:(t.adjustedCents??0)>0?{key:"adjusted_partial",label:u("baqaya_status_adjusted_partial")}:{key:"pending",label:u("baqaya_status_pending")}}function zn(t,{archived:a=!1}={}){let e=Le(t),n=e.reduce((d,f)=>{let c=_t(f?.remainingCents);return d+(c!==null&&c>0?c:0)},0),l=zt(t)&&!Ct(a)&&!Ct(ot(t,"archived"))&&!Ct(ot(t,"isFreeConnection")),o=e.map(d=>{let f=on(d),c=d.settledCents>0?`<small class="manual-baqaya-settled">${P(u("baqaya_entry_settled_part",null,{amount:s(d.settledCents/100)}))}</small>`:"",y=(d.adjustedCents??0)>0?`<small class="manual-baqaya-settled">${P(u("baqaya_entry_adjusted_part",null,{amount:s(d.adjustedCents/100)}))}</small>`:"",k=d.settledCents>0&&d.remainingCents>0?l?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${P(d.id)}">${P(u("baqaya_edit"))}</button></span><span class="manual-baqaya-locked">${P(u("baqaya_amount_locked_note"))}</span>`:`<span class="manual-baqaya-locked">${P(u("baqaya_locked_note"))}</span>`:d.settledCents>0?`<span class="manual-baqaya-locked">${P(u("baqaya_locked_note"))}</span>`:l?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${P(d.id)}">${P(u("baqaya_edit"))}</button><button type="button" class="text-button danger" data-remove-baqaya="${P(d.id)}">${P(u("baqaya_remove"))}</button></span>`:"";return`<li class="manual-baqaya-row">
      <span class="manual-baqaya-main"><strong>${P(s(d.amount))}</strong><small>${P(u("baqaya_entry_for",null,{date:an(d.date)}))}</small>${Ke(d.note)?`<small class="manual-baqaya-note" dir="auto">${P(Ke(d.note))}</small>`:""}</span>
      <span class="manual-baqaya-side"><span class="manual-baqaya-status manual-baqaya-status-${f.key}">${P(f.label)}</span><strong>${P(u("baqaya_entry_remaining",null,{amount:s(d.remainingCents/100)}))}</strong>${c}${y}${k}</span>
    </li>`}).join("");return`<div class="manual-baqaya-heading"><h3>${P(u("baqaya_title"))}</h3>${l?`<button type="button" class="secondary-button" data-add-baqaya>${P(u("baqaya_add"))}</button>`:""}</div>
  ${n>0?`<p class="manual-baqaya-total">${P(u("baqaya_total_label",null,{amount:s(n/100)}))}</p>`:""}
  ${o?`<ul class="manual-baqaya-list">${o}</ul>`:`<p class="manual-baqaya-empty">${P(u("baqaya_empty"))}</p>`}
  <p class="manual-baqaya-hint">${P(u("baqaya_collect_hint"))}</p>`}var Qt="shahdara_daily_cash_handovers_v1";function ee(t){return String(t).replace(/[\u06f0-\u06f9]/g,a=>String(a.charCodeAt(0)-1776)).replace(/[\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-1632)).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296))}function te(t){if(typeof t=="number")return Number.isFinite(t)&&t>=0?Math.round(t*100)/100:null;if(typeof t!="string")return null;let a=ee(t.trim()).replace(/[,٬]/g,"");if(!/^\d+(\.\d{1,2})?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?Math.round(e*100)/100:null}function jt(t){return t===!0||t===1||typeof t=="string"&&t.trim().toLowerCase()==="true"}function K(t){if(typeof t!="string")return"";let a=t.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,"").replace(/\s+/g," ").trim(),e=a.toLowerCase();return["","n/a","na","not set","not-set","notset","-","--","none","null","undefined"].includes(e)?"":a}function Nt(t){return typeof t!="string"?"":ee(t.trim()).slice(0,10)}function ln(t){if(typeof t!="string"||!/^\d{4}-\d{2}-\d{2}$/.test(t))return!1;let a=new Date(`${t}T00:00:00Z`);return!Number.isNaN(a.getTime())&&a.toISOString().slice(0,10)===t&&t.slice(0,4)!=="0000"}function rn(t){if(typeof t!="string")return t;let a=t.trimStart();return/^[=+\-@|%]/.test(a)&&!/^-\d+(\.\d+)?$/.test(a)?`'${t}`:t}function Ft(t){return typeof t=="string"&&K(t)?`s:${t.trim()}`:typeof t=="number"&&Number.isFinite(t)?`n:${t}`:""}function Et(t){return!!t&&typeof t=="object"&&!Array.isArray(t)}function cn(t){if(typeof t=="number")return Number.isFinite(t)?Math.round(t*100)/100:null;if(typeof t!="string")return null;let a=ee(t.trim()).replace(/[,٬]/g,"");if(!/^-?\d+(\.\d{1,2})?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?Math.round(e*100)/100:null}function qe(t){let a=Be(t)!==null,e=a?cn(t?.amount):te(t?.amount);return e===null||e===0||e<0&&!a?null:e}function lt(t){return K(t).toLowerCase().replace(/\s+/g," ")}function m(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function gt(t){return m(t)}function bt(t=new Date){if(!t||isNaN(t.getTime()))return"";let a=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Karachi",year:"numeric",month:"2-digit",day:"2-digit"}),e=Object.fromEntries(a.formatToParts(t).filter(n=>n.type!=="literal").map(n=>[n.type,n.value]));return`${e.year}-${e.month}-${e.day}`}function Lt(t){let a=K(t);if(!a)return!0;let e=a.toLowerCase();return e.includes("jazzcash")||e.includes("easypaisa")||e.includes("bank")||e.includes("raast")||e.includes("online")||e.includes("portal")?!1:e.includes("cash")||e===""}function ze(t,a=""){let e=K(t).toLowerCase(),n=K(a).toLowerCase();return e.includes("waseem")||n.includes("waseem")?"Waseem Abbasi Shop":e.includes("hassan")||n.includes("hassan")||e.includes("balla")||n.includes("balla")?"Hassan Balla Shop":Lt(t)?"Direct Field / Doorstep Cash":"Digital & Online Wallets"}function je(t,a=""){let e=K(a);if(e)return e;let n=K(t).toLowerCase();return n.includes("waseem")?"Waseem Abbasi":n.includes("hassan")||n.includes("balla")?"Hassan":Lt(t)?"Direct / Counter Till":"Online / Digital Settlement"}function xt(t={},a=new Date,e={}){let n=Nt(e?.selectedDate),l=ln(n)?n:bt(a)||bt(new Date),o=l.slice(0,7),[d,f]=o.split("-"),c=parseInt(d,10)||2026,y=parseInt(f,10)||10,b=new Date(c,y,0).getDate()||30,k=0,p=new Set;for(let g of Array.isArray(t?.customers)?t.customers:[]){if(!Et(g)||jt(g.archived))continue;let E=Ft(g.id);if(E){if(p.has(E))continue;p.add(E)}for(let{month:T,bill:U}of Re(g)){if(T!==o)continue;let j=te(U.dueAmount);j!==null&&j>0&&(k+=Math.round(j*100))}}let i=Math.round(k/100),w=i>0?Math.round(i/b):0,h=0,S=0,q=0,I=0,_=new Map,z=new Map,M=new Map,L=new Map,G=[],X=new Set;for(let g of Array.isArray(t?.customers)?t.customers:[]){if(!Et(g)||jt(g.archived))continue;let E=Array.isArray(g.bills)?g.bills:[];for(let T of E){if(!Et(T))continue;let U=Array.isArray(T.payments)?T.payments:[];for(let j of U)if(Et(j)&&!jt(j.voided)&&Nt(j.date)===l){let tt=qe(j),D=Ft(j.id);if(tt!==null&&!(D&&X.has(D))){D&&X.add(D);let Z=Math.round(tt*100);h+=Z,tt>0&&S++;let st=K(j.method)||"Cash",nt=lt(st),v=_.get(nt)||{name:st,amount:0};_.set(nt,{name:v.name,amount:v.amount+tt}),tt>0&&z.set(nt,(z.get(nt)||0)+1);let C=Lt(st);C?q+=Z:I+=Z;let A=ze(st,j.paidBy),N=M.get(A)||{amount:0,count:0,isCash:C};M.set(A,{amount:N.amount+tt,count:N.count+(tt>0?1:0),isCash:C});let O=je(st,j.paidBy),H=lt(O),F=L.get(H)||{name:O,amount:0,count:0};L.set(H,{name:F.name,amount:F.amount+tt,count:F.count+(tt>0?1:0)}),G.push({id:j.id,customerId:g.id,customerNumber:g.customerNumber,customerName:K(g.name)||"Subscriber",mohalla:K(g.mohalla)||K(g.zone)||"Shahdara",billMonth:T.month,amount:tt,method:st,paidBy:K(j.paidBy),date:j.date,isCash:C,...tt<0?{isReversal:!0}:{},shopName:A,collectorName:O})}}}}if(!G.some(g=>g.amount>0)&&Array.isArray(t?.billing)&&t.billing.length>0)for(let g of t.billing){if(!Et(g))continue;let E=Array.isArray(g.payments)?g.payments:g.amount&&Nt(g.date)===l?[g]:[];for(let T of E)if(!(!Et(T)||jt(T.voided))&&Nt(T.date)===l){let U=qe(T),j=Ft(T.id||g.id);if(U!==null&&!(j&&X.has(j))){j&&X.add(j);let tt=Math.round(U*100);h+=tt,U>0&&S++;let D=K(T.method)||K(T.paymentMethod)||K(g.paymentMethod)||"Cash",Z=lt(D),st=_.get(Z)||{name:D,amount:0};_.set(Z,{name:st.name,amount:st.amount+U}),U>0&&z.set(Z,(z.get(Z)||0)+1);let nt=Lt(D);nt?q+=tt:I+=tt;let v=K(T.paidBy)||K(T.collector)||K(T.collectorName)||K(g.collectorName),C=ze(D,v),A=M.get(C)||{amount:0,count:0,isCash:nt};M.set(C,{amount:A.amount+U,count:A.count+(U>0?1:0),isCash:nt});let N=je(D,v),O=lt(N),H=L.get(O)||{name:N,amount:0,count:0};L.set(O,{name:H.name,amount:H.amount+U,count:H.count+(U>0?1:0)}),G.push({id:T.id||g.id,customerId:g.customerId||T.customerId||"",customerNumber:g.customerNumber||T.customerNumber||"",customerName:K(g.customerName)||K(T.customerName)||"Subscriber",mohalla:K(g.mohalla)||"Shahdara",billMonth:g.month||o,amount:U,method:D,paidBy:v,date:T.date,isCash:nt,...U<0?{isReversal:!0}:{},shopName:C,collectorName:N})}}}let $=Math.round(h/100),W=Math.round(q/100),ht=Math.round(I/100),dt=w>0?Math.round($/w*100):$>0?100:0,pt=S>0?Math.round($/S):0,mt=[..._.entries()].map(([g,E])=>({method:E.name,amount:E.amount,count:z.get(g)||0,percent:$>0?Math.round(E.amount/$*100):0,isCash:Lt(E.name)})).sort((g,E)=>E.amount-g.amount),vt=[...M.entries()].map(([g,E])=>({name:g,amount:E.amount,count:E.count,percent:$>0?Math.round(E.amount/$*100):0,isCash:E.isCash})).sort((g,E)=>E.amount-g.amount),ut=[...L.values()].map(g=>({name:g.name,amount:g.amount,count:g.count,percent:$>0?Math.round(g.amount/$*100):0})).sort((g,E)=>E.amount-g.amount),St=0,it=new Map,R=[],wt=new Set;for(let g of Array.isArray(t?.expenses)?t.expenses:[])if(Et(g)&&Nt(g.date)===l){let E=te(g.amount),T=Ft(g.id);if(E!==null&&E>0&&!(T&&wt.has(T))){T&&wt.add(T),St+=Math.round(E*100);let U=K(g.category)||"General";it.set(U,(it.get(U)||0)+E),R.push({id:g.id,category:U,amount:E,notes:K(g.notes),date:g.date})}}let Y=Math.round(St/100),x=R.length,J=[...it.entries()].map(([g,E])=>({category:g,amount:E,count:R.filter(T=>T.category===g).length,percent:Y>0?Math.round(E/Y*100):0})).sort((g,E)=>E.amount-g.amount),et=W-Y,rt=$-Y,kt=$>0?Math.round(W/$*100):0,yt=$>0?Math.round(ht/$*100):0,ct=G.length?"reversal-only":"no-activity",At=G.length?"Reversal Only Today":"No Activity Today";return S>0&&(dt>=100?(ct="exceeded",At="Target Met (100%+)"):dt>=60?(ct="on-track",At="On Track"):(ct="below-target",At="Below Target")),{todayStr:l,currentMonth:o,todayCollected:$,todayCount:S,dailyTarget:w,targetAttainment:dt,averageTicket:pt,methods:mt,shops:vt,collectors:ut,cashCollected:W,digitalCollected:ht,cashSharePct:kt,digitalSharePct:yt,todayExpenses:Y,todayExpenseCount:x,expensesList:R,expenseCategories:J,netCashInHand:et,netDayBalance:rt,receipts:G,closingStatus:ct,statusLabel:At}}function Ge(t,a=new Date,e={}){let n=xt(t,a,e),l=["💰 SHAHDARA ISP — DAILY REGISTER CLOSING",`Date: ${n.todayStr} PKT`,"-----------------------------------------",`• Total Collections Today: ${s(n.todayCollected)} (${n.todayCount} transactions)`,`• Daily Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• Average Ticket Size: ${s(n.averageTicket)}`,`• Closing Status: ${n.statusLabel}`,"","[ CASH RECONCILIATION & TILL ]",`• Physical Cash In: ${s(n.cashCollected)} (${n.cashSharePct}%)`,`• Digital / Online In: ${s(n.digitalCollected)} (${n.digitalSharePct}%)`,`• Expenses Paid Today: ${s(n.todayExpenses)} (${n.todayExpenseCount} items)`,`• 💵 Net Cash in Hand: ${s(n.netCashInHand)}`,`• 📊 Net Day Balance: ${s(n.netDayBalance)}`,"","[ PAYMENT METHODS TODAY ]"];if(n.methods.length>0?n.methods.forEach(o=>{l.push(`• ${o.method}: ${s(o.amount)} (${o.percent}%)`)}):l.push(`• No receipts recorded for ${n.todayStr}`),n.shops.length>0&&(l.push("","[ SHOP & COLLECTOR TOTALS ]"),n.shops.forEach(o=>{l.push(`• ${o.name}: ${s(o.amount)} (${o.count} receipts · ${o.percent}%)`)}),n.collectors.length>0)){let o=n.collectors.map(d=>`${d.name}: ${s(d.amount)} (${d.count})`).join(" | ");l.push(`• Collectors / Handlers: ${o}`)}return n.expensesList.length>0&&(l.push("","[ EXPENSES PAID TODAY ]"),n.expensesList.forEach(o=>{l.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),l.push("-----------------------------------------","Verified Local Device Register · Shahdara ISP"),l.join(`
`)}function dn(t,a=new Date,e={}){let n=xt(t,a,e),l=["*💰 شاہدرہ آئی ایس پی — یومیہ رجسٹر کلوزنگ*","*SHAHDARA ISP — DAILY REGISTER CLOSING*",`📅 تاریخ / Date: *${n.todayStr} PKT*`,"━━━━━━━━━━━━━━━━━━━━━━",`• کل وصولیاں / Collections: *${s(n.todayCollected)}* (${n.todayCount} رسیدیں / txs)`,`• یومیہ ٹارگٹ / Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• اوسط فی کسٹمر / Average Ticket: ${s(n.averageTicket)}`,`• یومیہ کیفیت / Status: *${n.statusLabel}*`,"","*💵 کیش اور دراز کا کھاتہ / Cash in Till*",`• نقد کیش وصولی / Cash In: *${s(n.cashCollected)}* (${n.cashSharePct}%)`,`• ڈیجیٹل و آن لائن / Digital In: *${s(n.digitalCollected)}* (${n.digitalSharePct}%)`,`• آج کے اخراجات / Expenses Paid: *${s(n.todayExpenses)}* (${n.todayExpenseCount} items)`,`• 🟢 *خالص نقد کیش دراز میں / Net Cash in Hand: ${s(n.netCashInHand)}*`,`• 📊 مجموعی یومیہ بیلنس / Net Day Balance: *${s(n.netDayBalance)}*`,"","*🏪 دوکان و کلیکشن پوائنٹس / Shops & Points*"];return n.shops.length>0?n.shops.forEach(o=>{l.push(`• ${o.name}: ${s(o.amount)} (${o.count} txs)`)}):l.push("• کوئی وصولی درج نہیں / No collections recorded"),n.expensesList.length>0&&(l.push("","*📋 آج کے ادا شدہ اخراجات / Expenses Paid*"),n.expensesList.forEach(o=>{l.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),l.push("━━━━━━━━━━━━━━━━━━━━━━","_تصدیق شدہ آف لائن رجسٹر · شاہدرہ نیٹ ورک_"),l.join(`
`)}function pn(t){function a(n){return n==null?'""':`"${String(rn(n)).replace(/"/g,'""')}"`}let e=[];e.push(["SHAHDARA ISP — DAILY CASH REGISTER & CLOSING AUDIT"]),e.push(["Date",t.todayStr,"Month",t.currentMonth]),e.push(["Total Collections (PKR)",t.todayCollected,"Receipts Count",t.todayCount]),e.push(["Daily Target (PKR)",t.dailyTarget,"Target Attainment %",`${t.targetAttainment}%`]),e.push(["Physical Cash In (PKR)",t.cashCollected,"Digital Collections (PKR)",t.digitalCollected]),e.push(["Expenses Paid Today (PKR)",t.todayExpenses,"Net Cash in Hand (PKR)",t.netCashInHand]),e.push(["Net Day Balance (PKR)",t.netDayBalance,"Closing Status",t.statusLabel]),e.push([]),e.push(["--- PAYMENT METHODS & CHANNELS ---"]),e.push(["Method Name","Type","Amount (PKR)","Count","Share %"]);for(let n of t.methods??[])e.push([n.method,n.isCash?"Physical Cash":"Digital/Bank",n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- SHOP & POINT ATTRIBUTION ---"]),e.push(["Shop / Point Name","Amount (PKR)","Count","Share %"]);for(let n of t.shops??[])e.push([n.name,n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- OPERATING EXPENSES TODAY ---"]),e.push(["Expense ID","Date","Category","Amount (PKR)","Description / Notes"]);for(let n of t.expensesList??[])e.push([n.id,n.date,n.category,n.amount,n.notes]);(t.expensesList??[]).length===0&&e.push(["None",t.todayStr,"N/A",0,"No operational expenses recorded today"]),e.push([]),e.push(["--- CUSTOMER RECEIPTS RECORDED TODAY ---"]),e.push(["Customer #","Subscriber Name","Mohalla / Area","Bill Month","Amount (PKR)","Payment Method","Paid By / Collector","Shop Attribution"]);for(let n of t.receipts??[])e.push([n.customerNumber,n.customerName,n.mohalla,n.billMonth,n.amount,n.method,n.paidBy,n.shopName]);return(t.receipts??[]).length===0&&e.push(["N/A","No receipts","N/A","N/A",0,"N/A","N/A","N/A"]),"\uFEFF"+e.map(n=>n.map(a).join(",")).join(`\r
`)}function Fe(t,{format:a="a4",title:e="Shahdara ISP Daily Closing",ispName:n="Shahdara ISP Network Operations"}={}){return a==="pos"||a==="thermal"?`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${m(e)} - 80mm POS</title>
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
    <h1 class="bold">${m(n)}</h1>
    <p class="bold">DAILY REGISTER CLOSING (روزنامچہ)</p>
    <p>Date: ${m(t.todayStr)} PKT</p>
    <p>Status: ${m(t.statusLabel)}</p>
  </div>

  <div class="divider"></div>

  <div class="flex-row">
    <span>Total Collections:</span>
    <span class="bold">${m(s(t.todayCollected))}</span>
  </div>
  <div class="flex-row">
    <span>Receipts Count:</span>
    <span>${t.todayCount} txs</span>
  </div>
  <div class="flex-row">
    <span>Daily Target:</span>
    <span>${m(s(t.dailyTarget))} (${t.targetAttainment}%)</span>
  </div>
  <div class="flex-row">
    <span>Average Ticket:</span>
    <span>${m(s(t.averageTicket))}</span>
  </div>

  <div class="divider"></div>

  <div class="bold" style="margin-bottom: 3px;">TILL & CASH RECONCILIATION:</div>
  <div class="flex-row">
    <span>• Physical Cash In:</span>
    <span class="bold">${m(s(t.cashCollected))}</span>
  </div>
  <div class="flex-row">
    <span>• Digital / Online In:</span>
    <span>${m(s(t.digitalCollected))}</span>
  </div>
  <div class="flex-row">
    <span>• Expenses Paid Today:</span>
    <span>-${m(s(t.todayExpenses))}</span>
  </div>

  <div class="highlight-box">
    <div style="font-size: 10px;">NET CASH IN HAND (DRAWER FLOAT)</div>
    <div class="highlight-val">${m(s(t.netCashInHand))}</div>
    <div style="font-size: 9px;">Net Day Balance: ${m(s(t.netDayBalance))}</div>
  </div>

  <div class="divider"></div>

  <div class="bold" style="margin-bottom: 3px;">SHOP / POINT BREAKDOWN:</div>
  ${(t.shops??[]).map(o=>`
    <div class="flex-row">
      <span>${m(o.name)}:</span>
      <span class="bold">${m(s(o.amount))} (${o.count})</span>
    </div>
  `).join("")}

  ${(t.expensesList??[]).length>0?`
    <div class="divider"></div>
    <div class="bold" style="margin-bottom: 3px;">EXPENSES PAID TODAY:</div>
    ${(t.expensesList??[]).map(o=>`
      <div class="flex-row">
        <span>${m(o.category)}:</span>
        <span>${m(s(o.amount))}</span>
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
  <title>${m(e)} - A4 Register Closing Statement</title>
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
        <h1 class="header-logo">${m(n)}</h1>
        <p class="header-subtitle">Executive Daily Cash Register &amp; Till Closing Statement (یومیہ روزنامچہ)</p>
      </td>
      <td class="meta-box">
        <div><strong>Closing Date:</strong> ${m(t.todayStr)} PKT</div>
        <div><strong>Register Month:</strong> ${m(t.currentMonth)}</div>
        <div><strong>Closing Status:</strong> ${m(t.statusLabel)}</div>
      </td>
    </tr>
  </table>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-label">Total Collections</div>
      <div class="kpi-value">${m(s(t.todayCollected))}</div>
      <div class="kpi-sub">${t.todayCount} total receipts</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Physical Cash In</div>
      <div class="kpi-value">${m(s(t.cashCollected))}</div>
      <div class="kpi-sub">${t.cashSharePct}% of day collections</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Expenses Paid Today</div>
      <div class="kpi-value" style="color: #b91c1c;">${m(s(t.todayExpenses))}</div>
      <div class="kpi-sub">${t.todayExpenseCount} expense vouchers</div>
    </div>
    <div class="kpi-card highlight">
      <div class="kpi-label">Net Cash in Hand (Till)</div>
      <div class="kpi-value">${m(s(t.netCashInHand))}</div>
      <div class="kpi-sub">Drawer physical balance</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Target Attainment</div>
      <div class="kpi-value">${t.targetAttainment}%</div>
      <div class="kpi-sub">Target: ${m(s(t.dailyTarget))}/day</div>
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
              <td><strong>${m(o.name)}</strong></td>
              <td><span class="badge ${o.isCash?"badge-cash":"badge-digital"}">${o.isCash?"Cash":"Online"}</span></td>
              <td class="text-right">${o.count}</td>
              <td class="text-right"><strong>${m(s(o.amount))}</strong></td>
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
              <td><strong>${m(o.category)}</strong></td>
              <td>${m(o.notes||"-")}</td>
              <td class="text-right" style="color: #b91c1c;"><strong>${m(s(o.amount))}</strong></td>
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
          <td><strong>${m(o.customerName)}</strong></td>
          <td>${m(o.mohalla)}</td>
          <td>${m(o.billMonth)}</td>
          <td><span class="badge ${o.isCash?"badge-cash":"badge-digital"}">${m(o.method)}</span></td>
          <td>${m(o.paidBy||"-")}</td>
          <td class="text-right"><strong>${m(s(o.amount))}</strong></td>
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
</html>`}function un(t){let n=t.todayCollected||0,l=t.cashCollected||0,o=t.digitalCollected||0,d=t.todayExpenses||0,f=t.netCashInHand,c=380,y=n>0?Math.max(2,Math.round(l/n*c)):0,b=n>0?Math.max(0,c-y):0,k=t.dailyTarget||1,p=Math.min(100,t.targetAttainment||0),i=Math.round(p/100*c),w=t.closingStatus==="exceeded"?"#10b981":t.closingStatus==="on-track"?"#3b82f6":t.closingStatus==="below-target"?"#f59e0b":"#94a3b8";return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 180" width="100%" class="daily-closing-svg" role="img" aria-label="Daily register closing visualization">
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
  <text x="20" y="44" font-size="11" fill="var(--text-muted, #64748b)">Date: ${gt(t.todayStr)} PKT · ${t.todayCount} Receipts</text>

  <!-- Right Till Telemetry Card -->
  <rect x="420" y="16" width="200" height="148" rx="8" fill="url(#dcCardGrad)" stroke="var(--border-color, #cbd5e1)" stroke-width="1"/>
  <text x="432" y="38" font-size="10" font-weight="700" fill="#64748b" letter-spacing="0.05em">NET CASH IN HAND (TILL)</text>
  <text x="432" y="66" font-size="18" font-weight="800" fill="${f>=0?"#0e5b4d":"#b91c1c"}">${gt(s(f))}</text>
  <text x="432" y="86" font-size="10" fill="#64748b">Physical cash left in drawer</text>

  <line x1="432" y1="96" x2="608" y2="96" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3,3"/>

  <text x="432" y="112" font-size="10" fill="#475569">Expenses Paid: <tspan font-weight="700" fill="#b91c1c">-${gt(s(d))}</tspan></text>
  <text x="432" y="128" font-size="10" fill="#475569">Net Day Balance: <tspan font-weight="700" fill="#0f172a">${gt(s(t.netDayBalance))}</tspan></text>
  
  <rect x="432" y="136" width="100" height="18" rx="4" fill="${w}" opacity="0.2"/>
  <text x="440" y="149" font-size="9" font-weight="700" fill="${w}">${gt(t.statusLabel)}</text>

  <!-- Collections Stacked Bar -->
  <text x="20" y="68" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">COLLECTIONS MIX (${gt(s(n))})</text>
  <rect x="20" y="76" width="${c}" height="20" rx="4" fill="#e2e8f0"/>
  ${n>0?`
    <rect x="20" y="76" width="${y}" height="20" rx="4" fill="url(#dcCashGrad)"/>
    <rect x="${20+y}" y="76" width="${b}" height="20" rx="4" fill="url(#dcDigitalGrad)"/>
  `:""}

  <!-- Legend -->
  <circle cx="25" cy="108" r="4" fill="#10b981"/>
  <text x="33" y="112" font-size="10" fill="var(--text-primary, #334155)">Cash In: ${gt(s(l))} (${t.cashSharePct}%)</text>

  <circle cx="210" cy="108" r="4" fill="#3b82f6"/>
  <text x="218" y="112" font-size="10" fill="var(--text-primary, #334155)">Digital / Online: ${gt(s(o))} (${t.digitalSharePct}%)</text>

  <!-- Benchmark Run Rate Gauge -->
  <text x="20" y="134" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">DAILY TARGET ATTAINMENT (${t.targetAttainment}%)</text>
  <rect x="20" y="142" width="${c}" height="10" rx="5" fill="#e2e8f0"/>
  <rect x="20" y="142" width="${i}" height="10" rx="5" fill="${w}"/>
  <text x="20" y="164" font-size="9" fill="var(--text-muted, #64748b)">Benchmark: ${gt(s(t.dailyTarget))}/day · ${t.todayCount} receipts</text>
</svg>`}function Yn(t,a=new Date,e={}){let n=e.onToast,l=e.clipboard,o=typeof e.getState=="function"?e.getState:typeof t=="function"?t:()=>t,d=o()||t,f=e.getReferenceDate?e.getReferenceDate():a||new Date,c=xt(d,f),y=document.getElementById("dashboardDailyClosingValue"),b=document.getElementById("dashboardDailyClosingPeriod"),k=document.getElementById("dashboardClosingStatusBadge"),p=document.getElementById("quickActionDailyClosingSlip");y&&(y.textContent=c.todayCount>0?u("dash_closing_value",null,{amount:s(c.todayCollected),count:c.todayCount}):u("dash_no_payments")),b&&(c.todayCount>0||c.todayExpenses>0?b.textContent=u("dash_closing_target",null,{target:s(c.dailyTarget),pct:c.targetAttainment,cash:s(c.netCashInHand)}):b.textContent=u("dash_closing_target_alt",null,{target:s(c.dailyTarget),pct:c.targetAttainment}));let i={"no-activity":"dash_closing_status_no",exceeded:"dash_closing_status_met","on-track":"dash_closing_status_track","below-target":"dash_closing_status_below"};if(k){let w=i[c.closingStatus];k.textContent=w?u(w):c.statusLabel,k.className=`closing-badge badge-${c.closingStatus}`}p&&((p.dataset?p.dataset.wired:p.getAttribute?.("data-wired"))||(p.dataset?p.dataset.wired="true":p.setAttribute&&p.setAttribute("data-wired","true"),p.addEventListener("click",async()=>{let h=o()||t,q=Ge(h,new Date),I=!1,_=l||(typeof navigator<"u"?navigator.clipboard:null);if(_&&typeof _.writeText=="function")try{await _.writeText(q),I=!0}catch{I=!1}if(!I&&typeof document<"u")try{let M=document.createElement("textarea");M.value=q,M.style.position="fixed",M.style.opacity="0",document.body.appendChild(M),M.select(),I=document.execCommand("copy"),document.body.removeChild(M)}catch{I=!1}typeof n=="function"&&n(I?u("dash_closing_copied"):u("dash_closing_ready"));let z=document.getElementById("dailyClosingModal");z&&typeof z.showModal=="function"&&!z.open&&z.showModal()})))}function hn(t=[],a=""){if(!Array.isArray(t))return[];let e=String(a||"").trim().toLowerCase();return e?t.filter(n=>{if(!n)return!1;let l=String(n.customerNumber||"").toLowerCase(),o=String(n.customerName||"").toLowerCase(),d=String(n.mohalla||"").toLowerCase(),f=String(n.billMonth||"").toLowerCase(),c=String(n.method||"").toLowerCase(),y=String(n.paidBy||"").toLowerCase(),b=String(n.amount||"");return l.includes(e)||o.includes(e)||d.includes(e)||f.includes(e)||c.includes(e)||y.includes(e)||b.includes(e)}):[...t]}function fn(t=[],a="customerNumber",e=!0){return Array.isArray(t)?[...t].sort((l,o)=>{let d=l?l[a]:void 0,f=o?o[a]:void 0;if(a==="customerNumber"||a==="amount"){let k=Number(d)||0,p=Number(f)||0;return e?k-p:p-k}let c=String(d||"").toLowerCase(),y=String(f||"").toLowerCase(),b=c.localeCompare(y);return e?b:-b}):[]}function It(t=typeof localStorage<"u"?localStorage:null,a=null){if(!t||typeof t.getItem!="function")return[];try{let e=t.getItem(Qt);if(!e)return[];let n=JSON.parse(e);return Array.isArray(n)?a?n.filter(l=>l&&l.date===a):n:[]}catch{return[]}}function Jt(t={},a,e="all"){let n=a||bt(new Date),l=xt(t,new Date,{selectedDate:n}),o=(l.receipts||[]).filter(p=>p.isCash),d=new Map,f=p=>{let i=lt(p);i&&!d.has(i)&&d.set(i,K(p))};f("All Physical Cash / General Till"),(l.collectors||[]).forEach(p=>f(p.name)),(l.shops||[]).forEach(p=>{p.isCash&&f(p.name)});let c=lt(e),y=!e||c==="all"||c===lt("All Physical Cash / General Till"),b=o.filter(p=>y?!0:lt(p.collectorName)===c||lt(p.shopName)===c||lt(p.paidBy)===c),k=0;return b.forEach(p=>{k+=Math.round(Number(p.amount||0)*100)}),{date:n,collectorName:y?"All Physical Cash / General Till":e,expectedCash:Math.round(k/100),receiptCount:b.filter(p=>Number(p.amount)>0).length,receipts:b,availableCollectors:Array.from(d.values())}}function gn(t={},a=typeof localStorage<"u"?localStorage:null){if(!t.date)return{success:!1,error:"Handover date is required."};let e=(t.collectorName||"All Physical Cash / General Till").trim(),n=Math.max(0,Math.round(Number(t.countedCash||0)*100)/100),l=Math.max(0,Math.round(Number(t.expectedCash||0)*100)/100),o=Math.round((n-l)*100)/100,d=t.denominationCount!=null?ke(t.denominationCount):null,f="balanced";o<0?f="shortage":o>0&&(f="surplus");let c=a||(typeof localStorage<"u"?localStorage:null),y=It(c),b=y.findIndex(i=>Nt(i?.date)===Nt(t.date)&&lt(i?.collectorName)===lt(e)),k=new Date().toISOString();if(b>=0){let i=y[b];if(!t.correctionReason)return{success:!1,error:`Correction reason is mandatory. Handover for ${e} on ${t.date} was already signed off. Direct edits are forbidden; please provide a correction reason to record an audit log.`,existingRecord:i,requiresCorrectionReason:!0};let w={id:`corr-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,timestamp:k,previousCounted:i.countedCash,previousCountedCash:i.countedCash,previousExpectedCash:i.expectedCash,previousVariance:i.variance,previousStatus:i.status,newCounted:n,newCountedCash:n,newExpectedCash:l,newVariance:o,newStatus:f,reason:String(t.correctionReason||"Correction recorded").trim(),editedBy:String(t.handedOverTo||"Owner").trim()},h={...i,countedCash:n,expectedCash:l,variance:o,status:f,handedOverTo:String(t.handedOverTo||i.handedOverTo||"Owner").trim(),notes:String(t.notes||i.notes||"").trim(),lastModifiedAt:k,corrections:[...i.corrections||[],w]};if(d&&(h.denominationCount=d),y[b]=h,c&&typeof c.setItem=="function")try{c.setItem(Qt,JSON.stringify(y))}catch{}return{success:!0,record:h,handover:h,isCorrection:!0}}let p={id:`handover-${t.date}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,date:t.date,collectorName:e,expectedCash:l,countedCash:n,variance:o,status:f,handedOverTo:String(t.handedOverTo||"Owner").trim(),notes:String(t.notes||"").trim(),supervisorSignature:String(t.supervisorSignature||"").trim(),handedOverAt:k,corrections:[]};if(d&&(p.denominationCount=d),y.push(p),c&&typeof c.setItem=="function")try{c.setItem(Qt,JSON.stringify(y))}catch{}return{success:!0,record:p,handover:p,isCorrection:!1}}function mn(t){if(!t)return"No handover record provided.";let a=["🤝 SHAHDARA ISP — CASH HANDOVER AUDIT",`Date: ${t.date} PKT`,`Collector / Handler: ${t.collectorName}`,`Handed Over To: ${t.handedOverTo||"Owner"}`,`Timestamp: ${t.handedOverAt||new Date().toISOString()}`,"-----------------------------------------",`• Expected Cash: PKR ${Number(t.expectedCash||0).toLocaleString()}`,`• Physical Counted: PKR ${Number(t.countedCash||0).toLocaleString()}`,`• Variance:      ${t.variance>=0?"+":""}PKR ${Number(t.variance||0).toLocaleString()} [${(t.status||"balanced").toUpperCase()}]`,t.notes?`• Notes: ${t.notes}`:null].filter(Boolean);return t.denominationCount&&(a.push("","[ DENOMINATION COUNT ]"),a.push(...Te(t.denominationCount).split(`
`))),Array.isArray(t.corrections)&&t.corrections.length>0&&(a.push("","[ AUDITED CORRECTION HISTORY ]"),t.corrections.forEach((e,n)=>{a.push(`${n+1}. At ${e.timestamp}: was PKR ${Number(e.previousCountedCash).toLocaleString()} (var: ${e.previousVariance}), corrected to PKR ${Number(e.newCountedCash).toLocaleString()} (var: ${e.newVariance})`),a.push(`   Reason: ${e.reason} · By: ${e.editedBy||"Owner"}`)})),a.push("-----------------------------------------","Tamper-Resistant Local Register · Shahdara ISP"),a.join(`
`)}function yn(t){if(!t)return"";let a=t.variance===0?"برابر / متوازن (Balanced)":t.variance<0?`کمی / شارٹیج (-PKR ${Math.abs(t.variance).toLocaleString()})`:`اضافی / سرپلس (+PKR ${t.variance.toLocaleString()})`,e=["*🤝 شاہدرہ آئی ایس پی — یومیہ کیش ہینڈ اوور و تصدیق*","*SHAHDARA ISP — CASH HANDOVER AUDIT*",`📅 تاریخ / Date: *${t.date} PKT*`,`👤 وصول کنندہ / Collector: *${t.collectorName}*`,`🏢 وصول شدہ برائے / Handed Over To: *${t.handedOverTo||"Owner"}*`,"━━━━━━━━━━━━━━━━━━━━━━",`• متوقع نقد کیش / Expected: *PKR ${Number(t.expectedCash||0).toLocaleString()}*`,`• گن کر وصول کیش / Counted: *PKR ${Number(t.countedCash||0).toLocaleString()}*`,`• فرق و پڑتال / Variance: *${a}*`,t.notes?`• تفصیلات / Notes: ${t.notes}`:null,`⏰ وقت تصدیق / Time: ${t.handedOverAt||""}`].filter(Boolean);return Array.isArray(t.corrections)&&t.corrections.length>0&&(e.push("","*📝 آڈٹ لاگ برائے درستگی / Correction Audit:*"),t.corrections.forEach((n,l)=>{e.push(`${l+1}. ${n.timestamp}: Counted PKR ${n.newCountedCash} (وجہ: ${n.reason})`)})),e.push("━━━━━━━━━━━━━━━━━━━━━━","_محفوظ آف لائن تصدیق · شاہدرہ نیٹ ورک_"),e.join(`
`)}function Cn(t,{title:a="Cash Handover Audit"}={}){return t?`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${m(a)} - ${m(t.date)}</title>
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
  <div class="row"><span>Date:</span><span class="bold">${m(t.date)}</span></div>
  <div class="row"><span>Collector:</span><span class="bold">${m(t.collectorName)}</span></div>
  <div class="row"><span>Received By:</span><span>${m(t.handedOverTo||"Owner")}</span></div>
  <div class="row"><span>Timestamp:</span><span>${m(t.handedOverAt?t.handedOverAt.slice(0,19).replace("T"," "):"")}</span></div>
  <div class="divider"></div>
  <div class="row"><span>Expected Cash:</span><span class="bold">PKR ${Number(t.expectedCash||0).toLocaleString()}</span></div>
  <div class="row"><span>Counted Cash:</span><span class="bold">PKR ${Number(t.countedCash||0).toLocaleString()}</span></div>
  <div class="row" style="font-size: 12px;"><span>Variance:</span><span class="bold">${t.variance>=0?"+":""}PKR ${Number(t.variance||0).toLocaleString()} (${m(t.status||"balanced")})</span></div>
  ${t.notes?`<div class="divider"></div><div><strong>Notes:</strong> ${m(t.notes)}</div>`:""}
  <div class="divider"></div>
  <div style="margin-top: 24px; display: flex; justify-content: space-between; font-size: 10px;">
    <div>Collector Signature: ____________</div>
    <div>Receiver Signature: ____________</div>
  </div>
  <div class="text-center" style="font-size: 9px; margin-top: 15px; color: #555;">Audited Local Closing · Non-Repudiable Entry</div>
</body>
</html>`:"<p>No handover record provided.</p>"}function Zn(t,{referenceDate:a=new Date,onToast:e,onHandoverSaved:n}={}){let l=document.getElementById("dailyClosingModal");if(!l)return null;let o=document.getElementById("dailyClosingDateInput"),d=document.getElementById("dailyClosingPrevDateBtn"),f=document.getElementById("dailyClosingNextDateBtn"),c=document.getElementById("dailyClosingTodayDateBtn"),y=document.getElementById("dcKpiTotal"),b=document.getElementById("dcKpiCount"),k=document.getElementById("dcKpiCash"),p=document.getElementById("dcKpiDigital"),i=document.getElementById("dcKpiExpenses"),w=document.getElementById("dcKpiNetCash"),h=document.getElementById("dcKpiNetBalance"),S=document.getElementById("dcKpiAttainment"),q=document.getElementById("dailyClosingSvgContainer"),I=document.getElementById("dailyClosingShopsTableBody"),_=document.getElementById("dailyClosingExpensesTableBody"),z=document.getElementById("dailyClosingReceiptsTableBody"),M=document.getElementById("dailyClosingReceiptsEmpty"),L=document.getElementById("dailyClosingExpensesEmpty"),G="customerNumber",X=!0,$="",W=document.getElementById("dailyClosingReceiptsSearch"),ht=document.getElementById("dailyClosingReceiptsCount"),dt=document.getElementById("resetDailyClosingReceiptsBtn"),pt=l&&typeof l.querySelectorAll=="function"?l.querySelectorAll("th[data-sort-dcr]"):[],mt=document.getElementById("dcCopySlipBtn"),vt=document.getElementById("dcShareWhatsAppBtn"),ut=document.getElementById("dcPrintA4Btn"),St=document.getElementById("dcPrintPosBtn"),it=document.getElementById("dcExportCsvBtn"),R=document.getElementById("handoverCollectorSelect"),wt=document.getElementById("handoverExpectedCashDisplay"),Y=document.getElementById("handoverCountedCashInput"),x=document.getElementById("handoverVarianceBadge"),J=document.getElementById("handoverToInput"),et=document.getElementById("handoverNotesInput"),rt=document.getElementById("handoverStatusBanner"),kt=document.getElementById("handoverCorrectionWrap"),yt=document.getElementById("handoverCorrectionReasonInput"),ct=document.getElementById("recordHandoverBtn"),At=document.getElementById("copyHandoverSlipBtn"),g=document.getElementById("shareHandoverWhatsAppBtn"),E=document.getElementById("printHandoverSlipBtn"),T=document.getElementById("closeDailyClosingModalBtn"),U=document.getElementById("closeDailyClosingSecondaryBtn"),j=document.getElementById("openDailyClosingModalBtn"),tt=document.getElementById("quickActionDailyClosing"),D=o&&o.value?o.value:bt(a);function Z(){let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:D});if(o&&(o.value=D),y&&(y.textContent=s(C.todayCollected)),b&&(b.textContent=`${C.todayCount} Receipts`),k&&(k.textContent=`${s(C.cashCollected)} (${C.cashSharePct}%)`),p&&(p.textContent=`${s(C.digitalCollected)} (${C.digitalSharePct}%)`),i&&(i.textContent=`-${s(C.todayExpenses)}`),w&&(w.textContent=s(C.netCashInHand),w.style.color=C.netCashInHand>=0?"#0e5b4d":"#b91c1c"),h&&(h.textContent=s(C.netDayBalance)),S&&(S.textContent=`${C.targetAttainment}% (${C.statusLabel})`),q&&(q.innerHTML=un(C)),I&&(C.shops.length>0?I.innerHTML=C.shops.map(V=>`
          <tr>
            <td style="padding: 8px 10px; font-weight: 600;">${m(V.name)}</td>
            <td style="padding: 8px 10px; text-align: center;">
              <span class="badge ${V.isCash?"badge-cash":"badge-digital"}" style="padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; background: ${V.isCash?"#dcfce7":"#dbeafe"}; color: ${V.isCash?"#166534":"#1e40af"};">
                ${V.isCash?"Physical Cash":"Digital/Bank"}
              </span>
            </td>
            <td style="padding: 8px 10px; text-align: right;">${V.count}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700;">${m(s(V.amount))}</td>
            <td style="padding: 8px 10px; text-align: right; color: var(--muted);">${V.percent}%</td>
          </tr>
        `).join(""):I.innerHTML=`<tr><td colspan="5" class="dash-empty-cell dash-empty-cell-muted">No collections recorded on ${m(D)}.</td></tr>`),_&&(C.expensesList.length>0?(L&&(L.hidden=!0),_.innerHTML=C.expensesList.map(V=>`
          <tr>
            <td style="padding: 8px 10px; font-weight: 600; color: var(--ds-danger);">${m(V.category)}</td>
            <td style="padding: 8px 10px;">${m(V.notes||"-")}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: var(--ds-danger);">${m(s(V.amount))}</td>
          </tr>
        `).join("")):(L&&(L.hidden=!1),_.innerHTML="")),z){let V=hn(C.receipts,$),Bt=fn(V,G,X);if(ht&&(C.receipts.length===0?ht.textContent="0 Receipts":$?ht.textContent=`${V.length} of ${C.receipts.length} Receipts`:ht.textContent=`${C.receipts.length} Receipts`),dt&&(dt.style.display=$?"inline-block":"none"),pt&&pt.length&&pt.forEach(Q=>{let Dt=Q.getAttribute("data-sort-dcr"),ft=Q.querySelector(".sort-indicator");Dt===G?(Q.setAttribute("aria-sort",X?"ascending":"descending"),ft&&(ft.textContent=X?"▲":"▼")):(Q.setAttribute("aria-sort","none"),ft&&(ft.textContent="⇅"))}),Bt.length>0)M&&(M.hidden=!0),z.innerHTML=Bt.map(Q=>`
          <tr>
            <td style="padding: 8px 10px; font-family: monospace;">#${Q.customerNumber}</td>
            <td style="padding: 8px 10px; font-weight: 600;">${m(Q.customerName)}</td>
            <td style="padding: 8px 10px; color: var(--muted);">${m(Q.mohalla)}</td>
            <td style="padding: 8px 10px; font-family: monospace;">${m(Q.billMonth)}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: var(--green);">${m(s(Q.amount))}</td>
            <td style="padding: 8px 10px;">
              <span class="badge ${Q.isCash?"badge-cash":"badge-digital"}" style="padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; background: ${Q.isCash?"#dcfce7":"#dbeafe"}; color: ${Q.isCash?"#166534":"#1e40af"};">
                ${m(Q.method)}
              </span>
            </td>
            <td style="padding: 8px 10px; color: var(--muted);">${m(Q.paidBy||"-")}</td>
          </tr>
        `).join("");else{if(M)if(M.hidden=!1,C.receipts.length>0){M.innerHTML=`No receipts matching &ldquo;<strong>${m($)}</strong>&rdquo; on this date. <button type="button" id="dailyClosingReceiptsClearInlineBtn" class="link-btn" style="background:none; border:none; color:var(--green); text-decoration:underline; cursor:pointer; font-size:11px; padding:0; margin-left:4px;">Clear search</button>`;let Q=document.getElementById("dailyClosingReceiptsClearInlineBtn");Q&&Q.addEventListener("click",()=>{$="",W&&(W.value=""),Z(),W&&W.focus()})}else M.textContent="No customer receipts recorded for this date.";z.innerHTML=""}}let A=R&&R.value||"All Physical Cash / General Till",N=Jt(v,D,A);if(R){let V=R.value,Bt=N.availableCollectors||["All Physical Cash / General Till"],Q=Array.from(R.options||[]).map(Dt=>Dt.value);Bt.join("|")!==Q.join("|")&&(R.innerHTML="",Bt.forEach(Dt=>{let ft=document.createElement("option");ft.value=Dt,ft.textContent=Dt,Dt===V&&(ft.selected=!0),R.appendChild(ft)}))}wt&&(wt.textContent=s(N.expectedCash));let O=R&&R.value||A,F=It(void 0,D).find(V=>V.collectorName===O);if(F){if(Y&&document.activeElement!==Y&&(Y.value=F.countedCash),J&&document.activeElement!==J&&(J.value=F.handedOverTo||"Owner"),et&&document.activeElement!==et&&(et.value=F.notes||""),rt){rt.hidden=!1;let V=Array.isArray(F.corrections)?F.corrections.length:0;rt.innerHTML=`
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
            <span>🔒 <strong>Signed Off:</strong> ${m(F.handedOverAt?F.handedOverAt.slice(0,16).replace("T"," "):"")} to <strong>${m(F.handedOverTo||"Owner")}</strong></span>
            <span class="badge" style="background: ${F.status==="balanced"?"#dcfce7":F.status==="surplus"?"#e0f2fe":"#fee2e2"}; color: ${F.status==="balanced"?"#166534":F.status==="surplus"?"#0369a1":"#991b1b"}; font-weight: 700; padding: 2px 6px; border-radius: 4px;">
              Variance: ${F.variance>=0?"+":""}${m(s(F.variance))} (${m(F.status)})
            </span>
          </div>
          ${V>0?`<div style="font-size: 11px; color: var(--muted); margin-top: 4px;">📝 ${V} Audited Correction(s) logged on this handover.</div>`:""}
        `}kt&&(kt.hidden=!1),ct&&(ct.textContent="Record Handover Correction (Audited)")}else rt&&(rt.hidden=!0),kt&&(kt.hidden=!0),ct&&(ct.textContent="Sign Off & Record Handover");let Tt=Number(Y?.value||0),Ut=Number(N.expectedCash||0),Kt=Math.round((Tt-Ut)*100)/100;x&&(Kt===0?(x.textContent="PKR 0 (Exact Match / متوازن)",x.style.background="#dcfce7",x.style.color="#166534"):Kt<0?(x.textContent=`-PKR ${Math.abs(Kt).toLocaleString()} (Shortage / کیش کم ہے)`,x.style.background="#fee2e2",x.style.color="#991b1b"):(x.textContent=`+PKR ${Kt.toLocaleString()} (Surplus / کیش زیادہ ہے)`,x.style.background="#e0f2fe",x.style.color="#0369a1"))}function st(){D=bt(new Date),$="",W&&(W.value=""),Z(),typeof l.showModal=="function"?l.showModal():l.setAttribute("open","")}function nt(){typeof l.close=="function"?l.close():l.removeAttribute("open")}return T&&T.addEventListener("click",nt),U&&U.addEventListener("click",nt),j&&j.addEventListener("click",st),tt&&tt.addEventListener("click",st),l.addEventListener("click",v=>{v.target===l&&nt()}),o&&o.addEventListener("change",()=>{o.value&&(D=o.value,Z())}),d&&d.addEventListener("click",()=>{let v=new Date(`${D}T12:00:00+05:00`);v.setDate(v.getDate()-1),D=bt(v),Z()}),f&&f.addEventListener("click",()=>{let v=new Date(`${D}T12:00:00+05:00`);v.setDate(v.getDate()+1),D=bt(v),Z()}),c&&c.addEventListener("click",()=>{D=bt(new Date),Z()}),mt&&mt.addEventListener("click",async()=>{let v=typeof t=="function"?t():{},C=Ge(v,new Date,{selectedDate:D});try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(C),e&&e("Daily closing slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),vt&&vt.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=dn(v,new Date,{selectedDate:D}),A=encodeURIComponent(C);window.open(`https://wa.me/?text=${A}`,"_blank"),e&&e("Opened WhatsApp daily closing briefing draft.")}),ut&&ut.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:D}),A=Fe(C,{format:"a4"}),N=window.open("","_blank");N&&(N.document.open(),N.document.write(A),N.document.close(),N.focus(),N.print())}),St&&St.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:D}),A=Fe(C,{format:"pos"}),N=window.open("","_blank");N&&(N.document.open(),N.document.write(A),N.document.close(),N.focus(),N.print())}),it&&it.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:D}),A=pn(C),N=new Blob([A],{type:"text/csv;charset=utf-8;"}),O=URL.createObjectURL(N),H=document.createElement("a");H.href=O,H.download=`shahdara_daily_closing_${D}.csv`,document.body.appendChild(H),H.click(),document.body.removeChild(H),URL.revokeObjectURL(O),e&&e(`Exported daily closing CSV for ${D}`)}),W&&W.addEventListener("input",()=>{$=W.value||"",Z()}),dt&&dt.addEventListener("click",()=>{$="",W&&(W.value=""),Z(),W&&W.focus()}),pt&&pt.length&&pt.forEach(v=>{let C=()=>{let A=v.getAttribute("data-sort-dcr");A&&(G===A?X=!X:(G=A,X=A!=="amount"),Z())};v.addEventListener("click",C),v.addEventListener("keydown",A=>{(A.key==="Enter"||A.key===" ")&&(A.preventDefault(),C())})}),R&&R.addEventListener("change",()=>{Z()}),Y&&Y.addEventListener("input",()=>{let v=typeof t=="function"?t():{},C=R&&R.value||"All Physical Cash / General Till",A=Jt(v,D,C),N=Number(Y.value||0),O=Number(A.expectedCash||0),H=Math.round((N-O)*100)/100;x&&(H===0?(x.textContent="PKR 0 (Exact Match / متوازن)",x.style.background="#dcfce7",x.style.color="#166534"):H<0?(x.textContent=`-PKR ${Math.abs(H).toLocaleString()} (Shortage / کیش کم ہے)`,x.style.background="#fee2e2",x.style.color="#991b1b"):(x.textContent=`+PKR ${H.toLocaleString()} (Surplus / کیش زیادہ ہے)`,x.style.background="#e0f2fe",x.style.color="#0369a1"))}),ct&&ct.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=R&&R.value||"All Physical Cash / General Till",A=Jt(v,D,C),N=Number(Y?.value||0),H=!!It(void 0,D).find(Ut=>Ut.collectorName===C),F=yt?yt.value.trim():"";if(H&&!F){e&&e("Please enter a correction reason before updating signed-off handover."),yt&&yt.focus();return}let Tt=gn({date:D,collectorName:C,expectedCash:A.expectedCash,countedCash:N,handedOverTo:J?J.value.trim():"Owner",notes:et?et.value.trim():"",correctionReason:F,isCorrection:H});if(!Tt.success)e&&e(Tt.error||"Failed to record handover.");else{yt&&(yt.value=""),e&&e(Tt.isCorrection?"Handover correction recorded and audited.":"Handover signed off successfully!"),Z();try{typeof n=="function"&&n(Tt)}catch{}}}),At&&At.addEventListener("click",async()=>{let v=R?R.value:"All Physical Cash / General Till",C=It(void 0,D),A=C.find(O=>O.collectorName===v)||C[0];if(!A){e&&e("No saved handover record to copy.");return}let N=mn(A);try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(N),e&&e("Cash handover slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),g&&g.addEventListener("click",()=>{let v=R?R.value:"All Physical Cash / General Till",C=It(void 0,D),A=C.find(H=>H.collectorName===v)||C[0];if(!A){e&&e("No saved handover record to share.");return}let N=yn(A),O=encodeURIComponent(N);window.open(`https://wa.me/?text=${O}`,"_blank"),e&&e("Opened WhatsApp cash handover briefing draft.")}),E&&E.addEventListener("click",()=>{let v=R?R.value:"All Physical Cash / General Till",C=It(void 0,D),A=C.find(H=>H.collectorName===v)||C[0];if(!A){e&&e("No saved handover record to print.");return}let N=Cn(A),O=window.open("","_blank");O&&(O.document.open(),O.document.write(N),O.document.close(),O.focus(),O.print())}),{open:st,close:nt,render:Z}}var bn=/^\d{4}-\d{2}$/,xn=864e5,$n=[31,28,31,30,31,30,31,31,30,31,30,31];function ne(t){return String(t).replace(/[۰-۹٠-٩０-９]/g,a=>{let e=a.charCodeAt(0);return e>=1776&&e<=1785?String(e-1776):e>=1632&&e<=1641?String(e-1632):String(e-65296)})}function Ot(t){if(typeof t!="string")return"";let a=ne(t.trim()),e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e)return"";let n=Number(e[1]),l=Number(e[2]),o=Number(e[3]);if(n<1||l<1||l>12)return"";let d=n%4===0&&n%100!==0||n%400===0,f=l===2&&d?29:$n[l-1];return o>=1&&o<=f?a:""}function vn(t){if(typeof t!="string")return"";let a=ne(t.trim());if(!bn.test(a))return"";let e=Number(a.slice(5,7));return Number(a.slice(0,4))>=1&&e>=1&&e<=12?a:""}function $t(t){if(typeof t=="number")return Number.isFinite(t)&&Math.abs(t)<=Number.MAX_SAFE_INTEGER?t:null;if(typeof t!="string")return null;let a=ne(t.trim()).replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)&&Math.abs(e)<=Number.MAX_SAFE_INTEGER?e:null}function Ue(t){return Rt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim().toLowerCase()}function Sn(t){return Rt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim()}function Ve(t,a){let e=Ot(t),n=Ot(a);if(!e||!n)return null;let l=Date.parse(`${e}T00:00:00Z`),o=Date.parse(`${n}T00:00:00Z`);return!Number.isFinite(l)||!Number.isFinite(o)?null:Math.round((l-o)/xn)}function We(t){return Math.round(t*10)/10}function wn(t){let a=$t(t);return a===null?0:a}function at(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function Ye(t,a,e,n=new Date){let l=n instanceof Date&&!Number.isNaN(n.getTime())?n:new Date,o=me(l),d=vn(e)||o.slice(0,7),f=xe(Array.isArray(a)?a:[]),c=be(t,f,l),y=new Map(c.map(h=>[Ue(h.shop),wn(h.unsettled)])),b=new Map,k=h=>{let S=Ue(h);return S?(b.has(S)||b.set(S,{shop:Sn(h),collected:0,sharePct:null,unsettled:y.get(S)??0,oldestUnsettledDate:null,oldestUnsettledDays:null,unsettledWarning:!1,avgSettlementLagDays:null,settlementsInMonth:0,lagSamples:0}),b.get(S)):null};for(let h of c)k(h.shop);for(let h of Ce(t)){let S=k(h.shop);if(!S)continue;let q=Ot(h.date),I=$t(h.amount);q&&q.slice(0,7)===d&&I!==null&&I!==0&&(S.collected+=I);let _=$t(h.remaining);_!==null&&_>0&&q&&q<=o&&(!S.oldestUnsettledDate||q<S.oldestUnsettledDate)&&(S.oldestUnsettledDate=q)}let p=new Set;for(let h of f){if(!h||typeof h.shop!="string"||!h.shop)continue;let S=Ot(h.date);if(!S||S.slice(0,7)!==d)continue;let q=typeof h.id=="string"?h.id.trim().toLowerCase():"";if(q){if(p.has(q))continue;p.add(q)}let I=k(h.shop);if(!I)continue;I.settlementsInMonth+=1;let _=I._lagSum||0,z=I.lagSamples,M=new Set;for(let L of Array.isArray(h.allocations)?h.allocations:[]){let G=L?`${String(L.paymentId??"").trim().toLowerCase()}|${Ot(L.date)}|${$t(L.amount)}`:"";if(G){if(M.has(G))continue;M.add(G)}let X=Ve(S,L&&L.date);X===null||X<0||(_+=X,z+=1)}I._lagSum=_,I.lagSamples=z}let i=[...b.values()],w=i.reduce((h,S)=>h+S.collected,0);for(let h of i){if(h.sharePct=w>0?We(h.collected/w*100):null,h.oldestUnsettledDate){let S=Ve(o,h.oldestUnsettledDate);h.oldestUnsettledDays=S===null?null:Math.max(0,S)}h.unsettledWarning=h.oldestUnsettledDays!==null&&h.oldestUnsettledDays>7,h.avgSettlementLagDays=h.lagSamples>0?We((h._lagSum||0)/h.lagSamples):null,delete h._lagSum}return i.sort((h,S)=>S.collected-h.collected||String(h.shop).localeCompare(String(S.shop))),{month:d,today:o,totalCollected:w,shops:i}}function Ze(t,a=null){let e=at(u("shopscore_title",a)),n=t&&Array.isArray(t.shops)?t.shops:[];if(n.length===0)return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><p>${at(u("shopscore_empty",a))}</p></article>`;let l=n.map(o=>{let d=y=>{let b=$t(y);return b===null||b<0?"—":at(u("shopscore_days",a,{count:b}))},f=$t(o.sharePct),c=f===null?"—":`${at(String(Math.min(100,Math.max(0,f))))}%`;return`
      <article class="shop-scorecard-card${o.unsettledWarning===!0?" shop-scorecard-card-warn":""}">
        <h4>${at(o.shop)}</h4>
        <p><span>${at(u("shopscore_collected",a))}</span><strong>${at(Wt($t(o.collected)))}</strong></p>
        <p><span>${at(u("shopscore_share",a))}</span><strong>${c}</strong></p>
        <p><span>${at(u("shopscore_unsettled",a))}</span><strong>${at(Wt($t(o.unsettled)))}</strong></p>
        <p><span>${at(u("shopscore_oldest",a))}</span><strong>${d(o.oldestUnsettledDays)}</strong></p>
        <p><span>${at(u("shopscore_lag",a))}</span><strong>${d(o.avgSettlementLagDays)}</strong></p>
        ${o.unsettledWarning===!0?`<p class="shop-scorecard-warn">⚠️ ${at(u("shopscore_warn",a))}</p>`:""}
      </article>`}).join("");return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><div class="shop-scorecard-cards">${l}</div><p class="shop-scorecard-note">${at(u("shopscore_note",a))}</p></article>`}var Ht=/^\d{4}-\d{2}$/,An=/nayapay|bandwidth|upstream|field/i;var Dn="Direct Cash",En={"۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9","٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9"};function Je(t){return typeof t=="string"?t.replace(/[۰-۹٠-٩]/g,a=>En[a]):t}function Pt(t){if(typeof t=="number")return Number.isFinite(t)?t:null;if(typeof t!="string")return null;let a=Je(t).trim().replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?e:null}function ae(t){return t===!0||t===1?!0:typeof t=="string"?["true","yes","1","voided","archived","deleted"].includes(t.trim().toLowerCase()):!1}function Nn(t){if(!t||typeof t!="object")return!1;if(ae(t.voided)||ae(t.archived)||ae(t.deleted))return!0;let a=typeof t.status=="string"?t.status.trim().toLowerCase():"";return["voided","void","archived","deleted","cancelled","canceled"].includes(a)}function Qe(t){if(typeof t!="string")return"";let a=Je(t).trim(),e=a.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!e)return"";let n=Number(e[1]),l=Number(e[2]),o=Number(e[3]),d=new Date(Date.UTC(n,l-1,o));return d.getUTCFullYear()===n&&d.getUTCMonth()===l-1&&d.getUTCDate()===o?a:""}function Xe(t){return String(t??"").replace(/[\r\n\u2028\u2029]+/g," ").replace(/\s+/g," ").trim()}function tn(t){let a=Qe(t);return a?a.slice(0,7):""}function kn(t){let a=ye(t?.method,t?.paidBy);return a?{channel:a,kind:"shop"}:ve(t?.method)?{channel:Se(t?.method),kind:"wallet"}:{channel:Dn,kind:"cash"}}function Tn(t,a){let e=new Map;for(let{payment:c}of Vt(t)){if(!c||typeof c!="object"||tn(c.date)!==a)continue;let{channel:y,kind:b}=kn(c),k=`${b}:${y}`,p=Pt(c.amount);if(p===null||p<=0)continue;let i=e.get(k)??{channel:y,kind:b,amount:0,count:0};i.amount+=p,i.count+=1,e.set(k,i)}let n=[...e.values()],l=n.filter(c=>c.kind==="cash"),o=n.filter(c=>c.kind==="shop").sort((c,y)=>y.amount-c.amount||c.channel.localeCompare(y.channel)),d=$e.map(c=>e.get(`wallet:${c}`)).filter(Boolean),f=[...l,...o,...d];for(let c of n)f.includes(c)||f.push(c);return f.map(c=>({channel:c.channel,kind:c.kind,amount:B(c.amount),count:c.count}))}function Gt(t){let a=Pt(t);return a!==null&&a>0?a:0}function _n(t,a){let e=0,n=0,l=0,o=0,d=Array.isArray(t?.customers)?t.customers:[];for(let f of d){let c=Array.isArray(f?.bills)?f.bills:[];for(let y of c)!y||y.month!==a||(e+=Gt(y.concessionAmount),n+=Gt(y.referralCreditAmount),l+=Gt(y.depositOffsetAmount),o+=Gt(y.feederHostCreditAmount))}return{concessionsTotal:B(e),referralCreditsTotal:B(n),depositOffsetsTotal:B(l),feederHostCreditsTotal:B(o)}}function oe(t){let a=t?.nonCashAdjustments??{};return{concessionsTotal:B(a.concessionsTotal),referralCreditsTotal:B(a.referralCreditsTotal),depositOffsetsTotal:B(a.depositOffsetsTotal),feederHostCreditsTotal:B(a.feederHostCreditsTotal)}}function ie(t){return t.concessionsTotal+t.referralCreditsTotal+t.depositOffsetsTotal+t.feederHostCreditsTotal}function In(t,a){let e=0,n=0,l=0;for(let{payment:o}of Vt(t)){if(!o||typeof o!="object"||tn(o.date)!==a||le(o))continue;let d=Me(o),f=Pt(o.amount),c=f===null?0:Math.round(f*100);n+=d,e+=Math.max(0,c-d),d>0&&(l+=1)}return{billCollections:B(e/100),ticketChargesCollected:B(n/100),ticketChargeReceiptCount:l}}function Pn(t,a){let e=0,n=0;for(let l of Ee(t)){if(l.billingType!=="billed"||l.status!=="Resolved"||!(l.billedAmount>0))continue;let o=String(l.resolvedAt||"").slice(0,7);if(!(!Ht.test(o)||o>a)){if(l.chargePaid){let d=String(l.chargePaidAt||"").slice(0,7);if(!Ht.test(d)||d<=a)continue}e+=l.billedAmount,n+=1}}return{ticketChargesPending:B(e),ticketChargesPendingCount:n}}function r(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function B(t){let a=Number(t||0);return Number.isFinite(a)?Math.round(a):0}function se(t){if(!Ht.test(String(t||"")))return"—";try{return new Intl.DateTimeFormat(void 0,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(`${t}-01T00:00:00Z`))}catch{return String(t)}}function Bn(t,a,e={}){let n=Ht.test(String(a||""))?String(a):"",l=Array.isArray(e.complaints)?e.complaints:[],o=Array.isArray(e.settlements)?e.settlements:[],d=Array.isArray(e.tickets)?e.tickets:[],f=Array.isArray(e.roznamchaDays)?e.roznamchaDays:[],c=e.notes&&typeof e.notes=="object"?e.notes:{},y=e.savedSnapshot&&typeof e.savedSnapshot=="object"?e.savedSnapshot:null,b=e.referenceDate instanceof Date?e.referenceDate:new Date;if(!n)return{month:"",validMonth:!1,collected:0,receiptCount:0,pendingArrears:0,arrearsBillCount:0,arrearsCutoff:"",arrearsPartial:!1,shopSettled:0,shopSettledCount:0,shopSettledByShop:[],collectionChannels:[],closingCashInHand:null,nonCashAdjustments:{concessionsTotal:0,referralCreditsTotal:0,depositOffsetsTotal:0,feederHostCreditsTotal:0},billCollections:0,ticketChargesCollected:0,ticketChargeReceiptCount:0,ticketChargesPending:0,ticketChargesPendingCount:0,expenses:0,expenseCount:0,expenseCategories:[],bandwidthFieldExpenses:0,profit:0,isLoss:!1,nasirShare:0,aqibShare:0,installationNet:0,installationSurplus:0,installationSubsidy:0,installationCount:0,installationRecordedCount:0,installationPartial:!1,installationCapexIncluded:!1,distributableProfit:0,totalComplaints:0,totalDowntime:0,areaOutageComplaints:0,areaOutageDowntime:0,topCauses:[],savedSnapshot:null,note:"",badDebtWrittenOff:0,badDebtCustomerCount:0};let p=de(t,n,b).summary||{},i=fe(t?.customers,n),w=e.includeInstallationCapexInSplit===!0,h=B(p.profit),S=w?h-B(i.subsidy):h,q=w?S>0?Math.round(S*ce):0:B(p.share),I=pe(e.charityReservePct),_=I>0?he(S,I):null,z=_?_.shareEach:q,M=Array.isArray(p.categoryBreakdown)?p.categoryBreakdown:[],L=M.filter(x=>An.test(String(x.category||""))).reduce((x,J)=>x+B(J.amount),0),G=re(t,n,b),X=new Set,$=o.filter(x=>{if(!x||typeof x!="object"||Nn(x))return!1;let J=Qe(x.date);if(!J||J.slice(0,7)!==n)return!1;let et=Pt(x.amount);if(et===null||et<=0)return!1;let rt=typeof x.id=="string"?x.id.trim():"";if(rt){if(X.has(rt))return!1;X.add(rt)}return!0}),W=new Map;for(let x of $){let J=Rt(String(x.shop||""))||"Unknown shop",et=W.get(J)??{shop:J,amount:0,count:0};et.amount+=B(Pt(x.amount)),et.count+=1,W.set(J,et)}let ht=[...W.values()].sort((x,J)=>J.amount-x.amount),dt=Tn(t,n),pt=_n(t,n),mt=In(t,n),vt=Pn(d,n),ut=De(t,f,n,o),St=ut?{balance:B(ut.balance),monthEndDate:ut.monthEndDate,lastClosedDate:ut.lastClosedDate,monthEndClosed:ut.monthEndClosed===!0}:null,it=e.badDebt&&typeof e.badDebt=="object"?e.badDebt:{},R=B(Number.isFinite(Number(it.activeTotal))?Number(it.activeTotal):0),wt=Number.isSafeInteger(Number(it.activeCount))&&Number(it.activeCount)>0?Number(it.activeCount):0,Y=He(l,n);return{month:n,validMonth:!0,collected:B(p.revenue),receiptCount:Number(p.receiptCount||0),pendingArrears:B(G.total),arrearsBillCount:Number(G.billCount||0),arrearsCutoff:String(G.cutoff||""),arrearsPartial:G.partial===!0,shopSettled:$.reduce((x,J)=>x+B(Pt(J.amount)),0),shopSettledCount:$.length,shopSettledByShop:ht,collectionChannels:dt,closingCashInHand:St,nonCashAdjustments:pt,billCollections:mt.billCollections,ticketChargesCollected:mt.ticketChargesCollected,ticketChargeReceiptCount:mt.ticketChargeReceiptCount,ticketChargesPending:vt.ticketChargesPending,ticketChargesPendingCount:vt.ticketChargesPendingCount,expenses:B(p.expenses),expenseCount:Number(p.expenseCount||0),expenseCategories:M,bandwidthFieldExpenses:L,profit:h,isLoss:p.isLoss===!0,nasirShare:z,aqibShare:z,..._&&_.charityReserve>0?{charityReservePct:_.charityReservePct,charityReserve:_.charityReserve}:{},installationNet:B(i.net),installationSurplus:B(i.surplus),installationSubsidy:B(i.subsidy),installationCount:i.installCount,installationRecordedCount:i.recordedCount,installationPartial:i.hasPartial===!0,installationCapexIncluded:w,distributableProfit:_&&_.charityReserve>0?_.distributableProfit:S,totalComplaints:Number(Y.totalComplaints||0),totalDowntime:Number(Y.totalDowntime||0),areaOutageComplaints:Number(Y.areaOutageComplaints||0),areaOutageDowntime:Number(Y.areaOutageDowntime||0),topCauses:(Array.isArray(Y.byCause)?Y.byCause:[]).filter(x=>Number(x.incidents||0)>0).map(x=>({category:x.category,incidents:x.incidents,totalDowntime:x.totalDowntime})),badDebtWrittenOff:R,badDebtCustomerCount:wt,savedSnapshot:y&&y.month===n?{savedAt:String(y.savedAt||""),collection:B(y.collection),pending:B(y.pending),profit:B(y.profit)}:null,note:Pe(c,n)}}function Rn(t){if(!t||!t.validMonth)return"Owner Khata Closing: koi mahina muntakhib nahi.";let a=[`📕 Owner Khata Closing — ${se(t.month)}`,`Total Bills Collected: ${s(t.collected)} (${t.receiptCount} receipts)`,`Pending Arrears: ${s(t.pendingArrears)}`,`Shop Cash Settled: ${s(t.shopSettled)} (${t.shopSettledCount} handovers)`,`Expenses: ${s(t.expenses)} (${t.expenseCount} entries)`,`NayaPay Bandwidth + Field Expenses: ${s(t.bandwidthFieldExpenses)}`,`Net Profit: ${s(t.profit)}${t.isLoss?" (loss)":""}`,`Nasir share (50%): ${s(t.nasirShare)} · Aqib share (50%): ${s(t.aqibShare)}`,`Complaints: ${t.totalComplaints} · Network Offline: ${t.totalDowntime} h (zone-wide: ${t.areaOutageComplaints} faults, ${t.areaOutageDowntime} h)`];if((t.ticketChargesCollected>0||t.ticketChargesPending>0)&&a.splice(2,0,`Ticket Charges Collected: ${s(t.ticketChargesCollected)}`,`Ticket Charges Pending: ${s(t.ticketChargesPending)}`),t.charityReserve>0){let n=a.findIndex(o=>o.startsWith("Nasir share")),l=`Charity / Sadqah & Emergency Reserve (${t.charityReservePct}%): ${s(t.charityReserve)} — set aside before the 50/50 split`;n>=0?a.splice(n,0,l):a.push(l)}if(t.closingCashInHand){let n=t.closingCashInHand;a.splice(2,0,`Closing Cash-in-Hand (Roznamcha): ${s(n.balance)}${n.monthEndClosed?` · drawer band ${n.monthEndDate}`:" · expected (mahina abhi band nahi hua)"}`)}Array.isArray(t.collectionChannels)&&t.collectionChannels.length&&a.splice(2,0,`Channel Split: ${t.collectionChannels.map(n=>`${Xe(n.channel)} ${s(n.amount)}`).join(" · ")}`);let e=oe(t);return ie(e)>0&&a.push(`Non-Cash Adjustments: Concessions ${s(e.concessionsTotal)} · Referral Credits ${s(e.referralCreditsTotal)} · Deposit Offsets ${s(e.depositOffsetsTotal)}${e.feederHostCreditsTotal>0?` · Feeder Host Credits ${s(e.feederHostCreditsTotal)}`:""}`),t.installationCount>0&&(t.installationSubsidy>0||t.installationSurplus>0)&&(a.push(t.installationNet>=0?`Installation surplus: ${s(t.installationSurplus)}`:`Installation subsidy (borne by the ISP): ${s(t.installationSubsidy)}`),t.installationCapexIncluded&&a.push(`Distributable profit (after installation subsidy): ${s(t.distributableProfit)}`)),t.badDebtWrittenOff>0&&a.push(`Bad Debt Written Off: ${s(t.badDebtWrittenOff)} (${t.badDebtCustomerCount} customer${t.badDebtCustomerCount===1?"":"s"})`),t.note&&a.push(`Owner note: ${Xe(t.note)}`),a.push("Ye report sirf khulasa hai — is se koi bill, payment ya khata tabdeel nahi hota."),a.join(`
`)}function Mn(t){if(!t||!t.validMonth)return"<!doctype html><html><body><p>No month selected.</p></body></html>";let a=t.expenseCategories.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),e=t.shopSettledByShop.map(c=>`<tr><td>${r(c.shop)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),n=(Array.isArray(t.collectionChannels)?t.collectionChannels:[]).map(c=>`<tr><td>${r(c.channel)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),l=t.topCauses.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.incidents))}</td><td>${r(String(c.totalDowntime))} h</td></tr>`).join(""),o=oe(t),d=ie(o)>0?`<h2>Non-cash adjustments</h2>
  <div class="pair"><span>Concessions</span><strong>${r(s(o.concessionsTotal))}</strong></div>
  <div class="pair"><span>Referral credits</span><strong>${r(s(o.referralCreditsTotal))}</strong></div>
  <div class="pair"><span>Security deposit offsets</span><strong>${r(s(o.depositOffsetsTotal))}</strong></div>${o.feederHostCreditsTotal>0?`
  <div class="pair"><span>Feeder host bijli credits</span><strong>${r(s(o.feederHostCreditsTotal))}</strong></div>`:""}`:"",f=t.installationCount>0?`
  <div class="pair"><span>${t.installationNet>=0?"Net installation surplus":"Net installation subsidy (borne by the ISP)"} (${r(String(t.installationCount))} new installation${t.installationCount===1?"":"s"})</span><strong>${r(s(Math.abs(t.installationNet)))}</strong></div>${t.installationCapexIncluded?`
  <div class="pair"><span>Distributable profit (after installation subsidy)</span><strong>${r(s(t.distributableProfit))}</strong></div>`:""}`:"";return`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Owner Khata Closing — ${r(se(t.month))}</title><style>
    body{font-family:system-ui,Arial,sans-serif;color:#111;max-width:720px;margin:24px auto;padding:0 16px}
    h1{font-size:20px}h2{font-size:16px;margin-top:24px;border-bottom:1px solid #ccc;padding-bottom:4px}
    table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 4px;border-bottom:1px solid #eee}td:last-child,th:last-child{text-align:right}
    .pair{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #eee}.note{background:#f6f6f6;padding:12px;border-radius:8px;white-space:pre-wrap}
    .foot{color:#555;font-size:12px;margin-top:24px}
  </style></head><body>
  <h1>📕 Monthly Business &amp; Network Health Report</h1>
  <p><strong>Shahdara ISP</strong> · ${r(se(t.month))}</p>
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
  <div class="pair"><span>Aqib share (50% of positive profit)</span><strong>${r(s(t.aqibShare))}</strong></div>${f}
  ${e?`<h2>Shop cash settled by shop</h2><table><tr><th>Shop</th><th>Handovers</th><th>Amount</th></tr>${e}</table>`:""}
  ${n?`<h2>Collections by channel</h2><table><tr><th>Channel</th><th>Receipts</th><th>Amount</th></tr>${n}</table>`:""}
  ${t.closingCashInHand?`<div class="pair"><span>Closing Cash-in-Hand (Roznamcha) — ${t.closingCashInHand.monthEndClosed?`drawer closed ${r(t.closingCashInHand.monthEndDate)}`:"expected, month-end day not closed"}</span><strong>${r(s(t.closingCashInHand.balance))}</strong></div>`:""}
  ${d}
  ${a?`<h2>Expenses by category</h2><table><tr><th>Category</th><th>Entries</th><th>Amount</th></tr>${a}</table>`:""}
  <h2>Network reliability</h2>
  <div class="pair"><span>Total Complaints</span><strong>${r(String(t.totalComplaints))}</strong></div>
  <div class="pair"><span>Total Network Offline Hours</span><strong>${r(String(t.totalDowntime))} h</strong></div>
  <div class="pair"><span>Zone-wide faults</span><strong>${r(String(t.areaOutageComplaints))} faults · ${r(String(t.areaOutageDowntime))} h</strong></div>
  ${l?`<h2>Outages by cause</h2><table><tr><th>Cause</th><th>Incidents</th><th>Hours</th></tr>${l}</table>`:""}
  ${t.savedSnapshot?`<h2>Saved monthly closing</h2><div class="pair"><span>Saved at</span><strong>${r(t.savedSnapshot.savedAt)}</strong></div><div class="pair"><span>Saved collection / profit</span><strong>${r(s(t.savedSnapshot.collection))} / ${r(s(t.savedSnapshot.profit))}</strong></div>`:"<h2>Saved monthly closing</h2><p>No saved monthly closing snapshot for this month.</p>"}
  ${t.note?`<h2>Owner closing note</h2><div class="note">${r(t.note)}</div>`:""}
  <p class="foot">This report only summarizes the ledger — it never changes bills, payments, expenses, or customers. Pending Arrears counts unpaid balances on bills through this month, with payments counted through ${r(t.arrearsCutoff||"month end")}.</p>
  </body></html>`}function ma(t,{onToast:a}={}){let e=typeof document<"u"?document.getElementById("ownerKhataModal"):null;if(!e)return null;let n=i=>e.querySelector(`#${i}`),l=qt();function o(){let i=t(),w=(i.monthlyClosings??[]).find(h=>h.month===l)??null;return Bn(i,l,{complaints:we(),settlements:Yt(),tickets:Ne(),notes:Zt(),roznamchaDays:Ae(),charityReservePct:ue().charityReservePct,savedSnapshot:w,includeInstallationCapexInSplit:ge().includeInstallationCapexInSplit})}function d(){let i=o(),w=n("ownerKhataSummaryLine");w&&(w.textContent=i.validMonth?`Collected ${s(i.collected)} · Arrears ${s(i.pendingArrears)} · Expenses ${s(i.expenses)} · Net profit ${s(i.profit)} · ${i.totalComplaints} complaints · ${i.totalDowntime} h offline`:"Choose a month to see its closing report.");let h=n("ownerKhataBody");if(h){let q=i.shopSettledByShop.map($=>`<p><span>${r($.shop)}</span><strong>${r(s($.amount))}</strong><small> · ${r(String($.count))} handovers</small></p>`).join(""),I=i.expenseCategories.map($=>`<p><span>${r($.category)}</span><strong>${r(s($.amount))}</strong><small> · ${r(String($.count))} entries</small></p>`).join(""),_=i.topCauses.map($=>`<p><span>${r($.category)}</span><strong>${r(String($.incidents))} faults · ${r(String($.totalDowntime))} h</strong></p>`).join(""),z=i.collectionChannels.map($=>`<p><span>${r($.kind==="cash"?u("khata2_channel_direct_cash"):$.channel)}</span><strong>${r(s($.amount))}</strong><small> · ${r(u($.count===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:$.count}))}</small></p>`).join(""),M=i.closingCashInHand?`<p><span>${r(u("khata2_cash_in_hand"))}</span><strong>${r(s(i.closingCashInHand.balance))}</strong><small> · ${r(i.closingCashInHand.monthEndClosed?u("khata2_cash_closed_through",null,{date:i.closingCashInHand.monthEndDate}):u("khata2_cash_expected"))}</small></p>`:"",L=oe(i),G=ie(L)>0?`
          <p><span>${r(u("khata2_noncash_title"))}</span></p>
          <p><span>${r(u("khata2_noncash_concessions"))}</span><strong>${r(s(L.concessionsTotal))}</strong></p>
          <p><span>${r(u("khata2_noncash_referral"))}</span><strong>${r(s(L.referralCreditsTotal))}</strong></p>
          <p><span>${r(u("khata2_noncash_deposit"))}</span><strong>${r(s(L.depositOffsetsTotal))}</strong></p>${L.feederHostCreditsTotal>0?`
          <p><span>${r(u("khata2_noncash_feeder"))}</span><strong>${r(s(L.feederHostCreditsTotal))}</strong></p>`:""}`:"",X=i.charityReserve>0?`<p><span>${r(u("charity_reserve_label"))}</span><strong>${r(s(i.charityReserve))}</strong><small> · ${r(u("charity_reserve_share_note",null,{pct:i.charityReservePct}))}</small></p>`:"";h.innerHTML=`
        <article class="owner-khata-section"><h3>Financials</h3>
          <p><span>Total Bills Collected</span><strong>${r(s(i.collected))}</strong><small> · ${r(String(i.receiptCount))} receipts</small></p>
          <p><span>${r(u("khata2_ticket_collected"))}</span><strong>${r(s(i.ticketChargesCollected))}</strong>${i.ticketChargeReceiptCount?`<small> · ${r(u(i.ticketChargeReceiptCount===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:i.ticketChargeReceiptCount}))}</small>`:""}</p>
          <p><span>Pending Arrears</span><strong>${r(s(i.pendingArrears))}</strong><small> · ${r(String(i.arrearsBillCount))} bills · through ${r(i.arrearsCutoff||"month end")}${i.arrearsPartial?" (month still open)":""}</small></p>
          <p><span>${r(u("khata2_ticket_pending"))}</span><strong>${r(s(i.ticketChargesPending))}</strong>${i.ticketChargesPendingCount?`<small> · ${r(u(i.ticketChargesPendingCount===1?"khata2_ticket_sing":"khata2_ticket_plur",null,{count:i.ticketChargesPendingCount}))}</small>`:""}</p>
          <p><span>Shop Cash Settled</span><strong>${r(s(i.shopSettled))}</strong><small> · ${r(String(i.shopSettledCount))} handovers</small></p>
          ${q}
          ${z?`<p><span>${r(u("khata2_channels_title"))}</span></p>${z}`:""}
          ${G}
          <p><span>Expenses</span><strong>${r(s(i.expenses))}</strong><small> · ${r(String(i.expenseCount))} entries</small></p>
          <p><span>NayaPay Bandwidth + Field Expenses</span><strong>${r(s(i.bandwidthFieldExpenses))}</strong><small> · keyword-matched categories</small></p>
          ${I}
          <p><span>Net Profit${i.isLoss?" (loss)":""}</span><strong>${r(s(i.profit))}</strong></p>
          ${X}
          <p><span>Nasir share (50%)</span><strong>${r(s(i.nasirShare))}</strong></p>
          <p><span>Aqib share (50%)</span><strong>${r(s(i.aqibShare))}</strong></p>
          ${i.installationCount>0?`<p><span>${r(u(i.installationNet>=0?"capex_net_surplus":"capex_net_subsidy"))}</span><strong>${r(s(Math.abs(i.installationNet)))}</strong><small> · ${r(u("capex_install_count",null,{count:i.installationCount}))}${i.installationPartial?` · ${r(u("capex_partial_note"))}`:""}</small></p>`:""}
          ${i.installationCount>0&&i.installationCapexIncluded?`<p><span>${r(u("capex_distributable_profit"))}</span><strong>${r(s(i.distributableProfit))}</strong></p>`:""}
          ${i.installationCount>0&&!i.installationCapexIncluded?`<p><span>${r(u("capex_tracked_separately"))}</span></p>`:""}
          ${M}
        </article>
        ${Ze(Ye(t(),Yt(),l))}
        <article class="owner-khata-section"><h3>Network reliability</h3>
          <p><span>Total Complaints</span><strong>${r(String(i.totalComplaints))}</strong></p>
          <p><span>Total Network Offline Hours</span><strong>${r(String(i.totalDowntime))} h</strong></p>
          <p><span>Zone-wide faults</span><strong>${r(String(i.areaOutageComplaints))} faults · ${r(String(i.areaOutageDowntime))} h</strong></p>
          ${_}
        </article>
        <article class="owner-khata-section"><h3>Saved monthly closing</h3>
          ${i.savedSnapshot?`<p><span>Saved at</span><strong>${r(i.savedSnapshot.savedAt)}</strong></p><p><span>Saved collection / profit</span><strong>${r(s(i.savedSnapshot.collection))} / ${r(s(i.savedSnapshot.profit))}</strong></p>`:"<p>No saved monthly closing snapshot for this month.</p>"}
        </article>
        <p class="owner-khata-footnote">This report only summarizes the ledger — it never changes bills, payments, expenses, or customers. Same month, same ledger → same numbers.</p>`}let S=n("ownerKhataNote");S&&(S.value=i.note)}let f=n("ownerKhataMonth");f&&(f.value=l,f.addEventListener("change",()=>{l=f.value||qt(),d()}));let c=n("ownerKhataSaveNoteBtn");c&&c.addEventListener("click",()=>{let i=n("ownerKhataNote"),w=Ie(Zt(),l,i?i.value:"");_e(w)?(a&&a("Closing note saved for this month."),d()):a&&a("Closing note could not be saved on this device.")});let y=n("ownerKhataPrintBtn");y&&y.addEventListener("click",()=>{let i=Mn(o()),w=typeof window<"u"?window.open("","_blank"):null;if(!w){a&&a("Pop-up blocked — allow pop-ups, then tap Print again.");return}w.document.write(i),w.document.close(),w.focus()});let b=n("ownerKhataCopyBtn");b&&b.addEventListener("click",async()=>{let i=Rn(o());try{typeof navigator<"u"&&navigator.clipboard&&navigator.clipboard.writeText?(await navigator.clipboard.writeText(i),a&&a("Closing summary copied — paste it into WhatsApp.")):a&&a("Copy is not available on this device.")}catch{a&&a("Copy failed — try again.")}});let k=n("ownerKhataCloseBtn");k&&k.addEventListener("click",()=>e.close());let p=typeof document<"u"?document.getElementById("openOwnerKhataModalBtn"):null;return p&&p.addEventListener("click",()=>{l=qt(),f&&(f.value=l),d(),e.showModal()}),{open(i={}){Ht.test(String(i.month||""))&&(l=String(i.month)),f&&(f.value=l),d(),e.showModal()},refresh(){d()}}}export{sn as a,Hn as b,Kn as c,qn as d,zn as e,Qt as f,m as g,bt as h,Lt as i,ze as j,je as k,xt as l,Yn as m,It as n,Jt as o,Zn as p,r as q,Bn as r,ma as s};
