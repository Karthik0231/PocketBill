import{c as v,j as s,M as j,t as r,v as n,b as h}from"./index-DlvDGXUm.js";import{b5 as P,k as y}from"./vendor-DR9A36ch.js";const z=({isOpen:l,onClose:c,products:d})=>{const{t:m}=v();if(!l)return null;const b=()=>{const i=`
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
            ${d.map(e=>{var p,g;const o=e.sellingPricePaise??r(e.sellingPrice||0),a=e.mrpPaise??(e.mrp?r(e.mrp):void 0),f=(p=e.domainFields)!=null&&p.size?`Size: ${e.domainFields.size}`:"",u=(g=e.domainFields)!=null&&g.color?`Color: ${e.domainFields.color}`:"",x=[f,u,e.unit].filter(Boolean).join(" • ");return`
                  <div class="label">
                    <div class="name">${e.name}</div>
                    ${x?`<div class="meta">${x}</div>`:""}
                    <div class="price">Rs.${n(o)}${a&&a>o?` <span style="font-size:9px;text-decoration:line-through;color:#777">MRP Rs.${n(a)}</span>`:""}</div>
                    <div class="code">${e.barcode||e.sku||`PB-${e.id||"000"}`}</div>
                  </div>
                `}).join("")}
          </div>
          <script>window.onload = function(){ window.print(); };<\/script>
        </body>
      </html>
    `,t=window.open("","_blank","width=800,height=700");t&&(t.document.open(),t.document.write(i),t.document.close())};return s.jsx(j,{isOpen:l,onClose:c,title:`Barcode & Price Labels (${d.length})`,maxWidth:"lg",children:s.jsxs("div",{className:"space-y-4 text-xs",children:[s.jsx("div",{className:"grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-h-[50vh] overflow-y-auto",children:d.map(i=>{var o,a;const t=i.sellingPricePaise??r(i.sellingPrice||0),e=i.mrpPaise??(i.mrp?r(i.mrp):void 0);return s.jsxs("div",{className:"p-3 rounded-lg border border-dashed border-border-strong bg-surface-raised",children:[s.jsx("div",{className:"font-bold text-content truncate",children:i.name}),s.jsx("div",{className:"text-[10px] text-neutral-500 mt-0.5",children:[(o=i.domainFields)==null?void 0:o.size,(a=i.domainFields)==null?void 0:a.color,i.unit].filter(Boolean).join(" • ")}),s.jsxs("div",{className:"text-sm font-extrabold text-brand-700 dark:text-brand-400 mt-1",children:["₹",n(t),e&&e>t&&s.jsxs("span",{className:"ml-1.5 text-[10px] line-through text-neutral-400 font-normal",children:["MRP ₹",n(e)]})]}),s.jsxs("div",{className:"mt-1.5 pt-1 border-t border-border font-mono text-[10px] text-neutral-600 dark:text-neutral-300 flex items-center gap-1",children:[s.jsx(P,{className:"w-3 h-3"}),s.jsx("span",{children:i.barcode||i.sku||`PB-${i.id||"000"}`})]})]},i.id)})}),s.jsxs("div",{className:"flex justify-end gap-2 pt-2 border-t border-border",children:[s.jsx(h,{variant:"outline",size:"sm",onClick:c,children:m("common.close")}),s.jsxs(h,{variant:"primary",size:"sm",onClick:b,className:"gap-1.5",children:[s.jsx(y,{className:"w-3.5 h-3.5"}),s.jsx("span",{children:m("common.print")})]})]})]})})};export{z as BarcodeLabelModal};
