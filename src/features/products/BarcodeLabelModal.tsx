import { escapeHtml } from '@/lib/printing/escape';
import JsBarcode from 'jsbarcode';
import { useToast } from '@/context/ToastContext';
import React from 'react';
import { Product } from '@/types/models';
import { formatPaiseToRupeeString, toPaise } from '@/lib/calculations/money';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Printer } from 'lucide-react';

interface BarcodeLabelModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
}

export function labelBarcode(product: Pick<Product, 'barcode' | 'sku'>) {
  const codes = [product.barcode, product.sku];
  const code = codes.find(value => value && /^[ -~]+$/.test(value) && value.trim() === value);
  if (!code) return { text: product.barcode || product.sku || '', image: '' };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  JsBarcode(svg, code, { format: 'CODE128', width: 2, height: 80, margin: 20, displayValue: false });
  return { text: code, image: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.outerHTML) };
}

export const BarcodeLabelModal: React.FC<BarcodeLabelModalProps> = ({
  isOpen,
  onClose,
  products,
}) => {
  const { t: tLang } = useTranslation();
  const { showToast } = useToast();
  const labels = React.useMemo(() => isOpen ? products.map(product => ({
    product, ...labelBarcode(product),
  })) : [], [isOpen, products]);
  if (!isOpen) return null;

  const handlePrintLabels = () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>${escapeHtml(tLang('product.barcode'))}</title>
          <style>
            @page { margin: 4mm; }
            body { overflow-wrap: anywhere; font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 8px; }
            .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 60mm), 1fr)); gap: 8px; }
            .label { break-inside: avoid; border: 1px dashed #999; padding: 6px 8px; border-radius: 4px; page-break-inside: avoid; }
            .name { font-size: 11px; font-weight: 700; margin-bottom: 2px; }
            .meta { font-size: 9px; color: #555; margin-bottom: 4px; }
            .price { font-size: 13px; font-weight: 800; }
            img { display: block; width: 100%; height: 14mm; object-fit: contain; }
            .code { font-family: monospace; font-size: 10px; letter-spacing: 1px; margin-top: 4px; border-top: 1px solid #ddd; padding-top: 2px; }
          </style>
        </head>
        <body>
          <div class="grid">
            ${labels
              .map(({ product: p, text, image }) => {
                const sellPaise = p.sellingPricePaise ?? toPaise(p.sellingPrice || 0);
                const mrpPaise = p.mrpPaise ?? (p.mrp ? toPaise(p.mrp) : undefined);
                const size = p.domainFields?.size ? `Size: ${p.domainFields.size}` : '';
                const color = p.domainFields?.color ? `Color: ${p.domainFields.color}` : '';
                const meta = [size, color, p.unit].filter(Boolean).join(' • ');
                return `
                  <div class="label">
                    <div class="name">${escapeHtml(p.name)}</div>
                    ${meta ? `<div class="meta">${escapeHtml(meta)}</div>` : ''}
                    <div class="price">₹${formatPaiseToRupeeString(sellPaise)}${mrpPaise && mrpPaise > sellPaise ? ` <span style="font-size:9px;text-decoration:line-through;color:#777">${escapeHtml(tLang('product.mrp'))} ₹${formatPaiseToRupeeString(mrpPaise)}</span>` : ''}</div>
                    ${image ? `<img src="${image}" alt="" />` : ''}
                    <div class="code">${escapeHtml(text)}</div>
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
    } else {
      showToast(tLang('print.blocked'), 'error');
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`${tLang('product.barcode')} (${products.length})`} maxWidth="lg">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-h-[50vh] overflow-y-auto">
          {labels.map(({ product: p, text, image }) => {
            const sellPaise = p.sellingPricePaise ?? toPaise(p.sellingPrice || 0);
            const mrpPaise = p.mrpPaise ?? (p.mrp ? toPaise(p.mrp) : undefined);
            return (
              <div key={p.id} className="p-3 rounded-lg border border-dashed border-border-strong bg-surface-raised">
                <div className="font-bold text-content break-words">{p.name}</div>
                <div className="text-[10px] text-neutral-500 mt-0.5">
                  {[p.domainFields?.size, p.domainFields?.color, p.unit].filter(Boolean).join(' • ')}
                </div>
                <div className="text-sm font-extrabold text-brand-700 dark:text-brand-400 mt-1">
                  ₹{formatPaiseToRupeeString(sellPaise)}
                  {mrpPaise && mrpPaise > sellPaise && (
                    <span className="ml-1.5 text-[10px] line-through text-neutral-400 font-normal">
                      {tLang('product.mrp')} ₹{formatPaiseToRupeeString(mrpPaise)}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 pt-1 border-t border-border font-mono text-[10px] text-neutral-600 dark:text-neutral-300 flex flex-col items-center gap-1">
                  {image && <img className="w-full max-h-16 bg-white" src={image} alt="" />}
                  <span className="break-all">{text || '—'}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button variant="outline" size="sm" onClick={onClose}>{tLang('btn.close')}</Button>
          <Button variant="primary" size="sm" onClick={handlePrintLabels} className="gap-1.5">
            <Printer className="w-3.5 h-3.5" />
            <span>{tLang('common.print')}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};
