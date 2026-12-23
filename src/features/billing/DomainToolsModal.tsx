import { useAuth } from '@/context/AuthContext';
import { canEditProductPrices } from '@/lib/security/permissions';
import { STANDARD_GST_RATES } from '@/lib/calculations/gst';
import { stageTable } from '@/lib/domain-packs/checkout';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { useDomain } from '@/context/DomainContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatCurrency, parseRupeesToPaise, toRupees, toPaise } from '@/lib/calculations/money';
import { sortBatchesFefo, getExpiryAlertLevel, formatScheduleHPrintText } from '@/lib/domain-packs/pharmacy-pack';
import { MedicineBatch, ScheduleHEntry, DiningTable, ElectronicJobCard, RunningOrder } from '@/types/models';
import { splitBillPaise, formatKotTicketText } from '@/lib/domain-packs/restaurant-pack';
import { isValidImei } from '@/lib/domain-packs/electronics-pack';
import { buildGarmentMatrix, GARMENT_SIZES } from '@/lib/domain-packs/garments-pack';
import { calculateCuttingWaste } from '@/lib/domain-packs/hardware-pack';
import { verifiedWeight } from '@/lib/domain-packs/supermarket-pack';
import { generateDailyAppointmentSlots, calculateStylistCommission } from '@/lib/domain-packs/salon-pack';
import { calculateLooseWeightPaise } from '@/lib/domain-packs/kirana-pack';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { AlertTriangle, CheckCircle2, ClipboardList, Layers, Printer, Scissors, Smartphone, Utensils } from 'lucide-react';

interface DomainToolsModalProps {
  isOpen: boolean;
  onClose: () => void;
  grandTotalPaise: number;
  cartItems: { productId?: number; name: string; quantity: number; unitPricePaise?: number; unit?: string; gstRate?: number; pricingType?: 'inclusive' | 'exclusive' }[];
  onScaleLabel?: (code: string) => boolean;
  onApplyQuickItem?: (name: string, priceRupees: number, qty: number, unit: string) => void;
  onLoadTableOrderToCart?: (order: RunningOrder) => void;
  onClearCartAfterSendToTable?: () => void;
}

export const DomainToolsModal: React.FC<DomainToolsModalProps> = ({
  isOpen,
  onClose,
  grandTotalPaise,
  cartItems,
  onScaleLabel,
  onApplyQuickItem,
  onLoadTableOrderToCart,
  onClearCartAfterSendToTable,
}) => {
  const { activePack } = useDomain();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();

  // Pharmacy states
  const batches = useLiveQuery<MedicineBatch[]>(() => (activePack.id === 'pharmacy-retail' ? db.medicineBatches.toArray() : Promise.resolve([])), [activePack.id]) || [];
  const scheduleH = useLiveQuery<ScheduleHEntry[]>(() => (activePack.id === 'pharmacy-retail' ? db.scheduleHRegister.reverse().toArray() : Promise.resolve([])), [activePack.id]) || [];
  const medicines = useLiveQuery(async () => activePack.id === 'pharmacy-retail'
    ? db.products.filter(product => !!product.isActive).toArray() : [], [activePack.id]) ?? [];
  const [batchProduct, setBatchProduct] = useState('');
  const [rxBatch, setRxBatch] = useState('');
  const [rxQuantity, setRxQuantity] = useState('1');
  const [batchNo, setBatchNo] = useState('');
  const [batchExpiry, setBatchExpiry] = useState('');
  const [batchQty, setBatchQty] = useState('');
  const [rxPatient, setRxPatient] = useState('');
  const [rxDoctor, setRxDoctor] = useState('');

  // Restaurant states
  const tables = useLiveQuery<DiningTable[]>(() => (activePack.id === 'restaurant-qsr' ? db.diningTables.toArray() : Promise.resolve([])), [activePack.id]) || [];
  const openOrders = useLiveQuery<RunningOrder[]>(() => (activePack.id === 'restaurant-qsr' ? db.runningOrders.where('status').anyOf(['open', 'billed']).toArray() : Promise.resolve([])), [activePack.id]) || [];
  const [splitWays, setSplitWays] = useState(2);
  const [kotTable, setKotTable] = useState('');
  const [kotText, setKotText] = useState('');

  // Electronics states
  const jobCards = useLiveQuery<ElectronicJobCard[]>(() => (activePack.id === 'electronics-mobile' ? db.jobCards.reverse().toArray() : Promise.resolve([])), [activePack.id]) || [];
  const [imeiInput, setImeiInput] = useState('');
  const [jobDevice, setJobDevice] = useState('');
  const [jobCustomer, setJobCustomer] = useState('');
  const [jobPhone, setJobPhone] = useState('');
  const [estimate, setEstimate] = useState('');
  const [jobQuery, setJobQuery] = useState('');
  const [includeDelivered, setIncludeDelivered] = useState(false);
  const jobStages: ElectronicJobCard['status'][] = ['received', 'in-progress', 'ready', 'delivered'];
  const [jobIssue, setJobIssue] = useState('');

  // Garments states
  const [garmentBaseSku, setGarmentBaseSku] = useState('');
  const [garmentColors, setGarmentColors] = useState('');
  const [garmentMrp, setGarmentMrp] = useState('');

  const [styleName, setStyleName] = useState('');
  const [category, setCategory] = useState('');
  const [sizes, setSizes] = useState<string[]>([]);
  const [sellingPrice, setSellingPrice] = useState('');
  const [rate, setRate] = useState('');
  const [creating, setCreating] = useState(false);
  const [count, setCount] = useState('1');
  const [quickName, setQuickName] = useState('');
  // Hardware states
  const [hwStockLen, setHwStockLen] = useState('');
  const [hwCutLen, setHwCutLen] = useState('');

  // Supermarket states
  const [scaleBarcode, setScaleBarcode] = useState('');

  // Salon states
  const [salonServiceTotal, setSalonServiceTotal] = useState(String(toRupees(grandTotalPaise)));
  const [salonCommPct, setSalonCommPct] = useState('');

  // Kirana states
  const [kiranaPricePerKg, setKiranaPricePerKg] = useState('');
  const [kiranaGrams, setKiranaGrams] = useState('');

  const slots = useLiveQuery(async () => {
    if (activePack.id !== 'salon-spa') return [];
    const staff = await db.salonStylists.filter(person => person.isActive).toArray();
    const appointments = await db.salonAppointments.where('date').equals(new Date().toLocaleDateString('sv-SE')).toArray();
    return generateDailyAppointmentSlots(staff.map(person => person.name), 9, 20)
      .filter(slot => !appointments.some(visit => visit.status !== 'cancelled' &&
        visit.slotTime === slot.slotTime && visit.stylistName === slot.stylistName));
  }, [activePack.id]);

  if (!isOpen) return null;

  const sortedBatches = sortBatchesFefo(batches);
  const splitParts = splitBillPaise(grandTotalPaise, Math.max(1, splitWays));
  const imeiValid = imeiInput.trim().length > 0 ? isValidImei(imeiInput.trim()) : null;
  const garmentVariants = buildGarmentMatrix(garmentBaseSku, sizes,
    garmentColors.split(',').map(s => s.trim()).filter(Boolean), 0);
  const sellingPricePaise = parseRupeesToPaise(sellingPrice || 0);
  const mrpPaise = parseRupeesToPaise(garmentMrp || 0);
  const ready = !!styleName.trim() && !!category.trim() && /[A-Z0-9]/i.test(garmentBaseSku) &&
    garmentVariants.length > 0 && sellingPricePaise > 0 && mrpPaise >= sellingPricePaise && rate !== '';
  const createVariants = async () => {
    if (!ready || creating || !canEditProductPrices(currentUser?.role)) return;
    setCreating(true);
    try {
      const keys = garmentVariants.map(v => v.sku);
      const saved = await db.transaction('rw', db.products, async () => {
        if (new Set(keys).size !== keys.length || await db.products.where('sku').anyOfIgnoreCase(keys).first() ||
            await db.products.where('barcode').anyOfIgnoreCase(keys).first()) return false;
        const now = new Date().toISOString();
        await db.products.bulkAdd(garmentVariants.map(({ sku, size, color }) => ({
          sku, name: [styleName.trim(), color, size].join(' · '), category: category.trim(),
          domainFields: {size, color}, unit: 'pcs', gstRate: Number(rate), pricingType: 'inclusive' as const,
          stockQuantity: 0, trackInventory: true, isActive: true, mrpPaise, mrp: toRupees(mrpPaise),
          sellingPricePaise, sellingPrice: toRupees(sellingPricePaise), createdAt: now, updatedAt: now,
        })));
        return true;
      });
      if (!saved) return showToast(tLang('matrix.conflict'), 'error');
      showToast(tLang('notice.product_added') + ' · ' + keys.length, 'success');
      onClose();
    } catch { showToast(tLang('common.error'), 'error'); }
    finally { setCreating(false); }
  };
  const hwWaste = calculateCuttingWaste(Number(hwStockLen), [{ length: Number(hwCutLen), count: Number(count) }]);
  const parsedScale = scaleBarcode.trim() ? verifiedWeight(scaleBarcode.trim()) : null;
  const salonSlots = slots ?? [];
  const salonCommissionPaise = calculateStylistCommission(
    parseRupeesToPaise(salonServiceTotal || 0),
    parseFloat(salonCommPct) || 0
  );
  const kiranaCalcPaise = calculateLooseWeightPaise(
    parseRupeesToPaise(kiranaPricePerKg || 0),
    parseFloat(kiranaGrams) || 0
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`${activePack.name} · ${tLang('ui.tools')}`} maxWidth="lg">
      <div className="space-y-4 text-xs">
        {activePack.id === 'pharmacy-retail' && (
          <div className="space-y-4">
            <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300">
              {tLang('ui.schedule_h_h1_compliance_verify_doctor_prescr')}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
              <select aria-label={tLang('product.name')} className="rounded-md border border-border bg-surface-raised p-2"
                value={batchProduct} onChange={e => setBatchProduct(e.target.value)}>
                <option value="">{tLang('product.name')}</option>
                {medicines.map(product => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
              </select>
              <Input label={tLang('service.batch')} value={batchNo} onChange={e => setBatchNo(e.target.value)} />
              <Input label={tLang('ui.expiry')} type="month" value={batchExpiry} onChange={e => setBatchExpiry(e.target.value)} />
              <Input label={tLang('product.stock')} type="number" min="0" step="any" value={batchQty} onChange={e => setBatchQty(e.target.value)} />
              <Button size="sm" onClick={async () => {
                  const product = medicines.find(item => String(item.id) === batchProduct);
                  const quantity = Number(batchQty);
                  if (!product?.id || !batchNo.trim() || !batchExpiry || !Number.isFinite(quantity) || quantity <= 0) {
                    showToast(tLang('common.error'), 'error');
                    return;
                  }
                  const saved = await db.transaction('rw', db.medicineBatches, async () => {
                    const exists = await db.medicineBatches.where('productId').equals(product.id!)
                      .filter(batch => batch.batchNumber === batchNo.trim()).first();
                    if (exists) return false;
                    await db.medicineBatches.add({
                      productId: product.id!, productName: product.name, batchNumber: batchNo.trim(),
                      expiryDate: batchExpiry, stockQuantity: quantity,
                      mrpPaise: product.mrpPaise ?? toPaise(product.mrp ?? product.sellingPrice),
                      purchaseRatePaise: product.costPricePaise ?? toPaise(product.costPrice ?? 0),
                      createdAt: new Date().toISOString(),
                    });
                    return true;
                  });
                  if (!saved) return showToast(tLang('service.changed'), 'warning');
                  setBatchNo(''); setBatchQty(''); setBatchExpiry('');
                  showToast(tLang('ui.batch_added_to_fefo_inventory'), 'success');
                }}
              >
                {tLang('ui.add_batch')}
              </Button>
            </div>

            <div>
              <h4 className="font-bold text-content mb-1.5">{tLang('ui.fefo_batch_priority')}{sortedBatches.length})</h4>
              {sortedBatches.length === 0 ? (
                <p className="text-neutral-500">{tLang('ui.no_batches_recorded_yet')}</p>
              ) : (
                <div className="max-h-40 overflow-y-auto divide-y divide-border border border-border rounded-lg">
                  {sortedBatches.map((b) => {
                    const alert = getExpiryAlertLevel(b.expiryDate);
                    return (
                      <div key={b.id} className="p-2 flex items-center justify-between">
                        <div>
                          <span className="font-semibold text-content">{b.productName} · {b.batchNumber}</span>
                          <span className="ml-2 text-neutral-500">{tLang('ui.exp')} {b.expiryDate}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded font-bold ${
                          alert.level === 'expired' || alert.level === 'critical_30'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            : alert.level === 'warning_60' || alert.level === 'notice_90'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}>
                          {alert.label} ({b.stockQuantity ?? b.qtyAvailable ?? 0})
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-border pt-3 space-y-2">
              <h4 className="font-bold text-content">{tLang('ui.schedule_h_h1_register_entry')}{scheduleH.length})</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                <select aria-label={tLang('service.batch')} className="rounded-md border border-border bg-surface-raised p-2"
                value={rxBatch} onChange={e => setRxBatch(e.target.value)}>
                <option value="">{tLang('service.batch')}</option>
                {sortedBatches.map(batch => <option key={batch.id} value={batch.id}
                  disabled={getExpiryAlertLevel(batch.expiryDate).level === 'expired'}>
                  {batch.productName} · {batch.batchNumber}
                </option>)}
              </select>
              <Input label={tLang('product.stock')} type="number" min="0" step="any" value={rxQuantity} onChange={e => setRxQuantity(e.target.value)} />
              <Input label={tLang('ui.patient_name')} value={rxPatient} onChange={(e) => setRxPatient(e.target.value)} />
                <Input label={tLang('ui.doctor_name')} value={rxDoctor} onChange={(e) => setRxDoctor(e.target.value)} />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const batch = batches.find(row => String(row.id) === rxBatch);
                    const medicine = medicines.find(row => row.id === batch?.productId);
                    if (!batch || !medicine || getExpiryAlertLevel(batch.expiryDate).level === 'expired' ||
                        !(Number(rxQuantity) > 0) || !rxPatient.trim() || !rxDoctor.trim()) {
                      showToast(tLang('ui.enter_patient_and_doctor_name'), 'error');
                      return;
                    }
                    await db.scheduleHRegister.add({
                      invoiceNumber: `RX-${Date.now().toString().slice(-5)}`,
                      date: new Date().toLocaleDateString('sv-SE'),
                      patientName: rxPatient.trim(),
                      doctorName: rxDoctor.trim(),
                      medicineName: medicine.name,
                      batchNumber: batch.batchNumber,
                      quantity: Number(rxQuantity),
                      unit: medicine.unit,
                      createdAt: new Date().toISOString(),
                    });
                    setRxPatient('');
                    setRxDoctor('');
                    showToast(tLang('ui.schedule_h_entry_logged'), 'success');
                  }}
                >
                  {tLang('ui.log_rx_entry')}
                </Button>
              </div>
              {scheduleH.length > 0 && (
                <pre className="p-2.5 rounded bg-surface-subtle text-[11px] overflow-x-auto max-h-32">
                  {formatScheduleHPrintText(scheduleH.slice(0, 10))}
                </pre>
              )}
            </div>
          </div>
        )}

        {activePack.id === 'restaurant-qsr' && (
          <div className="space-y-4">
            <div>
              <h4 className="font-bold text-content mb-2 flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5" />
                <span>{tLang('ui.dining_tables')}{tables.length})</span>
              </h4>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {tables.map((tbl) => {
                  const tableOrder = openOrders.find((o) => o.tableNumber === tbl.tableNumber);
                  return (
                    <div
                      key={tbl.id}
                      className={`p-2 rounded-lg border text-center font-semibold space-y-1.5 ${
                        tableOrder || tbl.status === 'occupied'
                          ? 'bg-amber-50 border-amber-400 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                          : 'bg-emerald-50 border-emerald-300 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setKotTable(tbl.tableNumber)}
                        className="w-full"
                      >
                        <div>{tbl.tableNumber}</div>
                        <div className="text-[10px] uppercase">{tableOrder ? `${tableOrder.items.length} items` : tbl.status}</div>
                      </button>
                      {cartItems.length > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            const nowIso = new Date().toISOString();
                            const mapped = cartItems.map((it, i) => ({
                              id: `ro-${Date.now()}-${i}`,
                              productId: it.productId || 0,
                              name: it.name,
                              quantity: it.quantity,
                              unitPricePaise: it.unitPricePaise || 0,
                              kotPrinted: false, priceRecordedInPaise: true,
                              unit: it.unit, gstRate: it.gstRate, pricingType: it.pricingType,
                            }));
                            if (!tbl.id) return;
                            const sent = await db.transaction('rw', db.runningOrders, db.diningTables, db.drafts, async () => {
                              const table = await db.diningTables.get(tbl.id!);
                              if (!table || table.status === 'billed') return false;
                              const id = table.activeOrderId || tableOrder?.id;
                              const order = id ? await db.runningOrders.get(id) : undefined;
                              if (order && order.status !== 'open') return false;
                              const activeOrderId = order?.id || await db.runningOrders.add({
                                tableNumber: table.tableNumber, status: 'open', items: mapped,
                                createdAt: nowIso, updatedAt: nowIso,
                              });
                              if (order?.id) await db.runningOrders.update(order.id, {
                                items: [...order.items, ...mapped], updatedAt: nowIso,
                              });
                              await db.diningTables.update(tbl.id!, { status: 'occupied', activeOrderId });
                              await db.drafts.delete('current_draft');
                              return true;
                            });
                            if (!sent) return showToast(tLang('service.changed'), 'warning');
                            setKotTable(tbl.tableNumber);
                            if (onClearCartAfterSendToTable) onClearCartAfterSendToTable();
                            showToast(`${tLang('notice.cart_sent_to_table')}: ${tbl.tableNumber}`, 'success');
                          }}
                          className="w-full py-0.5 rounded bg-brand-700 text-white text-[10px] hover:bg-brand-800"
                        >
                          {tLang('ui.send_cart')}
                        </button>
                      )}
                      {tableOrder && onLoadTableOrderToCart && (
                        <button
                          type="button"
                          onClick={async () => {
                            const result = await stageTable(tbl.id!, tableOrder.id!);
                            if (result !== 'billing') return showToast(tLang('service.' + result), 'warning');
                            onLoadTableOrderToCart(tableOrder);
                            onClose();
                          }}
                          className="w-full py-0.5 rounded bg-emerald-600 text-white text-[10px] hover:bg-emerald-700"
                        >
                          {tLang('ui.bill_table')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-border pt-3">
              <div className="space-y-2">
                <h4 className="font-bold text-content">{tLang('ui.generate_kot_ticket')}</h4>
                <Input label={tLang('ui.table_token_label')} value={kotTable} onChange={(e) => setKotTable(e.target.value)} />
                <Button
                  size="sm"
                  disabled={!cartItems.length || !kotTable.trim()}
                  onClick={async () => {
                    const items = cartItems.map(({ name, quantity }) => ({ name, quantity }));
                    const nowIso = new Date().toISOString();
                    try {
                      const ticketNum = await db.transaction('rw', db.kotTickets, async () => {
                        const previous = await db.kotTickets.orderBy('id').last();
                        const number = (previous?.ticketNumber ?? 0) + 1;
                        await db.kotTickets.add({
                          orderId: 0, tableNumber: kotTable.trim(), ticketNumber: number,
                          itemsJson: JSON.stringify(items), printedAt: nowIso, isReprint: false, stage: 'new',
                        });
                        return number;
                      });
                      setKotText(formatKotTicketText({
                        kotNumber: ticketNum, tableNumber: kotTable.trim(), orderType: 'dine-in',
                        timestamp: nowIso, roundNumber: 1, items,
                      }));
                    } catch {
                      showToast(tLang('common.error'), 'error');
                      return;
                    }
                    showToast(tLang('ui.kot_generated'), 'success');
                  }}
                >
                  <Printer className="w-3.5 h-3.5 mr-1" /> {tLang('ui.generate_kot')}
                </Button>
                {kotText && (
                  <pre className="p-2 rounded bg-surface-subtle text-[11px] overflow-x-auto">{kotText}</pre>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="font-bold text-content">{tLang('ui.split_current_bill')}{formatCurrency(grandTotalPaise)})</h4>
                <Input label={tLang('ui.number_of_ways')} type="number" min="1" max="20" value={splitWays} onChange={(e) => setSplitWays(Math.min(20, Math.max(1, parseInt(e.target.value, 10) || 1)))} />
                <div className="flex flex-wrap gap-1.5">
                  {splitParts.map((part, idx) => (
                    <span key={idx} className="px-2 py-1 rounded bg-surface-subtle font-semibold">
                      {tLang('ui.guest')} {idx + 1}: {formatCurrency(part)}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activePack.id === 'electronics-mobile' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <h4 className="font-bold text-content flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" />
                <span>{tLang('ui.imei_luhn_check')}</span>
              </h4>
              <Input label="IMEI" inputMode="numeric" maxLength={15} placeholder="356938035643809" value={imeiInput} onChange={(e) => setImeiInput(e.target.value)} />
              {imeiValid !== null && (
                <div className={`flex items-center gap-1.5 font-semibold ${imeiValid ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {imeiValid ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  <span>{imeiValid ? 'Valid IMEI checksum' : 'Invalid IMEI checksum'}</span>
                </div>
              )}
            </div>

            <div className="border-t border-border pt-3 space-y-2">
              <h4 className="font-bold text-content flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5" />
                <span>{tLang('repair.title')} ({jobCards.length})</span>
              </h4>
              <form className="grid gap-3 sm:grid-cols-2" onSubmit={async event => {
                event.preventDefault();
                const amount = parseRupeesToPaise(estimate);
                if (!jobCustomer.trim() || !jobDevice.trim() || !jobIssue.trim() ||
                    !Number.isSafeInteger(amount) || amount < 0 || imeiValid === false) {
                  showToast(tLang('common.error'), 'error');
                  return;
                }
                try {
                  const now = new Date().toISOString();
                  const jobNumber = 'JOB-' + Date.now().toString(36).toUpperCase();
                  await db.jobCards.add({
                    jobNumber, customerName: jobCustomer.trim(), customerPhone: jobPhone.trim(),
                    deviceModel: jobDevice.trim(), imeiOrSerial: imeiInput.trim(),
                    reportedIssue: jobIssue.trim(), estimatedCostPaise: amount,
                    status: 'received', createdAt: now, updatedAt: now,
                  });
                  setJobCustomer(''); setJobDevice(''); setJobPhone(''); setJobIssue('');
                  setEstimate(''); setImeiInput(''); setJobQuery('');
                  showToast(jobNumber + ' · ' + tLang('repair.received'), 'success');
                } catch { showToast(tLang('common.error'), 'error'); }
              }}>
                <Input required label={tLang('invoices.customer')} value={jobCustomer} onChange={e => setJobCustomer(e.target.value)} />
                <Input type="tel" autoComplete="tel" pattern="[+]?[0-9 ]{7,18}" label={tLang('customer.phone')}
                  value={jobPhone} onChange={e => setJobPhone(e.target.value)} />
                <Input required label={tLang('repair.device')} value={jobDevice} onChange={e => setJobDevice(e.target.value)} />
                <Input required type="number" min="0" step="0.01" inputMode="decimal" label={tLang('repair.estimate') + ' (₹)'}
                  value={estimate} onChange={e => setEstimate(e.target.value)} />
                <Input required label={tLang('repair.issue')} value={jobIssue} onChange={e => setJobIssue(e.target.value)} />
                <Button type="submit" size="sm" className="self-end">{tLang('repair.create')}</Button>
              </form>
              <div className="flex items-center gap-2 border-t border-border pt-3">
                <Input type="search" aria-label={tLang('common.search')} placeholder={tLang('common.search')}
                  value={jobQuery} onChange={e => setJobQuery(e.target.value)} />
                <label className="inline-flex gap-2"><input type="checkbox" checked={includeDelivered}
                  onChange={e => setIncludeDelivered(e.target.checked)} />{tLang('repair.delivered')}</label>
              </div>
              <ul className="divide-y divide-border">
                {jobCards.filter(job => (includeDelivered || job.status !== 'delivered') &&
                  [job.jobNumber, job.customerName, job.customerPhone, job.deviceModel, job.imeiOrSerial]
                    .join(' ').toLowerCase().includes(jobQuery.trim().toLowerCase())).map(job => {
                  const next = jobStages[jobStages.indexOf(job.status) + 1];
                  return <li key={job.id} className="flex flex-wrap justify-between gap-3 py-3">
                    <div className="min-w-0 break-words">
                      <strong>{job.deviceModel} · {job.customerName}</strong>
                      <p className="text-content-muted">{job.jobNumber} · {job.customerPhone} · {job.imeiOrSerial}</p>
                      <p>{job.reportedIssue}</p>
                    </div>
                    <div className="grid gap-1">
                      <span>{formatCurrency(job.estimatedCostPaise)} · {tLang('repair.' + job.status)}</span>
                      {next && <Button size="xs" variant="outline" onClick={async () => {
                        if (next === 'delivered' && !window.confirm(job.jobNumber + ' · ' + tLang('repair.delivered') + '?')) return;
                        const changed = await db.jobCards.where('id').equals(job.id!)
                          .and(row => row.status === job.status).modify({ status: next, updatedAt: new Date().toISOString() });
                        if (!changed) showToast(tLang('service.changed'), 'warning');
                      }}>{tLang('repair.' + next)}</Button>}
                    </div>
                  </li>;
                })}
              </ul>
            </div>
          </div>
        )}

        {activePack.id === 'garments-apparel' && (
          <div className="space-y-3">
            <h4 className="font-bold text-content flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>{tLang('ui.size_color_sku_matrix_generator')}</span>
            </h4>
            <div className="grid grid-cols-2 gap-3">
              <Input label={tLang('product.name')} value={styleName} onChange={e => setStyleName(e.target.value)} />
              <Input label={tLang('product.category')} value={category} onChange={e => setCategory(e.target.value)} />
              <Input label={tLang('ui.base_sku')} maxLength={40} value={garmentBaseSku} onChange={e => setGarmentBaseSku(e.target.value)} />
              <Input label={tLang('ui.colors_comma_separated')} maxLength={160} value={garmentColors} onChange={e => setGarmentColors(e.target.value)} />
              <Input label={tLang('ui.mrp')} type="number" min="0" step="0.01" value={garmentMrp} onChange={e => setGarmentMrp(e.target.value)} />
              <Input label={tLang('product.selling_price')} type="number" min="0" step="0.01" value={sellingPrice} onChange={e => setSellingPrice(e.target.value)} />
              <label className="col-span-2">{tLang('product.gst_rate')}
                <select className="ml-3 rounded-md border border-border bg-surface p-2" value={rate} onChange={e => setRate(e.target.value)}>
                  <option value="">—</option>
                  {STANDARD_GST_RATES.map(value => <option key={value} value={value}>{value}%</option>)}
                </select>
              </label>
            </div>
            <fieldset>
              <legend className="mb-2 font-medium">{tLang('catalog.size')}</legend>
              <div className="flex flex-wrap gap-1.5">
                {GARMENT_SIZES.map(size => <button key={size} type="button" aria-pressed={sizes.includes(size)}
                  className="h-10 min-w-10 rounded-md border border-border px-2 aria-pressed:bg-accent aria-pressed:text-accent-text"
                  onClick={() => setSizes(prev => prev.includes(size) ? prev.filter(s => s !== size) : [...prev, size])}>{size}</button>)}
              </div>
            </fieldset>
            {canEditProductPrices(currentUser?.role) && <Button fullWidth disabled={!ready || creating} onClick={createVariants}>
              {tLang('matrix.create')} · {garmentVariants.length}
            </Button>}
            <div className="max-h-48 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {garmentVariants.map((v, index) => (
                <div key={v.sku + index} className="p-2 rounded border border-border bg-surface-subtle">
                  <div className="font-mono font-bold text-content">{v.sku}</div>
                  <div className="text-neutral-500">{v.size} / {v.color} {tLang('ui.stock')} {v.stockQty}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activePack.id === 'hardware-electrical' && (
          <div className="space-y-3">
            <h4 className="font-bold text-content flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5" />
              <span>{tLang('ui.pipe_cable_plywood_cutting_waste_calculator')}</span>
            </h4>
            <div className="grid grid-cols-2 gap-3">
              <Input label={tLang('ui.stock_length_mtr_ft')} type="number" step="0.1" value={hwStockLen} onChange={(e) => setHwStockLen(e.target.value)} />
              <Input label={tLang('ui.cut_length_needed')} type="number" step="0.1" value={hwCutLen} onChange={(e) => setHwCutLen(e.target.value)} />
            </div>
            <Input type="number" min="1" step="1" label={tLang('cut.count')} value={count} onChange={e => setCount(e.target.value)} />
            {Number(hwStockLen) > 0 && Number(hwCutLen) > 0 && Number.isSafeInteger(Number(count)) && Number(count) > 0 &&
              (hwWaste.totalUsed > Number(hwStockLen) + 1e-9 ? <p role="alert">{tLang('cut.excess')}</p> :
              <div className="p-3 rounded-lg bg-surface-subtle font-semibold">
              {tLang('ui.remaining_offcut')} {hwWaste.remainingOffcut} {tLang('ui.units')}{hwWaste.wastePercentage}{tLang('ui.scrap')}
            </div>)}
          </div>
        )}

        {activePack.id === 'supermarket-mart' && (
          <div className="space-y-3">
            <h4 className="font-bold text-content">{tLang('ui.weighing_scale_ean_13_barcode_decoder_prefix')}</h4>
            <Input label={tLang('ui.scan_enter_13_digit_scale_barcode')} placeholder="2012345005006" value={scaleBarcode} onChange={(e) => setScaleBarcode(e.target.value)} />
            {parsedScale ? (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                {onScaleLabel && <Button size="sm" className="mb-2 w-full" onClick={() => {
                  if (onScaleLabel(scaleBarcode)) onClose();
                }}>{tLang('ui.add_to_bill')}</Button>}
                {tLang('ui.item_code')} <strong>{parsedScale.itemCode}</strong> {tLang('ui.weight')} <strong>{parsedScale.weightKg} kg</strong>
              </div>
            ) : scaleBarcode.trim() ? (
              <p className="text-rose-600">{tLang('ui.not_a_valid_13_digit_weighing_scale_barcode_m')}</p>
            ) : null}
          </div>
        )}

        {activePack.id === 'salon-spa' && (
          <div className="space-y-3">
            <h4 className="font-bold text-content">{tLang('ui.stylist_commission_daily_appointment_slots')}</h4>
            <div className="grid grid-cols-2 gap-3">
              <Input label={tLang('ui.service_total')} type="number" value={salonServiceTotal} onChange={(e) => setSalonServiceTotal(e.target.value)} />
              <Input label={tLang('ui.commission')} type="number" value={salonCommPct} onChange={(e) => setSalonCommPct(e.target.value)} />
            </div>
            <div className="p-2.5 rounded-lg bg-brand-50 dark:bg-brand-950/40 font-semibold">
              {tLang('ui.stylist_payout')} {formatCurrency(salonCommissionPaise)}
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
              {salonSlots.map((slot, idx) => (
                <span key={`${slot.stylistName}-${slot.slotTime}-${idx}`} className="px-2 py-1 rounded border border-border bg-surface-raised">
                  {slot.slotTime} ({slot.stylistName})
                </span>
              ))}
            </div>
          </div>
        )}

        {(activePack.id === 'kirana-general' || activePack.id === 'blank-custom') && (
          <div className="space-y-3">
            <h4 className="font-bold text-content">{tLang('ui.loose_weight_quick_item_calculator')}</h4>
            <Input label={tLang('product.name')} value={quickName} onChange={e => setQuickName(e.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <Input label={tLang('ui.rate_per_kg')} type="number" value={kiranaPricePerKg} onChange={(e) => setKiranaPricePerKg(e.target.value)} />
              <Input label={tLang('ui.weight_grams')} type="number" value={kiranaGrams} onChange={(e) => setKiranaGrams(e.target.value)} />
            </div>
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between">
              <span>{tLang('ui.payable_amount')} <strong>{formatCurrency(kiranaCalcPaise)}</strong></span>
              {onApplyQuickItem && (
                <Button
                  size="xs"
                  disabled={!quickName.trim() || !(Number(kiranaPricePerKg) > 0 && Number(kiranaGrams) > 0 && kiranaCalcPaise > 0)}
                  onClick={() => {
                    onApplyQuickItem(
                      quickName.trim() + ' (' + kiranaGrams + 'g)',
                      Number(kiranaPricePerKg),
                      Number(kiranaGrams) / 1000,
                      'kg'
                    );
                    onClose();
                  }}
                >
                  {tLang('ui.add_to_bill')}
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-border">
          <Button variant="outline" size="sm" onClick={onClose}>{tLang('btn.close')}</Button>
        </div>
      </div>
    </Modal>
  );
};
