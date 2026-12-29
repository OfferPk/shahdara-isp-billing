import{a as Be}from"./chunk-2XGS6GBN.js";import{B as Ut,Ba as ue,C as oe,D as ie,E as le,Gg as De,Hg as Ee,Ic as ve,Mc as Se,Mq as s,Pm as Yt,Qm as Ne,Rm as ke,Rr as Pe,Sm as _e,Xa as p,Yb as Ht,Yc as we,Zc as Ae,ab as Wt,b as se,bb as he,db as fe,eb as Pt,ec as $e,gb as ge,hb as me,ir as Te,lb as Vt,nb as ye,oa as re,or as Ie,pr as Bt,qa as ce,qb as Ce,sa as de,sb as be,ua as pe,ub as xe}from"./chunk-4X4OBH4M.js";var R=t=>String(t??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[a]),Zt=t=>String(t).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296)).replace(/[\u06f0-\u06f9\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-(a.charCodeAt(0)>=1776?1776:1632))),Ze=t=>String(t??"").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,""),at=(t,a)=>{try{return t?.[a]}catch{return}},mt=t=>t===!0||t===1||typeof t=="string"&&["true","yes","y"].includes(t.trim().toLowerCase()),Xe=new Set(["","-","—","unknown","tbd","n/a","na","null","undefined","none","نامعلوم","?"]),Re=t=>{let a=Ze(t).trim();return Xe.has(a.toLowerCase().replace(/\u0640/g,""))?"":a},Et=t=>{let a=null;if(typeof t=="number")a=Number.isFinite(t)?t:null;else if(typeof t=="string"){let e=Zt(t).replace(/\u066b/g,".").replace(/\u066c/g,",").trim();/^-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$/.test(e)&&(a=Number(e.replace(/,/g,"")))}return a===null||!Number.isFinite(a)||Math.abs(a)>1e14?null:Math.round(a)},qt=t=>!!t&&typeof t=="object"&&!Array.isArray(t)&&!mt(at(t,"deleted")),Je=t=>{let a=typeof t=="string"?Zt(t).trim():"",e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e||Number(e[1])<1)return String(t??"");let n=new Date(Date.UTC(2e3,Number(e[2])-1,Number(e[3])));return n.setUTCFullYear(Number(e[1])),`${String(n.getUTCFullYear()).padStart(4,"0")}-${String(n.getUTCMonth()+1).padStart(2,"0")}-${String(n.getUTCDate()).padStart(2,"0")}`===a?new Intl.DateTimeFormat(void 0,{dateStyle:"medium",timeZone:"UTC"}).format(n):String(t??"")};function Qe(t,a=null){let e=null;try{e=a&&typeof at(a,"forMonth")=="function"?a:Pe({customers:[t]})}catch{e=null}let n=0,l=new Set,o=at(t,"bills");for(let m of Array.isArray(o)?o:[]){let y=at(m,"month"),k=typeof y=="string"?Zt(y).trim():"",b=/^(\d{4})-(\d{1,2})$/.exec(k);if(!b||Number(b[1])<1||Number(b[2])<1||Number(b[2])>12)continue;let i=`${b[1]}-${String(Number(b[2])).padStart(2,"0")}`;if(l.has(i))continue;l.add(i);let S=null;try{S=e?.forMonth(at(t,"id"),i)}catch{S=null}let u=Et(at(S,"balanceDueCents"));u!==null&&u>0&&(n+=u)}let d=null;try{d=Et(Bt(t))}catch{try{let m={};for(let y of Object.keys(t??{}))m[y]=at(t,y);m.bills=[],d=Et(Bt(m))}catch{d=null}}let h=d!==null&&d>0?d:0,c=n+h;return{billDuesCents:n,manualBaqayaCents:h,totalCents:c,billDues:n/100,manualBaqaya:h/100,total:c/100}}function Pn(t){if(!qt(t)||mt(at(t,"isFreeConnection")))return"";let a=0;try{a=Et(Bt(t))??0}catch{a=0}return a<=0?"":`<span class="manual-baqaya-badge">${R(p("baqaya_card_badge",null,{amount:s(a/100)}))}</span>`}function Bn(t,a=null){if(!qt(t)||mt(at(t,"archived"))||mt(at(t,"isFreeConnection")))return"";let e=Qe(t,a),n=`<button type="button" class="additional-pending-btn" data-additional-pending="${R(t.id)}" aria-label="${R(p("addpend_edit"))}">`;return e.manualBaqayaCents<=0?`<span class="additional-pending-controls">${n}${R(p("addpend_add"))}</button></span>`:`<span class="additional-pending-controls"><span class="additional-pending-total">${R(p("addpend_total_label",null,{amount:s(e.totalCents/100)}))}</span><span class="additional-pending-breakdown">${R(p("addpend_breakdown",null,{bill:s(e.billDuesCents/100),additional:s(e.manualBaqayaCents/100)}))}</span>${n}✎</button></span>`}function Rn(t){if(!qt(t)||mt(at(t,"isFreeConnection")))return"";let a=0;try{a=Et(Bt(t))??0}catch{a=0}return a<=0?"":`<article class="profile-summary-stat manual-baqaya-stat"><span>${R(p("baqaya_stat_label"))}</span><strong>${R(s(a/100))}</strong><small>${R(p("baqaya_stat_sub"))}</small></article>`}function tn(t){return t.remainingCents<=0?t.settledCents<=0&&(t.adjustedCents??0)>0?{key:"adjusted",label:p("baqaya_status_adjusted")}:{key:"paid",label:p("baqaya_status_paid")}:t.settledCents>0?{key:"partial",label:p("baqaya_status_partial")}:(t.adjustedCents??0)>0?{key:"adjusted_partial",label:p("baqaya_status_adjusted_partial")}:{key:"pending",label:p("baqaya_status_pending")}}function Ln(t,{archived:a=!1}={}){let e=Ie(t),n=e.reduce((d,h)=>{let c=Et(h?.remainingCents);return d+(c!==null&&c>0?c:0)},0),l=qt(t)&&!mt(a)&&!mt(at(t,"archived"))&&!mt(at(t,"isFreeConnection")),o=e.map(d=>{let h=tn(d),c=d.settledCents>0?`<small class="manual-baqaya-settled">${R(p("baqaya_entry_settled_part",null,{amount:s(d.settledCents/100)}))}</small>`:"",m=(d.adjustedCents??0)>0?`<small class="manual-baqaya-settled">${R(p("baqaya_entry_adjusted_part",null,{amount:s(d.adjustedCents/100)}))}</small>`:"",k=d.settledCents>0&&d.remainingCents>0?l?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${R(d.id)}">${R(p("baqaya_edit"))}</button></span><span class="manual-baqaya-locked">${R(p("baqaya_amount_locked_note"))}</span>`:`<span class="manual-baqaya-locked">${R(p("baqaya_locked_note"))}</span>`:d.settledCents>0?`<span class="manual-baqaya-locked">${R(p("baqaya_locked_note"))}</span>`:l?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${R(d.id)}">${R(p("baqaya_edit"))}</button><button type="button" class="text-button danger" data-remove-baqaya="${R(d.id)}">${R(p("baqaya_remove"))}</button></span>`:"";return`<li class="manual-baqaya-row">
      <span class="manual-baqaya-main"><strong>${R(s(d.amount))}</strong><small>${R(p("baqaya_entry_for",null,{date:Je(d.date)}))}</small>${Re(d.note)?`<small class="manual-baqaya-note" dir="auto">${R(Re(d.note))}</small>`:""}</span>
      <span class="manual-baqaya-side"><span class="manual-baqaya-status manual-baqaya-status-${h.key}">${R(h.label)}</span><strong>${R(p("baqaya_entry_remaining",null,{amount:s(d.remainingCents/100)}))}</strong>${c}${m}${k}</span>
    </li>`}).join("");return`<div class="manual-baqaya-heading"><h3>${R(p("baqaya_title"))}</h3>${l?`<button type="button" class="secondary-button" data-add-baqaya>${R(p("baqaya_add"))}</button>`:""}</div>
  ${n>0?`<p class="manual-baqaya-total">${R(p("baqaya_total_label",null,{amount:s(n/100)}))}</p>`:""}
  ${o?`<ul class="manual-baqaya-list">${o}</ul>`:`<p class="manual-baqaya-empty">${R(p("baqaya_empty"))}</p>`}
  <p class="manual-baqaya-hint">${R(p("baqaya_collect_hint"))}</p>`}var Jt="shahdara_daily_cash_handovers_v1";function He(t){return String(t).replace(/[\u06f0-\u06f9]/g,a=>String(a.charCodeAt(0)-1776)).replace(/[\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-1632)).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296))}function Kt(t){if(typeof t=="number")return Number.isFinite(t)&&t>=0?Math.round(t*100)/100:null;if(typeof t!="string")return null;let a=He(t.trim()).replace(/[,٬]/g,"");if(!/^\d+(\.\d{1,2})?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?Math.round(e*100)/100:null}function zt(t){return t===!0||t===1||typeof t=="string"&&t.trim().toLowerCase()==="true"}function j(t){if(typeof t!="string")return"";let a=t.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,"").replace(/\s+/g," ").trim(),e=a.toLowerCase();return["","n/a","na","not set","not-set","notset","-","--","none","null","undefined"].includes(e)?"":a}function Nt(t){return typeof t!="string"?"":He(t.trim()).slice(0,10)}function en(t){if(typeof t!="string"||!/^\d{4}-\d{2}-\d{2}$/.test(t))return!1;let a=new Date(`${t}T00:00:00Z`);return!Number.isNaN(a.getTime())&&a.toISOString().slice(0,10)===t&&t.slice(0,4)!=="0000"}function nn(t){if(typeof t!="string")return t;let a=t.trimStart();return/^[=+\-@|%]/.test(a)&&!/^-\d+(\.\d+)?$/.test(a)?`'${t}`:t}function jt(t){return typeof t=="string"&&j(t)?`s:${t.trim()}`:typeof t=="number"&&Number.isFinite(t)?`n:${t}`:""}function yt(t){return!!t&&typeof t=="object"&&!Array.isArray(t)}function f(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function ut(t){return f(t)}function Ct(t=new Date){if(!t||isNaN(t.getTime()))return"";let a=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Karachi",year:"numeric",month:"2-digit",day:"2-digit"}),e=Object.fromEntries(a.formatToParts(t).filter(n=>n.type!=="literal").map(n=>[n.type,n.value]));return`${e.year}-${e.month}-${e.day}`}function Rt(t){let a=j(t);if(!a)return!0;let e=a.toLowerCase();return e.includes("jazzcash")||e.includes("easypaisa")||e.includes("bank")||e.includes("raast")||e.includes("online")||e.includes("portal")?!1:e.includes("cash")||e===""}function Le(t,a=""){let e=j(t).toLowerCase(),n=j(a).toLowerCase();return e.includes("waseem")||n.includes("waseem")?"Waseem Abbasi Shop":e.includes("hassan")||n.includes("hassan")||e.includes("balla")||n.includes("balla")?"Hassan Balla Shop":Rt(t)?"Direct Field / Doorstep Cash":"Digital & Online Wallets"}function Me(t,a=""){let e=j(a);if(e)return e;let n=j(t).toLowerCase();return n.includes("waseem")?"Waseem Abbasi":n.includes("hassan")||n.includes("balla")?"Hassan":Rt(t)?"Direct / Counter Till":"Online / Digital Settlement"}function bt(t={},a=new Date,e={}){let n=Nt(e?.selectedDate),l=en(n)?n:Ct(a)||Ct(new Date),o=l.slice(0,7),[d,h]=o.split("-"),c=parseInt(d,10)||2026,m=parseInt(h,10)||10,y=new Date(c,m,0).getDate()||30,k=0,b=new Set;for(let g of Array.isArray(t?.customers)?t.customers:[]){if(!yt(g)||zt(g.archived))continue;let A=jt(g.id);if(A){if(b.has(A))continue;b.add(A)}let T=Array.isArray(g.bills)?g.bills:[];for(let Y of T){if(!yt(Y))continue;let z=Kt(Y.dueAmount);Nt(Y.month).slice(0,7)===o&&z!==null&&z>0&&(k+=Math.round(z*100))}}let i=Math.round(k/100),S=i>0?Math.round(i/y):0,u=0,v=0,q=0,B=0,I=new Map,M=new Map,K=new Map,O=new Map,F=[],G=new Set;for(let g of Array.isArray(t?.customers)?t.customers:[]){if(!yt(g)||zt(g.archived))continue;let A=Array.isArray(g.bills)?g.bills:[];for(let T of A){if(!yt(T))continue;let Y=Array.isArray(T.payments)?T.payments:[];for(let z of Y)if(yt(z)&&!zt(z.voided)&&Nt(z.date)===l){let D=Kt(z.amount),H=jt(z.id);if(D!==null&&D>0&&!(H&&G.has(H))){H&&G.add(H);let it=Math.round(D*100);u+=it,v++;let Q=j(z.method)||"Cash";I.set(Q,(I.get(Q)||0)+D),M.set(Q,(M.get(Q)||0)+1);let $=Rt(Q);$?q+=it:B+=it;let C=Le(Q,z.paidBy),w=K.get(C)||{amount:0,count:0,isCash:$};K.set(C,{amount:w.amount+D,count:w.count+1,isCash:$});let E=Me(Q,z.paidBy),W=O.get(E)||{amount:0,count:0};O.set(E,{amount:W.amount+D,count:W.count+1}),F.push({id:z.id,customerId:g.id,customerNumber:g.customerNumber,customerName:j(g.name)||"Subscriber",mohalla:j(g.mohalla)||j(g.zone)||"Shahdara",billMonth:T.month,amount:D,method:Q,paidBy:j(z.paidBy),date:z.date,isCash:$,shopName:C,collectorName:E})}}}}if(F.length===0&&Array.isArray(t?.billing)&&t.billing.length>0)for(let g of t.billing){if(!yt(g))continue;let A=Array.isArray(g.payments)?g.payments:g.amount&&Nt(g.date)===l?[g]:[];for(let T of A)if(!(!yt(T)||zt(T.voided))&&Nt(T.date)===l){let Y=Kt(T.amount),z=jt(T.id||g.id);if(Y!==null&&Y>0&&!(z&&G.has(z))){z&&G.add(z);let D=Math.round(Y*100);u+=D,v++;let H=j(T.method)||j(T.paymentMethod)||j(g.paymentMethod)||"Cash";I.set(H,(I.get(H)||0)+Y),M.set(H,(M.get(H)||0)+1);let it=Rt(H);it?q+=D:B+=D;let Q=j(T.paidBy)||j(T.collector)||j(T.collectorName)||j(g.collectorName),$=Le(H,Q),C=K.get($)||{amount:0,count:0,isCash:it};K.set($,{amount:C.amount+Y,count:C.count+1,isCash:it});let w=Me(H,Q),E=O.get(w)||{amount:0,count:0};O.set(w,{amount:E.amount+Y,count:E.count+1}),F.push({id:T.id||g.id,customerId:g.customerId||T.customerId||"",customerNumber:g.customerNumber||T.customerNumber||"",customerName:j(g.customerName)||j(T.customerName)||"Subscriber",mohalla:j(g.mohalla)||"Shahdara",billMonth:g.month||o,amount:Y,method:H,paidBy:Q,date:T.date,isCash:it,shopName:$,collectorName:w})}}}let x=Math.round(u/100),st=Math.round(q/100),ct=Math.round(B/100),ot=S>0?Math.round(x/S*100):x>0?100:0,Dt=v>0?Math.round(x/v):0,ht=[...I.entries()].map(([g,A])=>({method:g,amount:A,count:M.get(g)||1,percent:x>0?Math.round(A/x*100):0,isCash:Rt(g)})).sort((g,A)=>A.amount-g.amount),$t=[...K.entries()].map(([g,A])=>({name:g,amount:A.amount,count:A.count,percent:x>0?Math.round(A.amount/x*100):0,isCash:A.isCash})).sort((g,A)=>A.amount-g.amount),lt=[...O.entries()].map(([g,A])=>({name:g,amount:A.amount,count:A.count,percent:x>0?Math.round(A.amount/x*100):0})).sort((g,A)=>A.amount-g.amount),vt=0,P=new Map,dt=[],nt=new Set;for(let g of Array.isArray(t?.expenses)?t.expenses:[])if(yt(g)&&Nt(g.date)===l){let A=Kt(g.amount),T=jt(g.id);if(A!==null&&A>0&&!(T&&nt.has(T))){T&&nt.add(T),vt+=Math.round(A*100);let Y=j(g.category)||"General";P.set(Y,(P.get(Y)||0)+A),dt.push({id:g.id,category:Y,amount:A,notes:j(g.notes),date:g.date})}}let N=Math.round(vt/100),_=dt.length,V=[...P.entries()].map(([g,A])=>({category:g,amount:A,count:dt.filter(T=>T.category===g).length,percent:N>0?Math.round(A/N*100):0})).sort((g,A)=>A.amount-g.amount),tt=st-N,rt=x-N,ft=x>0?Math.round(st/x*100):0,gt=x>0?Math.round(ct/x*100):0,St="no-activity",wt="No Activity Today";return v>0&&(ot>=100?(St="exceeded",wt="Target Met (100%+)"):ot>=60?(St="on-track",wt="On Track"):(St="below-target",wt="Below Target")),{todayStr:l,currentMonth:o,todayCollected:x,todayCount:v,dailyTarget:S,targetAttainment:ot,averageTicket:Dt,methods:ht,shops:$t,collectors:lt,cashCollected:st,digitalCollected:ct,cashSharePct:ft,digitalSharePct:gt,todayExpenses:N,todayExpenseCount:_,expensesList:dt,expenseCategories:V,netCashInHand:tt,netDayBalance:rt,receipts:F,closingStatus:St,statusLabel:wt}}function qe(t,a=new Date,e={}){let n=bt(t,a,e),l=["💰 SHAHDARA ISP — DAILY REGISTER CLOSING",`Date: ${n.todayStr} PKT`,"-----------------------------------------",`• Total Collections Today: ${s(n.todayCollected)} (${n.todayCount} transactions)`,`• Daily Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• Average Ticket Size: ${s(n.averageTicket)}`,`• Closing Status: ${n.statusLabel}`,"","[ CASH RECONCILIATION & TILL ]",`• Physical Cash In: ${s(n.cashCollected)} (${n.cashSharePct}%)`,`• Digital / Online In: ${s(n.digitalCollected)} (${n.digitalSharePct}%)`,`• Expenses Paid Today: ${s(n.todayExpenses)} (${n.todayExpenseCount} items)`,`• 💵 Net Cash in Hand: ${s(n.netCashInHand)}`,`• 📊 Net Day Balance: ${s(n.netDayBalance)}`,"","[ PAYMENT METHODS TODAY ]"];if(n.methods.length>0?n.methods.forEach(o=>{l.push(`• ${o.method}: ${s(o.amount)} (${o.percent}%)`)}):l.push(`• No receipts recorded for ${n.todayStr}`),n.shops.length>0&&(l.push("","[ SHOP & COLLECTOR TOTALS ]"),n.shops.forEach(o=>{l.push(`• ${o.name}: ${s(o.amount)} (${o.count} receipts · ${o.percent}%)`)}),n.collectors.length>0)){let o=n.collectors.map(d=>`${d.name}: ${s(d.amount)} (${d.count})`).join(" | ");l.push(`• Collectors / Handlers: ${o}`)}return n.expensesList.length>0&&(l.push("","[ EXPENSES PAID TODAY ]"),n.expensesList.forEach(o=>{l.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),l.push("-----------------------------------------","Verified Local Device Register · Shahdara ISP"),l.join(`
`)}function an(t,a=new Date,e={}){let n=bt(t,a,e),l=["*💰 شاہدرہ آئی ایس پی — یومیہ رجسٹر کلوزنگ*","*SHAHDARA ISP — DAILY REGISTER CLOSING*",`📅 تاریخ / Date: *${n.todayStr} PKT*`,"━━━━━━━━━━━━━━━━━━━━━━",`• کل وصولیاں / Collections: *${s(n.todayCollected)}* (${n.todayCount} رسیدیں / txs)`,`• یومیہ ٹارگٹ / Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• اوسط فی کسٹمر / Average Ticket: ${s(n.averageTicket)}`,`• یومیہ کیفیت / Status: *${n.statusLabel}*`,"","*💵 کیش اور دراز کا کھاتہ / Cash in Till*",`• نقد کیش وصولی / Cash In: *${s(n.cashCollected)}* (${n.cashSharePct}%)`,`• ڈیجیٹل و آن لائن / Digital In: *${s(n.digitalCollected)}* (${n.digitalSharePct}%)`,`• آج کے اخراجات / Expenses Paid: *${s(n.todayExpenses)}* (${n.todayExpenseCount} items)`,`• 🟢 *خالص نقد کیش دراز میں / Net Cash in Hand: ${s(n.netCashInHand)}*`,`• 📊 مجموعی یومیہ بیلنس / Net Day Balance: *${s(n.netDayBalance)}*`,"","*🏪 دوکان و کلیکشن پوائنٹس / Shops & Points*"];return n.shops.length>0?n.shops.forEach(o=>{l.push(`• ${o.name}: ${s(o.amount)} (${o.count} txs)`)}):l.push("• کوئی وصولی درج نہیں / No collections recorded"),n.expensesList.length>0&&(l.push("","*📋 آج کے ادا شدہ اخراجات / Expenses Paid*"),n.expensesList.forEach(o=>{l.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),l.push("━━━━━━━━━━━━━━━━━━━━━━","_تصدیق شدہ آف لائن رجسٹر · شاہدرہ نیٹ ورک_"),l.join(`
`)}function sn(t){function a(n){return n==null?'""':`"${String(nn(n)).replace(/"/g,'""')}"`}let e=[];e.push(["SHAHDARA ISP — DAILY CASH REGISTER & CLOSING AUDIT"]),e.push(["Date",t.todayStr,"Month",t.currentMonth]),e.push(["Total Collections (PKR)",t.todayCollected,"Receipts Count",t.todayCount]),e.push(["Daily Target (PKR)",t.dailyTarget,"Target Attainment %",`${t.targetAttainment}%`]),e.push(["Physical Cash In (PKR)",t.cashCollected,"Digital Collections (PKR)",t.digitalCollected]),e.push(["Expenses Paid Today (PKR)",t.todayExpenses,"Net Cash in Hand (PKR)",t.netCashInHand]),e.push(["Net Day Balance (PKR)",t.netDayBalance,"Closing Status",t.statusLabel]),e.push([]),e.push(["--- PAYMENT METHODS & CHANNELS ---"]),e.push(["Method Name","Type","Amount (PKR)","Count","Share %"]);for(let n of t.methods??[])e.push([n.method,n.isCash?"Physical Cash":"Digital/Bank",n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- SHOP & POINT ATTRIBUTION ---"]),e.push(["Shop / Point Name","Amount (PKR)","Count","Share %"]);for(let n of t.shops??[])e.push([n.name,n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- OPERATING EXPENSES TODAY ---"]),e.push(["Expense ID","Date","Category","Amount (PKR)","Description / Notes"]);for(let n of t.expensesList??[])e.push([n.id,n.date,n.category,n.amount,n.notes]);(t.expensesList??[]).length===0&&e.push(["None",t.todayStr,"N/A",0,"No operational expenses recorded today"]),e.push([]),e.push(["--- CUSTOMER RECEIPTS RECORDED TODAY ---"]),e.push(["Customer #","Subscriber Name","Mohalla / Area","Bill Month","Amount (PKR)","Payment Method","Paid By / Collector","Shop Attribution"]);for(let n of t.receipts??[])e.push([n.customerNumber,n.customerName,n.mohalla,n.billMonth,n.amount,n.method,n.paidBy,n.shopName]);return(t.receipts??[]).length===0&&e.push(["N/A","No receipts","N/A","N/A",0,"N/A","N/A","N/A"]),"\uFEFF"+e.map(n=>n.map(a).join(",")).join(`\r
`)}function Oe(t,{format:a="a4",title:e="Shahdara ISP Daily Closing",ispName:n="Shahdara ISP Network Operations"}={}){return a==="pos"||a==="thermal"?`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${f(e)} - 80mm POS</title>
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
    <h1 class="bold">${f(n)}</h1>
    <p class="bold">DAILY REGISTER CLOSING (روزنامچہ)</p>
    <p>Date: ${f(t.todayStr)} PKT</p>
    <p>Status: ${f(t.statusLabel)}</p>
  </div>

  <div class="divider"></div>

  <div class="flex-row">
    <span>Total Collections:</span>
    <span class="bold">${f(s(t.todayCollected))}</span>
  </div>
  <div class="flex-row">
    <span>Receipts Count:</span>
    <span>${t.todayCount} txs</span>
  </div>
  <div class="flex-row">
    <span>Daily Target:</span>
    <span>${f(s(t.dailyTarget))} (${t.targetAttainment}%)</span>
  </div>
  <div class="flex-row">
    <span>Average Ticket:</span>
    <span>${f(s(t.averageTicket))}</span>
  </div>

  <div class="divider"></div>

  <div class="bold" style="margin-bottom: 3px;">TILL & CASH RECONCILIATION:</div>
  <div class="flex-row">
    <span>• Physical Cash In:</span>
    <span class="bold">${f(s(t.cashCollected))}</span>
  </div>
  <div class="flex-row">
    <span>• Digital / Online In:</span>
    <span>${f(s(t.digitalCollected))}</span>
  </div>
  <div class="flex-row">
    <span>• Expenses Paid Today:</span>
    <span>-${f(s(t.todayExpenses))}</span>
  </div>

  <div class="highlight-box">
    <div style="font-size: 10px;">NET CASH IN HAND (DRAWER FLOAT)</div>
    <div class="highlight-val">${f(s(t.netCashInHand))}</div>
    <div style="font-size: 9px;">Net Day Balance: ${f(s(t.netDayBalance))}</div>
  </div>

  <div class="divider"></div>

  <div class="bold" style="margin-bottom: 3px;">SHOP / POINT BREAKDOWN:</div>
  ${(t.shops??[]).map(o=>`
    <div class="flex-row">
      <span>${f(o.name)}:</span>
      <span class="bold">${f(s(o.amount))} (${o.count})</span>
    </div>
  `).join("")}

  ${(t.expensesList??[]).length>0?`
    <div class="divider"></div>
    <div class="bold" style="margin-bottom: 3px;">EXPENSES PAID TODAY:</div>
    ${(t.expensesList??[]).map(o=>`
      <div class="flex-row">
        <span>${f(o.category)}:</span>
        <span>${f(s(o.amount))}</span>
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
  <title>${f(e)} - A4 Register Closing Statement</title>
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
        <h1 class="header-logo">${f(n)}</h1>
        <p class="header-subtitle">Executive Daily Cash Register &amp; Till Closing Statement (یومیہ روزنامچہ)</p>
      </td>
      <td class="meta-box">
        <div><strong>Closing Date:</strong> ${f(t.todayStr)} PKT</div>
        <div><strong>Register Month:</strong> ${f(t.currentMonth)}</div>
        <div><strong>Closing Status:</strong> ${f(t.statusLabel)}</div>
      </td>
    </tr>
  </table>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-label">Total Collections</div>
      <div class="kpi-value">${f(s(t.todayCollected))}</div>
      <div class="kpi-sub">${t.todayCount} total receipts</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Physical Cash In</div>
      <div class="kpi-value">${f(s(t.cashCollected))}</div>
      <div class="kpi-sub">${t.cashSharePct}% of day collections</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Expenses Paid Today</div>
      <div class="kpi-value" style="color: #b91c1c;">${f(s(t.todayExpenses))}</div>
      <div class="kpi-sub">${t.todayExpenseCount} expense vouchers</div>
    </div>
    <div class="kpi-card highlight">
      <div class="kpi-label">Net Cash in Hand (Till)</div>
      <div class="kpi-value">${f(s(t.netCashInHand))}</div>
      <div class="kpi-sub">Drawer physical balance</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Target Attainment</div>
      <div class="kpi-value">${t.targetAttainment}%</div>
      <div class="kpi-sub">Target: ${f(s(t.dailyTarget))}/day</div>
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
              <td><strong>${f(o.name)}</strong></td>
              <td><span class="badge ${o.isCash?"badge-cash":"badge-digital"}">${o.isCash?"Cash":"Online"}</span></td>
              <td class="text-right">${o.count}</td>
              <td class="text-right"><strong>${f(s(o.amount))}</strong></td>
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
              <td><strong>${f(o.category)}</strong></td>
              <td>${f(o.notes||"-")}</td>
              <td class="text-right" style="color: #b91c1c;"><strong>${f(s(o.amount))}</strong></td>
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
          <td><strong>${f(o.customerName)}</strong></td>
          <td>${f(o.mohalla)}</td>
          <td>${f(o.billMonth)}</td>
          <td><span class="badge ${o.isCash?"badge-cash":"badge-digital"}">${f(o.method)}</span></td>
          <td>${f(o.paidBy||"-")}</td>
          <td class="text-right"><strong>${f(s(o.amount))}</strong></td>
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
</html>`}function on(t){let n=t.todayCollected||0,l=t.cashCollected||0,o=t.digitalCollected||0,d=t.todayExpenses||0,h=t.netCashInHand,c=380,m=n>0?Math.max(2,Math.round(l/n*c)):0,y=n>0?Math.max(0,c-m):0,k=t.dailyTarget||1,b=Math.min(100,t.targetAttainment||0),i=Math.round(b/100*c),S=t.closingStatus==="exceeded"?"#10b981":t.closingStatus==="on-track"?"#3b82f6":t.closingStatus==="below-target"?"#f59e0b":"#94a3b8";return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 180" width="100%" class="daily-closing-svg" role="img" aria-label="Daily register closing visualization">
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
  <text x="20" y="44" font-size="11" fill="var(--text-muted, #64748b)">Date: ${ut(t.todayStr)} PKT · ${t.todayCount} Receipts</text>

  <!-- Right Till Telemetry Card -->
  <rect x="420" y="16" width="200" height="148" rx="8" fill="url(#dcCardGrad)" stroke="var(--border-color, #cbd5e1)" stroke-width="1"/>
  <text x="432" y="38" font-size="10" font-weight="700" fill="#64748b" letter-spacing="0.05em">NET CASH IN HAND (TILL)</text>
  <text x="432" y="66" font-size="18" font-weight="800" fill="${h>=0?"#0e5b4d":"#b91c1c"}">${ut(s(h))}</text>
  <text x="432" y="86" font-size="10" fill="#64748b">Physical cash left in drawer</text>

  <line x1="432" y1="96" x2="608" y2="96" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3,3"/>

  <text x="432" y="112" font-size="10" fill="#475569">Expenses Paid: <tspan font-weight="700" fill="#b91c1c">-${ut(s(d))}</tspan></text>
  <text x="432" y="128" font-size="10" fill="#475569">Net Day Balance: <tspan font-weight="700" fill="#0f172a">${ut(s(t.netDayBalance))}</tspan></text>
  
  <rect x="432" y="136" width="100" height="18" rx="4" fill="${S}" opacity="0.2"/>
  <text x="440" y="149" font-size="9" font-weight="700" fill="${S}">${ut(t.statusLabel)}</text>

  <!-- Collections Stacked Bar -->
  <text x="20" y="68" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">COLLECTIONS MIX (${ut(s(n))})</text>
  <rect x="20" y="76" width="${c}" height="20" rx="4" fill="#e2e8f0"/>
  ${n>0?`
    <rect x="20" y="76" width="${m}" height="20" rx="4" fill="url(#dcCashGrad)"/>
    <rect x="${20+m}" y="76" width="${y}" height="20" rx="4" fill="url(#dcDigitalGrad)"/>
  `:""}

  <!-- Legend -->
  <circle cx="25" cy="108" r="4" fill="#10b981"/>
  <text x="33" y="112" font-size="10" fill="var(--text-primary, #334155)">Cash In: ${ut(s(l))} (${t.cashSharePct}%)</text>

  <circle cx="210" cy="108" r="4" fill="#3b82f6"/>
  <text x="218" y="112" font-size="10" fill="var(--text-primary, #334155)">Digital / Online: ${ut(s(o))} (${t.digitalSharePct}%)</text>

  <!-- Benchmark Run Rate Gauge -->
  <text x="20" y="134" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">DAILY TARGET ATTAINMENT (${t.targetAttainment}%)</text>
  <rect x="20" y="142" width="${c}" height="10" rx="5" fill="#e2e8f0"/>
  <rect x="20" y="142" width="${i}" height="10" rx="5" fill="${S}"/>
  <text x="20" y="164" font-size="9" fill="var(--text-muted, #64748b)">Benchmark: ${ut(s(t.dailyTarget))}/day · ${t.todayCount} receipts</text>
</svg>`}function Kn(t,a=new Date,e={}){let n=e.onToast,l=e.clipboard,o=typeof e.getState=="function"?e.getState:typeof t=="function"?t:()=>t,d=o()||t,h=e.getReferenceDate?e.getReferenceDate():a||new Date,c=bt(d,h),m=document.getElementById("dashboardDailyClosingValue"),y=document.getElementById("dashboardDailyClosingPeriod"),k=document.getElementById("dashboardClosingStatusBadge"),b=document.getElementById("quickActionDailyClosingSlip");m&&(m.textContent=c.todayCount>0?p("dash_closing_value",null,{amount:s(c.todayCollected),count:c.todayCount}):p("dash_no_payments")),y&&(c.todayCount>0||c.todayExpenses>0?y.textContent=p("dash_closing_target",null,{target:s(c.dailyTarget),pct:c.targetAttainment,cash:s(c.netCashInHand)}):y.textContent=p("dash_closing_target_alt",null,{target:s(c.dailyTarget),pct:c.targetAttainment}));let i={"no-activity":"dash_closing_status_no",exceeded:"dash_closing_status_met","on-track":"dash_closing_status_track","below-target":"dash_closing_status_below"};if(k){let S=i[c.closingStatus];k.textContent=S?p(S):c.statusLabel,k.className=`closing-badge badge-${c.closingStatus}`}b&&((b.dataset?b.dataset.wired:b.getAttribute?.("data-wired"))||(b.dataset?b.dataset.wired="true":b.setAttribute&&b.setAttribute("data-wired","true"),b.addEventListener("click",async()=>{let u=o()||t,q=qe(u,new Date),B=!1,I=l||(typeof navigator<"u"?navigator.clipboard:null);if(I&&typeof I.writeText=="function")try{await I.writeText(q),B=!0}catch{B=!1}if(!B&&typeof document<"u")try{let K=document.createElement("textarea");K.value=q,K.style.position="fixed",K.style.opacity="0",document.body.appendChild(K),K.select(),B=document.execCommand("copy"),document.body.removeChild(K)}catch{B=!1}typeof n=="function"&&n(B?p("dash_closing_copied"):p("dash_closing_ready"));let M=document.getElementById("dailyClosingModal");M&&typeof M.showModal=="function"&&!M.open&&M.showModal()})))}function ln(t=[],a=""){if(!Array.isArray(t))return[];let e=String(a||"").trim().toLowerCase();return e?t.filter(n=>{if(!n)return!1;let l=String(n.customerNumber||"").toLowerCase(),o=String(n.customerName||"").toLowerCase(),d=String(n.mohalla||"").toLowerCase(),h=String(n.billMonth||"").toLowerCase(),c=String(n.method||"").toLowerCase(),m=String(n.paidBy||"").toLowerCase(),y=String(n.amount||"");return l.includes(e)||o.includes(e)||d.includes(e)||h.includes(e)||c.includes(e)||m.includes(e)||y.includes(e)}):[...t]}function rn(t=[],a="customerNumber",e=!0){return Array.isArray(t)?[...t].sort((l,o)=>{let d=l?l[a]:void 0,h=o?o[a]:void 0;if(a==="customerNumber"||a==="amount"){let k=Number(d)||0,b=Number(h)||0;return e?k-b:b-k}let c=String(d||"").toLowerCase(),m=String(h||"").toLowerCase(),y=c.localeCompare(m);return e?y:-y}):[]}function kt(t=typeof localStorage<"u"?localStorage:null,a=null){if(!t||typeof t.getItem!="function")return[];try{let e=t.getItem(Jt);if(!e)return[];let n=JSON.parse(e);return Array.isArray(n)?a?n.filter(l=>l&&l.date===a):n:[]}catch{return[]}}function Xt(t={},a,e="all"){let n=a||Ct(new Date),l=bt(t,new Date,{selectedDate:n}),o=(l.receipts||[]).filter(y=>y.isCash),d=new Set;d.add("All Physical Cash / General Till"),(l.collectors||[]).forEach(y=>{y.name&&d.add(y.name)}),(l.shops||[]).forEach(y=>{y.isCash&&y.name&&d.add(y.name)});let h=!e||e==="all"||e==="All Physical Cash / General Till",c=o.filter(y=>h?!0:y.collectorName===e||y.shopName===e||y.paidBy===e),m=0;return c.forEach(y=>{m+=Math.round(Number(y.amount||0)*100)}),{date:n,collectorName:h?"All Physical Cash / General Till":e,expectedCash:Math.round(m/100),receiptCount:c.length,receipts:c,availableCollectors:Array.from(d)}}function cn(t={},a=typeof localStorage<"u"?localStorage:null){if(!t.date)return{success:!1,error:"Handover date is required."};let e=(t.collectorName||"All Physical Cash / General Till").trim(),n=Math.max(0,Math.round(Number(t.countedCash||0)*100)/100),l=Math.max(0,Math.round(Number(t.expectedCash||0)*100)/100),o=Math.round((n-l)*100)/100,d=t.denominationCount!=null?De(t.denominationCount):null,h="balanced";o<0?h="shortage":o>0&&(h="surplus");let c=a||(typeof localStorage<"u"?localStorage:null),m=kt(c),y=m.findIndex(i=>i.date===t.date&&i.collectorName===e),k=new Date().toISOString();if(y>=0){let i=m[y];if(!t.correctionReason)return{success:!1,error:`Correction reason is mandatory. Handover for ${e} on ${t.date} was already signed off. Direct edits are forbidden; please provide a correction reason to record an audit log.`,existingRecord:i,requiresCorrectionReason:!0};let S={id:`corr-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,timestamp:k,previousCounted:i.countedCash,previousCountedCash:i.countedCash,previousExpectedCash:i.expectedCash,previousVariance:i.variance,previousStatus:i.status,newCounted:n,newCountedCash:n,newExpectedCash:l,newVariance:o,newStatus:h,reason:String(t.correctionReason||"Correction recorded").trim(),editedBy:String(t.handedOverTo||"Owner").trim()},u={...i,countedCash:n,expectedCash:l,variance:o,status:h,handedOverTo:String(t.handedOverTo||i.handedOverTo||"Owner").trim(),notes:String(t.notes||i.notes||"").trim(),lastModifiedAt:k,corrections:[...i.corrections||[],S]};if(d&&(u.denominationCount=d),m[y]=u,c&&typeof c.setItem=="function")try{c.setItem(Jt,JSON.stringify(m))}catch{}return{success:!0,record:u,handover:u,isCorrection:!0}}let b={id:`handover-${t.date}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,date:t.date,collectorName:e,expectedCash:l,countedCash:n,variance:o,status:h,handedOverTo:String(t.handedOverTo||"Owner").trim(),notes:String(t.notes||"").trim(),supervisorSignature:String(t.supervisorSignature||"").trim(),handedOverAt:k,corrections:[]};if(d&&(b.denominationCount=d),m.push(b),c&&typeof c.setItem=="function")try{c.setItem(Jt,JSON.stringify(m))}catch{}return{success:!0,record:b,handover:b,isCorrection:!1}}function dn(t){if(!t)return"No handover record provided.";let a=["🤝 SHAHDARA ISP — CASH HANDOVER AUDIT",`Date: ${t.date} PKT`,`Collector / Handler: ${t.collectorName}`,`Handed Over To: ${t.handedOverTo||"Owner"}`,`Timestamp: ${t.handedOverAt||new Date().toISOString()}`,"-----------------------------------------",`• Expected Cash: PKR ${Number(t.expectedCash||0).toLocaleString()}`,`• Physical Counted: PKR ${Number(t.countedCash||0).toLocaleString()}`,`• Variance:      ${t.variance>=0?"+":""}PKR ${Number(t.variance||0).toLocaleString()} [${(t.status||"balanced").toUpperCase()}]`,t.notes?`• Notes: ${t.notes}`:null].filter(Boolean);return t.denominationCount&&(a.push("","[ DENOMINATION COUNT ]"),a.push(...Ee(t.denominationCount).split(`
`))),Array.isArray(t.corrections)&&t.corrections.length>0&&(a.push("","[ AUDITED CORRECTION HISTORY ]"),t.corrections.forEach((e,n)=>{a.push(`${n+1}. At ${e.timestamp}: was PKR ${Number(e.previousCountedCash).toLocaleString()} (var: ${e.previousVariance}), corrected to PKR ${Number(e.newCountedCash).toLocaleString()} (var: ${e.newVariance})`),a.push(`   Reason: ${e.reason} · By: ${e.editedBy||"Owner"}`)})),a.push("-----------------------------------------","Tamper-Resistant Local Register · Shahdara ISP"),a.join(`
`)}function pn(t){if(!t)return"";let a=t.variance===0?"برابر / متوازن (Balanced)":t.variance<0?`کمی / شارٹیج (-PKR ${Math.abs(t.variance).toLocaleString()})`:`اضافی / سرپلس (+PKR ${t.variance.toLocaleString()})`,e=["*🤝 شاہدرہ آئی ایس پی — یومیہ کیش ہینڈ اوور و تصدیق*","*SHAHDARA ISP — CASH HANDOVER AUDIT*",`📅 تاریخ / Date: *${t.date} PKT*`,`👤 وصول کنندہ / Collector: *${t.collectorName}*`,`🏢 وصول شدہ برائے / Handed Over To: *${t.handedOverTo||"Owner"}*`,"━━━━━━━━━━━━━━━━━━━━━━",`• متوقع نقد کیش / Expected: *PKR ${Number(t.expectedCash||0).toLocaleString()}*`,`• گن کر وصول کیش / Counted: *PKR ${Number(t.countedCash||0).toLocaleString()}*`,`• فرق و پڑتال / Variance: *${a}*`,t.notes?`• تفصیلات / Notes: ${t.notes}`:null,`⏰ وقت تصدیق / Time: ${t.handedOverAt||""}`].filter(Boolean);return Array.isArray(t.corrections)&&t.corrections.length>0&&(e.push("","*📝 آڈٹ لاگ برائے درستگی / Correction Audit:*"),t.corrections.forEach((n,l)=>{e.push(`${l+1}. ${n.timestamp}: Counted PKR ${n.newCountedCash} (وجہ: ${n.reason})`)})),e.push("━━━━━━━━━━━━━━━━━━━━━━","_محفوظ آف لائن تصدیق · شاہدرہ نیٹ ورک_"),e.join(`
`)}function un(t,{title:a="Cash Handover Audit"}={}){return t?`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${f(a)} - ${f(t.date)}</title>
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
  <div class="row"><span>Date:</span><span class="bold">${f(t.date)}</span></div>
  <div class="row"><span>Collector:</span><span class="bold">${f(t.collectorName)}</span></div>
  <div class="row"><span>Received By:</span><span>${f(t.handedOverTo||"Owner")}</span></div>
  <div class="row"><span>Timestamp:</span><span>${f(t.handedOverAt?t.handedOverAt.slice(0,19).replace("T"," "):"")}</span></div>
  <div class="divider"></div>
  <div class="row"><span>Expected Cash:</span><span class="bold">PKR ${Number(t.expectedCash||0).toLocaleString()}</span></div>
  <div class="row"><span>Counted Cash:</span><span class="bold">PKR ${Number(t.countedCash||0).toLocaleString()}</span></div>
  <div class="row" style="font-size: 12px;"><span>Variance:</span><span class="bold">${t.variance>=0?"+":""}PKR ${Number(t.variance||0).toLocaleString()} (${f(t.status||"balanced")})</span></div>
  ${t.notes?`<div class="divider"></div><div><strong>Notes:</strong> ${f(t.notes)}</div>`:""}
  <div class="divider"></div>
  <div style="margin-top: 24px; display: flex; justify-content: space-between; font-size: 10px;">
    <div>Collector Signature: ____________</div>
    <div>Receiver Signature: ____________</div>
  </div>
  <div class="text-center" style="font-size: 9px; margin-top: 15px; color: #555;">Audited Local Closing · Non-Repudiable Entry</div>
</body>
</html>`:"<p>No handover record provided.</p>"}function zn(t,{referenceDate:a=new Date,onToast:e}={}){let n=document.getElementById("dailyClosingModal");if(!n)return null;let l=document.getElementById("dailyClosingDateInput"),o=document.getElementById("dailyClosingPrevDateBtn"),d=document.getElementById("dailyClosingNextDateBtn"),h=document.getElementById("dailyClosingTodayDateBtn"),c=document.getElementById("dcKpiTotal"),m=document.getElementById("dcKpiCount"),y=document.getElementById("dcKpiCash"),k=document.getElementById("dcKpiDigital"),b=document.getElementById("dcKpiExpenses"),i=document.getElementById("dcKpiNetCash"),S=document.getElementById("dcKpiNetBalance"),u=document.getElementById("dcKpiAttainment"),v=document.getElementById("dailyClosingSvgContainer"),q=document.getElementById("dailyClosingShopsTableBody"),B=document.getElementById("dailyClosingExpensesTableBody"),I=document.getElementById("dailyClosingReceiptsTableBody"),M=document.getElementById("dailyClosingReceiptsEmpty"),K=document.getElementById("dailyClosingExpensesEmpty"),O="customerNumber",F=!0,G="",x=document.getElementById("dailyClosingReceiptsSearch"),st=document.getElementById("dailyClosingReceiptsCount"),ct=document.getElementById("resetDailyClosingReceiptsBtn"),ot=n&&typeof n.querySelectorAll=="function"?n.querySelectorAll("th[data-sort-dcr]"):[],Dt=document.getElementById("dcCopySlipBtn"),ht=document.getElementById("dcShareWhatsAppBtn"),$t=document.getElementById("dcPrintA4Btn"),lt=document.getElementById("dcPrintPosBtn"),vt=document.getElementById("dcExportCsvBtn"),P=document.getElementById("handoverCollectorSelect"),dt=document.getElementById("handoverExpectedCashDisplay"),nt=document.getElementById("handoverCountedCashInput"),N=document.getElementById("handoverVarianceBadge"),_=document.getElementById("handoverToInput"),V=document.getElementById("handoverNotesInput"),tt=document.getElementById("handoverStatusBanner"),rt=document.getElementById("handoverCorrectionWrap"),ft=document.getElementById("handoverCorrectionReasonInput"),gt=document.getElementById("recordHandoverBtn"),St=document.getElementById("copyHandoverSlipBtn"),wt=document.getElementById("shareHandoverWhatsAppBtn"),g=document.getElementById("printHandoverSlipBtn"),A=document.getElementById("closeDailyClosingModalBtn"),T=document.getElementById("closeDailyClosingSecondaryBtn"),Y=document.getElementById("openDailyClosingModalBtn"),z=document.getElementById("quickActionDailyClosing"),D=l&&l.value?l.value:Ct(a);function H(){let $=typeof t=="function"?t():{},C=bt($,new Date,{selectedDate:D});if(l&&(l.value=D),c&&(c.textContent=s(C.todayCollected)),m&&(m.textContent=`${C.todayCount} Receipts`),y&&(y.textContent=`${s(C.cashCollected)} (${C.cashSharePct}%)`),k&&(k.textContent=`${s(C.digitalCollected)} (${C.digitalSharePct}%)`),b&&(b.textContent=`-${s(C.todayExpenses)}`),i&&(i.textContent=s(C.netCashInHand),i.style.color=C.netCashInHand>=0?"#0e5b4d":"#b91c1c"),S&&(S.textContent=s(C.netDayBalance)),u&&(u.textContent=`${C.targetAttainment}% (${C.statusLabel})`),v&&(v.innerHTML=on(C)),q&&(C.shops.length>0?q.innerHTML=C.shops.map(U=>`
          <tr>
            <td style="padding: 8px 10px; font-weight: 600;">${f(U.name)}</td>
            <td style="padding: 8px 10px; text-align: center;">
              <span class="badge ${U.isCash?"badge-cash":"badge-digital"}" style="padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; background: ${U.isCash?"#dcfce7":"#dbeafe"}; color: ${U.isCash?"#166534":"#1e40af"};">
                ${U.isCash?"Physical Cash":"Digital/Bank"}
              </span>
            </td>
            <td style="padding: 8px 10px; text-align: right;">${U.count}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700;">${f(s(U.amount))}</td>
            <td style="padding: 8px 10px; text-align: right; color: var(--muted);">${U.percent}%</td>
          </tr>
        `).join(""):q.innerHTML=`<tr><td colspan="5" class="dash-empty-cell dash-empty-cell-muted">No collections recorded on ${f(D)}.</td></tr>`),B&&(C.expensesList.length>0?(K&&(K.hidden=!0),B.innerHTML=C.expensesList.map(U=>`
          <tr>
            <td style="padding: 8px 10px; font-weight: 600; color: var(--ds-danger);">${f(U.category)}</td>
            <td style="padding: 8px 10px;">${f(U.notes||"-")}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: var(--ds-danger);">${f(s(U.amount))}</td>
          </tr>
        `).join("")):(K&&(K.hidden=!1),B.innerHTML="")),I){let U=ln(C.receipts,G),It=rn(U,O,F);if(st&&(C.receipts.length===0?st.textContent="0 Receipts":G?st.textContent=`${U.length} of ${C.receipts.length} Receipts`:st.textContent=`${C.receipts.length} Receipts`),ct&&(ct.style.display=G?"inline-block":"none"),ot&&ot.length&&ot.forEach(Z=>{let At=Z.getAttribute("data-sort-dcr"),pt=Z.querySelector(".sort-indicator");At===O?(Z.setAttribute("aria-sort",F?"ascending":"descending"),pt&&(pt.textContent=F?"▲":"▼")):(Z.setAttribute("aria-sort","none"),pt&&(pt.textContent="⇅"))}),It.length>0)M&&(M.hidden=!0),I.innerHTML=It.map(Z=>`
          <tr>
            <td style="padding: 8px 10px; font-family: monospace;">#${Z.customerNumber}</td>
            <td style="padding: 8px 10px; font-weight: 600;">${f(Z.customerName)}</td>
            <td style="padding: 8px 10px; color: var(--muted);">${f(Z.mohalla)}</td>
            <td style="padding: 8px 10px; font-family: monospace;">${f(Z.billMonth)}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: var(--green);">${f(s(Z.amount))}</td>
            <td style="padding: 8px 10px;">
              <span class="badge ${Z.isCash?"badge-cash":"badge-digital"}" style="padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; background: ${Z.isCash?"#dcfce7":"#dbeafe"}; color: ${Z.isCash?"#166534":"#1e40af"};">
                ${f(Z.method)}
              </span>
            </td>
            <td style="padding: 8px 10px; color: var(--muted);">${f(Z.paidBy||"-")}</td>
          </tr>
        `).join("");else{if(M)if(M.hidden=!1,C.receipts.length>0){M.innerHTML=`No receipts matching &ldquo;<strong>${f(G)}</strong>&rdquo; on this date. <button type="button" id="dailyClosingReceiptsClearInlineBtn" class="link-btn" style="background:none; border:none; color:var(--green); text-decoration:underline; cursor:pointer; font-size:11px; padding:0; margin-left:4px;">Clear search</button>`;let Z=document.getElementById("dailyClosingReceiptsClearInlineBtn");Z&&Z.addEventListener("click",()=>{G="",x&&(x.value=""),H(),x&&x.focus()})}else M.textContent="No customer receipts recorded for this date.";I.innerHTML=""}}let w=P&&P.value||"All Physical Cash / General Till",E=Xt($,D,w);if(P){let U=P.value,It=E.availableCollectors||["All Physical Cash / General Till"],Z=Array.from(P.options||[]).map(At=>At.value);It.join("|")!==Z.join("|")&&(P.innerHTML="",It.forEach(At=>{let pt=document.createElement("option");pt.value=At,pt.textContent=At,At===U&&(pt.selected=!0),P.appendChild(pt)}))}dt&&(dt.textContent=s(E.expectedCash));let W=P&&P.value||w,X=kt(void 0,D).find(U=>U.collectorName===W);if(X){if(nt&&document.activeElement!==nt&&(nt.value=X.countedCash),_&&document.activeElement!==_&&(_.value=X.handedOverTo||"Owner"),V&&document.activeElement!==V&&(V.value=X.notes||""),tt){tt.hidden=!1;let U=Array.isArray(X.corrections)?X.corrections.length:0;tt.innerHTML=`
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
            <span>🔒 <strong>Signed Off:</strong> ${f(X.handedOverAt?X.handedOverAt.slice(0,16).replace("T"," "):"")} to <strong>${f(X.handedOverTo||"Owner")}</strong></span>
            <span class="badge" style="background: ${X.status==="balanced"?"#dcfce7":X.status==="surplus"?"#e0f2fe":"#fee2e2"}; color: ${X.status==="balanced"?"#166534":X.status==="surplus"?"#0369a1":"#991b1b"}; font-weight: 700; padding: 2px 6px; border-radius: 4px;">
              Variance: ${X.variance>=0?"+":""}${f(s(X.variance))} (${f(X.status)})
            </span>
          </div>
          ${U>0?`<div style="font-size: 11px; color: var(--muted); margin-top: 4px;">📝 ${U} Audited Correction(s) logged on this handover.</div>`:""}
        `}rt&&(rt.hidden=!1),gt&&(gt.textContent="Record Handover Correction (Audited)")}else tt&&(tt.hidden=!0),rt&&(rt.hidden=!0),gt&&(gt.textContent="Sign Off & Record Handover");let Tt=Number(nt?.value||0),Gt=Number(E.expectedCash||0),Ot=Math.round((Tt-Gt)*100)/100;N&&(Ot===0?(N.textContent="PKR 0 (Exact Match / متوازن)",N.style.background="#dcfce7",N.style.color="#166534"):Ot<0?(N.textContent=`-PKR ${Math.abs(Ot).toLocaleString()} (Shortage / کیش کم ہے)`,N.style.background="#fee2e2",N.style.color="#991b1b"):(N.textContent=`+PKR ${Ot.toLocaleString()} (Surplus / کیش زیادہ ہے)`,N.style.background="#e0f2fe",N.style.color="#0369a1"))}function it(){D=Ct(new Date),G="",x&&(x.value=""),H(),typeof n.showModal=="function"?n.showModal():n.setAttribute("open","")}function Q(){typeof n.close=="function"?n.close():n.removeAttribute("open")}return A&&A.addEventListener("click",Q),T&&T.addEventListener("click",Q),Y&&Y.addEventListener("click",it),z&&z.addEventListener("click",it),n.addEventListener("click",$=>{$.target===n&&Q()}),l&&l.addEventListener("change",()=>{l.value&&(D=l.value,H())}),o&&o.addEventListener("click",()=>{let $=new Date(`${D}T12:00:00+05:00`);$.setDate($.getDate()-1),D=Ct($),H()}),d&&d.addEventListener("click",()=>{let $=new Date(`${D}T12:00:00+05:00`);$.setDate($.getDate()+1),D=Ct($),H()}),h&&h.addEventListener("click",()=>{D=Ct(new Date),H()}),Dt&&Dt.addEventListener("click",async()=>{let $=typeof t=="function"?t():{},C=qe($,new Date,{selectedDate:D});try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(C),e&&e("Daily closing slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),ht&&ht.addEventListener("click",()=>{let $=typeof t=="function"?t():{},C=an($,new Date,{selectedDate:D}),w=encodeURIComponent(C);window.open(`https://wa.me/?text=${w}`,"_blank"),e&&e("Opened WhatsApp daily closing briefing draft.")}),$t&&$t.addEventListener("click",()=>{let $=typeof t=="function"?t():{},C=bt($,new Date,{selectedDate:D}),w=Oe(C,{format:"a4"}),E=window.open("","_blank");E&&(E.document.open(),E.document.write(w),E.document.close(),E.focus(),E.print())}),lt&&lt.addEventListener("click",()=>{let $=typeof t=="function"?t():{},C=bt($,new Date,{selectedDate:D}),w=Oe(C,{format:"pos"}),E=window.open("","_blank");E&&(E.document.open(),E.document.write(w),E.document.close(),E.focus(),E.print())}),vt&&vt.addEventListener("click",()=>{let $=typeof t=="function"?t():{},C=bt($,new Date,{selectedDate:D}),w=sn(C),E=new Blob([w],{type:"text/csv;charset=utf-8;"}),W=URL.createObjectURL(E),J=document.createElement("a");J.href=W,J.download=`shahdara_daily_closing_${D}.csv`,document.body.appendChild(J),J.click(),document.body.removeChild(J),URL.revokeObjectURL(W),e&&e(`Exported daily closing CSV for ${D}`)}),x&&x.addEventListener("input",()=>{G=x.value||"",H()}),ct&&ct.addEventListener("click",()=>{G="",x&&(x.value=""),H(),x&&x.focus()}),ot&&ot.length&&ot.forEach($=>{let C=()=>{let w=$.getAttribute("data-sort-dcr");w&&(O===w?F=!F:(O=w,F=w!=="amount"),H())};$.addEventListener("click",C),$.addEventListener("keydown",w=>{(w.key==="Enter"||w.key===" ")&&(w.preventDefault(),C())})}),P&&P.addEventListener("change",()=>{H()}),nt&&nt.addEventListener("input",()=>{let $=typeof t=="function"?t():{},C=P&&P.value||"All Physical Cash / General Till",w=Xt($,D,C),E=Number(nt.value||0),W=Number(w.expectedCash||0),J=Math.round((E-W)*100)/100;N&&(J===0?(N.textContent="PKR 0 (Exact Match / متوازن)",N.style.background="#dcfce7",N.style.color="#166534"):J<0?(N.textContent=`-PKR ${Math.abs(J).toLocaleString()} (Shortage / کیش کم ہے)`,N.style.background="#fee2e2",N.style.color="#991b1b"):(N.textContent=`+PKR ${J.toLocaleString()} (Surplus / کیش زیادہ ہے)`,N.style.background="#e0f2fe",N.style.color="#0369a1"))}),gt&&gt.addEventListener("click",()=>{let $=typeof t=="function"?t():{},C=P&&P.value||"All Physical Cash / General Till",w=Xt($,D,C),E=Number(nt?.value||0),J=!!kt(void 0,D).find(Gt=>Gt.collectorName===C),X=ft?ft.value.trim():"";if(J&&!X){e&&e("Please enter a correction reason before updating signed-off handover."),ft&&ft.focus();return}let Tt=cn({date:D,collectorName:C,expectedCash:w.expectedCash,countedCash:E,handedOverTo:_?_.value.trim():"Owner",notes:V?V.value.trim():"",correctionReason:X,isCorrection:J});Tt.success?(ft&&(ft.value=""),e&&e(Tt.isCorrection?"Handover correction recorded and audited.":"Handover signed off successfully!"),H()):e&&e(Tt.error||"Failed to record handover.")}),St&&St.addEventListener("click",async()=>{let $=P?P.value:"All Physical Cash / General Till",C=kt(void 0,D),w=C.find(W=>W.collectorName===$)||C[0];if(!w){e&&e("No saved handover record to copy.");return}let E=dn(w);try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(E),e&&e("Cash handover slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),wt&&wt.addEventListener("click",()=>{let $=P?P.value:"All Physical Cash / General Till",C=kt(void 0,D),w=C.find(J=>J.collectorName===$)||C[0];if(!w){e&&e("No saved handover record to share.");return}let E=pn(w),W=encodeURIComponent(E);window.open(`https://wa.me/?text=${W}`,"_blank"),e&&e("Opened WhatsApp cash handover briefing draft.")}),g&&g.addEventListener("click",()=>{let $=P?P.value:"All Physical Cash / General Till",C=kt(void 0,D),w=C.find(J=>J.collectorName===$)||C[0];if(!w){e&&e("No saved handover record to print.");return}let E=un(w),W=window.open("","_blank");W&&(W.document.open(),W.document.write(E),W.document.close(),W.focus(),W.print())}),{open:it,close:Q,render:H}}var hn=/^\d{4}-\d{2}$/,fn=864e5,gn=[31,28,31,30,31,30,31,31,30,31,30,31];function Qt(t){return String(t).replace(/[۰-۹٠-٩０-９]/g,a=>{let e=a.charCodeAt(0);return e>=1776&&e<=1785?String(e-1776):e>=1632&&e<=1641?String(e-1632):String(e-65296)})}function Lt(t){if(typeof t!="string")return"";let a=Qt(t.trim()),e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e)return"";let n=Number(e[1]),l=Number(e[2]),o=Number(e[3]);if(n<1||l<1||l>12)return"";let d=n%4===0&&n%100!==0||n%400===0,h=l===2&&d?29:gn[l-1];return o>=1&&o<=h?a:""}function mn(t){if(typeof t!="string")return"";let a=Qt(t.trim());if(!hn.test(a))return"";let e=Number(a.slice(5,7));return Number(a.slice(0,4))>=1&&e>=1&&e<=12?a:""}function xt(t){if(typeof t=="number")return Number.isFinite(t)&&Math.abs(t)<=Number.MAX_SAFE_INTEGER?t:null;if(typeof t!="string")return null;let a=Qt(t.trim()).replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)&&Math.abs(e)<=Number.MAX_SAFE_INTEGER?e:null}function Ke(t){return Pt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim().toLowerCase()}function yn(t){return Pt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim()}function ze(t,a){let e=Lt(t),n=Lt(a);if(!e||!n)return null;let l=Date.parse(`${e}T00:00:00Z`),o=Date.parse(`${n}T00:00:00Z`);return!Number.isFinite(l)||!Number.isFinite(o)?null:Math.round((l-o)/fn)}function je(t){return Math.round(t*10)/10}function Cn(t){let a=xt(t);return a===null?0:a}function et(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function Fe(t,a,e,n=new Date){let l=n instanceof Date&&!Number.isNaN(n.getTime())?n:new Date,o=he(l),d=mn(e)||o.slice(0,7),h=ye(Array.isArray(a)?a:[]),c=me(t,h,l),m=new Map(c.map(u=>[Ke(u.shop),Cn(u.unsettled)])),y=new Map,k=u=>{let v=Ke(u);return v?(y.has(v)||y.set(v,{shop:yn(u),collected:0,sharePct:null,unsettled:m.get(v)??0,oldestUnsettledDate:null,oldestUnsettledDays:null,unsettledWarning:!1,avgSettlementLagDays:null,settlementsInMonth:0,lagSamples:0}),y.get(v)):null};for(let u of c)k(u.shop);for(let u of ge(t)){let v=k(u.shop);if(!v)continue;let q=Lt(u.date),B=xt(u.amount);q&&q.slice(0,7)===d&&B!==null&&B!==0&&(v.collected+=B);let I=xt(u.remaining);I!==null&&I>0&&q&&q<=o&&(!v.oldestUnsettledDate||q<v.oldestUnsettledDate)&&(v.oldestUnsettledDate=q)}let b=new Set;for(let u of h){if(!u||typeof u.shop!="string"||!u.shop)continue;let v=Lt(u.date);if(!v||v.slice(0,7)!==d)continue;let q=typeof u.id=="string"?u.id.trim().toLowerCase():"";if(q){if(b.has(q))continue;b.add(q)}let B=k(u.shop);if(!B)continue;B.settlementsInMonth+=1;let I=B._lagSum||0,M=B.lagSamples,K=new Set;for(let O of Array.isArray(u.allocations)?u.allocations:[]){let F=O?`${String(O.paymentId??"").trim().toLowerCase()}|${Lt(O.date)}|${xt(O.amount)}`:"";if(F){if(K.has(F))continue;K.add(F)}let G=ze(v,O&&O.date);G===null||G<0||(I+=G,M+=1)}B._lagSum=I,B.lagSamples=M}let i=[...y.values()],S=i.reduce((u,v)=>u+v.collected,0);for(let u of i){if(u.sharePct=S>0?je(u.collected/S*100):null,u.oldestUnsettledDate){let v=ze(o,u.oldestUnsettledDate);u.oldestUnsettledDays=v===null?null:Math.max(0,v)}u.unsettledWarning=u.oldestUnsettledDays!==null&&u.oldestUnsettledDays>7,u.avgSettlementLagDays=u.lagSamples>0?je((u._lagSum||0)/u.lagSamples):null,delete u._lagSum}return i.sort((u,v)=>v.collected-u.collected||String(u.shop).localeCompare(String(v.shop))),{month:d,today:o,totalCollected:S,shops:i}}function Ge(t,a=null){let e=et(p("shopscore_title",a)),n=t&&Array.isArray(t.shops)?t.shops:[];if(n.length===0)return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><p>${et(p("shopscore_empty",a))}</p></article>`;let l=n.map(o=>{let d=m=>{let y=xt(m);return y===null||y<0?"—":et(p("shopscore_days",a,{count:y}))},h=xt(o.sharePct),c=h===null?"—":`${et(String(Math.min(100,Math.max(0,h))))}%`;return`
      <article class="shop-scorecard-card${o.unsettledWarning===!0?" shop-scorecard-card-warn":""}">
        <h4>${et(o.shop)}</h4>
        <p><span>${et(p("shopscore_collected",a))}</span><strong>${et(Wt(xt(o.collected)))}</strong></p>
        <p><span>${et(p("shopscore_share",a))}</span><strong>${c}</strong></p>
        <p><span>${et(p("shopscore_unsettled",a))}</span><strong>${et(Wt(xt(o.unsettled)))}</strong></p>
        <p><span>${et(p("shopscore_oldest",a))}</span><strong>${d(o.oldestUnsettledDays)}</strong></p>
        <p><span>${et(p("shopscore_lag",a))}</span><strong>${d(o.avgSettlementLagDays)}</strong></p>
        ${o.unsettledWarning===!0?`<p class="shop-scorecard-warn">⚠️ ${et(p("shopscore_warn",a))}</p>`:""}
      </article>`}).join("");return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><div class="shop-scorecard-cards">${l}</div><p class="shop-scorecard-note">${et(p("shopscore_note",a))}</p></article>`}var Mt=/^\d{4}-\d{2}$/,bn=/nayapay|bandwidth|upstream|field/i;var xn="Direct Cash",$n={"۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9","٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9"};function We(t){return typeof t=="string"?t.replace(/[۰-۹٠-٩]/g,a=>$n[a]):t}function _t(t){if(typeof t=="number")return Number.isFinite(t)?t:null;if(typeof t!="string")return null;let a=We(t).trim().replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?e:null}function te(t){return t===!0||t===1?!0:typeof t=="string"?["true","yes","1","voided","archived","deleted"].includes(t.trim().toLowerCase()):!1}function vn(t){if(!t||typeof t!="object")return!1;if(te(t.voided)||te(t.archived)||te(t.deleted))return!0;let a=typeof t.status=="string"?t.status.trim().toLowerCase():"";return["voided","void","archived","deleted","cancelled","canceled"].includes(a)}function Ve(t){if(typeof t!="string")return"";let a=We(t).trim(),e=a.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!e)return"";let n=Number(e[1]),l=Number(e[2]),o=Number(e[3]),d=new Date(Date.UTC(n,l-1,o));return d.getUTCFullYear()===n&&d.getUTCMonth()===l-1&&d.getUTCDate()===o?a:""}function Ue(t){return String(t??"").replace(/[\r\n\u2028\u2029]+/g," ").replace(/\s+/g," ").trim()}function Ye(t){let a=Ve(t);return a?a.slice(0,7):""}function Sn(t){let a=fe(t?.method,t?.paidBy);return a?{channel:a,kind:"shop"}:be(t?.method)?{channel:xe(t?.method),kind:"wallet"}:{channel:xn,kind:"cash"}}function wn(t,a){let e=new Map;for(let{payment:c}of Ut(t)){if(!c||typeof c!="object"||Ye(c.date)!==a)continue;let{channel:m,kind:y}=Sn(c),k=`${y}:${m}`,b=_t(c.amount);if(b===null||b<=0)continue;let i=e.get(k)??{channel:m,kind:y,amount:0,count:0};i.amount+=b,i.count+=1,e.set(k,i)}let n=[...e.values()],l=n.filter(c=>c.kind==="cash"),o=n.filter(c=>c.kind==="shop").sort((c,m)=>m.amount-c.amount||c.channel.localeCompare(m.channel)),d=Ce.map(c=>e.get(`wallet:${c}`)).filter(Boolean),h=[...l,...o,...d];for(let c of n)h.includes(c)||h.push(c);return h.map(c=>({channel:c.channel,kind:c.kind,amount:L(c.amount),count:c.count}))}function Ft(t){let a=_t(t);return a!==null&&a>0?a:0}function An(t,a){let e=0,n=0,l=0,o=0,d=Array.isArray(t?.customers)?t.customers:[];for(let h of d){let c=Array.isArray(h?.bills)?h.bills:[];for(let m of c)!m||m.month!==a||(e+=Ft(m.concessionAmount),n+=Ft(m.referralCreditAmount),l+=Ft(m.depositOffsetAmount),o+=Ft(m.feederHostCreditAmount))}return{concessionsTotal:L(e),referralCreditsTotal:L(n),depositOffsetsTotal:L(l),feederHostCreditsTotal:L(o)}}function ne(t){let a=t?.nonCashAdjustments??{};return{concessionsTotal:L(a.concessionsTotal),referralCreditsTotal:L(a.referralCreditsTotal),depositOffsetsTotal:L(a.depositOffsetsTotal),feederHostCreditsTotal:L(a.feederHostCreditsTotal)}}function ae(t){return t.concessionsTotal+t.referralCreditsTotal+t.depositOffsetsTotal+t.feederHostCreditsTotal}function Dn(t,a){let e=0,n=0,l=0;for(let{payment:o}of Ut(t)){if(!o||typeof o!="object"||Ye(o.date)!==a||se(o))continue;let d=Te(o),h=_t(o.amount),c=h===null?0:Math.round(h*100);n+=d,e+=Math.max(0,c-d),d>0&&(l+=1)}return{billCollections:L(e/100),ticketChargesCollected:L(n/100),ticketChargeReceiptCount:l}}function En(t,a){let e=0,n=0;for(let l of we(t)){if(l.billingType!=="billed"||l.status!=="Resolved"||!(l.billedAmount>0))continue;let o=String(l.resolvedAt||"").slice(0,7);if(!(!Mt.test(o)||o>a)){if(l.chargePaid){let d=String(l.chargePaidAt||"").slice(0,7);if(!Mt.test(d)||d<=a)continue}e+=l.billedAmount,n+=1}}return{ticketChargesPending:L(e),ticketChargesPendingCount:n}}function r(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function L(t){let a=Number(t||0);return Number.isFinite(a)?Math.round(a):0}function ee(t){if(!Mt.test(String(t||"")))return"—";try{return new Intl.DateTimeFormat(void 0,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(`${t}-01T00:00:00Z`))}catch{return String(t)}}function Nn(t,a,e={}){let n=Mt.test(String(a||""))?String(a):"",l=Array.isArray(e.complaints)?e.complaints:[],o=Array.isArray(e.settlements)?e.settlements:[],d=Array.isArray(e.tickets)?e.tickets:[],h=Array.isArray(e.roznamchaDays)?e.roznamchaDays:[],c=e.notes&&typeof e.notes=="object"?e.notes:{},m=e.savedSnapshot&&typeof e.savedSnapshot=="object"?e.savedSnapshot:null,y=e.referenceDate instanceof Date?e.referenceDate:new Date;if(!n)return{month:"",validMonth:!1,collected:0,receiptCount:0,pendingArrears:0,arrearsBillCount:0,arrearsCutoff:"",arrearsPartial:!1,shopSettled:0,shopSettledCount:0,shopSettledByShop:[],collectionChannels:[],closingCashInHand:null,nonCashAdjustments:{concessionsTotal:0,referralCreditsTotal:0,depositOffsetsTotal:0,feederHostCreditsTotal:0},billCollections:0,ticketChargesCollected:0,ticketChargeReceiptCount:0,ticketChargesPending:0,ticketChargesPendingCount:0,expenses:0,expenseCount:0,expenseCategories:[],bandwidthFieldExpenses:0,profit:0,isLoss:!1,nasirShare:0,aqibShare:0,installationNet:0,installationSurplus:0,installationSubsidy:0,installationCount:0,installationRecordedCount:0,installationPartial:!1,installationCapexIncluded:!1,distributableProfit:0,totalComplaints:0,totalDowntime:0,areaOutageComplaints:0,areaOutageDowntime:0,topCauses:[],savedSnapshot:null,note:"",badDebtWrittenOff:0,badDebtCustomerCount:0};let b=le(t,n,y).summary||{},i=pe(t?.customers,n),S=e.includeInstallationCapexInSplit===!0,u=L(b.profit),v=S?u-L(i.subsidy):u,q=S?v>0?Math.round(v*ie):0:L(b.share),B=re(e.charityReservePct),I=B>0?de(v,B):null,M=I?I.shareEach:q,K=Array.isArray(b.categoryBreakdown)?b.categoryBreakdown:[],O=K.filter(_=>bn.test(String(_.category||""))).reduce((_,V)=>_+L(V.amount),0),F=oe(t,n,y),G=new Set,x=o.filter(_=>{if(!_||typeof _!="object"||vn(_))return!1;let V=Ve(_.date);if(!V||V.slice(0,7)!==n)return!1;let tt=_t(_.amount);if(tt===null||tt<=0)return!1;let rt=typeof _.id=="string"?_.id.trim():"";if(rt){if(G.has(rt))return!1;G.add(rt)}return!0}),st=new Map;for(let _ of x){let V=Pt(String(_.shop||""))||"Unknown shop",tt=st.get(V)??{shop:V,amount:0,count:0};tt.amount+=L(_t(_.amount)),tt.count+=1,st.set(V,tt)}let ct=[...st.values()].sort((_,V)=>V.amount-_.amount),ot=wn(t,n),Dt=An(t,n),ht=Dn(t,n),$t=En(d,n),lt=Se(t,h,n,o),vt=lt?{balance:L(lt.balance),monthEndDate:lt.monthEndDate,lastClosedDate:lt.lastClosedDate,monthEndClosed:lt.monthEndClosed===!0}:null,P=e.badDebt&&typeof e.badDebt=="object"?e.badDebt:{},dt=L(Number.isFinite(Number(P.activeTotal))?Number(P.activeTotal):0),nt=Number.isSafeInteger(Number(P.activeCount))&&Number(P.activeCount)>0?Number(P.activeCount):0,N=Be(l,n);return{month:n,validMonth:!0,collected:L(b.revenue),receiptCount:Number(b.receiptCount||0),pendingArrears:L(F.total),arrearsBillCount:Number(F.billCount||0),arrearsCutoff:String(F.cutoff||""),arrearsPartial:F.partial===!0,shopSettled:x.reduce((_,V)=>_+L(_t(V.amount)),0),shopSettledCount:x.length,shopSettledByShop:ct,collectionChannels:ot,closingCashInHand:vt,nonCashAdjustments:Dt,billCollections:ht.billCollections,ticketChargesCollected:ht.ticketChargesCollected,ticketChargeReceiptCount:ht.ticketChargeReceiptCount,ticketChargesPending:$t.ticketChargesPending,ticketChargesPendingCount:$t.ticketChargesPendingCount,expenses:L(b.expenses),expenseCount:Number(b.expenseCount||0),expenseCategories:K,bandwidthFieldExpenses:O,profit:u,isLoss:b.isLoss===!0,nasirShare:M,aqibShare:M,...I&&I.charityReserve>0?{charityReservePct:I.charityReservePct,charityReserve:I.charityReserve}:{},installationNet:L(i.net),installationSurplus:L(i.surplus),installationSubsidy:L(i.subsidy),installationCount:i.installCount,installationRecordedCount:i.recordedCount,installationPartial:i.hasPartial===!0,installationCapexIncluded:S,distributableProfit:I&&I.charityReserve>0?I.distributableProfit:v,totalComplaints:Number(N.totalComplaints||0),totalDowntime:Number(N.totalDowntime||0),areaOutageComplaints:Number(N.areaOutageComplaints||0),areaOutageDowntime:Number(N.areaOutageDowntime||0),topCauses:(Array.isArray(N.byCause)?N.byCause:[]).filter(_=>Number(_.incidents||0)>0).map(_=>({category:_.category,incidents:_.incidents,totalDowntime:_.totalDowntime})),badDebtWrittenOff:dt,badDebtCustomerCount:nt,savedSnapshot:m&&m.month===n?{savedAt:String(m.savedAt||""),collection:L(m.collection),pending:L(m.pending),profit:L(m.profit)}:null,note:_e(c,n)}}function kn(t){if(!t||!t.validMonth)return"Owner Khata Closing: koi mahina muntakhib nahi.";let a=[`📕 Owner Khata Closing — ${ee(t.month)}`,`Total Bills Collected: ${s(t.collected)} (${t.receiptCount} receipts)`,`Pending Arrears: ${s(t.pendingArrears)}`,`Shop Cash Settled: ${s(t.shopSettled)} (${t.shopSettledCount} handovers)`,`Expenses: ${s(t.expenses)} (${t.expenseCount} entries)`,`NayaPay Bandwidth + Field Expenses: ${s(t.bandwidthFieldExpenses)}`,`Net Profit: ${s(t.profit)}${t.isLoss?" (loss)":""}`,`Nasir share (50%): ${s(t.nasirShare)} · Aqib share (50%): ${s(t.aqibShare)}`,`Complaints: ${t.totalComplaints} · Network Offline: ${t.totalDowntime} h (zone-wide: ${t.areaOutageComplaints} faults, ${t.areaOutageDowntime} h)`];if((t.ticketChargesCollected>0||t.ticketChargesPending>0)&&a.splice(2,0,`Ticket Charges Collected: ${s(t.ticketChargesCollected)}`,`Ticket Charges Pending: ${s(t.ticketChargesPending)}`),t.charityReserve>0){let n=a.findIndex(o=>o.startsWith("Nasir share")),l=`Charity / Sadqah & Emergency Reserve (${t.charityReservePct}%): ${s(t.charityReserve)} — set aside before the 50/50 split`;n>=0?a.splice(n,0,l):a.push(l)}if(t.closingCashInHand){let n=t.closingCashInHand;a.splice(2,0,`Closing Cash-in-Hand (Roznamcha): ${s(n.balance)}${n.monthEndClosed?` · drawer band ${n.monthEndDate}`:" · expected (mahina abhi band nahi hua)"}`)}Array.isArray(t.collectionChannels)&&t.collectionChannels.length&&a.splice(2,0,`Channel Split: ${t.collectionChannels.map(n=>`${Ue(n.channel)} ${s(n.amount)}`).join(" · ")}`);let e=ne(t);return ae(e)>0&&a.push(`Non-Cash Adjustments: Concessions ${s(e.concessionsTotal)} · Referral Credits ${s(e.referralCreditsTotal)} · Deposit Offsets ${s(e.depositOffsetsTotal)}${e.feederHostCreditsTotal>0?` · Feeder Host Credits ${s(e.feederHostCreditsTotal)}`:""}`),t.installationCount>0&&(t.installationSubsidy>0||t.installationSurplus>0)&&(a.push(t.installationNet>=0?`Installation surplus: ${s(t.installationSurplus)}`:`Installation subsidy (borne by the ISP): ${s(t.installationSubsidy)}`),t.installationCapexIncluded&&a.push(`Distributable profit (after installation subsidy): ${s(t.distributableProfit)}`)),t.badDebtWrittenOff>0&&a.push(`Bad Debt Written Off: ${s(t.badDebtWrittenOff)} (${t.badDebtCustomerCount} customer${t.badDebtCustomerCount===1?"":"s"})`),t.note&&a.push(`Owner note: ${Ue(t.note)}`),a.push("Ye report sirf khulasa hai — is se koi bill, payment ya khata tabdeel nahi hota."),a.join(`
`)}function _n(t){if(!t||!t.validMonth)return"<!doctype html><html><body><p>No month selected.</p></body></html>";let a=t.expenseCategories.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),e=t.shopSettledByShop.map(c=>`<tr><td>${r(c.shop)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),n=(Array.isArray(t.collectionChannels)?t.collectionChannels:[]).map(c=>`<tr><td>${r(c.channel)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),l=t.topCauses.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.incidents))}</td><td>${r(String(c.totalDowntime))} h</td></tr>`).join(""),o=ne(t),d=ae(o)>0?`<h2>Non-cash adjustments</h2>
  <div class="pair"><span>Concessions</span><strong>${r(s(o.concessionsTotal))}</strong></div>
  <div class="pair"><span>Referral credits</span><strong>${r(s(o.referralCreditsTotal))}</strong></div>
  <div class="pair"><span>Security deposit offsets</span><strong>${r(s(o.depositOffsetsTotal))}</strong></div>${o.feederHostCreditsTotal>0?`
  <div class="pair"><span>Feeder host bijli credits</span><strong>${r(s(o.feederHostCreditsTotal))}</strong></div>`:""}`:"",h=t.installationCount>0?`
  <div class="pair"><span>${t.installationNet>=0?"Net installation surplus":"Net installation subsidy (borne by the ISP)"} (${r(String(t.installationCount))} new installation${t.installationCount===1?"":"s"})</span><strong>${r(s(Math.abs(t.installationNet)))}</strong></div>${t.installationCapexIncluded?`
  <div class="pair"><span>Distributable profit (after installation subsidy)</span><strong>${r(s(t.distributableProfit))}</strong></div>`:""}`:"";return`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Owner Khata Closing — ${r(ee(t.month))}</title><style>
    body{font-family:system-ui,Arial,sans-serif;color:#111;max-width:720px;margin:24px auto;padding:0 16px}
    h1{font-size:20px}h2{font-size:16px;margin-top:24px;border-bottom:1px solid #ccc;padding-bottom:4px}
    table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 4px;border-bottom:1px solid #eee}td:last-child,th:last-child{text-align:right}
    .pair{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #eee}.note{background:#f6f6f6;padding:12px;border-radius:8px;white-space:pre-wrap}
    .foot{color:#555;font-size:12px;margin-top:24px}
  </style></head><body>
  <h1>📕 Monthly Business &amp; Network Health Report</h1>
  <p><strong>Shahdara ISP</strong> · ${r(ee(t.month))}</p>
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
  ${l?`<h2>Outages by cause</h2><table><tr><th>Cause</th><th>Incidents</th><th>Hours</th></tr>${l}</table>`:""}
  ${t.savedSnapshot?`<h2>Saved monthly closing</h2><div class="pair"><span>Saved at</span><strong>${r(t.savedSnapshot.savedAt)}</strong></div><div class="pair"><span>Saved collection / profit</span><strong>${r(s(t.savedSnapshot.collection))} / ${r(s(t.savedSnapshot.profit))}</strong></div>`:"<h2>Saved monthly closing</h2><p>No saved monthly closing snapshot for this month.</p>"}
  ${t.note?`<h2>Owner closing note</h2><div class="note">${r(t.note)}</div>`:""}
  <p class="foot">This report only summarizes the ledger — it never changes bills, payments, expenses, or customers. Pending Arrears counts unpaid balances on bills through this month, with payments counted through ${r(t.arrearsCutoff||"month end")}.</p>
  </body></html>`}function ra(t,{onToast:a}={}){let e=typeof document<"u"?document.getElementById("ownerKhataModal"):null;if(!e)return null;let n=i=>e.querySelector(`#${i}`),l=Ht();function o(){let i=t(),S=(i.monthlyClosings??[]).find(u=>u.month===l)??null;return Nn(i,l,{complaints:$e(),settlements:Vt(),tickets:Ae(),notes:Yt(),roznamchaDays:ve(),charityReservePct:ce().charityReservePct,savedSnapshot:S,includeInstallationCapexInSplit:ue().includeInstallationCapexInSplit})}function d(){let i=o(),S=n("ownerKhataSummaryLine");S&&(S.textContent=i.validMonth?`Collected ${s(i.collected)} · Arrears ${s(i.pendingArrears)} · Expenses ${s(i.expenses)} · Net profit ${s(i.profit)} · ${i.totalComplaints} complaints · ${i.totalDowntime} h offline`:"Choose a month to see its closing report.");let u=n("ownerKhataBody");if(u){let q=i.shopSettledByShop.map(x=>`<p><span>${r(x.shop)}</span><strong>${r(s(x.amount))}</strong><small> · ${r(String(x.count))} handovers</small></p>`).join(""),B=i.expenseCategories.map(x=>`<p><span>${r(x.category)}</span><strong>${r(s(x.amount))}</strong><small> · ${r(String(x.count))} entries</small></p>`).join(""),I=i.topCauses.map(x=>`<p><span>${r(x.category)}</span><strong>${r(String(x.incidents))} faults · ${r(String(x.totalDowntime))} h</strong></p>`).join(""),M=i.collectionChannels.map(x=>`<p><span>${r(x.kind==="cash"?p("khata2_channel_direct_cash"):x.channel)}</span><strong>${r(s(x.amount))}</strong><small> · ${r(p(x.count===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:x.count}))}</small></p>`).join(""),K=i.closingCashInHand?`<p><span>${r(p("khata2_cash_in_hand"))}</span><strong>${r(s(i.closingCashInHand.balance))}</strong><small> · ${r(i.closingCashInHand.monthEndClosed?p("khata2_cash_closed_through",null,{date:i.closingCashInHand.monthEndDate}):p("khata2_cash_expected"))}</small></p>`:"",O=ne(i),F=ae(O)>0?`
          <p><span>${r(p("khata2_noncash_title"))}</span></p>
          <p><span>${r(p("khata2_noncash_concessions"))}</span><strong>${r(s(O.concessionsTotal))}</strong></p>
          <p><span>${r(p("khata2_noncash_referral"))}</span><strong>${r(s(O.referralCreditsTotal))}</strong></p>
          <p><span>${r(p("khata2_noncash_deposit"))}</span><strong>${r(s(O.depositOffsetsTotal))}</strong></p>${O.feederHostCreditsTotal>0?`
          <p><span>${r(p("khata2_noncash_feeder"))}</span><strong>${r(s(O.feederHostCreditsTotal))}</strong></p>`:""}`:"",G=i.charityReserve>0?`<p><span>${r(p("charity_reserve_label"))}</span><strong>${r(s(i.charityReserve))}</strong><small> · ${r(p("charity_reserve_share_note",null,{pct:i.charityReservePct}))}</small></p>`:"";u.innerHTML=`
        <article class="owner-khata-section"><h3>Financials</h3>
          <p><span>Total Bills Collected</span><strong>${r(s(i.collected))}</strong><small> · ${r(String(i.receiptCount))} receipts</small></p>
          <p><span>${r(p("khata2_ticket_collected"))}</span><strong>${r(s(i.ticketChargesCollected))}</strong>${i.ticketChargeReceiptCount?`<small> · ${r(p(i.ticketChargeReceiptCount===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:i.ticketChargeReceiptCount}))}</small>`:""}</p>
          <p><span>Pending Arrears</span><strong>${r(s(i.pendingArrears))}</strong><small> · ${r(String(i.arrearsBillCount))} bills · through ${r(i.arrearsCutoff||"month end")}${i.arrearsPartial?" (month still open)":""}</small></p>
          <p><span>${r(p("khata2_ticket_pending"))}</span><strong>${r(s(i.ticketChargesPending))}</strong>${i.ticketChargesPendingCount?`<small> · ${r(p(i.ticketChargesPendingCount===1?"khata2_ticket_sing":"khata2_ticket_plur",null,{count:i.ticketChargesPendingCount}))}</small>`:""}</p>
          <p><span>Shop Cash Settled</span><strong>${r(s(i.shopSettled))}</strong><small> · ${r(String(i.shopSettledCount))} handovers</small></p>
          ${q}
          ${M?`<p><span>${r(p("khata2_channels_title"))}</span></p>${M}`:""}
          ${F}
          <p><span>Expenses</span><strong>${r(s(i.expenses))}</strong><small> · ${r(String(i.expenseCount))} entries</small></p>
          <p><span>NayaPay Bandwidth + Field Expenses</span><strong>${r(s(i.bandwidthFieldExpenses))}</strong><small> · keyword-matched categories</small></p>
          ${B}
          <p><span>Net Profit${i.isLoss?" (loss)":""}</span><strong>${r(s(i.profit))}</strong></p>
          ${G}
          <p><span>Nasir share (50%)</span><strong>${r(s(i.nasirShare))}</strong></p>
          <p><span>Aqib share (50%)</span><strong>${r(s(i.aqibShare))}</strong></p>
          ${i.installationCount>0?`<p><span>${r(p(i.installationNet>=0?"capex_net_surplus":"capex_net_subsidy"))}</span><strong>${r(s(Math.abs(i.installationNet)))}</strong><small> · ${r(p("capex_install_count",null,{count:i.installationCount}))}${i.installationPartial?` · ${r(p("capex_partial_note"))}`:""}</small></p>`:""}
          ${i.installationCount>0&&i.installationCapexIncluded?`<p><span>${r(p("capex_distributable_profit"))}</span><strong>${r(s(i.distributableProfit))}</strong></p>`:""}
          ${i.installationCount>0&&!i.installationCapexIncluded?`<p><span>${r(p("capex_tracked_separately"))}</span></p>`:""}
          ${K}
        </article>
        ${Ge(Fe(t(),Vt(),l))}
        <article class="owner-khata-section"><h3>Network reliability</h3>
          <p><span>Total Complaints</span><strong>${r(String(i.totalComplaints))}</strong></p>
          <p><span>Total Network Offline Hours</span><strong>${r(String(i.totalDowntime))} h</strong></p>
          <p><span>Zone-wide faults</span><strong>${r(String(i.areaOutageComplaints))} faults · ${r(String(i.areaOutageDowntime))} h</strong></p>
          ${I}
        </article>
        <article class="owner-khata-section"><h3>Saved monthly closing</h3>
          ${i.savedSnapshot?`<p><span>Saved at</span><strong>${r(i.savedSnapshot.savedAt)}</strong></p><p><span>Saved collection / profit</span><strong>${r(s(i.savedSnapshot.collection))} / ${r(s(i.savedSnapshot.profit))}</strong></p>`:"<p>No saved monthly closing snapshot for this month.</p>"}
        </article>
        <p class="owner-khata-footnote">This report only summarizes the ledger — it never changes bills, payments, expenses, or customers. Same month, same ledger → same numbers.</p>`}let v=n("ownerKhataNote");v&&(v.value=i.note)}let h=n("ownerKhataMonth");h&&(h.value=l,h.addEventListener("change",()=>{l=h.value||Ht(),d()}));let c=n("ownerKhataSaveNoteBtn");c&&c.addEventListener("click",()=>{let i=n("ownerKhataNote"),S=ke(Yt(),l,i?i.value:"");Ne(S)?(a&&a("Closing note saved for this month."),d()):a&&a("Closing note could not be saved on this device.")});let m=n("ownerKhataPrintBtn");m&&m.addEventListener("click",()=>{let i=_n(o()),S=typeof window<"u"?window.open("","_blank"):null;if(!S){a&&a("Pop-up blocked — allow pop-ups, then tap Print again.");return}S.document.write(i),S.document.close(),S.focus()});let y=n("ownerKhataCopyBtn");y&&y.addEventListener("click",async()=>{let i=kn(o());try{typeof navigator<"u"&&navigator.clipboard&&navigator.clipboard.writeText?(await navigator.clipboard.writeText(i),a&&a("Closing summary copied — paste it into WhatsApp.")):a&&a("Copy is not available on this device.")}catch{a&&a("Copy failed — try again.")}});let k=n("ownerKhataCloseBtn");k&&k.addEventListener("click",()=>e.close());let b=typeof document<"u"?document.getElementById("openOwnerKhataModalBtn"):null;return b&&b.addEventListener("click",()=>{l=Ht(),h&&(h.value=l),d(),e.showModal()}),{open(i={}){Mt.test(String(i.month||""))&&(l=String(i.month)),h&&(h.value=l),d(),e.showModal()},refresh(){d()}}}export{Qe as a,Pn as b,Bn as c,Rn as d,Ln as e,Jt as f,f as g,Ct as h,Rt as i,bt as j,Kn as k,kt as l,Xt as m,zn as n,r as o,Nn as p,ra as q};
