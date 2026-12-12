import{j as a,M as f,t as n,v as o,b as h}from"./index-BhG3eKKC.js";import{b1 as v,k as j}from"./vendor-DPefqlIM.js";const w=({isOpen:l,onClose:c,products:d})=>{if(!l)return null;const g=()=>{const i=`
      <!doctype html>
      <html>
        <head>
          <title>Barcode Labels</title>
          <style>
            @page { margin: 4mm; }
            body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 8px; }
            .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
            .label { border: 1px dashed #999; padding: 6px 8px; border-radius: 4px; page-break-inside: avoid; }
            .name { font-size: 11px; font-weight: 700; margin-bottom: 2px; }
            .meta { font-size: 9px; color: #555; margin-bottom: 4px; }
            .price { font-size: 13px; font-weight: 800; }
            .code { font-family: monospace; font-size: 10px; letter-spacing: 1px; margin-top: 4px; border-top: 1px solid #ddd; padding-top: 2px; }
          </style>
        </head>
        <body>
          <div class="grid">
            ${d.map(e=>{var x,p;const r=e.sellingPricePaise??n(e.sellingPrice||0),t=e.mrpPaise??(e.mrp?n(e.mrp):void 0),b=(x=e.domainFields)!=null&&x.size?`Size: ${e.domainFields.size}`:"",u=(p=e.domainFields)!=null&&p.color?`Color: ${e.domainFields.color}`:"",m=[b,u,e.unit].filter(Boolean).join(" • ");return`
                  <div class="label">
                    <div class="name">${e.name}</div>
                    ${m?`<div class="meta">${m}</div>`:""}
                    <div class="price">Rs.${o(r)}${t&&t>r?` <span style="font-size:9px;text-decoration:line-through;color:#777">MRP Rs.${o(t)}</span>`:""}</div>
                    <div class="code">${e.barcode||e.sku||`PB-${e.id||"000"}`}</div>
                  </div>
                `}).join("")}
          </div>
          <script>window.onload = function(){ window.print(); };<\/script>
        </body>
      </html>
    `,s=window.open("","_blank","width=800,height=700");s&&(s.document.open(),s.document.write(i),s.document.close())};return a.jsx(f,{isOpen:l,onClose:c,title:`Barcode & Price Labels (${d.length})`,maxWidth:"lg",children:a.jsxs("div",{className:"space-y-4 text-xs",children:[a.jsx("div",{className:"grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-h-[50vh] overflow-y-auto",children:d.map(i=>{var r,t;const s=i.sellingPricePaise??n(i.sellingPrice||0),e=i.mrpPaise??(i.mrp?n(i.mrp):void 0);return a.jsxs("div",{className:"p-3 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900",children:[a.jsx("div",{className:"font-bold text-neutral-900 dark:text-neutral-100 truncate",children:i.name}),a.jsx("div",{className:"text-[10px] text-neutral-500 mt-0.5",children:[(r=i.domainFields)==null?void 0:r.size,(t=i.domainFields)==null?void 0:t.color,i.unit].filter(Boolean).join(" • ")}),a.jsxs("div",{className:"text-sm font-extrabold text-brand-700 dark:text-brand-400 mt-1",children:["₹",o(s),e&&e>s&&a.jsxs("span",{className:"ml-1.5 text-[10px] line-through text-neutral-400 font-normal",children:["MRP ₹",o(e)]})]}),a.jsxs("div",{className:"mt-1.5 pt-1 border-t border-neutral-200 dark:border-neutral-800 font-mono text-[10px] text-neutral-600 dark:text-neutral-300 flex items-center gap-1",children:[a.jsx(v,{className:"w-3 h-3"}),a.jsx("span",{children:i.barcode||i.sku||`PB-${i.id||"000"}`})]})]},i.id)})}),a.jsxs("div",{className:"flex justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800",children:[a.jsx(h,{variant:"outline",size:"sm",onClick:c,children:"Close"}),a.jsxs(h,{variant:"primary",size:"sm",onClick:g,className:"gap-1.5",children:[a.jsx(j,{className:"w-3.5 h-3.5"}),a.jsx("span",{children:"Print Label Sheet"})]})]})]})})};export{w as BarcodeLabelModal};
