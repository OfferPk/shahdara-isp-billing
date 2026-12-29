import{a as Re}from"./chunk-CYLQRDGC.js";import{B as Wt,Ba as he,C as ie,D as le,E as re,Gg as Ee,Hg as Ne,Ic as Se,Mc as we,Mq as s,Pm as Zt,Qm as ke,Rm as _e,Sm as Te,Tr as Be,Xa as p,Yb as qt,Yc as Ae,Zc as De,ab as Vt,b as oe,bb as fe,db as ge,eb as Bt,ec as ve,gb as me,hb as ye,kr as Ie,lb as Yt,nb as Ce,oa as ce,qa as de,qb as be,qr as Pe,rr as Rt,sa as pe,sb as xe,ua as ue,ub as $e}from"./chunk-22NVBCOB.js";var P=t=>String(t??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[a]),Xt=t=>String(t).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296)).replace(/[\u06f0-\u06f9\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-(a.charCodeAt(0)>=1776?1776:1632))),Xe=t=>String(t??"").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,""),ot=(t,a)=>{try{return t?.[a]}catch{return}},yt=t=>t===!0||t===1||typeof t=="string"&&["true","yes","y"].includes(t.trim().toLowerCase()),Je=new Set(["","-","—","unknown","tbd","n/a","na","null","undefined","none","نامعلوم","?"]),Le=t=>{let a=Xe(t).trim();return Je.has(a.toLowerCase().replace(/\u0640/g,""))?"":a},kt=t=>{let a=null;if(typeof t=="number")a=Number.isFinite(t)?t:null;else if(typeof t=="string"){let e=Xt(t).replace(/\u066b/g,".").replace(/\u066c/g,",").trim();/^-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$/.test(e)&&(a=Number(e.replace(/,/g,"")))}return a===null||!Number.isFinite(a)||Math.abs(a)>1e14?null:Math.round(a)},Kt=t=>!!t&&typeof t=="object"&&!Array.isArray(t)&&!yt(ot(t,"deleted")),Qe=t=>{let a=typeof t=="string"?Xt(t).trim():"",e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e||Number(e[1])<1)return String(t??"");let n=new Date(Date.UTC(2e3,Number(e[2])-1,Number(e[3])));return n.setUTCFullYear(Number(e[1])),`${String(n.getUTCFullYear()).padStart(4,"0")}-${String(n.getUTCMonth()+1).padStart(2,"0")}-${String(n.getUTCDate()).padStart(2,"0")}`===a?new Intl.DateTimeFormat(void 0,{dateStyle:"medium",timeZone:"UTC"}).format(n):String(t??"")};function tn(t,a=null){let e=null;try{e=a&&typeof ot(a,"forMonth")=="function"?a:Be({customers:[t]})}catch{e=null}let n=0,i=new Set,o=ot(t,"bills");for(let m of Array.isArray(o)?o:[]){let y=ot(m,"month"),N=typeof y=="string"?Xt(y).trim():"",b=/^(\d{4})-(\d{1,2})$/.exec(N);if(!b||Number(b[1])<1||Number(b[2])<1||Number(b[2])>12)continue;let l=`${b[1]}-${String(Number(b[2])).padStart(2,"0")}`;if(i.has(l))continue;i.add(l);let w=null;try{w=e?.forMonth(ot(t,"id"),l)}catch{w=null}let u=kt(ot(w,"balanceDueCents"));u!==null&&u>0&&(n+=u)}let d=null;try{d=kt(Rt(t))}catch{try{let m={};for(let y of Object.keys(t??{}))m[y]=ot(t,y);m.bills=[],d=kt(Rt(m))}catch{d=null}}let h=d!==null&&d>0?d:0,c=n+h;return{billDuesCents:n,manualBaqayaCents:h,totalCents:c,billDues:n/100,manualBaqaya:h/100,total:c/100}}function Bn(t){if(!Kt(t)||yt(ot(t,"isFreeConnection")))return"";let a=0;try{a=kt(Rt(t))??0}catch{a=0}return a<=0?"":`<span class="manual-baqaya-badge">${P(p("baqaya_card_badge",null,{amount:s(a/100)}))}</span>`}function Rn(t,a=null){if(!Kt(t)||yt(ot(t,"archived"))||yt(ot(t,"isFreeConnection")))return"";let e=tn(t,a),n=`<button type="button" class="additional-pending-btn" data-additional-pending="${P(t.id)}" aria-label="${P(p("addpend_edit"))}">`;return e.manualBaqayaCents<=0?`<span class="additional-pending-controls">${n}${P(p("addpend_add"))}</button></span>`:`<span class="additional-pending-controls"><span class="additional-pending-total">${P(p("addpend_total_label",null,{amount:s(e.totalCents/100)}))}</span><span class="additional-pending-breakdown">${P(p("addpend_breakdown",null,{bill:s(e.billDuesCents/100),additional:s(e.manualBaqayaCents/100)}))}</span>${n}✎</button></span>`}function Ln(t){if(!Kt(t)||yt(ot(t,"isFreeConnection")))return"";let a=0;try{a=kt(Rt(t))??0}catch{a=0}return a<=0?"":`<article class="profile-summary-stat manual-baqaya-stat"><span>${P(p("baqaya_stat_label"))}</span><strong>${P(s(a/100))}</strong><small>${P(p("baqaya_stat_sub"))}</small></article>`}function en(t){return t.remainingCents<=0?t.settledCents<=0&&(t.adjustedCents??0)>0?{key:"adjusted",label:p("baqaya_status_adjusted")}:{key:"paid",label:p("baqaya_status_paid")}:t.settledCents>0?{key:"partial",label:p("baqaya_status_partial")}:(t.adjustedCents??0)>0?{key:"adjusted_partial",label:p("baqaya_status_adjusted_partial")}:{key:"pending",label:p("baqaya_status_pending")}}function Mn(t,{archived:a=!1}={}){let e=Pe(t),n=e.reduce((d,h)=>{let c=kt(h?.remainingCents);return d+(c!==null&&c>0?c:0)},0),i=Kt(t)&&!yt(a)&&!yt(ot(t,"archived"))&&!yt(ot(t,"isFreeConnection")),o=e.map(d=>{let h=en(d),c=d.settledCents>0?`<small class="manual-baqaya-settled">${P(p("baqaya_entry_settled_part",null,{amount:s(d.settledCents/100)}))}</small>`:"",m=(d.adjustedCents??0)>0?`<small class="manual-baqaya-settled">${P(p("baqaya_entry_adjusted_part",null,{amount:s(d.adjustedCents/100)}))}</small>`:"",N=d.settledCents>0&&d.remainingCents>0?i?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${P(d.id)}">${P(p("baqaya_edit"))}</button></span><span class="manual-baqaya-locked">${P(p("baqaya_amount_locked_note"))}</span>`:`<span class="manual-baqaya-locked">${P(p("baqaya_locked_note"))}</span>`:d.settledCents>0?`<span class="manual-baqaya-locked">${P(p("baqaya_locked_note"))}</span>`:i?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${P(d.id)}">${P(p("baqaya_edit"))}</button><button type="button" class="text-button danger" data-remove-baqaya="${P(d.id)}">${P(p("baqaya_remove"))}</button></span>`:"";return`<li class="manual-baqaya-row">
      <span class="manual-baqaya-main"><strong>${P(s(d.amount))}</strong><small>${P(p("baqaya_entry_for",null,{date:Qe(d.date)}))}</small>${Le(d.note)?`<small class="manual-baqaya-note" dir="auto">${P(Le(d.note))}</small>`:""}</span>
      <span class="manual-baqaya-side"><span class="manual-baqaya-status manual-baqaya-status-${h.key}">${P(h.label)}</span><strong>${P(p("baqaya_entry_remaining",null,{amount:s(d.remainingCents/100)}))}</strong>${c}${m}${N}</span>
    </li>`}).join("");return`<div class="manual-baqaya-heading"><h3>${P(p("baqaya_title"))}</h3>${i?`<button type="button" class="secondary-button" data-add-baqaya>${P(p("baqaya_add"))}</button>`:""}</div>
  ${n>0?`<p class="manual-baqaya-total">${P(p("baqaya_total_label",null,{amount:s(n/100)}))}</p>`:""}
  ${o?`<ul class="manual-baqaya-list">${o}</ul>`:`<p class="manual-baqaya-empty">${P(p("baqaya_empty"))}</p>`}
  <p class="manual-baqaya-hint">${P(p("baqaya_collect_hint"))}</p>`}var Qt="shahdara_daily_cash_handovers_v1";function qe(t){return String(t).replace(/[\u06f0-\u06f9]/g,a=>String(a.charCodeAt(0)-1776)).replace(/[\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-1632)).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296))}function zt(t){if(typeof t=="number")return Number.isFinite(t)&&t>=0?Math.round(t*100)/100:null;if(typeof t!="string")return null;let a=qe(t.trim()).replace(/[,٬]/g,"");if(!/^\d+(\.\d{1,2})?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?Math.round(e*100)/100:null}function jt(t){return t===!0||t===1||typeof t=="string"&&t.trim().toLowerCase()==="true"}function K(t){if(typeof t!="string")return"";let a=t.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,"").replace(/\s+/g," ").trim(),e=a.toLowerCase();return["","n/a","na","not set","not-set","notset","-","--","none","null","undefined"].includes(e)?"":a}function _t(t){return typeof t!="string"?"":qe(t.trim()).slice(0,10)}function nn(t){if(typeof t!="string"||!/^\d{4}-\d{2}-\d{2}$/.test(t))return!1;let a=new Date(`${t}T00:00:00Z`);return!Number.isNaN(a.getTime())&&a.toISOString().slice(0,10)===t&&t.slice(0,4)!=="0000"}function an(t){if(typeof t!="string")return t;let a=t.trimStart();return/^[=+\-@|%]/.test(a)&&!/^-\d+(\.\d+)?$/.test(a)?`'${t}`:t}function Ft(t){return typeof t=="string"&&K(t)?`s:${t.trim()}`:typeof t=="number"&&Number.isFinite(t)?`n:${t}`:""}function Ct(t){return!!t&&typeof t=="object"&&!Array.isArray(t)}function f(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function ft(t){return f(t)}function bt(t=new Date){if(!t||isNaN(t.getTime()))return"";let a=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Karachi",year:"numeric",month:"2-digit",day:"2-digit"}),e=Object.fromEntries(a.formatToParts(t).filter(n=>n.type!=="literal").map(n=>[n.type,n.value]));return`${e.year}-${e.month}-${e.day}`}function Lt(t){let a=K(t);if(!a)return!0;let e=a.toLowerCase();return e.includes("jazzcash")||e.includes("easypaisa")||e.includes("bank")||e.includes("raast")||e.includes("online")||e.includes("portal")?!1:e.includes("cash")||e===""}function Me(t,a=""){let e=K(t).toLowerCase(),n=K(a).toLowerCase();return e.includes("waseem")||n.includes("waseem")?"Waseem Abbasi Shop":e.includes("hassan")||n.includes("hassan")||e.includes("balla")||n.includes("balla")?"Hassan Balla Shop":Lt(t)?"Direct Field / Doorstep Cash":"Digital & Online Wallets"}function Oe(t,a=""){let e=K(a);if(e)return e;let n=K(t).toLowerCase();return n.includes("waseem")?"Waseem Abbasi":n.includes("hassan")||n.includes("balla")?"Hassan":Lt(t)?"Direct / Counter Till":"Online / Digital Settlement"}function xt(t={},a=new Date,e={}){let n=_t(e?.selectedDate),i=nn(n)?n:bt(a)||bt(new Date),o=i.slice(0,7),[d,h]=o.split("-"),c=parseInt(d,10)||2026,m=parseInt(h,10)||10,y=new Date(c,m,0).getDate()||30,N=0,b=new Set;for(let g of Array.isArray(t?.customers)?t.customers:[]){if(!Ct(g)||jt(g.archived))continue;let E=Ft(g.id);if(E){if(b.has(E))continue;b.add(E)}let k=Array.isArray(g.bills)?g.bills:[];for(let Y of k){if(!Ct(Y))continue;let q=zt(Y.dueAmount);_t(Y.month).slice(0,7)===o&&q!==null&&q>0&&(N+=Math.round(q*100))}}let l=Math.round(N/100),w=l>0?Math.round(l/y):0,u=0,S=0,O=0,I=0,T=new Map,H=new Map,L=new Map,M=new Map,U=[],W=new Set;for(let g of Array.isArray(t?.customers)?t.customers:[]){if(!Ct(g)||jt(g.archived))continue;let E=Array.isArray(g.bills)?g.bills:[];for(let k of E){if(!Ct(k))continue;let Y=Array.isArray(k.payments)?k.payments:[];for(let q of Y)if(Ct(q)&&!jt(q.voided)&&_t(q.date)===i){let nt=zt(q.amount),A=Ft(q.id);if(nt!==null&&nt>0&&!(A&&W.has(A))){A&&W.add(A);let G=Math.round(nt*100);u+=G,S++;let tt=K(q.method)||"Cash";T.set(tt,(T.get(tt)||0)+nt),H.set(tt,(H.get(tt)||0)+1);let st=Lt(tt);st?O+=G:I+=G;let v=Me(tt,q.paidBy),C=L.get(v)||{amount:0,count:0,isCash:st};L.set(v,{amount:C.amount+nt,count:C.count+1,isCash:st});let D=Oe(tt,q.paidBy),_=M.get(D)||{amount:0,count:0};M.set(D,{amount:_.amount+nt,count:_.count+1}),U.push({id:q.id,customerId:g.id,customerNumber:g.customerNumber,customerName:K(g.name)||"Subscriber",mohalla:K(g.mohalla)||K(g.zone)||"Shahdara",billMonth:k.month,amount:nt,method:tt,paidBy:K(q.paidBy),date:q.date,isCash:st,shopName:v,collectorName:D})}}}}if(U.length===0&&Array.isArray(t?.billing)&&t.billing.length>0)for(let g of t.billing){if(!Ct(g))continue;let E=Array.isArray(g.payments)?g.payments:g.amount&&_t(g.date)===i?[g]:[];for(let k of E)if(!(!Ct(k)||jt(k.voided))&&_t(k.date)===i){let Y=zt(k.amount),q=Ft(k.id||g.id);if(Y!==null&&Y>0&&!(q&&W.has(q))){q&&W.add(q);let nt=Math.round(Y*100);u+=nt,S++;let A=K(k.method)||K(k.paymentMethod)||K(g.paymentMethod)||"Cash";T.set(A,(T.get(A)||0)+Y),H.set(A,(H.get(A)||0)+1);let G=Lt(A);G?O+=nt:I+=nt;let tt=K(k.paidBy)||K(k.collector)||K(k.collectorName)||K(g.collectorName),st=Me(A,tt),v=L.get(st)||{amount:0,count:0,isCash:G};L.set(st,{amount:v.amount+Y,count:v.count+1,isCash:G});let C=Oe(A,tt),D=M.get(C)||{amount:0,count:0};M.set(C,{amount:D.amount+Y,count:D.count+1}),U.push({id:k.id||g.id,customerId:g.customerId||k.customerId||"",customerNumber:g.customerNumber||k.customerNumber||"",customerName:K(g.customerName)||K(k.customerName)||"Subscriber",mohalla:K(g.mohalla)||"Shahdara",billMonth:g.month||o,amount:Y,method:A,paidBy:tt,date:k.date,isCash:G,shopName:st,collectorName:C})}}}let $=Math.round(u/100),j=Math.round(O/100),ut=Math.round(I/100),ct=w>0?Math.round($/w*100):$>0?100:0,dt=S>0?Math.round($/S):0,gt=[...T.entries()].map(([g,E])=>({method:g,amount:E,count:H.get(g)||1,percent:$>0?Math.round(E/$*100):0,isCash:Lt(g)})).sort((g,E)=>E.amount-g.amount),vt=[...L.entries()].map(([g,E])=>({name:g,amount:E.amount,count:E.count,percent:$>0?Math.round(E.amount/$*100):0,isCash:E.isCash})).sort((g,E)=>E.amount-g.amount),pt=[...M.entries()].map(([g,E])=>({name:g,amount:E.amount,count:E.count,percent:$>0?Math.round(E.amount/$*100):0})).sort((g,E)=>E.amount-g.amount),St=0,it=new Map,R=[],wt=new Set;for(let g of Array.isArray(t?.expenses)?t.expenses:[])if(Ct(g)&&_t(g.date)===i){let E=zt(g.amount),k=Ft(g.id);if(E!==null&&E>0&&!(k&&wt.has(k))){k&&wt.add(k),St+=Math.round(E*100);let Y=K(g.category)||"General";it.set(Y,(it.get(Y)||0)+E),R.push({id:g.id,category:Y,amount:E,notes:K(g.notes),date:g.date})}}let F=Math.round(St/100),x=R.length,V=[...it.entries()].map(([g,E])=>({category:g,amount:E,count:R.filter(k=>k.category===g).length,percent:F>0?Math.round(E/F*100):0})).sort((g,E)=>E.amount-g.amount),et=j-F,lt=$-F,Et=$>0?Math.round(j/$*100):0,mt=$>0?Math.round(ut/$*100):0,rt="no-activity",At="No Activity Today";return S>0&&(ct>=100?(rt="exceeded",At="Target Met (100%+)"):ct>=60?(rt="on-track",At="On Track"):(rt="below-target",At="Below Target")),{todayStr:i,currentMonth:o,todayCollected:$,todayCount:S,dailyTarget:w,targetAttainment:ct,averageTicket:dt,methods:gt,shops:vt,collectors:pt,cashCollected:j,digitalCollected:ut,cashSharePct:Et,digitalSharePct:mt,todayExpenses:F,todayExpenseCount:x,expensesList:R,expenseCategories:V,netCashInHand:et,netDayBalance:lt,receipts:U,closingStatus:rt,statusLabel:At}}function Ke(t,a=new Date,e={}){let n=xt(t,a,e),i=["💰 SHAHDARA ISP — DAILY REGISTER CLOSING",`Date: ${n.todayStr} PKT`,"-----------------------------------------",`• Total Collections Today: ${s(n.todayCollected)} (${n.todayCount} transactions)`,`• Daily Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• Average Ticket Size: ${s(n.averageTicket)}`,`• Closing Status: ${n.statusLabel}`,"","[ CASH RECONCILIATION & TILL ]",`• Physical Cash In: ${s(n.cashCollected)} (${n.cashSharePct}%)`,`• Digital / Online In: ${s(n.digitalCollected)} (${n.digitalSharePct}%)`,`• Expenses Paid Today: ${s(n.todayExpenses)} (${n.todayExpenseCount} items)`,`• 💵 Net Cash in Hand: ${s(n.netCashInHand)}`,`• 📊 Net Day Balance: ${s(n.netDayBalance)}`,"","[ PAYMENT METHODS TODAY ]"];if(n.methods.length>0?n.methods.forEach(o=>{i.push(`• ${o.method}: ${s(o.amount)} (${o.percent}%)`)}):i.push(`• No receipts recorded for ${n.todayStr}`),n.shops.length>0&&(i.push("","[ SHOP & COLLECTOR TOTALS ]"),n.shops.forEach(o=>{i.push(`• ${o.name}: ${s(o.amount)} (${o.count} receipts · ${o.percent}%)`)}),n.collectors.length>0)){let o=n.collectors.map(d=>`${d.name}: ${s(d.amount)} (${d.count})`).join(" | ");i.push(`• Collectors / Handlers: ${o}`)}return n.expensesList.length>0&&(i.push("","[ EXPENSES PAID TODAY ]"),n.expensesList.forEach(o=>{i.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),i.push("-----------------------------------------","Verified Local Device Register · Shahdara ISP"),i.join(`
`)}function sn(t,a=new Date,e={}){let n=xt(t,a,e),i=["*💰 شاہدرہ آئی ایس پی — یومیہ رجسٹر کلوزنگ*","*SHAHDARA ISP — DAILY REGISTER CLOSING*",`📅 تاریخ / Date: *${n.todayStr} PKT*`,"━━━━━━━━━━━━━━━━━━━━━━",`• کل وصولیاں / Collections: *${s(n.todayCollected)}* (${n.todayCount} رسیدیں / txs)`,`• یومیہ ٹارگٹ / Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• اوسط فی کسٹمر / Average Ticket: ${s(n.averageTicket)}`,`• یومیہ کیفیت / Status: *${n.statusLabel}*`,"","*💵 کیش اور دراز کا کھاتہ / Cash in Till*",`• نقد کیش وصولی / Cash In: *${s(n.cashCollected)}* (${n.cashSharePct}%)`,`• ڈیجیٹل و آن لائن / Digital In: *${s(n.digitalCollected)}* (${n.digitalSharePct}%)`,`• آج کے اخراجات / Expenses Paid: *${s(n.todayExpenses)}* (${n.todayExpenseCount} items)`,`• 🟢 *خالص نقد کیش دراز میں / Net Cash in Hand: ${s(n.netCashInHand)}*`,`• 📊 مجموعی یومیہ بیلنس / Net Day Balance: *${s(n.netDayBalance)}*`,"","*🏪 دوکان و کلیکشن پوائنٹس / Shops & Points*"];return n.shops.length>0?n.shops.forEach(o=>{i.push(`• ${o.name}: ${s(o.amount)} (${o.count} txs)`)}):i.push("• کوئی وصولی درج نہیں / No collections recorded"),n.expensesList.length>0&&(i.push("","*📋 آج کے ادا شدہ اخراجات / Expenses Paid*"),n.expensesList.forEach(o=>{i.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),i.push("━━━━━━━━━━━━━━━━━━━━━━","_تصدیق شدہ آف لائن رجسٹر · شاہدرہ نیٹ ورک_"),i.join(`
`)}function on(t){function a(n){return n==null?'""':`"${String(an(n)).replace(/"/g,'""')}"`}let e=[];e.push(["SHAHDARA ISP — DAILY CASH REGISTER & CLOSING AUDIT"]),e.push(["Date",t.todayStr,"Month",t.currentMonth]),e.push(["Total Collections (PKR)",t.todayCollected,"Receipts Count",t.todayCount]),e.push(["Daily Target (PKR)",t.dailyTarget,"Target Attainment %",`${t.targetAttainment}%`]),e.push(["Physical Cash In (PKR)",t.cashCollected,"Digital Collections (PKR)",t.digitalCollected]),e.push(["Expenses Paid Today (PKR)",t.todayExpenses,"Net Cash in Hand (PKR)",t.netCashInHand]),e.push(["Net Day Balance (PKR)",t.netDayBalance,"Closing Status",t.statusLabel]),e.push([]),e.push(["--- PAYMENT METHODS & CHANNELS ---"]),e.push(["Method Name","Type","Amount (PKR)","Count","Share %"]);for(let n of t.methods??[])e.push([n.method,n.isCash?"Physical Cash":"Digital/Bank",n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- SHOP & POINT ATTRIBUTION ---"]),e.push(["Shop / Point Name","Amount (PKR)","Count","Share %"]);for(let n of t.shops??[])e.push([n.name,n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- OPERATING EXPENSES TODAY ---"]),e.push(["Expense ID","Date","Category","Amount (PKR)","Description / Notes"]);for(let n of t.expensesList??[])e.push([n.id,n.date,n.category,n.amount,n.notes]);(t.expensesList??[]).length===0&&e.push(["None",t.todayStr,"N/A",0,"No operational expenses recorded today"]),e.push([]),e.push(["--- CUSTOMER RECEIPTS RECORDED TODAY ---"]),e.push(["Customer #","Subscriber Name","Mohalla / Area","Bill Month","Amount (PKR)","Payment Method","Paid By / Collector","Shop Attribution"]);for(let n of t.receipts??[])e.push([n.customerNumber,n.customerName,n.mohalla,n.billMonth,n.amount,n.method,n.paidBy,n.shopName]);return(t.receipts??[]).length===0&&e.push(["N/A","No receipts","N/A","N/A",0,"N/A","N/A","N/A"]),"\uFEFF"+e.map(n=>n.map(a).join(",")).join(`\r
`)}function He(t,{format:a="a4",title:e="Shahdara ISP Daily Closing",ispName:n="Shahdara ISP Network Operations"}={}){return a==="pos"||a==="thermal"?`<!DOCTYPE html>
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
</html>`}function ln(t){let n=t.todayCollected||0,i=t.cashCollected||0,o=t.digitalCollected||0,d=t.todayExpenses||0,h=t.netCashInHand,c=380,m=n>0?Math.max(2,Math.round(i/n*c)):0,y=n>0?Math.max(0,c-m):0,N=t.dailyTarget||1,b=Math.min(100,t.targetAttainment||0),l=Math.round(b/100*c),w=t.closingStatus==="exceeded"?"#10b981":t.closingStatus==="on-track"?"#3b82f6":t.closingStatus==="below-target"?"#f59e0b":"#94a3b8";return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 180" width="100%" class="daily-closing-svg" role="img" aria-label="Daily register closing visualization">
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
  <text x="20" y="44" font-size="11" fill="var(--text-muted, #64748b)">Date: ${ft(t.todayStr)} PKT · ${t.todayCount} Receipts</text>

  <!-- Right Till Telemetry Card -->
  <rect x="420" y="16" width="200" height="148" rx="8" fill="url(#dcCardGrad)" stroke="var(--border-color, #cbd5e1)" stroke-width="1"/>
  <text x="432" y="38" font-size="10" font-weight="700" fill="#64748b" letter-spacing="0.05em">NET CASH IN HAND (TILL)</text>
  <text x="432" y="66" font-size="18" font-weight="800" fill="${h>=0?"#0e5b4d":"#b91c1c"}">${ft(s(h))}</text>
  <text x="432" y="86" font-size="10" fill="#64748b">Physical cash left in drawer</text>

  <line x1="432" y1="96" x2="608" y2="96" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3,3"/>

  <text x="432" y="112" font-size="10" fill="#475569">Expenses Paid: <tspan font-weight="700" fill="#b91c1c">-${ft(s(d))}</tspan></text>
  <text x="432" y="128" font-size="10" fill="#475569">Net Day Balance: <tspan font-weight="700" fill="#0f172a">${ft(s(t.netDayBalance))}</tspan></text>
  
  <rect x="432" y="136" width="100" height="18" rx="4" fill="${w}" opacity="0.2"/>
  <text x="440" y="149" font-size="9" font-weight="700" fill="${w}">${ft(t.statusLabel)}</text>

  <!-- Collections Stacked Bar -->
  <text x="20" y="68" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">COLLECTIONS MIX (${ft(s(n))})</text>
  <rect x="20" y="76" width="${c}" height="20" rx="4" fill="#e2e8f0"/>
  ${n>0?`
    <rect x="20" y="76" width="${m}" height="20" rx="4" fill="url(#dcCashGrad)"/>
    <rect x="${20+m}" y="76" width="${y}" height="20" rx="4" fill="url(#dcDigitalGrad)"/>
  `:""}

  <!-- Legend -->
  <circle cx="25" cy="108" r="4" fill="#10b981"/>
  <text x="33" y="112" font-size="10" fill="var(--text-primary, #334155)">Cash In: ${ft(s(i))} (${t.cashSharePct}%)</text>

  <circle cx="210" cy="108" r="4" fill="#3b82f6"/>
  <text x="218" y="112" font-size="10" fill="var(--text-primary, #334155)">Digital / Online: ${ft(s(o))} (${t.digitalSharePct}%)</text>

  <!-- Benchmark Run Rate Gauge -->
  <text x="20" y="134" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">DAILY TARGET ATTAINMENT (${t.targetAttainment}%)</text>
  <rect x="20" y="142" width="${c}" height="10" rx="5" fill="#e2e8f0"/>
  <rect x="20" y="142" width="${l}" height="10" rx="5" fill="${w}"/>
  <text x="20" y="164" font-size="9" fill="var(--text-muted, #64748b)">Benchmark: ${ft(s(t.dailyTarget))}/day · ${t.todayCount} receipts</text>
</svg>`}function zn(t,a=new Date,e={}){let n=e.onToast,i=e.clipboard,o=typeof e.getState=="function"?e.getState:typeof t=="function"?t:()=>t,d=o()||t,h=e.getReferenceDate?e.getReferenceDate():a||new Date,c=xt(d,h),m=document.getElementById("dashboardDailyClosingValue"),y=document.getElementById("dashboardDailyClosingPeriod"),N=document.getElementById("dashboardClosingStatusBadge"),b=document.getElementById("quickActionDailyClosingSlip");m&&(m.textContent=c.todayCount>0?p("dash_closing_value",null,{amount:s(c.todayCollected),count:c.todayCount}):p("dash_no_payments")),y&&(c.todayCount>0||c.todayExpenses>0?y.textContent=p("dash_closing_target",null,{target:s(c.dailyTarget),pct:c.targetAttainment,cash:s(c.netCashInHand)}):y.textContent=p("dash_closing_target_alt",null,{target:s(c.dailyTarget),pct:c.targetAttainment}));let l={"no-activity":"dash_closing_status_no",exceeded:"dash_closing_status_met","on-track":"dash_closing_status_track","below-target":"dash_closing_status_below"};if(N){let w=l[c.closingStatus];N.textContent=w?p(w):c.statusLabel,N.className=`closing-badge badge-${c.closingStatus}`}b&&((b.dataset?b.dataset.wired:b.getAttribute?.("data-wired"))||(b.dataset?b.dataset.wired="true":b.setAttribute&&b.setAttribute("data-wired","true"),b.addEventListener("click",async()=>{let u=o()||t,O=Ke(u,new Date),I=!1,T=i||(typeof navigator<"u"?navigator.clipboard:null);if(T&&typeof T.writeText=="function")try{await T.writeText(O),I=!0}catch{I=!1}if(!I&&typeof document<"u")try{let L=document.createElement("textarea");L.value=O,L.style.position="fixed",L.style.opacity="0",document.body.appendChild(L),L.select(),I=document.execCommand("copy"),document.body.removeChild(L)}catch{I=!1}typeof n=="function"&&n(I?p("dash_closing_copied"):p("dash_closing_ready"));let H=document.getElementById("dailyClosingModal");H&&typeof H.showModal=="function"&&!H.open&&H.showModal()})))}function rn(t=[],a=""){if(!Array.isArray(t))return[];let e=String(a||"").trim().toLowerCase();return e?t.filter(n=>{if(!n)return!1;let i=String(n.customerNumber||"").toLowerCase(),o=String(n.customerName||"").toLowerCase(),d=String(n.mohalla||"").toLowerCase(),h=String(n.billMonth||"").toLowerCase(),c=String(n.method||"").toLowerCase(),m=String(n.paidBy||"").toLowerCase(),y=String(n.amount||"");return i.includes(e)||o.includes(e)||d.includes(e)||h.includes(e)||c.includes(e)||m.includes(e)||y.includes(e)}):[...t]}function cn(t=[],a="customerNumber",e=!0){return Array.isArray(t)?[...t].sort((i,o)=>{let d=i?i[a]:void 0,h=o?o[a]:void 0;if(a==="customerNumber"||a==="amount"){let N=Number(d)||0,b=Number(h)||0;return e?N-b:b-N}let c=String(d||"").toLowerCase(),m=String(h||"").toLowerCase(),y=c.localeCompare(m);return e?y:-y}):[]}function Tt(t=typeof localStorage<"u"?localStorage:null,a=null){if(!t||typeof t.getItem!="function")return[];try{let e=t.getItem(Qt);if(!e)return[];let n=JSON.parse(e);return Array.isArray(n)?a?n.filter(i=>i&&i.date===a):n:[]}catch{return[]}}function Jt(t={},a,e="all"){let n=a||bt(new Date),i=xt(t,new Date,{selectedDate:n}),o=(i.receipts||[]).filter(y=>y.isCash),d=new Set;d.add("All Physical Cash / General Till"),(i.collectors||[]).forEach(y=>{y.name&&d.add(y.name)}),(i.shops||[]).forEach(y=>{y.isCash&&y.name&&d.add(y.name)});let h=!e||e==="all"||e==="All Physical Cash / General Till",c=o.filter(y=>h?!0:y.collectorName===e||y.shopName===e||y.paidBy===e),m=0;return c.forEach(y=>{m+=Math.round(Number(y.amount||0)*100)}),{date:n,collectorName:h?"All Physical Cash / General Till":e,expectedCash:Math.round(m/100),receiptCount:c.length,receipts:c,availableCollectors:Array.from(d)}}function dn(t={},a=typeof localStorage<"u"?localStorage:null){if(!t.date)return{success:!1,error:"Handover date is required."};let e=(t.collectorName||"All Physical Cash / General Till").trim(),n=Math.max(0,Math.round(Number(t.countedCash||0)*100)/100),i=Math.max(0,Math.round(Number(t.expectedCash||0)*100)/100),o=Math.round((n-i)*100)/100,d=t.denominationCount!=null?Ee(t.denominationCount):null,h="balanced";o<0?h="shortage":o>0&&(h="surplus");let c=a||(typeof localStorage<"u"?localStorage:null),m=Tt(c),y=m.findIndex(l=>l.date===t.date&&l.collectorName===e),N=new Date().toISOString();if(y>=0){let l=m[y];if(!t.correctionReason)return{success:!1,error:`Correction reason is mandatory. Handover for ${e} on ${t.date} was already signed off. Direct edits are forbidden; please provide a correction reason to record an audit log.`,existingRecord:l,requiresCorrectionReason:!0};let w={id:`corr-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,timestamp:N,previousCounted:l.countedCash,previousCountedCash:l.countedCash,previousExpectedCash:l.expectedCash,previousVariance:l.variance,previousStatus:l.status,newCounted:n,newCountedCash:n,newExpectedCash:i,newVariance:o,newStatus:h,reason:String(t.correctionReason||"Correction recorded").trim(),editedBy:String(t.handedOverTo||"Owner").trim()},u={...l,countedCash:n,expectedCash:i,variance:o,status:h,handedOverTo:String(t.handedOverTo||l.handedOverTo||"Owner").trim(),notes:String(t.notes||l.notes||"").trim(),lastModifiedAt:N,corrections:[...l.corrections||[],w]};if(d&&(u.denominationCount=d),m[y]=u,c&&typeof c.setItem=="function")try{c.setItem(Qt,JSON.stringify(m))}catch{}return{success:!0,record:u,handover:u,isCorrection:!0}}let b={id:`handover-${t.date}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,date:t.date,collectorName:e,expectedCash:i,countedCash:n,variance:o,status:h,handedOverTo:String(t.handedOverTo||"Owner").trim(),notes:String(t.notes||"").trim(),supervisorSignature:String(t.supervisorSignature||"").trim(),handedOverAt:N,corrections:[]};if(d&&(b.denominationCount=d),m.push(b),c&&typeof c.setItem=="function")try{c.setItem(Qt,JSON.stringify(m))}catch{}return{success:!0,record:b,handover:b,isCorrection:!1}}function pn(t){if(!t)return"No handover record provided.";let a=["🤝 SHAHDARA ISP — CASH HANDOVER AUDIT",`Date: ${t.date} PKT`,`Collector / Handler: ${t.collectorName}`,`Handed Over To: ${t.handedOverTo||"Owner"}`,`Timestamp: ${t.handedOverAt||new Date().toISOString()}`,"-----------------------------------------",`• Expected Cash: PKR ${Number(t.expectedCash||0).toLocaleString()}`,`• Physical Counted: PKR ${Number(t.countedCash||0).toLocaleString()}`,`• Variance:      ${t.variance>=0?"+":""}PKR ${Number(t.variance||0).toLocaleString()} [${(t.status||"balanced").toUpperCase()}]`,t.notes?`• Notes: ${t.notes}`:null].filter(Boolean);return t.denominationCount&&(a.push("","[ DENOMINATION COUNT ]"),a.push(...Ne(t.denominationCount).split(`
`))),Array.isArray(t.corrections)&&t.corrections.length>0&&(a.push("","[ AUDITED CORRECTION HISTORY ]"),t.corrections.forEach((e,n)=>{a.push(`${n+1}. At ${e.timestamp}: was PKR ${Number(e.previousCountedCash).toLocaleString()} (var: ${e.previousVariance}), corrected to PKR ${Number(e.newCountedCash).toLocaleString()} (var: ${e.newVariance})`),a.push(`   Reason: ${e.reason} · By: ${e.editedBy||"Owner"}`)})),a.push("-----------------------------------------","Tamper-Resistant Local Register · Shahdara ISP"),a.join(`
`)}function un(t){if(!t)return"";let a=t.variance===0?"برابر / متوازن (Balanced)":t.variance<0?`کمی / شارٹیج (-PKR ${Math.abs(t.variance).toLocaleString()})`:`اضافی / سرپلس (+PKR ${t.variance.toLocaleString()})`,e=["*🤝 شاہدرہ آئی ایس پی — یومیہ کیش ہینڈ اوور و تصدیق*","*SHAHDARA ISP — CASH HANDOVER AUDIT*",`📅 تاریخ / Date: *${t.date} PKT*`,`👤 وصول کنندہ / Collector: *${t.collectorName}*`,`🏢 وصول شدہ برائے / Handed Over To: *${t.handedOverTo||"Owner"}*`,"━━━━━━━━━━━━━━━━━━━━━━",`• متوقع نقد کیش / Expected: *PKR ${Number(t.expectedCash||0).toLocaleString()}*`,`• گن کر وصول کیش / Counted: *PKR ${Number(t.countedCash||0).toLocaleString()}*`,`• فرق و پڑتال / Variance: *${a}*`,t.notes?`• تفصیلات / Notes: ${t.notes}`:null,`⏰ وقت تصدیق / Time: ${t.handedOverAt||""}`].filter(Boolean);return Array.isArray(t.corrections)&&t.corrections.length>0&&(e.push("","*📝 آڈٹ لاگ برائے درستگی / Correction Audit:*"),t.corrections.forEach((n,i)=>{e.push(`${i+1}. ${n.timestamp}: Counted PKR ${n.newCountedCash} (وجہ: ${n.reason})`)})),e.push("━━━━━━━━━━━━━━━━━━━━━━","_محفوظ آف لائن تصدیق · شاہدرہ نیٹ ورک_"),e.join(`
`)}function hn(t,{title:a="Cash Handover Audit"}={}){return t?`<!DOCTYPE html>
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
</html>`:"<p>No handover record provided.</p>"}function jn(t,{referenceDate:a=new Date,onToast:e,onHandoverSaved:n}={}){let i=document.getElementById("dailyClosingModal");if(!i)return null;let o=document.getElementById("dailyClosingDateInput"),d=document.getElementById("dailyClosingPrevDateBtn"),h=document.getElementById("dailyClosingNextDateBtn"),c=document.getElementById("dailyClosingTodayDateBtn"),m=document.getElementById("dcKpiTotal"),y=document.getElementById("dcKpiCount"),N=document.getElementById("dcKpiCash"),b=document.getElementById("dcKpiDigital"),l=document.getElementById("dcKpiExpenses"),w=document.getElementById("dcKpiNetCash"),u=document.getElementById("dcKpiNetBalance"),S=document.getElementById("dcKpiAttainment"),O=document.getElementById("dailyClosingSvgContainer"),I=document.getElementById("dailyClosingShopsTableBody"),T=document.getElementById("dailyClosingExpensesTableBody"),H=document.getElementById("dailyClosingReceiptsTableBody"),L=document.getElementById("dailyClosingReceiptsEmpty"),M=document.getElementById("dailyClosingExpensesEmpty"),U="customerNumber",W=!0,$="",j=document.getElementById("dailyClosingReceiptsSearch"),ut=document.getElementById("dailyClosingReceiptsCount"),ct=document.getElementById("resetDailyClosingReceiptsBtn"),dt=i&&typeof i.querySelectorAll=="function"?i.querySelectorAll("th[data-sort-dcr]"):[],gt=document.getElementById("dcCopySlipBtn"),vt=document.getElementById("dcShareWhatsAppBtn"),pt=document.getElementById("dcPrintA4Btn"),St=document.getElementById("dcPrintPosBtn"),it=document.getElementById("dcExportCsvBtn"),R=document.getElementById("handoverCollectorSelect"),wt=document.getElementById("handoverExpectedCashDisplay"),F=document.getElementById("handoverCountedCashInput"),x=document.getElementById("handoverVarianceBadge"),V=document.getElementById("handoverToInput"),et=document.getElementById("handoverNotesInput"),lt=document.getElementById("handoverStatusBanner"),Et=document.getElementById("handoverCorrectionWrap"),mt=document.getElementById("handoverCorrectionReasonInput"),rt=document.getElementById("recordHandoverBtn"),At=document.getElementById("copyHandoverSlipBtn"),g=document.getElementById("shareHandoverWhatsAppBtn"),E=document.getElementById("printHandoverSlipBtn"),k=document.getElementById("closeDailyClosingModalBtn"),Y=document.getElementById("closeDailyClosingSecondaryBtn"),q=document.getElementById("openDailyClosingModalBtn"),nt=document.getElementById("quickActionDailyClosing"),A=o&&o.value?o.value:bt(a);function G(){let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:A});if(o&&(o.value=A),m&&(m.textContent=s(C.todayCollected)),y&&(y.textContent=`${C.todayCount} Receipts`),N&&(N.textContent=`${s(C.cashCollected)} (${C.cashSharePct}%)`),b&&(b.textContent=`${s(C.digitalCollected)} (${C.digitalSharePct}%)`),l&&(l.textContent=`-${s(C.todayExpenses)}`),w&&(w.textContent=s(C.netCashInHand),w.style.color=C.netCashInHand>=0?"#0e5b4d":"#b91c1c"),u&&(u.textContent=s(C.netDayBalance)),S&&(S.textContent=`${C.targetAttainment}% (${C.statusLabel})`),O&&(O.innerHTML=ln(C)),I&&(C.shops.length>0?I.innerHTML=C.shops.map(z=>`
          <tr>
            <td style="padding: 8px 10px; font-weight: 600;">${f(z.name)}</td>
            <td style="padding: 8px 10px; text-align: center;">
              <span class="badge ${z.isCash?"badge-cash":"badge-digital"}" style="padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; background: ${z.isCash?"#dcfce7":"#dbeafe"}; color: ${z.isCash?"#166534":"#1e40af"};">
                ${z.isCash?"Physical Cash":"Digital/Bank"}
              </span>
            </td>
            <td style="padding: 8px 10px; text-align: right;">${z.count}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700;">${f(s(z.amount))}</td>
            <td style="padding: 8px 10px; text-align: right; color: var(--muted);">${z.percent}%</td>
          </tr>
        `).join(""):I.innerHTML=`<tr><td colspan="5" class="dash-empty-cell dash-empty-cell-muted">No collections recorded on ${f(A)}.</td></tr>`),T&&(C.expensesList.length>0?(M&&(M.hidden=!0),T.innerHTML=C.expensesList.map(z=>`
          <tr>
            <td style="padding: 8px 10px; font-weight: 600; color: var(--ds-danger);">${f(z.category)}</td>
            <td style="padding: 8px 10px;">${f(z.notes||"-")}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: var(--ds-danger);">${f(s(z.amount))}</td>
          </tr>
        `).join("")):(M&&(M.hidden=!1),T.innerHTML="")),H){let z=rn(C.receipts,$),Pt=cn(z,U,W);if(ut&&(C.receipts.length===0?ut.textContent="0 Receipts":$?ut.textContent=`${z.length} of ${C.receipts.length} Receipts`:ut.textContent=`${C.receipts.length} Receipts`),ct&&(ct.style.display=$?"inline-block":"none"),dt&&dt.length&&dt.forEach(Z=>{let Dt=Z.getAttribute("data-sort-dcr"),ht=Z.querySelector(".sort-indicator");Dt===U?(Z.setAttribute("aria-sort",W?"ascending":"descending"),ht&&(ht.textContent=W?"▲":"▼")):(Z.setAttribute("aria-sort","none"),ht&&(ht.textContent="⇅"))}),Pt.length>0)L&&(L.hidden=!0),H.innerHTML=Pt.map(Z=>`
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
        `).join("");else{if(L)if(L.hidden=!1,C.receipts.length>0){L.innerHTML=`No receipts matching &ldquo;<strong>${f($)}</strong>&rdquo; on this date. <button type="button" id="dailyClosingReceiptsClearInlineBtn" class="link-btn" style="background:none; border:none; color:var(--green); text-decoration:underline; cursor:pointer; font-size:11px; padding:0; margin-left:4px;">Clear search</button>`;let Z=document.getElementById("dailyClosingReceiptsClearInlineBtn");Z&&Z.addEventListener("click",()=>{$="",j&&(j.value=""),G(),j&&j.focus()})}else L.textContent="No customer receipts recorded for this date.";H.innerHTML=""}}let D=R&&R.value||"All Physical Cash / General Till",_=Jt(v,A,D);if(R){let z=R.value,Pt=_.availableCollectors||["All Physical Cash / General Till"],Z=Array.from(R.options||[]).map(Dt=>Dt.value);Pt.join("|")!==Z.join("|")&&(R.innerHTML="",Pt.forEach(Dt=>{let ht=document.createElement("option");ht.value=Dt,ht.textContent=Dt,Dt===z&&(ht.selected=!0),R.appendChild(ht)}))}wt&&(wt.textContent=s(_.expectedCash));let J=R&&R.value||D,X=Tt(void 0,A).find(z=>z.collectorName===J);if(X){if(F&&document.activeElement!==F&&(F.value=X.countedCash),V&&document.activeElement!==V&&(V.value=X.handedOverTo||"Owner"),et&&document.activeElement!==et&&(et.value=X.notes||""),lt){lt.hidden=!1;let z=Array.isArray(X.corrections)?X.corrections.length:0;lt.innerHTML=`
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
            <span>🔒 <strong>Signed Off:</strong> ${f(X.handedOverAt?X.handedOverAt.slice(0,16).replace("T"," "):"")} to <strong>${f(X.handedOverTo||"Owner")}</strong></span>
            <span class="badge" style="background: ${X.status==="balanced"?"#dcfce7":X.status==="surplus"?"#e0f2fe":"#fee2e2"}; color: ${X.status==="balanced"?"#166534":X.status==="surplus"?"#0369a1":"#991b1b"}; font-weight: 700; padding: 2px 6px; border-radius: 4px;">
              Variance: ${X.variance>=0?"+":""}${f(s(X.variance))} (${f(X.status)})
            </span>
          </div>
          ${z>0?`<div style="font-size: 11px; color: var(--muted); margin-top: 4px;">📝 ${z} Audited Correction(s) logged on this handover.</div>`:""}
        `}Et&&(Et.hidden=!1),rt&&(rt.textContent="Record Handover Correction (Audited)")}else lt&&(lt.hidden=!0),Et&&(Et.hidden=!0),rt&&(rt.textContent="Sign Off & Record Handover");let Nt=Number(F?.value||0),Ut=Number(_.expectedCash||0),Ht=Math.round((Nt-Ut)*100)/100;x&&(Ht===0?(x.textContent="PKR 0 (Exact Match / متوازن)",x.style.background="#dcfce7",x.style.color="#166534"):Ht<0?(x.textContent=`-PKR ${Math.abs(Ht).toLocaleString()} (Shortage / کیش کم ہے)`,x.style.background="#fee2e2",x.style.color="#991b1b"):(x.textContent=`+PKR ${Ht.toLocaleString()} (Surplus / کیش زیادہ ہے)`,x.style.background="#e0f2fe",x.style.color="#0369a1"))}function tt(){A=bt(new Date),$="",j&&(j.value=""),G(),typeof i.showModal=="function"?i.showModal():i.setAttribute("open","")}function st(){typeof i.close=="function"?i.close():i.removeAttribute("open")}return k&&k.addEventListener("click",st),Y&&Y.addEventListener("click",st),q&&q.addEventListener("click",tt),nt&&nt.addEventListener("click",tt),i.addEventListener("click",v=>{v.target===i&&st()}),o&&o.addEventListener("change",()=>{o.value&&(A=o.value,G())}),d&&d.addEventListener("click",()=>{let v=new Date(`${A}T12:00:00+05:00`);v.setDate(v.getDate()-1),A=bt(v),G()}),h&&h.addEventListener("click",()=>{let v=new Date(`${A}T12:00:00+05:00`);v.setDate(v.getDate()+1),A=bt(v),G()}),c&&c.addEventListener("click",()=>{A=bt(new Date),G()}),gt&&gt.addEventListener("click",async()=>{let v=typeof t=="function"?t():{},C=Ke(v,new Date,{selectedDate:A});try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(C),e&&e("Daily closing slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),vt&&vt.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=sn(v,new Date,{selectedDate:A}),D=encodeURIComponent(C);window.open(`https://wa.me/?text=${D}`,"_blank"),e&&e("Opened WhatsApp daily closing briefing draft.")}),pt&&pt.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:A}),D=He(C,{format:"a4"}),_=window.open("","_blank");_&&(_.document.open(),_.document.write(D),_.document.close(),_.focus(),_.print())}),St&&St.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:A}),D=He(C,{format:"pos"}),_=window.open("","_blank");_&&(_.document.open(),_.document.write(D),_.document.close(),_.focus(),_.print())}),it&&it.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:A}),D=on(C),_=new Blob([D],{type:"text/csv;charset=utf-8;"}),J=URL.createObjectURL(_),Q=document.createElement("a");Q.href=J,Q.download=`shahdara_daily_closing_${A}.csv`,document.body.appendChild(Q),Q.click(),document.body.removeChild(Q),URL.revokeObjectURL(J),e&&e(`Exported daily closing CSV for ${A}`)}),j&&j.addEventListener("input",()=>{$=j.value||"",G()}),ct&&ct.addEventListener("click",()=>{$="",j&&(j.value=""),G(),j&&j.focus()}),dt&&dt.length&&dt.forEach(v=>{let C=()=>{let D=v.getAttribute("data-sort-dcr");D&&(U===D?W=!W:(U=D,W=D!=="amount"),G())};v.addEventListener("click",C),v.addEventListener("keydown",D=>{(D.key==="Enter"||D.key===" ")&&(D.preventDefault(),C())})}),R&&R.addEventListener("change",()=>{G()}),F&&F.addEventListener("input",()=>{let v=typeof t=="function"?t():{},C=R&&R.value||"All Physical Cash / General Till",D=Jt(v,A,C),_=Number(F.value||0),J=Number(D.expectedCash||0),Q=Math.round((_-J)*100)/100;x&&(Q===0?(x.textContent="PKR 0 (Exact Match / متوازن)",x.style.background="#dcfce7",x.style.color="#166534"):Q<0?(x.textContent=`-PKR ${Math.abs(Q).toLocaleString()} (Shortage / کیش کم ہے)`,x.style.background="#fee2e2",x.style.color="#991b1b"):(x.textContent=`+PKR ${Q.toLocaleString()} (Surplus / کیش زیادہ ہے)`,x.style.background="#e0f2fe",x.style.color="#0369a1"))}),rt&&rt.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=R&&R.value||"All Physical Cash / General Till",D=Jt(v,A,C),_=Number(F?.value||0),Q=!!Tt(void 0,A).find(Ut=>Ut.collectorName===C),X=mt?mt.value.trim():"";if(Q&&!X){e&&e("Please enter a correction reason before updating signed-off handover."),mt&&mt.focus();return}let Nt=dn({date:A,collectorName:C,expectedCash:D.expectedCash,countedCash:_,handedOverTo:V?V.value.trim():"Owner",notes:et?et.value.trim():"",correctionReason:X,isCorrection:Q});if(!Nt.success)e&&e(Nt.error||"Failed to record handover.");else{mt&&(mt.value=""),e&&e(Nt.isCorrection?"Handover correction recorded and audited.":"Handover signed off successfully!"),G();try{typeof n=="function"&&n(Nt)}catch{}}}),At&&At.addEventListener("click",async()=>{let v=R?R.value:"All Physical Cash / General Till",C=Tt(void 0,A),D=C.find(J=>J.collectorName===v)||C[0];if(!D){e&&e("No saved handover record to copy.");return}let _=pn(D);try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(_),e&&e("Cash handover slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),g&&g.addEventListener("click",()=>{let v=R?R.value:"All Physical Cash / General Till",C=Tt(void 0,A),D=C.find(Q=>Q.collectorName===v)||C[0];if(!D){e&&e("No saved handover record to share.");return}let _=un(D),J=encodeURIComponent(_);window.open(`https://wa.me/?text=${J}`,"_blank"),e&&e("Opened WhatsApp cash handover briefing draft.")}),E&&E.addEventListener("click",()=>{let v=R?R.value:"All Physical Cash / General Till",C=Tt(void 0,A),D=C.find(Q=>Q.collectorName===v)||C[0];if(!D){e&&e("No saved handover record to print.");return}let _=hn(D),J=window.open("","_blank");J&&(J.document.open(),J.document.write(_),J.document.close(),J.focus(),J.print())}),{open:tt,close:st,render:G}}var fn=/^\d{4}-\d{2}$/,gn=864e5,mn=[31,28,31,30,31,30,31,31,30,31,30,31];function te(t){return String(t).replace(/[۰-۹٠-٩０-９]/g,a=>{let e=a.charCodeAt(0);return e>=1776&&e<=1785?String(e-1776):e>=1632&&e<=1641?String(e-1632):String(e-65296)})}function Mt(t){if(typeof t!="string")return"";let a=te(t.trim()),e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e)return"";let n=Number(e[1]),i=Number(e[2]),o=Number(e[3]);if(n<1||i<1||i>12)return"";let d=n%4===0&&n%100!==0||n%400===0,h=i===2&&d?29:mn[i-1];return o>=1&&o<=h?a:""}function yn(t){if(typeof t!="string")return"";let a=te(t.trim());if(!fn.test(a))return"";let e=Number(a.slice(5,7));return Number(a.slice(0,4))>=1&&e>=1&&e<=12?a:""}function $t(t){if(typeof t=="number")return Number.isFinite(t)&&Math.abs(t)<=Number.MAX_SAFE_INTEGER?t:null;if(typeof t!="string")return null;let a=te(t.trim()).replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)&&Math.abs(e)<=Number.MAX_SAFE_INTEGER?e:null}function ze(t){return Bt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim().toLowerCase()}function Cn(t){return Bt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim()}function je(t,a){let e=Mt(t),n=Mt(a);if(!e||!n)return null;let i=Date.parse(`${e}T00:00:00Z`),o=Date.parse(`${n}T00:00:00Z`);return!Number.isFinite(i)||!Number.isFinite(o)?null:Math.round((i-o)/gn)}function Fe(t){return Math.round(t*10)/10}function bn(t){let a=$t(t);return a===null?0:a}function at(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function Ge(t,a,e,n=new Date){let i=n instanceof Date&&!Number.isNaN(n.getTime())?n:new Date,o=fe(i),d=yn(e)||o.slice(0,7),h=Ce(Array.isArray(a)?a:[]),c=ye(t,h,i),m=new Map(c.map(u=>[ze(u.shop),bn(u.unsettled)])),y=new Map,N=u=>{let S=ze(u);return S?(y.has(S)||y.set(S,{shop:Cn(u),collected:0,sharePct:null,unsettled:m.get(S)??0,oldestUnsettledDate:null,oldestUnsettledDays:null,unsettledWarning:!1,avgSettlementLagDays:null,settlementsInMonth:0,lagSamples:0}),y.get(S)):null};for(let u of c)N(u.shop);for(let u of me(t)){let S=N(u.shop);if(!S)continue;let O=Mt(u.date),I=$t(u.amount);O&&O.slice(0,7)===d&&I!==null&&I!==0&&(S.collected+=I);let T=$t(u.remaining);T!==null&&T>0&&O&&O<=o&&(!S.oldestUnsettledDate||O<S.oldestUnsettledDate)&&(S.oldestUnsettledDate=O)}let b=new Set;for(let u of h){if(!u||typeof u.shop!="string"||!u.shop)continue;let S=Mt(u.date);if(!S||S.slice(0,7)!==d)continue;let O=typeof u.id=="string"?u.id.trim().toLowerCase():"";if(O){if(b.has(O))continue;b.add(O)}let I=N(u.shop);if(!I)continue;I.settlementsInMonth+=1;let T=I._lagSum||0,H=I.lagSamples,L=new Set;for(let M of Array.isArray(u.allocations)?u.allocations:[]){let U=M?`${String(M.paymentId??"").trim().toLowerCase()}|${Mt(M.date)}|${$t(M.amount)}`:"";if(U){if(L.has(U))continue;L.add(U)}let W=je(S,M&&M.date);W===null||W<0||(T+=W,H+=1)}I._lagSum=T,I.lagSamples=H}let l=[...y.values()],w=l.reduce((u,S)=>u+S.collected,0);for(let u of l){if(u.sharePct=w>0?Fe(u.collected/w*100):null,u.oldestUnsettledDate){let S=je(o,u.oldestUnsettledDate);u.oldestUnsettledDays=S===null?null:Math.max(0,S)}u.unsettledWarning=u.oldestUnsettledDays!==null&&u.oldestUnsettledDays>7,u.avgSettlementLagDays=u.lagSamples>0?Fe((u._lagSum||0)/u.lagSamples):null,delete u._lagSum}return l.sort((u,S)=>S.collected-u.collected||String(u.shop).localeCompare(String(S.shop))),{month:d,today:o,totalCollected:w,shops:l}}function Ue(t,a=null){let e=at(p("shopscore_title",a)),n=t&&Array.isArray(t.shops)?t.shops:[];if(n.length===0)return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><p>${at(p("shopscore_empty",a))}</p></article>`;let i=n.map(o=>{let d=m=>{let y=$t(m);return y===null||y<0?"—":at(p("shopscore_days",a,{count:y}))},h=$t(o.sharePct),c=h===null?"—":`${at(String(Math.min(100,Math.max(0,h))))}%`;return`
      <article class="shop-scorecard-card${o.unsettledWarning===!0?" shop-scorecard-card-warn":""}">
        <h4>${at(o.shop)}</h4>
        <p><span>${at(p("shopscore_collected",a))}</span><strong>${at(Vt($t(o.collected)))}</strong></p>
        <p><span>${at(p("shopscore_share",a))}</span><strong>${c}</strong></p>
        <p><span>${at(p("shopscore_unsettled",a))}</span><strong>${at(Vt($t(o.unsettled)))}</strong></p>
        <p><span>${at(p("shopscore_oldest",a))}</span><strong>${d(o.oldestUnsettledDays)}</strong></p>
        <p><span>${at(p("shopscore_lag",a))}</span><strong>${d(o.avgSettlementLagDays)}</strong></p>
        ${o.unsettledWarning===!0?`<p class="shop-scorecard-warn">⚠️ ${at(p("shopscore_warn",a))}</p>`:""}
      </article>`}).join("");return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><div class="shop-scorecard-cards">${i}</div><p class="shop-scorecard-note">${at(p("shopscore_note",a))}</p></article>`}var Ot=/^\d{4}-\d{2}$/,xn=/nayapay|bandwidth|upstream|field/i;var $n="Direct Cash",vn={"۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9","٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9"};function Ve(t){return typeof t=="string"?t.replace(/[۰-۹٠-٩]/g,a=>vn[a]):t}function It(t){if(typeof t=="number")return Number.isFinite(t)?t:null;if(typeof t!="string")return null;let a=Ve(t).trim().replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?e:null}function ee(t){return t===!0||t===1?!0:typeof t=="string"?["true","yes","1","voided","archived","deleted"].includes(t.trim().toLowerCase()):!1}function Sn(t){if(!t||typeof t!="object")return!1;if(ee(t.voided)||ee(t.archived)||ee(t.deleted))return!0;let a=typeof t.status=="string"?t.status.trim().toLowerCase():"";return["voided","void","archived","deleted","cancelled","canceled"].includes(a)}function Ye(t){if(typeof t!="string")return"";let a=Ve(t).trim(),e=a.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!e)return"";let n=Number(e[1]),i=Number(e[2]),o=Number(e[3]),d=new Date(Date.UTC(n,i-1,o));return d.getUTCFullYear()===n&&d.getUTCMonth()===i-1&&d.getUTCDate()===o?a:""}function We(t){return String(t??"").replace(/[\r\n\u2028\u2029]+/g," ").replace(/\s+/g," ").trim()}function Ze(t){let a=Ye(t);return a?a.slice(0,7):""}function wn(t){let a=ge(t?.method,t?.paidBy);return a?{channel:a,kind:"shop"}:xe(t?.method)?{channel:$e(t?.method),kind:"wallet"}:{channel:$n,kind:"cash"}}function An(t,a){let e=new Map;for(let{payment:c}of Wt(t)){if(!c||typeof c!="object"||Ze(c.date)!==a)continue;let{channel:m,kind:y}=wn(c),N=`${y}:${m}`,b=It(c.amount);if(b===null||b<=0)continue;let l=e.get(N)??{channel:m,kind:y,amount:0,count:0};l.amount+=b,l.count+=1,e.set(N,l)}let n=[...e.values()],i=n.filter(c=>c.kind==="cash"),o=n.filter(c=>c.kind==="shop").sort((c,m)=>m.amount-c.amount||c.channel.localeCompare(m.channel)),d=be.map(c=>e.get(`wallet:${c}`)).filter(Boolean),h=[...i,...o,...d];for(let c of n)h.includes(c)||h.push(c);return h.map(c=>({channel:c.channel,kind:c.kind,amount:B(c.amount),count:c.count}))}function Gt(t){let a=It(t);return a!==null&&a>0?a:0}function Dn(t,a){let e=0,n=0,i=0,o=0,d=Array.isArray(t?.customers)?t.customers:[];for(let h of d){let c=Array.isArray(h?.bills)?h.bills:[];for(let m of c)!m||m.month!==a||(e+=Gt(m.concessionAmount),n+=Gt(m.referralCreditAmount),i+=Gt(m.depositOffsetAmount),o+=Gt(m.feederHostCreditAmount))}return{concessionsTotal:B(e),referralCreditsTotal:B(n),depositOffsetsTotal:B(i),feederHostCreditsTotal:B(o)}}function ae(t){let a=t?.nonCashAdjustments??{};return{concessionsTotal:B(a.concessionsTotal),referralCreditsTotal:B(a.referralCreditsTotal),depositOffsetsTotal:B(a.depositOffsetsTotal),feederHostCreditsTotal:B(a.feederHostCreditsTotal)}}function se(t){return t.concessionsTotal+t.referralCreditsTotal+t.depositOffsetsTotal+t.feederHostCreditsTotal}function En(t,a){let e=0,n=0,i=0;for(let{payment:o}of Wt(t)){if(!o||typeof o!="object"||Ze(o.date)!==a||oe(o))continue;let d=Ie(o),h=It(o.amount),c=h===null?0:Math.round(h*100);n+=d,e+=Math.max(0,c-d),d>0&&(i+=1)}return{billCollections:B(e/100),ticketChargesCollected:B(n/100),ticketChargeReceiptCount:i}}function Nn(t,a){let e=0,n=0;for(let i of Ae(t)){if(i.billingType!=="billed"||i.status!=="Resolved"||!(i.billedAmount>0))continue;let o=String(i.resolvedAt||"").slice(0,7);if(!(!Ot.test(o)||o>a)){if(i.chargePaid){let d=String(i.chargePaidAt||"").slice(0,7);if(!Ot.test(d)||d<=a)continue}e+=i.billedAmount,n+=1}}return{ticketChargesPending:B(e),ticketChargesPendingCount:n}}function r(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function B(t){let a=Number(t||0);return Number.isFinite(a)?Math.round(a):0}function ne(t){if(!Ot.test(String(t||"")))return"—";try{return new Intl.DateTimeFormat(void 0,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(`${t}-01T00:00:00Z`))}catch{return String(t)}}function kn(t,a,e={}){let n=Ot.test(String(a||""))?String(a):"",i=Array.isArray(e.complaints)?e.complaints:[],o=Array.isArray(e.settlements)?e.settlements:[],d=Array.isArray(e.tickets)?e.tickets:[],h=Array.isArray(e.roznamchaDays)?e.roznamchaDays:[],c=e.notes&&typeof e.notes=="object"?e.notes:{},m=e.savedSnapshot&&typeof e.savedSnapshot=="object"?e.savedSnapshot:null,y=e.referenceDate instanceof Date?e.referenceDate:new Date;if(!n)return{month:"",validMonth:!1,collected:0,receiptCount:0,pendingArrears:0,arrearsBillCount:0,arrearsCutoff:"",arrearsPartial:!1,shopSettled:0,shopSettledCount:0,shopSettledByShop:[],collectionChannels:[],closingCashInHand:null,nonCashAdjustments:{concessionsTotal:0,referralCreditsTotal:0,depositOffsetsTotal:0,feederHostCreditsTotal:0},billCollections:0,ticketChargesCollected:0,ticketChargeReceiptCount:0,ticketChargesPending:0,ticketChargesPendingCount:0,expenses:0,expenseCount:0,expenseCategories:[],bandwidthFieldExpenses:0,profit:0,isLoss:!1,nasirShare:0,aqibShare:0,installationNet:0,installationSurplus:0,installationSubsidy:0,installationCount:0,installationRecordedCount:0,installationPartial:!1,installationCapexIncluded:!1,distributableProfit:0,totalComplaints:0,totalDowntime:0,areaOutageComplaints:0,areaOutageDowntime:0,topCauses:[],savedSnapshot:null,note:"",badDebtWrittenOff:0,badDebtCustomerCount:0};let b=re(t,n,y).summary||{},l=ue(t?.customers,n),w=e.includeInstallationCapexInSplit===!0,u=B(b.profit),S=w?u-B(l.subsidy):u,O=w?S>0?Math.round(S*le):0:B(b.share),I=ce(e.charityReservePct),T=I>0?pe(S,I):null,H=T?T.shareEach:O,L=Array.isArray(b.categoryBreakdown)?b.categoryBreakdown:[],M=L.filter(x=>xn.test(String(x.category||""))).reduce((x,V)=>x+B(V.amount),0),U=ie(t,n,y),W=new Set,$=o.filter(x=>{if(!x||typeof x!="object"||Sn(x))return!1;let V=Ye(x.date);if(!V||V.slice(0,7)!==n)return!1;let et=It(x.amount);if(et===null||et<=0)return!1;let lt=typeof x.id=="string"?x.id.trim():"";if(lt){if(W.has(lt))return!1;W.add(lt)}return!0}),j=new Map;for(let x of $){let V=Bt(String(x.shop||""))||"Unknown shop",et=j.get(V)??{shop:V,amount:0,count:0};et.amount+=B(It(x.amount)),et.count+=1,j.set(V,et)}let ut=[...j.values()].sort((x,V)=>V.amount-x.amount),ct=An(t,n),dt=Dn(t,n),gt=En(t,n),vt=Nn(d,n),pt=we(t,h,n,o),St=pt?{balance:B(pt.balance),monthEndDate:pt.monthEndDate,lastClosedDate:pt.lastClosedDate,monthEndClosed:pt.monthEndClosed===!0}:null,it=e.badDebt&&typeof e.badDebt=="object"?e.badDebt:{},R=B(Number.isFinite(Number(it.activeTotal))?Number(it.activeTotal):0),wt=Number.isSafeInteger(Number(it.activeCount))&&Number(it.activeCount)>0?Number(it.activeCount):0,F=Re(i,n);return{month:n,validMonth:!0,collected:B(b.revenue),receiptCount:Number(b.receiptCount||0),pendingArrears:B(U.total),arrearsBillCount:Number(U.billCount||0),arrearsCutoff:String(U.cutoff||""),arrearsPartial:U.partial===!0,shopSettled:$.reduce((x,V)=>x+B(It(V.amount)),0),shopSettledCount:$.length,shopSettledByShop:ut,collectionChannels:ct,closingCashInHand:St,nonCashAdjustments:dt,billCollections:gt.billCollections,ticketChargesCollected:gt.ticketChargesCollected,ticketChargeReceiptCount:gt.ticketChargeReceiptCount,ticketChargesPending:vt.ticketChargesPending,ticketChargesPendingCount:vt.ticketChargesPendingCount,expenses:B(b.expenses),expenseCount:Number(b.expenseCount||0),expenseCategories:L,bandwidthFieldExpenses:M,profit:u,isLoss:b.isLoss===!0,nasirShare:H,aqibShare:H,...T&&T.charityReserve>0?{charityReservePct:T.charityReservePct,charityReserve:T.charityReserve}:{},installationNet:B(l.net),installationSurplus:B(l.surplus),installationSubsidy:B(l.subsidy),installationCount:l.installCount,installationRecordedCount:l.recordedCount,installationPartial:l.hasPartial===!0,installationCapexIncluded:w,distributableProfit:T&&T.charityReserve>0?T.distributableProfit:S,totalComplaints:Number(F.totalComplaints||0),totalDowntime:Number(F.totalDowntime||0),areaOutageComplaints:Number(F.areaOutageComplaints||0),areaOutageDowntime:Number(F.areaOutageDowntime||0),topCauses:(Array.isArray(F.byCause)?F.byCause:[]).filter(x=>Number(x.incidents||0)>0).map(x=>({category:x.category,incidents:x.incidents,totalDowntime:x.totalDowntime})),badDebtWrittenOff:R,badDebtCustomerCount:wt,savedSnapshot:m&&m.month===n?{savedAt:String(m.savedAt||""),collection:B(m.collection),pending:B(m.pending),profit:B(m.profit)}:null,note:Te(c,n)}}function _n(t){if(!t||!t.validMonth)return"Owner Khata Closing: koi mahina muntakhib nahi.";let a=[`📕 Owner Khata Closing — ${ne(t.month)}`,`Total Bills Collected: ${s(t.collected)} (${t.receiptCount} receipts)`,`Pending Arrears: ${s(t.pendingArrears)}`,`Shop Cash Settled: ${s(t.shopSettled)} (${t.shopSettledCount} handovers)`,`Expenses: ${s(t.expenses)} (${t.expenseCount} entries)`,`NayaPay Bandwidth + Field Expenses: ${s(t.bandwidthFieldExpenses)}`,`Net Profit: ${s(t.profit)}${t.isLoss?" (loss)":""}`,`Nasir share (50%): ${s(t.nasirShare)} · Aqib share (50%): ${s(t.aqibShare)}`,`Complaints: ${t.totalComplaints} · Network Offline: ${t.totalDowntime} h (zone-wide: ${t.areaOutageComplaints} faults, ${t.areaOutageDowntime} h)`];if((t.ticketChargesCollected>0||t.ticketChargesPending>0)&&a.splice(2,0,`Ticket Charges Collected: ${s(t.ticketChargesCollected)}`,`Ticket Charges Pending: ${s(t.ticketChargesPending)}`),t.charityReserve>0){let n=a.findIndex(o=>o.startsWith("Nasir share")),i=`Charity / Sadqah & Emergency Reserve (${t.charityReservePct}%): ${s(t.charityReserve)} — set aside before the 50/50 split`;n>=0?a.splice(n,0,i):a.push(i)}if(t.closingCashInHand){let n=t.closingCashInHand;a.splice(2,0,`Closing Cash-in-Hand (Roznamcha): ${s(n.balance)}${n.monthEndClosed?` · drawer band ${n.monthEndDate}`:" · expected (mahina abhi band nahi hua)"}`)}Array.isArray(t.collectionChannels)&&t.collectionChannels.length&&a.splice(2,0,`Channel Split: ${t.collectionChannels.map(n=>`${We(n.channel)} ${s(n.amount)}`).join(" · ")}`);let e=ae(t);return se(e)>0&&a.push(`Non-Cash Adjustments: Concessions ${s(e.concessionsTotal)} · Referral Credits ${s(e.referralCreditsTotal)} · Deposit Offsets ${s(e.depositOffsetsTotal)}${e.feederHostCreditsTotal>0?` · Feeder Host Credits ${s(e.feederHostCreditsTotal)}`:""}`),t.installationCount>0&&(t.installationSubsidy>0||t.installationSurplus>0)&&(a.push(t.installationNet>=0?`Installation surplus: ${s(t.installationSurplus)}`:`Installation subsidy (borne by the ISP): ${s(t.installationSubsidy)}`),t.installationCapexIncluded&&a.push(`Distributable profit (after installation subsidy): ${s(t.distributableProfit)}`)),t.badDebtWrittenOff>0&&a.push(`Bad Debt Written Off: ${s(t.badDebtWrittenOff)} (${t.badDebtCustomerCount} customer${t.badDebtCustomerCount===1?"":"s"})`),t.note&&a.push(`Owner note: ${We(t.note)}`),a.push("Ye report sirf khulasa hai — is se koi bill, payment ya khata tabdeel nahi hota."),a.join(`
`)}function Tn(t){if(!t||!t.validMonth)return"<!doctype html><html><body><p>No month selected.</p></body></html>";let a=t.expenseCategories.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),e=t.shopSettledByShop.map(c=>`<tr><td>${r(c.shop)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),n=(Array.isArray(t.collectionChannels)?t.collectionChannels:[]).map(c=>`<tr><td>${r(c.channel)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),i=t.topCauses.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.incidents))}</td><td>${r(String(c.totalDowntime))} h</td></tr>`).join(""),o=ae(t),d=se(o)>0?`<h2>Non-cash adjustments</h2>
  <div class="pair"><span>Concessions</span><strong>${r(s(o.concessionsTotal))}</strong></div>
  <div class="pair"><span>Referral credits</span><strong>${r(s(o.referralCreditsTotal))}</strong></div>
  <div class="pair"><span>Security deposit offsets</span><strong>${r(s(o.depositOffsetsTotal))}</strong></div>${o.feederHostCreditsTotal>0?`
  <div class="pair"><span>Feeder host bijli credits</span><strong>${r(s(o.feederHostCreditsTotal))}</strong></div>`:""}`:"",h=t.installationCount>0?`
  <div class="pair"><span>${t.installationNet>=0?"Net installation surplus":"Net installation subsidy (borne by the ISP)"} (${r(String(t.installationCount))} new installation${t.installationCount===1?"":"s"})</span><strong>${r(s(Math.abs(t.installationNet)))}</strong></div>${t.installationCapexIncluded?`
  <div class="pair"><span>Distributable profit (after installation subsidy)</span><strong>${r(s(t.distributableProfit))}</strong></div>`:""}`:"";return`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Owner Khata Closing — ${r(ne(t.month))}</title><style>
    body{font-family:system-ui,Arial,sans-serif;color:#111;max-width:720px;margin:24px auto;padding:0 16px}
    h1{font-size:20px}h2{font-size:16px;margin-top:24px;border-bottom:1px solid #ccc;padding-bottom:4px}
    table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 4px;border-bottom:1px solid #eee}td:last-child,th:last-child{text-align:right}
    .pair{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #eee}.note{background:#f6f6f6;padding:12px;border-radius:8px;white-space:pre-wrap}
    .foot{color:#555;font-size:12px;margin-top:24px}
  </style></head><body>
  <h1>📕 Monthly Business &amp; Network Health Report</h1>
  <p><strong>Shahdara ISP</strong> · ${r(ne(t.month))}</p>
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
  </body></html>`}function ca(t,{onToast:a}={}){let e=typeof document<"u"?document.getElementById("ownerKhataModal"):null;if(!e)return null;let n=l=>e.querySelector(`#${l}`),i=qt();function o(){let l=t(),w=(l.monthlyClosings??[]).find(u=>u.month===i)??null;return kn(l,i,{complaints:ve(),settlements:Yt(),tickets:De(),notes:Zt(),roznamchaDays:Se(),charityReservePct:de().charityReservePct,savedSnapshot:w,includeInstallationCapexInSplit:he().includeInstallationCapexInSplit})}function d(){let l=o(),w=n("ownerKhataSummaryLine");w&&(w.textContent=l.validMonth?`Collected ${s(l.collected)} · Arrears ${s(l.pendingArrears)} · Expenses ${s(l.expenses)} · Net profit ${s(l.profit)} · ${l.totalComplaints} complaints · ${l.totalDowntime} h offline`:"Choose a month to see its closing report.");let u=n("ownerKhataBody");if(u){let O=l.shopSettledByShop.map($=>`<p><span>${r($.shop)}</span><strong>${r(s($.amount))}</strong><small> · ${r(String($.count))} handovers</small></p>`).join(""),I=l.expenseCategories.map($=>`<p><span>${r($.category)}</span><strong>${r(s($.amount))}</strong><small> · ${r(String($.count))} entries</small></p>`).join(""),T=l.topCauses.map($=>`<p><span>${r($.category)}</span><strong>${r(String($.incidents))} faults · ${r(String($.totalDowntime))} h</strong></p>`).join(""),H=l.collectionChannels.map($=>`<p><span>${r($.kind==="cash"?p("khata2_channel_direct_cash"):$.channel)}</span><strong>${r(s($.amount))}</strong><small> · ${r(p($.count===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:$.count}))}</small></p>`).join(""),L=l.closingCashInHand?`<p><span>${r(p("khata2_cash_in_hand"))}</span><strong>${r(s(l.closingCashInHand.balance))}</strong><small> · ${r(l.closingCashInHand.monthEndClosed?p("khata2_cash_closed_through",null,{date:l.closingCashInHand.monthEndDate}):p("khata2_cash_expected"))}</small></p>`:"",M=ae(l),U=se(M)>0?`
          <p><span>${r(p("khata2_noncash_title"))}</span></p>
          <p><span>${r(p("khata2_noncash_concessions"))}</span><strong>${r(s(M.concessionsTotal))}</strong></p>
          <p><span>${r(p("khata2_noncash_referral"))}</span><strong>${r(s(M.referralCreditsTotal))}</strong></p>
          <p><span>${r(p("khata2_noncash_deposit"))}</span><strong>${r(s(M.depositOffsetsTotal))}</strong></p>${M.feederHostCreditsTotal>0?`
          <p><span>${r(p("khata2_noncash_feeder"))}</span><strong>${r(s(M.feederHostCreditsTotal))}</strong></p>`:""}`:"",W=l.charityReserve>0?`<p><span>${r(p("charity_reserve_label"))}</span><strong>${r(s(l.charityReserve))}</strong><small> · ${r(p("charity_reserve_share_note",null,{pct:l.charityReservePct}))}</small></p>`:"";u.innerHTML=`
        <article class="owner-khata-section"><h3>Financials</h3>
          <p><span>Total Bills Collected</span><strong>${r(s(l.collected))}</strong><small> · ${r(String(l.receiptCount))} receipts</small></p>
          <p><span>${r(p("khata2_ticket_collected"))}</span><strong>${r(s(l.ticketChargesCollected))}</strong>${l.ticketChargeReceiptCount?`<small> · ${r(p(l.ticketChargeReceiptCount===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:l.ticketChargeReceiptCount}))}</small>`:""}</p>
          <p><span>Pending Arrears</span><strong>${r(s(l.pendingArrears))}</strong><small> · ${r(String(l.arrearsBillCount))} bills · through ${r(l.arrearsCutoff||"month end")}${l.arrearsPartial?" (month still open)":""}</small></p>
          <p><span>${r(p("khata2_ticket_pending"))}</span><strong>${r(s(l.ticketChargesPending))}</strong>${l.ticketChargesPendingCount?`<small> · ${r(p(l.ticketChargesPendingCount===1?"khata2_ticket_sing":"khata2_ticket_plur",null,{count:l.ticketChargesPendingCount}))}</small>`:""}</p>
          <p><span>Shop Cash Settled</span><strong>${r(s(l.shopSettled))}</strong><small> · ${r(String(l.shopSettledCount))} handovers</small></p>
          ${O}
          ${H?`<p><span>${r(p("khata2_channels_title"))}</span></p>${H}`:""}
          ${U}
          <p><span>Expenses</span><strong>${r(s(l.expenses))}</strong><small> · ${r(String(l.expenseCount))} entries</small></p>
          <p><span>NayaPay Bandwidth + Field Expenses</span><strong>${r(s(l.bandwidthFieldExpenses))}</strong><small> · keyword-matched categories</small></p>
          ${I}
          <p><span>Net Profit${l.isLoss?" (loss)":""}</span><strong>${r(s(l.profit))}</strong></p>
          ${W}
          <p><span>Nasir share (50%)</span><strong>${r(s(l.nasirShare))}</strong></p>
          <p><span>Aqib share (50%)</span><strong>${r(s(l.aqibShare))}</strong></p>
          ${l.installationCount>0?`<p><span>${r(p(l.installationNet>=0?"capex_net_surplus":"capex_net_subsidy"))}</span><strong>${r(s(Math.abs(l.installationNet)))}</strong><small> · ${r(p("capex_install_count",null,{count:l.installationCount}))}${l.installationPartial?` · ${r(p("capex_partial_note"))}`:""}</small></p>`:""}
          ${l.installationCount>0&&l.installationCapexIncluded?`<p><span>${r(p("capex_distributable_profit"))}</span><strong>${r(s(l.distributableProfit))}</strong></p>`:""}
          ${l.installationCount>0&&!l.installationCapexIncluded?`<p><span>${r(p("capex_tracked_separately"))}</span></p>`:""}
          ${L}
        </article>
        ${Ue(Ge(t(),Yt(),i))}
        <article class="owner-khata-section"><h3>Network reliability</h3>
          <p><span>Total Complaints</span><strong>${r(String(l.totalComplaints))}</strong></p>
          <p><span>Total Network Offline Hours</span><strong>${r(String(l.totalDowntime))} h</strong></p>
          <p><span>Zone-wide faults</span><strong>${r(String(l.areaOutageComplaints))} faults · ${r(String(l.areaOutageDowntime))} h</strong></p>
          ${T}
        </article>
        <article class="owner-khata-section"><h3>Saved monthly closing</h3>
          ${l.savedSnapshot?`<p><span>Saved at</span><strong>${r(l.savedSnapshot.savedAt)}</strong></p><p><span>Saved collection / profit</span><strong>${r(s(l.savedSnapshot.collection))} / ${r(s(l.savedSnapshot.profit))}</strong></p>`:"<p>No saved monthly closing snapshot for this month.</p>"}
        </article>
        <p class="owner-khata-footnote">This report only summarizes the ledger — it never changes bills, payments, expenses, or customers. Same month, same ledger → same numbers.</p>`}let S=n("ownerKhataNote");S&&(S.value=l.note)}let h=n("ownerKhataMonth");h&&(h.value=i,h.addEventListener("change",()=>{i=h.value||qt(),d()}));let c=n("ownerKhataSaveNoteBtn");c&&c.addEventListener("click",()=>{let l=n("ownerKhataNote"),w=_e(Zt(),i,l?l.value:"");ke(w)?(a&&a("Closing note saved for this month."),d()):a&&a("Closing note could not be saved on this device.")});let m=n("ownerKhataPrintBtn");m&&m.addEventListener("click",()=>{let l=Tn(o()),w=typeof window<"u"?window.open("","_blank"):null;if(!w){a&&a("Pop-up blocked — allow pop-ups, then tap Print again.");return}w.document.write(l),w.document.close(),w.focus()});let y=n("ownerKhataCopyBtn");y&&y.addEventListener("click",async()=>{let l=_n(o());try{typeof navigator<"u"&&navigator.clipboard&&navigator.clipboard.writeText?(await navigator.clipboard.writeText(l),a&&a("Closing summary copied — paste it into WhatsApp.")):a&&a("Copy is not available on this device.")}catch{a&&a("Copy failed — try again.")}});let N=n("ownerKhataCloseBtn");N&&N.addEventListener("click",()=>e.close());let b=typeof document<"u"?document.getElementById("openOwnerKhataModalBtn"):null;return b&&b.addEventListener("click",()=>{i=qt(),h&&(h.value=i),d(),e.showModal()}),{open(l={}){Ot.test(String(l.month||""))&&(i=String(l.month)),h&&(h.value=i),d(),e.showModal()},refresh(){d()}}}export{tn as a,Bn as b,Rn as c,Ln as d,Mn as e,Qt as f,f as g,bt as h,Lt as i,Me as j,Oe as k,xt as l,zn as m,Tt as n,Jt as o,jn as p,r as q,kn as r,ca as s};
