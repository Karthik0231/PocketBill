import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { useDomain } from '@/context/DomainContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatCurrency, parseRupeesToPaise, toRupees } from '@/lib/calculations/money';
import { sortBatchesFefo, getExpiryAlertLevel, formatScheduleHPrintText } from '@/lib/domain-packs/pharmacy-pack';
import { MedicineBatch, ScheduleHEntry, DiningTable, ElectronicJobCard, RunningOrder } from '@/types/models';
import { splitBillPaise, formatKotTicketText } from '@/lib/domain-packs/restaurant-pack';
import { isValidImei } from '@/lib/domain-packs/electronics-pack';
import { buildGarmentMatrix, GARMENT_SIZES } from '@/lib/domain-packs/garments-pack';
import { calculateCuttingWaste } from '@/lib/domain-packs/hardware-pack';
import { parseScaleBarcode } from '@/lib/domain-packs/supermarket-pack';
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
  cartItems: { productId?: number; name: string; quantity: number; unitPricePaise?: number }[];
  onApplyQuickItem?: (name: string, priceRupees: number, qty: number, unit: string) => void;
  onLoadTableOrderToCart?: (order: RunningOrder) => void;
  onClearCartAfterSendToTable?: () => void;
}

export const DomainToolsModal: React.FC<DomainToolsModalProps> = ({
  isOpen,
  onClose,
  grandTotalPaise,
  cartItems,
  onApplyQuickItem,
  onLoadTableOrderToCart,
  onClearCartAfterSendToTable,
}) => {
  const { activePack } = useDomain();
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();

  // Pharmacy states
  const batches = useLiveQuery<MedicineBatch[]>(() => (activePack.id === 'pharmacy-retail' ? db.medicineBatches.toArray() : Promise.resolve([])), [activePack.id]) || [];
  const scheduleH = useLiveQuery<ScheduleHEntry[]>(() => (activePack.id === 'pharmacy-retail' ? db.scheduleHRegister.reverse().toArray() : Promise.resolve([])), [activePack.id]) || [];
  const [batchName, setBatchName] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [batchExpiry, setBatchExpiry] = useState('');
  const [batchQty, setBatchQty] = useState('10');
  const [rxPatient, setRxPatient] = useState('');
  const [rxDoctor, setRxDoctor] = useState('');

  // Restaurant states
  const tables = useLiveQuery<DiningTable[]>(() => (activePack.id === 'restaurant-qsr' ? db.diningTables.toArray() : Promise.resolve([])), [activePack.id]) || [];
  const openOrders = useLiveQuery<RunningOrder[]>(() => (activePack.id === 'restaurant-qsr' ? db.runningOrders.where('status').equals('open').toArray() : Promise.resolve([])), [activePack.id]) || [];
  const [splitWays, setSplitWays] = useState(2);
  const [kotTable, setKotTable] = useState('T1');
  const [kotText, setKotText] = useState('');

  // Electronics states
  const jobCards = useLiveQuery<ElectronicJobCard[]>(() => (activePack.id === 'electronics-mobile' ? db.jobCards.reverse().toArray() : Promise.resolve([])), [activePack.id]) || [];
  const [imeiInput, setImeiInput] = useState('');
  const [jobDevice, setJobDevice] = useState('');
  const [jobCustomer, setJobCustomer] = useState('');
  const [jobIssue, setJobIssue] = useState('');

  // Garments states
  const [garmentBaseSku, setGarmentBaseSku] = useState('SHIRT-OXF');
  const [garmentColors, setGarmentColors] = useState('White, Navy, Olive');
  const [garmentMrp, setGarmentMrp] = useState('799');

  // Hardware states
  const [hwStockLen, setHwStockLen] = useState('20');
  const [hwCutLen, setHwCutLen] = useState('6.5');

  // Supermarket states
  const [scaleBarcode, setScaleBarcode] = useState('');

  // Salon states
  const [salonServiceTotal, setSalonServiceTotal] = useState('1200');
  const [salonCommPct, setSalonCommPct] = useState('20');

  // Kirana states
  const [kiranaPricePerKg, setKiranaPricePerKg] = useState('64');
  const [kiranaGrams, setKiranaGrams] = useState('250');

  if (!isOpen) return null;

  const sortedBatches = sortBatchesFefo(batches);
  const splitParts = splitBillPaise(grandTotalPaise, Math.max(1, splitWays));
  const imeiValid = imeiInput.trim().length >= 14 ? isValidImei(imeiInput.trim()) : null;
  const garmentVariants = buildGarmentMatrix(
    garmentBaseSku.trim() || 'ITEM',
    GARMENT_SIZES.slice(1, 5),
    garmentColors.split(',').map((s) => s.trim()).filter(Boolean),
    10
  );
  const hwWaste = calculateCuttingWaste(parseFloat(hwStockLen) || 0, [{ length: parseFloat(hwCutLen) || 0, count: 1 }]);
  const parsedScale = scaleBarcode.trim() ? parseScaleBarcode(scaleBarcode.trim()) : null;
  const salonSlots = generateDailyAppointmentSlots(['Stylist A', 'Stylist B'], 10, 19);
  const salonCommissionPaise = calculateStylistCommission(
    parseRupeesToPaise(salonServiceTotal || 0),
    parseFloat(salonCommPct) || 0
  );
  const kiranaCalcPaise = calculateLooseWeightPaise(
    parseRupeesToPaise(kiranaPricePerKg || 0),
    parseFloat(kiranaGrams) || 0
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`${activePack.name} — Quick Tools`} maxWidth="lg">
      <div className="space-y-4 text-xs">
        {activePack.id === 'pharmacy-retail' && (
          <div className="space-y-4">
            <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300">
              Schedule H / H1 Compliance: Verify doctor prescription before dispensing scheduled drugs. Confirm statutory register format with your local drug authority.
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
              <Input label="Medicine / Product" placeholder="Paracetamol 650" value={batchName} onChange={(e) => setBatchName(e.target.value)} />
              <Input label="Batch No" placeholder="B-2026" value={batchNo} onChange={(e) => setBatchNo(e.target.value)} />
              <Input label="Expiry Date" type="date" value={batchExpiry} onChange={(e) => setBatchExpiry(e.target.value)} />
              <Button
                size="sm"
                onClick={async () => {
                  if (!batchNo.trim() || !batchExpiry) {
                    showToast('Enter batch number and expiry date', 'error');
                    return;
                  }
                  await db.medicineBatches.add({
                    productId: Date.now(),
                    productName: batchName.trim() || undefined,
                    batchNumber: batchNo.trim(),
                    expiryDate: batchExpiry,
                    stockQuantity: parseInt(batchQty, 10) || 10,
                    mrpPaise: 5000,
                    purchaseRatePaise: 3500,
                    createdAt: new Date().toISOString(),
                  });
                  setBatchNo('');
                  setBatchName('');
                  showToast('Batch added to FEFO inventory', 'success');
                }}
              >
                Add Batch
              </Button>
            </div>

            <div>
              <h4 className="font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">FEFO Batch Priority ({sortedBatches.length})</h4>
              {sortedBatches.length === 0 ? (
                <p className="text-neutral-500">No batches recorded yet.</p>
              ) : (
                <div className="max-h-40 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  {sortedBatches.map((b) => {
                    const alert = getExpiryAlertLevel(b.expiryDate);
                    return (
                      <div key={b.id} className="p-2 flex items-center justify-between">
                        <div>
                          <span className="font-semibold text-neutral-900 dark:text-neutral-100">Batch {b.batchNumber}</span>
                          <span className="ml-2 text-neutral-500">Exp: {b.expiryDate}</span>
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

            <div className="border-t border-neutral-200 dark:border-neutral-800 pt-3 space-y-2">
              <h4 className="font-bold text-neutral-800 dark:text-neutral-200">Schedule H / H1 Register Entry ({scheduleH.length})</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                <Input label="Patient Name" value={rxPatient} onChange={(e) => setRxPatient(e.target.value)} />
                <Input label="Doctor Name" value={rxDoctor} onChange={(e) => setRxDoctor(e.target.value)} />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    if (!rxPatient.trim() || !rxDoctor.trim()) {
                      showToast('Enter patient and doctor name', 'error');
                      return;
                    }
                    await db.scheduleHRegister.add({
                      invoiceNumber: `RX-${Date.now().toString().slice(-5)}`,
                      date: new Date().toISOString().split('T')[0],
                      patientName: rxPatient.trim(),
                      doctorName: rxDoctor.trim(),
                      medicineName: cartItems[0]?.name || 'Scheduled Drug',
                      batchNumber: sortedBatches[0]?.batchNumber || 'N/A',
                      quantity: cartItems[0]?.quantity || 1,
                      unit: 'strip',
                      createdAt: new Date().toISOString(),
                    });
                    setRxPatient('');
                    setRxDoctor('');
                    showToast('Schedule H entry logged', 'success');
                  }}
                >
                  Log Rx Entry
                </Button>
              </div>
              {scheduleH.length > 0 && (
                <pre className="p-2.5 rounded bg-neutral-100 dark:bg-neutral-800 text-[11px] overflow-x-auto max-h-32">
                  {formatScheduleHPrintText(scheduleH.slice(0, 10))}
                </pre>
              )}
            </div>
          </div>
        )}

        {activePack.id === 'restaurant-qsr' && (
          <div className="space-y-4">
            <div>
              <h4 className="font-bold text-neutral-800 dark:text-neutral-200 mb-2 flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5" />
                <span>Dining Tables ({tables.length})</span>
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
                              kotPrinted: false,
                            }));
                            if (tableOrder?.id) {
                              await db.runningOrders.update(tableOrder.id, {
                                items: [...tableOrder.items, ...mapped],
                                updatedAt: nowIso,
                              });
                            } else {
                              await db.runningOrders.add({
                                tableNumber: tbl.tableNumber,
                                status: 'open',
                                items: mapped,
                                createdAt: nowIso,
                                updatedAt: nowIso,
                              });
                            }
                            if (tbl.id) await db.diningTables.update(tbl.id, { status: 'occupied' });
                            setKotTable(tbl.tableNumber);
                            if (onClearCartAfterSendToTable) onClearCartAfterSendToTable();
                            showToast(`Sent cart to ${tbl.tableNumber}`, 'success');
                          }}
                          className="w-full py-0.5 rounded bg-brand-700 text-white text-[10px] hover:bg-brand-800"
                        >
                          + Send Cart
                        </button>
                      )}
                      {tableOrder && onLoadTableOrderToCart && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (tableOrder.id) await db.runningOrders.update(tableOrder.id, { status: 'billed', updatedAt: new Date().toISOString() });
                            if (tbl.id) await db.diningTables.update(tbl.id, { status: 'available' });
                            onLoadTableOrderToCart(tableOrder);
                            onClose();
                          }}
                          className="w-full py-0.5 rounded bg-emerald-600 text-white text-[10px] hover:bg-emerald-700"
                        >
                          Bill Table
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-neutral-200 dark:border-neutral-800 pt-3">
              <div className="space-y-2">
                <h4 className="font-bold text-neutral-800 dark:text-neutral-200">Generate KOT Ticket</h4>
                <Input label="Table / Token Label" value={kotTable} onChange={(e) => setKotTable(e.target.value)} />
                <Button
                  size="sm"
                  onClick={async () => {
                    const items = cartItems.length > 0 ? cartItems : [{ name: 'Sample Dish', quantity: 1 }];
                    const ticketNum = Date.now() % 10000;
                    const nowIso = new Date().toISOString();
                    const txt = formatKotTicketText({
                      kotNumber: ticketNum,
                      tableNumber: kotTable,
                      orderType: 'dine-in',
                      timestamp: nowIso,
                      stewardName: 'Counter',
                      roundNumber: 1,
                      items: items.map((it) => ({ name: it.name, quantity: it.quantity })),
                    });
                    setKotText(txt);
                    await db.kotTickets.add({
                      orderId: 0,
                      tableNumber: kotTable,
                      ticketNumber: ticketNum,
                      itemsJson: JSON.stringify(items),
                      printedAt: nowIso,
                      isReprint: false,
                    });
                    showToast('KOT generated', 'success');
                  }}
                >
                  <Printer className="w-3.5 h-3.5 mr-1" /> Generate KOT
                </Button>
                {kotText && (
                  <pre className="p-2 rounded bg-neutral-100 dark:bg-neutral-800 text-[11px] overflow-x-auto">{kotText}</pre>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="font-bold text-neutral-800 dark:text-neutral-200">Split Current Bill ({formatCurrency(grandTotalPaise)})</h4>
                <Input label="Number of Ways" type="number" min="1" max="20" value={splitWays} onChange={(e) => setSplitWays(parseInt(e.target.value, 10) || 1)} />
                <div className="flex flex-wrap gap-1.5">
                  {splitParts.map((part, idx) => (
                    <span key={idx} className="px-2 py-1 rounded bg-neutral-100 dark:bg-neutral-800 font-semibold">
                      Guest {idx + 1}: {formatCurrency(part)}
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
              <h4 className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" />
                <span>IMEI Luhn Check</span>
              </h4>
              <Input label="15-digit IMEI" placeholder="356938035643809" value={imeiInput} onChange={(e) => setImeiInput(e.target.value)} />
              {imeiValid !== null && (
                <div className={`flex items-center gap-1.5 font-semibold ${imeiValid ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {imeiValid ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  <span>{imeiValid ? 'Valid IMEI checksum' : 'Invalid IMEI checksum'}</span>
                </div>
              )}
            </div>

            <div className="border-t border-neutral-200 dark:border-neutral-800 pt-3 space-y-2">
              <h4 className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Repair Job Cards ({jobCards.length})</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                <Input label="Customer" value={jobCustomer} onChange={(e) => setJobCustomer(e.target.value)} />
                <Input label="Device Model" value={jobDevice} onChange={(e) => setJobDevice(e.target.value)} />
                <Input label="Issue" value={jobIssue} onChange={(e) => setJobIssue(e.target.value)} />
              </div>
              <Button
                size="sm"
                onClick={async () => {
                  if (!jobCustomer.trim() || !jobDevice.trim()) {
                    showToast('Enter customer and device model', 'error');
                    return;
                  }
                  await db.jobCards.add({
                    jobNumber: `JOB-${Date.now().toString().slice(-5)}`,
                    customerName: jobCustomer.trim(),
                    customerPhone: '',
                    deviceModel: jobDevice.trim(),
                    imeiOrSerial: imeiInput.trim() || 'N/A',
                    reportedIssue: jobIssue.trim() || 'General service',
                    estimatedCostPaise: 50000,
                    status: 'received',
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  });
                  setJobCustomer('');
                  setJobDevice('');
                  setJobIssue('');
                  showToast('Repair job card created', 'success');
                }}
              >
                Create Job Card
              </Button>
            </div>
          </div>
        )}

        {activePack.id === 'garments-apparel' && (
          <div className="space-y-3">
            <h4 className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>Size &amp; Color SKU Matrix Generator</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Input label="Base SKU" value={garmentBaseSku} onChange={(e) => setGarmentBaseSku(e.target.value)} />
              <Input label="Colors (comma-separated)" value={garmentColors} onChange={(e) => setGarmentColors(e.target.value)} />
              <Input label="MRP (₹)" type="number" value={garmentMrp} onChange={(e) => setGarmentMrp(e.target.value)} />
            </div>
            <div className="max-h-48 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {garmentVariants.map((v) => (
                <div key={v.sku} className="p-2 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-850">
                  <div className="font-mono font-bold text-neutral-900 dark:text-neutral-100">{v.sku}</div>
                  <div className="text-neutral-500">{v.size} / {v.color} • Stock: {v.stockQty}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activePack.id === 'hardware-electrical' && (
          <div className="space-y-3">
            <h4 className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5" />
              <span>Pipe / Cable / Plywood Cutting Waste Calculator</span>
            </h4>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Stock Length (mtr / ft)" type="number" step="0.1" value={hwStockLen} onChange={(e) => setHwStockLen(e.target.value)} />
              <Input label="Cut Length Needed" type="number" step="0.1" value={hwCutLen} onChange={(e) => setHwCutLen(e.target.value)} />
            </div>
            <div className="p-3 rounded-lg bg-neutral-100 dark:bg-neutral-800 font-semibold">
              Remaining Offcut: {hwWaste.remainingOffcut} units ({hwWaste.wastePercentage}% scrap)
            </div>
          </div>
        )}

        {activePack.id === 'supermarket-mart' && (
          <div className="space-y-3">
            <h4 className="font-bold text-neutral-800 dark:text-neutral-200">Weighing Scale EAN-13 Barcode Decoder (Prefix 20)</h4>
            <Input label="Scan / Enter 13-digit Scale Barcode" placeholder="2012345005000" value={scaleBarcode} onChange={(e) => setScaleBarcode(e.target.value)} />
            {parsedScale ? (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                Item Code: <strong>{parsedScale.itemCode}</strong> • Weight: <strong>{parsedScale.weightKg} kg</strong>
              </div>
            ) : scaleBarcode.trim() ? (
              <p className="text-rose-600">Not a valid 13-digit weighing scale barcode (must start with 20).</p>
            ) : null}
          </div>
        )}

        {activePack.id === 'salon-spa' && (
          <div className="space-y-3">
            <h4 className="font-bold text-neutral-800 dark:text-neutral-200">Stylist Commission &amp; Daily Appointment Slots</h4>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Service Total (₹)" type="number" value={salonServiceTotal} onChange={(e) => setSalonServiceTotal(e.target.value)} />
              <Input label="Commission (%)" type="number" value={salonCommPct} onChange={(e) => setSalonCommPct(e.target.value)} />
            </div>
            <div className="p-2.5 rounded-lg bg-brand-50 dark:bg-brand-950/40 font-semibold">
              Stylist Payout: {formatCurrency(salonCommissionPaise)}
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
              {salonSlots.map((slot, idx) => (
                <span key={`${slot.stylistName}-${slot.slotTime}-${idx}`} className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900">
                  {slot.slotTime} ({slot.stylistName})
                </span>
              ))}
            </div>
          </div>
        )}

        {(activePack.id === 'kirana-general' || activePack.id === 'blank-custom' || activePack.id === 'temple-trust') && (
          <div className="space-y-3">
            <h4 className="font-bold text-neutral-800 dark:text-neutral-200">Loose Weight &amp; Quick Item Calculator</h4>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Rate per Kg (₹)" type="number" value={kiranaPricePerKg} onChange={(e) => setKiranaPricePerKg(e.target.value)} />
              <Input label="Weight (grams)" type="number" value={kiranaGrams} onChange={(e) => setKiranaGrams(e.target.value)} />
            </div>
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between">
              <span>Payable Amount: <strong>{formatCurrency(kiranaCalcPaise)}</strong></span>
              {onApplyQuickItem && (
                <Button
                  size="xs"
                  onClick={() => {
                    onApplyQuickItem(
                      `Loose Item (${kiranaGrams}g)`,
                      toRupees(kiranaCalcPaise),
                      1,
                      'pkt'
                    );
                    onClose();
                  }}
                >
                  Add to Bill
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <Button variant="outline" size="sm" onClick={onClose}>{tLang('common.close')}</Button>
        </div>
      </div>
    </Modal>
  );
};
