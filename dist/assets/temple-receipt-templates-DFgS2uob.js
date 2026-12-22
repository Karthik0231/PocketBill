import{w as x,G as s}from"./index-KhAYmOZm.js";import{p as r}from"./temple-service-C73yldCd.js";function $(e,i,n="80mm"){const a=n==="a4",t=n==="58mm",d=x(e.amountPaise),o=r(e.amountPaise,"en"),l=r(e.amountPaise,"kn"),p=e.names&&e.names.length>0?e.names.join(", "):e.devoteeName;return`
    <div class="print-container ${n}">
      <style>
        @page {
          margin: ${a?"12mm":"2mm"};
          size: ${a?"A4 portrait":"auto"};
        }
        body {
          overflow-wrap: anywhere;
          box-sizing: border-box;
          max-width: ${n==="a4"?"none":t?"48mm":"72mm"};
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
          color: #111;
          margin: 0;
          padding: ${a?"20px":"4px"};
          font-size: ${t?"10px":a?"13px":"12px"};
          line-height: 1.35;
        }
        .header {
          text-align: center;
          border-bottom: 1px dashed #444;
          padding-bottom: 6px;
          margin-bottom: 6px;
        }
        .temple-name {
          font-size: ${a?"22px":t?"13px":"16px"};
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: -0.5px;
        }
        .temple-sub {
          font-size: ${t?"9px":"11px"};
          color: #333;
          margin-top: 1px;
        }
        .token-badge {
          display: inline-block;
          font-size: ${t?"14px":"18px"};
          font-weight: 800;
          border: 1px solid #111;
          padding: 2px 8px;
          border-radius: 4px;
          margin: 4px 0;
        }
        .section-title {
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: #555;
          margin-top: 4px;
          border-bottom: 1px solid #eee;
        }
        .row {
          display: flex;
          justify-content: space-between;
          padding: 1.5px 0;
        }
        .label {
          color: #444;
        }
        .val {
          font-weight: 600;
          text-align: right;
        }
        .sankalpa-box {
          margin-top: 6px;
          padding: 5px;
          background: #f9f9f9;
          border: 1px solid #e0e0e0;
          border-radius: 4px;
          font-size: ${t?"9px":"11px"};
        }
        .total-box {
          margin-top: 8px;
          border-top: 1px dashed #111;
          border-bottom: 1px dashed #111;
          padding: 4px 0;
          font-weight: 800;
          font-size: ${t?"12px":"14px"};
        }
        .words {
          font-size: 10px;
          color: #444;
          margin-top: 4px;
        }
        .footer {
          text-align: center;
          font-size: ${t?"9px":"10px"};
          color: #666;
          margin-top: 8px;
          padding-top: 4px;
          border-top: 1px dotted #ccc;
        }
      </style>

      <div class="header">
        <div class="temple-name">${s(i.business.name||"TEMPLE & CHARITABLE TRUST")}</div>
        <div class="temple-sub">${s(i.business.address||"")}</div>
        ${i.business.phone?`<div class="temple-sub">Phone: ${s(i.business.phone)}</div>`:""}
        <div style="font-weight: bold; margin-top: 4px;">SEVA BOOKING RECEIPT / ಸೇವಾ ರಶೀದಿ</div>
        <div class="token-badge">TOKEN #${s(e.tokenNo)}</div>
      </div>

      <div class="row">
        <span class="label">Receipt No / ರಶೀದಿ ಸಂಖ್ಯೆ:</span>
        <span class="val">${s(e.receiptNo)}</span>
      </div>
      <div class="row">
        <span class="label">Booked Date / ದಿನಾಂಕ:</span>
        <span class="val">${new Date(e.createdAt).toLocaleDateString("en-IN")}</span>
      </div>
      <div class="row">
        <span class="label">Seva Date / ಪೂಜಾ ದಿನಾಂಕ:</span>
        <span class="val" style="color: #0b6623; font-weight: 800;">${s(e.date)} (${s(e.slot)})</span>
      </div>

      <div class="section-title">Devotee Information / ಭಕ್ತರ ವಿವರ</div>
      <div class="row">
        <span class="label">Devotee Name / ಹೆಸರು:</span>
        <span class="val">${s(e.devoteeName)}</span>
      </div>
      ${e.devoteePhone?`
      <div class="row">
        <span class="label">Mobile / ಮೊಬೈಲ್:</span>
        <span class="val">${s(e.devoteePhone)}</span>
      </div>`:""}
      <div class="row">
        <span class="label">Gothra / ಗೋತ್ರ:</span>
        <span class="val">${s(e.gothra||"N/A")}</span>
      </div>
      <div class="row">
        <span class="label">Nakshatra / ನಕ್ಷತ್ರ:</span>
        <span class="val">${s(e.nakshatra||"N/A")}</span>
      </div>
      ${e.rashi?`
      <div class="row">
        <span class="label">Rashi / ರಾಶಿ:</span>
        <span class="val">${s(e.rashi)}</span>
      </div>`:""}

      <div class="section-title">Seva Details / ಸೇವಾ ವಿವರ</div>
      <div class="row" style="font-size: ${t?"11px":"13px"}; font-weight: 700;">
        <span>${s(e.sevaName)}</span>
      </div>
      ${e.sevaNameKn?`<div style="font-size: 11px; color: #333;">${s(e.sevaNameKn)}</div>`:""}

      <div class="sankalpa-box">
        <strong>Sankalpa Names / ಸಂಕಲ್ಪ ಹೆಸರುಗಳು:</strong><br/>
        ${s(p)}<br/>
        <strong>Sankalpa Mantra / ಸಂಕಲ್ಪ:</strong> ${s(e.sankalpa)}
      </div>

      <div class="total-box">
        <div class="row">
          <span>Seva Amount / ಒಟ್ಟು ಮೊತ್ತ:</span>
          <span>Rs. ${d}</span>
        </div>
      </div>

      <div class="words">
        <div><strong>In Words:</strong> ${o}</div>
        <div style="margin-top: 2px;"><strong>ಕನ್ನಡದಲ್ಲಿ:</strong> ${l}</div>
      </div>

      <div class="footer">
        <div>Prasadam distribution at Counter after Maha Mangalarathi.</div>
        <div>ದಯವಿಟ್ಟು ಈ ರಶೀದಿಯನ್ನು ಪ್ರಸಾದ ಪಡೆಯಲು ಹಾಜರುಪಡಿಸಿ.</div>
        <div style="margin-top: 4px;">Thank you for your devotion & support.</div>
      </div>
    </div>
  `}function f(e,i,n="80mm"){const a=n==="58mm",t=e.names&&e.names.length>0?e.names.join(", "):e.devoteeName;return`
    <div class="print-container ${n}">
      <style>
        @page {
          margin: 2mm;
          size: auto;
        }
        body {
          overflow-wrap: anywhere;
          box-sizing: border-box;
          max-width: ${a?"48mm":"72mm"};
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
          color: #000;
          padding: 4px;
          font-size: ${a?"10px":"12px"};
          line-height: 1.3;
        }
        .header {
          text-align: center;
          border-bottom: 2px solid #000;
          padding-bottom: 4px;
          margin-bottom: 4px;
        }
        .token {
          font-size: 26px;
          font-weight: 900;
          text-align: center;
          margin: 4px 0;
          border: 2px solid #000;
          padding: 4px;
          border-radius: 4px;
        }
        .row {
          display: flex;
          justify-content: space-between;
          padding: 2px 0;
        }
        .box {
          border: 1px solid #444;
          padding: 4px;
          margin-top: 4px;
          border-radius: 3px;
        }
      </style>

      <div class="header">
        <div style="font-weight: 700; font-size: 14px;">${s(i.business.name||"TEMPLE TRUST")}</div>
        <div style="font-size: 11px; font-weight: bold;">ARCHAKA / PRIEST SEVA SLIP (ಪೂಜಾ ಚೀಟಿ)</div>
      </div>

      <div class="token">TOKEN #${s(e.tokenNo)}</div>

      <div class="row">
        <span><strong>Seva Date:</strong> ${s(e.date)}</span>
        <span><strong>Slot:</strong> ${s(e.slot)}</span>
      </div>

      <div class="box">
        <div style="font-size: 13px; font-weight: 800;">${s(e.sevaName)}</div>
        ${e.sevaNameKn?`<div style="font-weight: 600;">${s(e.sevaNameKn)}</div>`:""}
      </div>

      <div style="margin-top: 4px;">
        <div><strong>Devotee:</strong> ${s(e.devoteeName)}</div>
        <div><strong>Gothra:</strong> ${s(e.gothra||"N/A")} | <strong>Nakshatra:</strong> ${s(e.nakshatra||"N/A")}</div>
        ${e.rashi?`<div><strong>Rashi:</strong> ${s(e.rashi)}</div>`:""}
      </div>

      <div class="box" style="margin-top: 6px;">
        <strong>Sankalpa Names:</strong><br/>
        ${s(t)}
      </div>

      <div style="text-align: center; font-size: 9px; margin-top: 8px;">
        Receipt: ${s(e.receiptNo)} | Retain this slip with Pooja Thali
      </div>
    </div>
  `}function h(e,i,n="80mm"){var m;const a=n==="a4",t=n==="58mm",d=x(e.amountPaise),o=r(e.amountPaise,"en"),l=r(e.amountPaise,"kn"),p=(m=i.business.registration80G)==null?void 0:m.trim(),v=e.is80GEligible&&p&&i.business.trustPan;return`
    <div class="print-container ${n}">
      <style>
        @page {
          margin: ${a?"12mm":"2mm"};
          size: ${a?"A4 portrait":"auto"};
        }
        body {
          overflow-wrap: anywhere;
          box-sizing: border-box;
          max-width: ${n==="a4"?"none":t?"48mm":"72mm"};
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
          color: #111;
          padding: ${a?"24px":"4px"};
          font-size: ${t?"10px":a?"13px":"12px"};
          line-height: 1.4;
        }
        .header {
          text-align: center;
          border-bottom: 2px solid #28453d;
          padding-bottom: 8px;
          margin-bottom: 8px;
        }
        .title {
          font-size: ${a?"20px":"15px"};
          font-weight: 800;
          text-transform: uppercase;
        }
        .badge-80g {
          font-weight: 700;
          font-size: 11px;
          margin: 4px 0;
          color: #1a4d2e;
        }
        .row {
          display: flex;
          justify-content: space-between;
          padding: 2px 0;
        }
        .box {
          border: 1px solid #ccc;
          padding: 6px;
          margin: 6px 0;
          border-radius: 4px;
        }
        .legal-note {
          font-size: 9px;
          color: #666;
          border-top: 1px dashed #999;
          margin-top: 8px;
          padding-top: 4px;
          text-align: center;
        }
      </style>

      <div class="header">
        <div class="title">${s(i.business.name||"CHARITABLE TRUST")}</div>
        <div style="font-size: 11px;">${s(i.business.address||"")}</div>
        <div class="badge-80g">DONATION RECEIPT ${v?"· 80G":""} / ದಾನ ರಶೀದಿ</div>
        ${v?`<div style="font-size: 10px;">80G URN: ${s(p)} · PAN: ${s(i.business.trustPan)}</div>`:""}
      </div>

      <div class="row">
        <span><strong>Receipt No:</strong> ${s(e.receiptNumber)}</span>
        <span><strong>Date:</strong> ${s(e.date)}</span>
      </div>

      <div class="box">
        <div class="row">
          <span>Received with thanks from:</span>
          <span style="font-weight: 700;">${s(e.devoteeName)}</span>
        </div>
        ${e.panNumber?`
        <div class="row">
          <span>Donor PAN:</span>
          <span style="font-weight: 700;">${s(e.panNumber)}</span>
        </div>`:""}
        ${e.devoteePhone?`
        <div class="row">
          <span>Mobile Number:</span>
          <span>${s(e.devoteePhone)}</span>
        </div>`:""}
        ${e.devoteeAddress?`
        <div class="row">
          <span>Address:</span>
          <span>${s(e.devoteeAddress)}</span>
        </div>`:""}
        <div class="row">
          <span>Donation Purpose / Head:</span>
          <span style="font-weight: 700; text-transform: capitalize;">${e.head.replace("_"," ")} ${e.headCustomName?`(${s(e.headCustomName)})`:""}</span>
        </div>
        ${e.inKindDetails?`
        <div class="row">
          <span>In-Kind Particulars:</span>
          <span>${s(e.inKindDetails)}</span>
        </div>`:""}
      </div>

      <div class="row" style="font-size: 15px; font-weight: 800; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 4px 0;">
        <span>Amount Received:</span>
        <span>Rs. ${d}</span>
      </div>

      <div style="font-size: 10px; margin-top: 4px;">
        <div><strong>In Words:</strong> ${o}</div>
        <div style="margin-top: 2px;"><strong>ಕನ್ನಡದಲ್ಲಿ:</strong> ${l}</div>
      </div>

      <div style="margin-top: 14px; display: flex; justify-content: space-between; align-items: flex-end;">
        <div style="font-size: 10px;">Mode: ${e.paymentMethod.toUpperCase()} ${e.paymentReference?`(Ref: ${s(e.paymentReference)})`:""}</div>
        <div style="text-align: right; font-size: 11px;">
          <div>_______________________</div>
          <div>Authorized Trustee / Signatory</div>
        </div>
      </div>

      <div class="legal-note">
        Please confirm 80G tax exemption details with your Chartered Accountant or statutory tax authority.
      </div>
    </div>
  `}export{f as a,h as b,$ as g};
