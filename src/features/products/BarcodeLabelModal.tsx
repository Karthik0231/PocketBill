import React from 'react';
import { Product } from '@/types/models';
import { formatPaiseToRupeeString, toPaise } from '@/lib/calculations/money';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Printer, Tag } from 'lucide-react';

interface BarcodeLabelModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
}

export const BarcodeLabelModal: React.FC<BarcodeLabelModalProps> = ({
  isOpen,
  onClose,
  products,
}) => {
  const { t: tLang } = useTranslation();
  if (!isOpen) return null;

  const handlePrintLabels = () => {
    const html = `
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
            ${products
              .map((p) => {
                const sellPaise = p.sellingPricePaise ?? toPaise(p.sellingPrice || 0);
                const mrpPaise = p.mrpPaise ?? (p.mrp ? toPaise(p.mrp) : undefined);
                const size = p.domainFields?.size ? `Size: ${p.domainFields.size}` : '';
                const color = p.domainFields?.color ? `Color: ${p.domainFields.color}` : '';
                const meta = [size, color, p.unit].filter(Boolean).join(' • ');
                return `
                  <div class="label">
                    <div class="name">${p.name}</div>
                    ${meta ? `<div class="meta">${meta}</div>` : ''}
                    <div class="price">Rs.${formatPaiseToRupeeString(sellPaise)}${mrpPaise && mrpPaise > sellPaise ? ` <span style="font-size:9px;text-decoration:line-through;color:#777">MRP Rs.${formatPaiseToRupeeString(mrpPaise)}</span>` : ''}</div>
                    <div class="code">${p.barcode || p.sku || `PB-${p.id || '000'}`}</div>
                  </div>
                `;
              })
              .join('')}
          </div>
          <script>window.onload = function(){ window.print(); };</script>
        </body>
      </html>
    `;
    const w = window.open('', '_blank', 'width=800,height=700');
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Barcode & Price Labels (${products.length})`} maxWidth="lg">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-h-[50vh] overflow-y-auto">
          {products.map((p) => {
            const sellPaise = p.sellingPricePaise ?? toPaise(p.sellingPrice || 0);
            const mrpPaise = p.mrpPaise ?? (p.mrp ? toPaise(p.mrp) : undefined);
            return (
              <div key={p.id} className="p-3 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900">
                <div className="font-bold text-neutral-900 dark:text-neutral-100 truncate">{p.name}</div>
                <div className="text-[10px] text-neutral-500 mt-0.5">
                  {[p.domainFields?.size, p.domainFields?.color, p.unit].filter(Boolean).join(' • ')}
                </div>
                <div className="text-sm font-extrabold text-brand-700 dark:text-brand-400 mt-1">
                  ₹{formatPaiseToRupeeString(sellPaise)}
                  {mrpPaise && mrpPaise > sellPaise && (
                    <span className="ml-1.5 text-[10px] line-through text-neutral-400 font-normal">
                      MRP ₹{formatPaiseToRupeeString(mrpPaise)}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 pt-1 border-t border-neutral-200 dark:border-neutral-800 font-mono text-[10px] text-neutral-600 dark:text-neutral-300 flex items-center gap-1">
                  <Tag className="w-3 h-3" />
                  <span>{p.barcode || p.sku || `PB-${p.id || '000'}`}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <Button variant="outline" size="sm" onClick={onClose}>{tLang('common.close')}</Button>
          <Button variant="primary" size="sm" onClick={handlePrintLabels} className="gap-1.5">
            <Printer className="w-3.5 h-3.5" />
            <span>{tLang('common.print')}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};
