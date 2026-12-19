import{Cq as Y,Dq as J,Fr as G,Qq as X,vr as j,wr as W}from"./chunk-I5ZKO2JU.js";function te(e=new Date){let t=e instanceof Date&&!Number.isNaN(e.getTime())?e:new Date,a=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:J,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(t).filter(n=>n.type!=="literal").map(n=>[n.type,n.value]));return`${a.year}-${a.month}-${a.day}`}var le=e=>String(e).replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g,t=>{let a=t.charCodeAt(0);return String(a>=65296?a-65296:a>=1776?a-1776:a-1632)}),y=e=>{if(typeof e=="number")return Number.isFinite(e)?e:null;if(typeof e!="string")return null;let t=le(e).trim();if(!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(t))return null;let a=Number(t.replace(/,/g,""));return Number.isFinite(a)?a:null},S=e=>e===!0||e===1||typeof e=="string"&&["true","yes","on","1"].includes(e.trim().toLowerCase()),ie=new Set(["","-","null","undefined","none","n/a","__proto__","constructor","prototype"]),_=e=>{if(typeof e!="string"&&typeof e!="number")return null;let t=String(e).trim();return ie.has(t.toLowerCase())?null:t},re=e=>{if(typeof e!="string"||!/^\d{4}-\d{2}-\d{2}$/.test(e))return!1;let t=new Date(e+"T00:00:00.000Z");return!Number.isNaN(t.getTime())&&t.toISOString().slice(0,10)===e},I=e=>String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"),ne=e=>String(e??"").replace(/[\r\n\u2028\u2029]+/g," ").trim(),ae="shahdara_late_fee_config_v1",E=Object.freeze({enabled:!1,defaultAmount:100,dueDay:5,graceDays:0,reason:"Late payment surcharge / \u062C\u0631\u0645\u0627\u0646\u06C1 \u062A\u0627\u062E\u06CC\u0631 \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC",currency:"PKR"});function O(e=typeof localStorage<"u"?localStorage:null){if(!e)return{...E};try{let t=e.getItem(ae);if(!t)return{...E};let a=JSON.parse(t),n=y(a?.defaultAmount),s=y(a?.dueDay),l=y(a?.graceDays);return{enabled:S(a?.enabled),defaultAmount:n!==null&&n>0?Math.round(n*100)/100:E.defaultAmount,dueDay:Number.isInteger(s)&&s>=1&&s<=28?s:E.dueDay,graceDays:Number.isInteger(l)&&l>=0?Math.min(l,365):E.graceDays,reason:typeof a?.reason=="string"&&a.reason.trim()?ne(a.reason):E.reason,currency:"PKR"}}catch{return{...E}}}function de(e,t=typeof localStorage<"u"?localStorage:null){if(!t||!e||typeof e!="object")return!1;try{let a=O(t),n=y(e.defaultAmount),s=y(e.dueDay),l=y(e.graceDays),i={enabled:e.enabled!==void 0?S(e.enabled):a.enabled,defaultAmount:n!==null&&n>0?Math.round(n*100)/100:a.defaultAmount,dueDay:Number.isInteger(s)&&s>=1&&s<=28?s:a.dueDay,graceDays:Number.isInteger(l)&&l>=0?Math.min(l,365):a.graceDays,reason:typeof e.reason=="string"&&e.reason.trim()?ne(e.reason):a.reason,currency:"PKR"};return t.setItem(ae,JSON.stringify(i)),!0}catch{return!1}}function be(e,t=1/0){if(e==null||e==="")return{valid:!0,amount:0,message:""};let a=y(e);if(a===null)return{valid:!1,amount:0,message:"Discount must be a valid number."};if(a<0)return{valid:!1,amount:0,message:"Discount cannot be negative."};let n=y(t),s=Math.round(a*100)/100;return n!==null&&s>n?{valid:!1,amount:s,message:`Discount cannot exceed remaining payable amount (${Y(n)}).`}:{valid:!0,amount:s,message:""}}function ve({billDue:e=0,lateFee:t=0,carryInCredit:a=0,paymentAmount:n=0,discount:s=0}){let l=Math.max(0,y(e)||0),i=Math.max(0,y(t)||0),o=Math.max(0,y(a)||0),c=Math.max(0,y(n)||0),h=Math.max(0,y(s)||0),m=l+i,g=Math.max(0,m-o),$=Math.min(h,g),r=g-$,F=Math.min(c,r),b=Math.max(0,r-F),N=Math.max(0,c-F),p="pending";return m<=0?p="not-set":b===0?p="paid":(F>0||$>0||o>0)&&(p="partial"),{baseDue:l,lateFee:i,grossPayable:m,carryInCredit:o,netBeforePayment:g,discountRequested:h,discountApplied:$,cashReceived:c,cashApplied:F,excessCashCredit:N,balanceDue:b,status:p}}function ce(e,t={}){let{referenceDate:a=new Date,graceDays:n=0}=t instanceof Date?{referenceDate:t}:t||{};if(!e||!e.dueDate)return{isOverdue:!1,dueDate:"",daysOverdue:0};let s=String(e.dueDate).slice(0,10);if(!re(s))return{isOverdue:!1,dueDate:"",daysOverdue:0};let l=te(new Date(a)),i=new Date(`${s}T00:00:00.000Z`),c=new Date(`${l}T00:00:00.000Z`).getTime()-i.getTime(),h=Math.floor(c/(1e3*60*60*24)),m=Math.min(365,Math.max(0,Math.floor(y(n)||0)));return{isOverdue:h>m,dueDate:s,daysOverdue:Math.max(0,h)}}function ue(e,t,{referenceDate:a=new Date,config:n=null,allocations:s=null}={}){let l=n||O(),o=(s||G({customers:[e]})).forMonth(e.id,t.month),c=o?.balanceDueCents!==null&&o?.balanceDueCents!==void 0?o.balanceDueCents/100:y(t.dueAmount)||0,h=ce(t,{referenceDate:a,graceDays:l.graceDays}),m=y(t.lateFee),g=m!==null&&m>0,$=g?m:0;return{eligible:S(l.enabled)&&h.isOverdue&&c>0&&!S(e.archived)&&!g,isOverdue:h.isOverdue,daysOverdue:h.daysOverdue,dueDate:h.dueDate,balanceDue:c,hasLateFee:g,currentLateFee:$,suggestedLateFee:l.defaultAmount,suggestedReason:l.reason,lateFeeAppliedAt:t.lateFeeAppliedAt||null,lateFeeReason:t.lateFeeReason||"",policyEnabled:l.enabled}}function H(e,{referenceDate:t=new Date,config:a=null}={}){let n=a||O(),s=G(e),l=[],i=0,o=0,c=0,h=0,m=0,g=0,$=new Set;for(let r of Array.isArray(e?.customers)?e.customers:[]){if(!r||typeof r!="object"||S(r.archived))continue;let F=Array.isArray(r.bills)?r.bills:[];for(let b of F){let N=`${_(r.id)||""}|${b?.month||""}`;if(_(r.id)&&b?.month&&$.has(N)||(_(r.id)&&b?.month&&$.add(N),!b||(y(b.dueAmount)||0)<=0))continue;let p=ue(r,b,{referenceDate:t,config:n,allocations:s}),K=(Array.isArray(b.payments)?b.payments:[]).filter(M=>!S(M?.voided)).reduce((M,z)=>M+Math.max(0,y(z?.discount)||0),0);m+=K,p.hasLateFee&&(c++,h+=p.currentLateFee),p.isOverdue&&p.balanceDue>0&&(i++,g+=p.balanceDue,p.eligible&&o++,l.push({customerId:r.id,customerNumber:r.customerNumber,customerName:r.name,phone:r.phone||"",mohalla:r.mohalla||"",month:b.month,dueDate:p.dueDate,daysOverdue:p.daysOverdue,dueAmount:y(b.dueAmount)||0,balanceDue:p.balanceDue,hasLateFee:p.hasLateFee,lateFee:p.currentLateFee,lateFeeAppliedAt:p.lateFeeAppliedAt,lateFeeReason:p.lateFeeReason,discounts:K,eligibleForLateFee:p.eligible,status:X(r,b,s)}))}}return l.sort((r,F)=>r.eligibleForLateFee!==F.eligibleForLateFee?r.eligibleForLateFee?-1:1:F.daysOverdue-r.daysOverdue),{rows:l,metrics:{totalOverdueCount:i,eligibleCount:o,appliedCount:c,totalLateFeeAppliedPkr:h,totalDiscountsGivenPkr:m,totalOverdueBalancePkr:g,policyEnabled:S(n.enabled),defaultFeeAmount:y(n.defaultAmount)??E.defaultAmount,currency:n.currency||"PKR"}}}function oe(e,t,{amount:a=100,reason:n="Late payment surcharge / \u062C\u0631\u0645\u0627\u0646\u06C1 \u062A\u0627\u062E\u06CC\u0631 \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC",referenceDate:s=new Date}={}){let l={state:e,applied:[],skipped:[]};if(!Array.isArray(t)||!t.length)return l;let i=e,o=[],c=[],h=(m,g)=>i?.customers?.find(r=>r.id===m)?.bills?.find(r=>r.month===g)??null;for(let m of t){if(!m?.customerId||!m?.month){c.push({customerId:m?.customerId??null,month:m?.month??null,code:"invalid-key",reason:"Missing customer or month."});continue}let g=h(m.customerId,m.month),$=Number(g?.lateFee)||0;if($>0){c.push({customerId:m.customerId,month:m.month,code:"already-has-fee",reason:`Bill for month ${m.month} already has a late fee of PKR ${$}.`,existingFee:$});continue}try{i=j(i,m.customerId,m.month,{amount:a,reason:n},s),o.push({customerId:m.customerId,month:m.month})}catch(r){c.push({customerId:m.customerId,month:m.month,code:"other",reason:r?.message||"Late fee could not be applied."})}}return{state:i,applied:o,skipped:c}}function xe(e,t,{amount:a=100,reason:n="Late payment surcharge / \u062C\u0631\u0645\u0627\u0646\u06C1 \u062A\u0627\u062E\u06CC\u0631 \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC",referenceDate:s=new Date}={}){return oe(e,t,{amount:a,reason:n,referenceDate:s}).state}function me(e,t,{reason:a="Late fee waived by owner / \u0645\u0627\u0644\u06A9 \u06A9\u06CC \u062C\u0627\u0646\u0628 \u0633\u06D2 \u062C\u0631\u0645\u0627\u0646\u06C1 \u0645\u0639\u0627\u0641",referenceDate:n=new Date}={}){if(!Array.isArray(t)||!t.length)return e;let s=e;for(let l of t)if(!(!l?.customerId||!l?.month))try{s=W(s,l.customerId,l.month,{reason:a},n)}catch{}return s}function fe({customer:e,row:t,config:a=null}){let n=a||O(),s=t.hasLateFee?`\u26A0\uFE0F Late fee of PKR ${t.lateFee} has been applied (${t.lateFeeReason||"Overdue"}).`:`\u26A0\uFE0F Late fee of PKR ${n.defaultAmount} will apply if not settled promptly.`,l=t.hasLateFee?`\u26A0\uFE0F \u062A\u0627\u062E\u06CC\u0631 \u06A9\u06CC \u0648\u062C\u06C1 \u0633\u06D2 PKR ${t.lateFee} \u0644\u06CC\u0679 \u0641\u06CC\u0633 \u0644\u0627\u06AF\u0648 \u06A9\u06CC \u062C\u0627 \u0686\u06A9\u06CC \u06C1\u06D2\u06D4`:"\u26A0\uFE0F \u0628\u0631\u0627\u06C1 \u06A9\u0631\u0645 \u0641\u0648\u0631\u06CC \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC \u06A9\u0631\u06CC\u06BA \u062A\u0627\u06A9\u06C1 \u0644\u06CC\u0679 \u0641\u06CC\u0633 \u0644\u0627\u06AF\u0648 \u0646\u06C1 \u06C1\u0648\u06D4";return["*SHAH DARA BROADBAND - OVERDUE BILL NOTICE / \u0628\u0644 \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC \u0646\u0648\u0679\u0633*","----------------------------------------",`\u0645\u062D\u062A\u0631\u0645 \u0635\u0627\u0631\u0641: *${e.name}* (ID: #${e.customerNumber})`,`\u0639\u0644\u0627\u0642\u06C1 / \u0645\u062D\u0644\u06C1: ${e.mohalla||"Shahdara"}`,`\u0628\u0644 \u06A9\u0627 \u0645\u06C1\u06CC\u0646\u06C1: *${t.month}*`,`\u0622\u062E\u0631\u06CC \u062A\u0627\u0631\u06CC\u062E: *${t.dueDate||"5th of month"}* (${t.daysOverdue} days overdue)`,"",`\u0627\u0635\u0644 \u0628\u0644 / Monthly Bill: *PKR ${t.dueAmount}*`,t.hasLateFee?`\u0644\u06CC\u0679 \u0641\u06CC\u0633 / Late Surcharge: *+PKR ${t.lateFee}*`:null,t.discounts>0?`\u0631\u0639\u0627\u06CC\u062A / Concession: *-PKR ${t.discounts}*`:null,`*\u06A9\u0644 \u0648\u0627\u062C\u0628 \u0627\u0644\u0627\u062F\u0627 \u0631\u0642\u0645 / Net Due Amount: PKR ${t.balanceDue}*`,"",l,s,"","\u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC \u06A9\u06D2 \u0630\u0631\u0627\u0626\u0639 / Payment Options:","\u2022 JazzCash / Easypaisa: 0300-1234567","\u2022 \u0641\u06CC\u0644\u0688 \u06A9\u0644\u06A9\u0679\u0631 \u06A9\u0648 \u0646\u0642\u062F \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC \u06A9\u06CC \u0631\u0633\u06CC\u062F \u0637\u0644\u0628 \u06A9\u0631\u06CC\u06BA\u06D4","\u0634\u06A9\u0631\u06CC\u06C1 \xB7 \u0634\u0627\u06C1\u062F\u0631\u06C1 \u0628\u0631\u0627\u0688\u0628\u06CC\u0646\u0688 \u0646\u06CC\u0679 \u0648\u0631\u06A9"].filter(i=>i!==null).join(`
`)}function $e(e,t){let a=t.balanceDueCents===null||t.balanceDueCents===void 0?"0":String(t.balanceDueCents/100);return["*SHAH DARA BROADBAND - PAYMENT RECEIPT / \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC \u0631\u0633\u06CC\u062F*","----------------------------------------",`\u06A9\u0633\u0679\u0645\u0631: *${e.name}* (ID: #${e.customerNumber})`,`\u0631\u0633\u06CC\u062F \u0646\u0645\u0628\u0631: *${t.transactionId||`RCP-${t.paymentDate.replace(/-/g,"")}-${e.customerNumber}`}*`,`\u062A\u0627\u0631\u06CC\u062E \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC: *${t.paymentDate}*`,`\u067E\u06CC\u06A9\u06CC\u062C: *${t.package}* (${t.speedMbps} Mbps)`,"",`\u067E\u06CC\u06A9\u06CC\u062C \u0641\u06CC\u0633 / Package Rate: PKR ${t.nominalPrice}`,t.lateFee>0?`\u0644\u06CC\u0679 \u0641\u06CC\u0633 / Late Surcharge: +PKR ${t.lateFee}`:null,t.discount>0?`\u062E\u0635\u0648\u0635\u06CC \u0631\u0639\u0627\u06CC\u062A / Discount: -PKR ${t.discount}${t.discountReason?` (${t.discountReason})`:""}`:null,`\u0648\u0635\u0648\u0644 \u0634\u062F\u06C1 \u0631\u0642\u0645 / Amount Paid: *PKR ${t.paidAmount??t.amount??0}* (${t.paymentMethod||"Cash"})`,`*\u0628\u0627\u0642\u06CC \u0648\u0627\u062C\u0628 \u0627\u0644\u0627\u062F\u0627 / Balance Due: PKR ${a}*`,`\u062D\u06CC\u062B\u06CC\u062A / Status: *${t.status}*`,"","\u0628\u0631\u0648\u0642\u062A \u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC \u06A9\u0627 \u0634\u06A9\u0631\u06CC\u06C1 \u{1F970}","\u0634\u0627\u06C1\u062F\u0631\u06C1 \u0628\u0631\u0627\u0688\u0628\u06CC\u0646\u0688 - 24/7 \u06A9\u0633\u0679\u0645\u0631 \u0633\u067E\u0648\u0631\u0679"].filter(n=>n!==null).join(`
`)}function pe(e,t={}){let a=H(e,t),n=["Customer Number","Customer Name","Phone","Mohalla","Bill Month","Due Date","Days Overdue","Base Bill (PKR)","Late Fee (PKR)","Late Fee Applied At","Late Fee Reason","Discounts Granted (PKR)","Balance Due (PKR)","Status"],s=i=>{let o=String(i??"");return/^[\s]*[=+\-@\t\r]/.test(o)&&!/^-?\d+(\.\d+)?$/.test(o.trim())&&(o=`'${o}`),o.includes(",")||o.includes('"')||o.includes(`
`)||o.includes("\r")?`"${o.replace(/"/g,'""')}"`:o},l=a.rows.map(i=>[i.customerNumber,i.customerName,i.phone,i.mohalla,i.month,i.dueDate,i.daysOverdue,i.dueAmount,i.lateFee,i.lateFeeAppliedAt||"None",i.lateFeeReason||"None",i.discounts,i.balanceDue,String(i.status||"").toUpperCase()].map(s).join(","));return"\uFEFF"+[n.join(","),...l].join(`\r
`)}function ee({state:e,format:t="a4",config:a=null}){let n=H(e,{config:a}),s=t==="thermal"||t==="pos80",l=te();if(s){let o=n.rows.slice(0,15).map(c=>`
      <div style="border-bottom: 1px dashed #000; padding: 4px 0; font-size: 11px;">
        <div><strong>#${I(c.customerNumber)} ${I(c.customerName)}</strong> (${I(c.month)})</div>
        <div>Overdue: ${I(c.daysOverdue)} days | Due: ${I(c.dueDate)}</div>
        <div>Bill: PKR ${c.dueAmount} | Late Fee: +${c.lateFee} | Disc: -${c.discounts}</div>
        <div><strong>Balance Due: PKR ${c.balanceDue}</strong></div>
      </div>
    `).join("");return`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>80mm POS Slip - Overdue & Late Fees</title>
        <style>
          body { font-family: monospace; width: 80mm; margin: 0; padding: 6px; font-size: 12px; }
          .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 4px; }
          .kpi { display: flex; justify-content: space-between; margin: 4px 0; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="header">
          <h3 style="margin:0;">SHAHDARA BROADBAND</h3>
          <div>Overdue Dues & Late Fees Manifest</div>
          <div>Date: ${l}</div>
        </div>
        <div class="kpi"><span>Overdue Bills:</span><span>${n.metrics.totalOverdueCount}</span></div>
        <div class="kpi"><span>Late Fees Applied:</span><span>PKR ${n.metrics.totalLateFeeAppliedPkr}</span></div>
        <div class="kpi"><span>Total Overdue:</span><span>PKR ${n.metrics.totalOverdueBalancePkr}</span></div>
        <div style="margin-top:6px;">
          ${o}
        </div>
        <div style="text-align:center; margin-top:8px; font-size:10px;">
          *** END OF COLLECTION MANIFEST ***
        </div>
      </body>
      </html>
    `}let i=n.rows.map(o=>`
    <tr>
      <td>#${I(o.customerNumber)}</td>
      <td><strong>${I(o.customerName)}</strong><br><small>${I(o.mohalla||"Shahdara")}</small></td>
      <td>${I(o.month)}</td>
      <td>${I(o.dueDate)}<br><small style="color:#d9534f;">${o.daysOverdue}d overdue</small></td>
      <td>PKR ${o.dueAmount}</td>
      <td>${o.lateFee>0?`<span style="color:#d9534f; font-weight:bold;">+PKR ${o.lateFee}</span>`:'<span style="color:#777;">None</span>'}</td>
      <td>${o.discounts>0?`<span style="color:#28a745; font-weight:bold;">-PKR ${o.discounts}</span>`:'<span style="color:#777;">0</span>'}</td>
      <td><strong>PKR ${o.balanceDue}</strong></td>
      <td><span style="display:inline-block; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:bold; ${o.status==="paid"?"background:#d4edda; color:#155724;":o.status==="partial"?"background:#fff3cd; color:#856404;":"background:#f8d7da; color:#721c24;"}">${I(String(o.status||"").toUpperCase())}</span></td>
    </tr>
  `).join("");return`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Overdue Bills, Late Fees & Discounts Ledger - A4</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 20mm; color: #222; font-size: 13px; line-height: 1.4; }
        .head { display: flex; justify-content: space-between; border-bottom: 2px solid #0056b3; padding-bottom: 12px; margin-bottom: 16px; }
        .brand { font-size: 20px; font-weight: 800; color: #0056b3; }
        .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 16px; }
        .kpi-box { background: #f8f9fa; border: 1px solid #dee2e6; border-radius: 6px; padding: 10px; }
        .kpi-box span { font-size: 11px; color: #6c757d; display: block; text-transform: uppercase; font-weight: bold; }
        .kpi-box strong { font-size: 18px; color: #212529; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { border: 1px solid #dee2e6; padding: 8px; text-align: left; }
        th { background: #e9ecef; font-weight: 600; font-size: 12px; }
        .footer { margin-top: 24px; font-size: 11px; color: #6c757d; border-top: 1px solid #dee2e6; padding-top: 8px; display: flex; justify-content: space-between; }
      </style>
    </head>
    <body>
      <div class="head">
        <div>
          <div class="brand">SHAHDARA BROADBAND ISP</div>
          <div style="font-size:14px; font-weight:600; color:#333;">Overdue Bills, Late Fees & Discounts Audit Ledger</div>
          <div style="color:#6c757d; font-size:12px;">Policy Status: ${n.metrics.policyEnabled?'<strong style="color:#28a745;">ACTIVE (Owner Controlled)</strong>':'<strong style="color:#6c757d;">OFF (Default)</strong>'} \xB7 Default Fee: PKR ${n.metrics.defaultFeeAmount}</div>
        </div>
        <div style="text-align:right;">
          <div><strong>Report Date:</strong> ${l}</div>
          <div><strong>Total Overdue Bills:</strong> ${n.metrics.totalOverdueCount}</div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-box"><span>Overdue Subscriptions</span><strong>${n.metrics.totalOverdueCount}</strong></div>
        <div class="kpi-box"><span>Eligible for Late Fee</span><strong>${n.metrics.eligibleCount}</strong></div>
        <div class="kpi-box"><span>Total Late Fees Applied</span><strong style="color:#d9534f;">PKR ${n.metrics.totalLateFeeAppliedPkr}</strong></div>
        <div class="kpi-box"><span>Total Overdue Balance</span><strong style="color:#0056b3;">PKR ${n.metrics.totalOverdueBalancePkr}</strong></div>
      </div>

      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Customer</th>
            <th>Month</th>
            <th>Due Date</th>
            <th>Base Bill</th>
            <th>Late Fee</th>
            <th>Discounts</th>
            <th>Balance Due</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${i||'<tr><td colspan="9" style="text-align:center; padding:20px;">No overdue bills or late fees recorded.</td></tr>'}
        </tbody>
      </table>

      <div class="footer">
        <span>Shahdara ISP Local Billing Correctness System \xB7 No automatic late fees without owner authorization.</span>
        <span>Generated offline from browser local storage</span>
      </div>
    </body>
    </html>
  `}function he(e={}){let t=Number(e.totalOverdueCount)||0,a=Number(e.eligibleCount)||0,n=Number(e.appliedCount)||0,s=Number(e.totalLateFeeAppliedPkr)||0,l=Number(e.totalDiscountsGivenPkr)||0,i=Number(e.totalOverdueBalancePkr)||0,o=Math.max(1e3,i+s+l),c=h=>Math.min(260,Math.max(10,Math.round(h/o*260)));return`
    <svg viewBox="0 0 540 220" width="100%" height="220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Late fee and discount analytics visualizer">
      <defs>
        <linearGradient id="lateFeeGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#ef4444"/>
          <stop offset="100%" stop-color="#f97316"/>
        </linearGradient>
        <linearGradient id="discGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#10b981"/>
          <stop offset="100%" stop-color="#06b6d4"/>
        </linearGradient>
        <linearGradient id="balanceGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#3b82f6"/>
          <stop offset="100%" stop-color="#6366f1"/>
        </linearGradient>
      </defs>

      <!-- Background Card -->
      <rect x="0" y="0" width="540" height="220" rx="8" fill="var(--card-bg, #ffffff)" stroke="var(--border-color, #e2e8f0)" stroke-width="1.5"/>

      <!-- Header Title -->
      <text x="20" y="28" font-family="system-ui, sans-serif" font-size="14" font-weight="700" fill="var(--text-color, #1e293b)">Late Fee &amp; Discount Financial Impact</text>
      <text x="20" y="46" font-family="system-ui, sans-serif" font-size="11" fill="var(--text-muted, #64748b)">Owner-authorized surcharges vs concessions across Shahdara customers</text>

      <!-- Bar 1: Overdue Balance -->
      <text x="20" y="78" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="var(--text-color, #334155)">Overdue Balance</text>
      <rect x="150" y="66" width="${c(i)}" height="16" rx="4" fill="url(#balanceGrad)"/>
      <text x="${160+c(i)}" y="78" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="var(--text-color, #1e293b)">PKR ${i}</text>

      <!-- Bar 2: Late Fees Applied -->
      <text x="20" y="112" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="var(--text-color, #334155)">Late Fees Applied</text>
      <rect x="150" y="100" width="${c(s)}" height="16" rx="4" fill="url(#lateFeeGrad)"/>
      <text x="${160+c(s)}" y="112" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ef4444">+PKR ${s} (${n} bills)</text>

      <!-- Bar 3: Discounts Granted -->
      <text x="20" y="146" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="var(--text-color, #334155)">Discounts Granted</text>
      <rect x="150" y="134" width="${c(l)}" height="16" rx="4" fill="url(#discGrad)"/>
      <text x="${160+c(l)}" y="146" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#10b981">-PKR ${l}</text>

      <!-- KPI Pills at Bottom -->
      <line x1="20" y1="168" x2="520" y2="168" stroke="var(--border-color, #e2e8f0)" stroke-width="1"/>
      <rect x="20" y="178" width="155" height="30" rx="6" fill="var(--badge-bg, #f1f5f9)"/>
      <text x="30" y="198" font-family="system-ui, sans-serif" font-size="11" fill="var(--text-muted, #475569)">Total Overdue: <tspan font-weight="700" fill="var(--text-color, #0f172a)">${t}</tspan></text>

      <rect x="190" y="178" width="155" height="30" rx="6" fill="var(--badge-bg, #f1f5f9)"/>
      <text x="200" y="198" font-family="system-ui, sans-serif" font-size="11" fill="var(--text-muted, #475569)">Fee Eligible: <tspan font-weight="700" fill="#ef4444">${a}</tspan></text>

      <rect x="360" y="178" width="160" height="30" rx="6" fill="var(--badge-bg, #f1f5f9)"/>
      <text x="370" y="198" font-family="system-ui, sans-serif" font-size="11" fill="var(--text-muted, #475569)">Policy: <tspan font-weight="700" fill="${e.policyEnabled?"#10b981":"#64748b"}">${e.policyEnabled?"ENABLED":"DISABLED (Default)"}</tspan></text>
    </svg>
  `}function De({getState:e,updateState:t,toast:a}){let n=document.getElementById("lateFeeManagerModal");if(!n)return null;let s=document.getElementById("lateFeePolicyToggle"),l=document.getElementById("lateFeeDefaultAmountInput"),i=document.getElementById("lateFeeGraceDaysInput"),o=document.getElementById("lateFeeReasonInput"),c=document.getElementById("saveLateFeePolicyBtn"),h=document.getElementById("lateFeeKpiOverdueCount"),m=document.getElementById("lateFeeKpiEligibleCount"),g=document.getElementById("lateFeeKpiAppliedTotal"),$=document.getElementById("lateFeeKpiDiscountsTotal"),r=document.getElementById("lateFeeRosterTableBody"),F=document.getElementById("lateFeeRosterEmpty"),b=document.getElementById("lateFeeSelectAllCheckbox"),N=document.getElementById("lateFeeBatchApplyBtn"),p=document.getElementById("lateFeeBatchWaiveBtn"),K=document.getElementById("lateFeePrintA4Btn"),M=document.getElementById("lateFeePrintThermalBtn"),z=document.getElementById("lateFeeExportCsvBtn"),U=document.getElementById("lateFeeChartContainer"),P=null,Q=()=>{if(!r)return[];let f=r.querySelectorAll('input[type="checkbox"]:checked');return Array.from(f).map(u=>({customerId:u.dataset.customerId,month:u.dataset.month}))},C=()=>{let f=e(),u=O();s&&(s.checked=u.enabled),l&&(l.value=u.defaultAmount),i&&(i.value=u.graceDays),o&&(o.value=u.reason),P=H(f,{config:u}),h&&(h.textContent=P.metrics.totalOverdueCount),m&&(m.textContent=P.metrics.eligibleCount),g&&(g.textContent=`PKR ${P.metrics.totalLateFeeAppliedPkr}`),$&&($.textContent=`PKR ${P.metrics.totalDiscountsGivenPkr}`),U&&(U.innerHTML=he(P.metrics)),r&&(P.rows.length?(F&&(F.hidden=!0),r.innerHTML=P.rows.map(d=>{let v=d.hasLateFee?`<span class="badge badge-warning" style="color:#d9534f; font-weight:bold;">+PKR ${d.lateFee}</span>`:d.eligibleForLateFee?'<span class="badge badge-info" style="color:#0284c7;">Eligible</span>':'<span class="badge" style="color:#64748b;">Not Due</span>',D=d.hasLateFee?`<button type="button" class="secondary-button btn-xs waive-late-fee-row-btn" data-cust-id="${d.customerId}" data-month="${d.month}" title="Waive late fee from this bill">Waive</button>`:`<button type="button" class="primary-button btn-xs apply-late-fee-row-btn" data-cust-id="${d.customerId}" data-month="${d.month}" title="Apply configured late fee">Apply Fee</button>`;return`
            <tr data-cust-id="${d.customerId}" data-month="${d.month}">
              <td><input type="checkbox" data-customer-id="${d.customerId}" data-month="${d.month}" aria-label="Select #${d.customerNumber}"></td>
              <td><strong>#${d.customerNumber}</strong> ${d.customerName}</td>
              <td>${d.month}</td>
              <td>${d.dueDate} <small style="color:#ef4444;">(${d.daysOverdue}d)</small></td>
              <td>PKR ${d.dueAmount}</td>
              <td>${v}</td>
              <td>${d.discounts>0?`<span style="color:#10b981; font-weight:bold;">-PKR ${d.discounts}</span>`:"0"}</td>
              <td><strong>PKR ${d.balanceDue}</strong></td>
              <td class="table-actions-cell">
                ${D}
                <button type="button" class="whatsapp-btn btn-xs whatsapp-late-fee-row-btn" data-cust-id="${d.customerId}" data-month="${d.month}" title="Prepare WhatsApp overdue notice">WhatsApp</button>
              </td>
            </tr>
          `}).join("")):(r.innerHTML="",F&&(F.hidden=!1)))};c&&c.addEventListener("click",()=>{de({enabled:s?s.checked:!1,defaultAmount:l?Number(l.value):100,graceDays:i?Number(i.value):0,reason:o?o.value.trim():""}),a?.("Late fee policy configuration saved locally."),C()}),b&&r&&b.addEventListener("change",()=>{r.querySelectorAll('input[type="checkbox"]').forEach(u=>{u.checked=b.checked})}),N&&N.addEventListener("click",async()=>{let f=Q();if(!f.length){a?.("Select at least one customer bill to apply late fee.");return}let u=O(),d=u.defaultAmount,v=f.length,D="Apply Late Fee to Selected Bills?",x=`PKR ${d} surcharge \xB7 ${v} bill${v>1?"s":""}`,B=`Apply PKR ${d} late fee surcharge to ${v} selected overdue bill${v>1?"s":""}? This updates their outstanding balance on this device.`;if(!(typeof window<"u"&&typeof window.appConfirm=="function"?await window.appConfirm({tone:"warning",title:D,subject:x,message:B,confirmLabel:"Apply late fee"}):typeof confirm=="function"?confirm(B):!0))return;let A=oe(e(),f,{amount:d,reason:u.reason});t(A.state);let L=A.skipped.filter(se=>se.code==="already-has-fee").length,k=A.skipped.length-L,w=A.applied.length===1?"customer bill":"customer bills",T=A.applied.length?`Applied PKR ${d} late fee to ${A.applied.length} ${w}.`:"No late fee applied.";L&&(T+=` ${L} already had a late fee and ${L===1?"was":"were"} skipped.`),k&&(T+=` ${k} could not be applied.`),a?.(T),C()}),p&&p.addEventListener("click",async()=>{let f=Q();if(!f.length){a?.("Select at least one customer bill to waive late fee.");return}let u=f.length,d="Waive Late Fee from Selected Bills?",v=`Waive surcharge \xB7 ${u} bill${u>1?"s":""}`,D=`Waive / remove late fee surcharge from ${u} selected bill${u>1?"s":""}?`;if(!(typeof window<"u"&&typeof window.appConfirm=="function"?await window.appConfirm({tone:"warning",title:d,subject:v,message:D,confirmLabel:"Waive late fees"}):typeof confirm=="function"?confirm(D):!0))return;let B=me(e(),f,{reason:"Late fee waived by owner"});t(B),a?.(`Waived late fee on ${f.length} customer bills.`),C()}),r&&r.addEventListener("click",async f=>{let u=f.target.closest(".apply-late-fee-row-btn");if(u){let D=u.dataset.custId,x=u.dataset.month,B=O(),A=P?.rows?.find(w=>w.customerId===D&&w.month===x)?.customerName||"Customer",L=`Apply PKR ${B.defaultAmount} late fee to ${A} for ${x}?`;if(!(typeof window<"u"&&typeof window.appConfirm=="function"?await window.appConfirm({tone:"warning",title:`Apply late fee to ${x} bill?`,subject:`${A} \xB7 PKR ${B.defaultAmount} \xB7 Bill: ${x}`,message:`Add PKR ${B.defaultAmount} late fee surcharge to this overdue bill.`,confirmLabel:"Apply fee"}):typeof confirm=="function"?confirm(L):!0))return;try{let w=j(e(),D,x,{amount:B.defaultAmount,reason:B.reason});t(w),a?.(`Applied PKR ${B.defaultAmount} late fee to bill ${x}.`)}catch(w){a?.(w?.message||"Late fee could not be applied.")}C();return}let d=f.target.closest(".waive-late-fee-row-btn");if(d){let D=d.dataset.custId,x=d.dataset.month,R=P?.rows?.find(w=>w.customerId===D&&w.month===x)?.customerName||"Customer",A=`Waive late fee for ${R} on ${x} bill?`;if(!(typeof window<"u"&&typeof window.appConfirm=="function"?await window.appConfirm({tone:"warning",title:`Waive late fee from ${x} bill?`,subject:`${R} \xB7 Bill: ${x}`,message:"Remove late fee surcharge from this bill and restore base balance.",confirmLabel:"Waive fee"}):typeof confirm=="function"?confirm(A):!0))return;let k=W(e(),D,x,{reason:"Late fee waived by owner"});t(k),a?.(`Waived late fee from bill ${x}.`),C();return}let v=f.target.closest(".whatsapp-late-fee-row-btn");if(v){let D=v.dataset.custId,x=v.dataset.month,R=e().customers.find(L=>L.id===D),A=P?.rows.find(L=>L.customerId===D&&L.month===x);if(R&&A){let L=fe({customer:R,row:A,config:O()}),k=(R.phone||"").replace(/\D/g,""),T=`https://wa.me/${k.startsWith("92")?k:k.startsWith("03")?"92"+k.slice(1):k}?text=${encodeURIComponent(L)}`;window.open(T,"_blank")}}}),z&&z.addEventListener("click",()=>{let f=pe(e()),u=new Blob([f],{type:"text/csv;charset=utf-8;"}),d=URL.createObjectURL(u),v=document.createElement("a");v.href=d,v.download=`shahdara-late-fees-discounts-${new Date().toISOString().slice(0,10)}.csv`,document.body.appendChild(v),v.click(),document.body.removeChild(v),URL.revokeObjectURL(d),a?.("Exported late fees and discounts CSV.")}),K&&K.addEventListener("click",()=>{let f=ee({state:e(),format:"a4"}),u=window.open("","_blank");u&&(u.document.write(f),u.document.close(),u.focus(),u.print())}),M&&M.addEventListener("click",()=>{let f=ee({state:e(),format:"thermal"}),u=window.open("","_blank");u&&(u.document.write(f),u.document.close(),u.focus(),u.print())});let q=document.getElementById("closeLateFeeModalBtn"),Z=document.getElementById("closeLateFeeSecondaryBtn"),V=document.getElementById("quickActionLateFeeManager")||document.getElementById("openLateFeeManagerBtn");return q&&q.addEventListener("click",()=>{n.close?.()||(n.hidden=!0)}),Z&&Z.addEventListener("click",()=>{n.close?.()||(n.hidden=!0)}),V&&V.addEventListener("click",()=>{n.showModal?.()||(n.hidden=!1),C()}),n&&n.addEventListener("click",f=>{f.target===n&&n.close?.()}),{open:()=>{n.showModal?.()||(n.hidden=!1),C()},close:()=>{n.close?.()||(n.hidden=!0)},refresh:C}}export{te as a,ae as b,E as c,O as d,de as e,be as f,ve as g,ce as h,ue as i,H as j,xe as k,me as l,fe as m,$e as n,pe as o,ee as p,he as q,De as r};
