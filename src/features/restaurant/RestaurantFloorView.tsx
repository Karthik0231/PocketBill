import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { DiningTable, RunningOrder, RunningOrderItem, Product } from '@/types/models';
import { formatCurrency } from '@/lib/calculations/money';
import { formatKotTicketText, splitBillPaise } from '@/lib/domain-packs/restaurant-pack';
import { printerService } from '@/lib/printing/printer-service';
import { EscPosBuilder } from '@/lib/printing/escpos';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/context/ToastContext';
import {
  UtensilsCrossed,
  Plus,
  Printer,
  Receipt,
  Users,
  Trash2,
  Search,
  CheckCircle2,
  Clock,
  Split,
  RefreshCw,
  Package,
} from 'lucide-react';

interface RestaurantFloorViewProps {
  onNavigate?: (view: 'billing') => void;
}

export const RestaurantFloorView: React.FC<RestaurantFloorViewProps> = ({ onNavigate }) => {
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();

  const tables = useLiveQuery(() => db.diningTables.orderBy('tableNumber').toArray(), []) || [];
  const orders = useLiveQuery(() => db.runningOrders.where('status').anyOf(['open', 'billed']).toArray(), []) || [];
  const kots = useLiveQuery(() => db.kotTickets.orderBy('id').reverse().limit(30).toArray(), []) || [];
  const products = useLiveQuery(() => db.products.where('isActive').equals(1).limit(200).toArray(), []) || [];

  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
  const [newTableNo, setNewTableNo] = useState('');
  const [newTableCap, setNewTableCap] = useState('4');
  const [menuSearch, setMenuSearch] = useState('');
  const [modifierInput, setModifierInput] = useState('');
  const [splitCount, setSplitCount] = useState(2);
  const [kotPreviewText, setKotPreviewText] = useState<string | null>(null);

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedTableId) || tables[0] || null,
    [tables, selectedTableId]
  );

  const activeOrder = useMemo(() => {
    if (!selectedTable) return null;
    if (selectedTable.activeOrderId) {
      return orders.find((o) => o.id === selectedTable.activeOrderId) || null;
    }
    return orders.find((o) => o.tableNumber === selectedTable.tableNumber && o.status !== 'settled') || null;
  }, [selectedTable, orders]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 24);
    return products
      .filter((p) => p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q))
      .slice(0, 24);
  }, [products, menuSearch]);

  const orderTotalPaise = useMemo(() => {
    if (!activeOrder) return 0;
    return activeOrder.items.reduce((sum, item) => sum + item.unitPricePaise * item.quantity, 0);
  }, [activeOrder]);

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const tableNumber = newTableNo.trim();
    if (!tableNumber) {
      showToast('Enter a table number (e.g. T1 or Parcel-1)', 'error');
      return;
    }
    const existing = tables.find((t) => t.tableNumber.toLowerCase() === tableNumber.toLowerCase());
    if (existing) {
      showToast(`Table ${tableNumber} already exists`, 'error');
      return;
    }
    const id = await db.diningTables.add({
      tableNumber,
      capacity: Math.max(1, parseInt(newTableCap, 10) || 4),
      status: 'available',
    });
    setSelectedTableId(Number(id));
    setNewTableNo('');
    showToast(`Added table ${tableNumber}`, 'success');
  };

  const ensureActiveOrder = async (table: DiningTable): Promise<RunningOrder> => {
    if (table.activeOrderId) {
      const existing = await db.runningOrders.get(table.activeOrderId);
      if (existing && existing.status !== 'settled') return existing;
    }
    const now = new Date().toISOString();
    const isParcel = table.tableNumber.toLowerCase().includes('parcel');
    const orderId = await db.runningOrders.add({
      tableNumber: table.tableNumber,
      status: 'open',
      items: [],
      isParcel,
      createdAt: now,
      updatedAt: now,
    });
    await db.diningTables.update(table.id!, {
      status: 'occupied',
      activeOrderId: Number(orderId),
      openedAt: now,
    });
    return (await db.runningOrders.get(Number(orderId)))!;
  };

  const handleAddItemToTable = async (product: Product) => {
    if (!selectedTable) {
      showToast('Select or add a table first', 'error');
      return;
    }
    const order = await ensureActiveOrder(selectedTable);
    const mod = modifierInput.trim();
    const nextItems: RunningOrderItem[] = [...order.items];
    const existingIdx = nextItems.findIndex(
      (i) => i.productId === product.id && !i.kotPrinted && (i.modifiers?.join(',') || '') === mod
    );
    if (existingIdx >= 0) {
      nextItems[existingIdx] = {
        ...nextItems[existingIdx],
        quantity: nextItems[existingIdx].quantity + 1,
      };
    } else {
      nextItems.push({
        id: `ro-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: product.id!,
        name: product.name,
        quantity: 1,
        unitPricePaise: product.sellingPrice,
        modifiers: mod ? [mod] : undefined,
        kotPrinted: false,
      });
    }
    await db.runningOrders.update(order.id!, {
      items: nextItems,
      updatedAt: new Date().toISOString(),
    });
    if (mod) setModifierInput('');
  };

  const handleUpdateQty = async (itemId: string, delta: number) => {
    if (!activeOrder) return;
    const nextItems = activeOrder.items
      .map((i) => (i.id === itemId ? { ...i, quantity: i.quantity + delta } : i))
      .filter((i) => i.quantity > 0);
    await db.runningOrders.update(activeOrder.id!, {
      items: nextItems,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleFireKot = async (isReprint = false) => {
    if (!selectedTable || !activeOrder || activeOrder.items.length === 0) {
      showToast('Add items to the table before firing KOT', 'error');
      return;
    }
    const itemsToPrint = isReprint
      ? activeOrder.items
      : activeOrder.items.filter((i) => !i.kotPrinted);

    if (itemsToPrint.length === 0) {
      showToast('No new unprinted items. Use Reprint KOT if needed.', 'info');
      return;
    }

    const ticketNumber = kots.length > 0 ? Math.max(...kots.map((k) => k.ticketNumber)) + 1 : 1;
    const now = new Date().toISOString();

    await db.kotTickets.add({
      orderId: activeOrder.id!,
      tableNumber: selectedTable.tableNumber,
      ticketNumber,
      itemsJson: JSON.stringify(
        itemsToPrint.map((i) => ({ name: i.name, quantity: i.quantity, modifiers: i.modifiers }))
      ),
      printedAt: now,
      isReprint,
    });

    if (!isReprint) {
      const updatedItems = activeOrder.items.map((i) => ({ ...i, kotPrinted: true }));
      await db.runningOrders.update(activeOrder.id!, {
        items: updatedItems,
        updatedAt: now,
      });
    }

    const formatted = formatKotTicketText({
      kotNumber: ticketNumber,
      tableNumber: selectedTable.tableNumber,
      timestamp: now,
      orderType: activeOrder.isParcel ? 'takeaway' : 'dine-in',
      items: itemsToPrint.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        notes: i.modifiers?.join(', '),
      })),
    });
    setKotPreviewText(formatted);
    if (printerService.getStatus() === 'connected') {
      try {
        const bytes = new EscPosBuilder().init().text(formatted).feed(3).cut().toBytes();
        const sent = await printerService.sendRawBytes(bytes);
        if (sent) {
          showToast(`KOT #${ticketNumber} printed to thermal printer`, 'success');
          return;
        }
      } catch (err: any) {
        showToast(`KOT saved, printer error: ${err?.message || err}`, 'error');
        return;
      }
    }
    showToast(`KOT #${ticketNumber} ${isReprint ? 'reprinted' : 'sent to kitchen'} (preview ready)`, 'success');
  };

  const handleBillTable = async () => {
    if (!selectedTable || !activeOrder || activeOrder.items.length === 0) {
      showToast('No items on this table to bill', 'error');
      return;
    }
    const allProducts = await db.products.toArray();
    const productMap = new Map(allProducts.map((p) => [p.id, p]));

    await db.drafts.put({
      id: 'current_draft',
      savedAt: new Date().toISOString(),
      data: {
        billItems: activeOrder.items.map((it) => {
          const prod = productMap.get(it.productId);
          return {
            id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            productId: it.productId,
            name: it.name,
            sku: prod?.sku || '',
            hsnSac: prod?.hsnSac || '',
            unit: prod?.unit || 'plate',
            quantity: it.quantity,
            unitPrice: it.unitPricePaise,
            pricingType: prod?.pricingType || 'exclusive',
            discountType: 'percentage',
            discountValue: 0,
            gstRate: prod?.gstRate ?? 5,
          };
        }),
        selectedCustomer: null,
        notes: `Table: ${selectedTable.tableNumber}`,
      },
    });

    await db.runningOrders.update(activeOrder.id!, {
      status: 'billed',
      updatedAt: new Date().toISOString(),
    });
    await db.diningTables.update(selectedTable.id!, { status: 'billed' });

    window.dispatchEvent(new CustomEvent('pocketbill:draft-updated'));
    showToast(`Loaded ${selectedTable.tableNumber} into POS billing`, 'success');
    onNavigate?.('billing');
  };

  const handleReleaseTable = async () => {
    if (!selectedTable) return;
    if (activeOrder?.id) {
      await db.runningOrders.update(activeOrder.id, {
        status: 'settled',
        updatedAt: new Date().toISOString(),
      });
    }
    await db.diningTables.update(selectedTable.id!, {
      status: 'available',
      activeOrderId: undefined,
      openedAt: undefined,
    });
    showToast(`Table ${selectedTable.tableNumber} marked available`, 'success');
  };

  const splitShares = useMemo(
    () => splitBillPaise(orderTotalPaise, splitCount),
    [orderTotalPaise, splitCount]
  );

  return (
    <div className="h-full overflow-y-auto bg-neutral-50 dark:bg-neutral-950 p-4 md:p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-50 flex items-center gap-2">
            <UtensilsCrossed className="w-5 h-5 text-brand-600" />
            <span>{tLang('restaurant.title')}</span>
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {tLang('restaurant.subtitle')}
          </p>
        </div>

        <form onSubmit={handleAddTable} className="flex items-center gap-2">
          <Input
            value={newTableNo}
            onChange={(e) => setNewTableNo(e.target.value)}
            placeholder="Table e.g. T1 or Parcel-1"
            className="w-40"
          />
          <Input
            type="number"
            min={1}
            max={30}
            value={newTableCap}
            onChange={(e) => setNewTableCap(e.target.value)}
            placeholder="Seats"
            className="w-20"
          />
          <Button type="submit" size="sm" className="gap-1.5">
            <Plus className="w-4 h-4" />
            <span>{tLang('restaurant.add_table')}</span>
          </Button>
        </form>
      </div>

      {/* Floor Plan Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        {tables.length === 0 ? (
          <div className="col-span-full p-8 text-center rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 text-sm text-neutral-500">
            No tables configured yet. Add your first table (e.g. T1, T2, Parcel-1) above.
          </div>
        ) : (
          tables.map((table) => {
            const isSelected = selectedTable?.id === table.id;
            const tableOrder = orders.find(
              (o) => o.id === table.activeOrderId || (o.tableNumber === table.tableNumber && o.status !== 'settled')
            );
            const tableTotal = tableOrder
              ? tableOrder.items.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0)
              : 0;
            const statusColor =
              table.status === 'occupied'
                ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-700'
                : table.status === 'billed'
                ? 'border-blue-400 bg-blue-50 dark:bg-blue-950/30 dark:border-blue-700'
                : 'border-emerald-300 bg-white dark:bg-neutral-900 dark:border-emerald-800';

            return (
              <button
                key={table.id}
                type="button"
                onClick={() => setSelectedTableId(table.id!)}
                className={`p-3.5 rounded-xl border text-left transition-all ${statusColor} ${
                  isSelected ? 'ring-2 ring-brand-600 shadow-sm' : 'hover:shadow-sm'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100 flex items-center gap-1">
                    {table.tableNumber.toLowerCase().includes('parcel') && <Package className="w-3.5 h-3.5" />}
                    {table.tableNumber}
                  </span>
                  <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                    {table.status}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="flex items-center gap-1">
                    <Users className="w-3 h-3" /> {table.capacity}
                  </span>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    {tableTotal > 0 ? formatCurrency(tableTotal) : 'Empty'}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Selected Table Order Workspace */}
      {selectedTable && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Menu Quick-Add */}
          <div className="lg:col-span-7 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Search menu items..."
                  className="pl-9"
                />
              </div>
              <Input
                value={modifierInput}
                onChange={(e) => setModifierInput(e.target.value)}
                placeholder="Kitchen note (e.g. Less spicy)"
                className="sm:w-52"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-80 overflow-y-auto">
              {filteredMenu.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleAddItemToTable(item)}
                  className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-brand-500 bg-neutral-50 dark:bg-neutral-950 text-left transition-colors"
                >
                  <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                    {item.name}
                  </div>
                  <div className="text-xs font-bold text-brand-600 mt-1">
                    {formatCurrency(item.sellingPrice)}
                  </div>
                </button>
              ))}
              {filteredMenu.length === 0 && (
                <div className="col-span-full py-6 text-center text-xs text-neutral-500">
                  No menu items found. Add items in Products first.
                </div>
              )}
            </div>
          </div>

          {/* Right: Running Order & KOT Actions */}
          <div className="lg:col-span-5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
                <div>
                  <h2 className="font-bold text-base text-neutral-900 dark:text-neutral-100">
                    {selectedTable.tableNumber} Order
                  </h2>
                  <span className="text-[11px] text-neutral-500">
                    Status: {selectedTable.status}
                  </span>
                </div>
                {selectedTable.status !== 'available' && (
                  <Button variant="ghost" size="sm" onClick={handleReleaseTable} className="gap-1 text-xs">
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{tLang('restaurant.clear_table')}</span>
                  </Button>
                )}
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {!activeOrder || activeOrder.items.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-6 text-center">
                    Tap menu items on the left to add to {selectedTable.tableNumber}.
                  </p>
                ) : (
                  activeOrder.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate flex items-center gap-1.5">
                          <span>{item.name}</span>
                          {item.kotPrinted ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 text-amber-500 shrink-0" />
                          )}
                        </div>
                        {item.modifiers && item.modifiers.length > 0 && (
                          <div className="text-[10px] text-amber-600 dark:text-amber-400">
                            Note: {item.modifiers.join(', ')}
                          </div>
                        )}
                        <div className="text-[11px] text-neutral-500">
                          {formatCurrency(item.unitPricePaise)} x {item.quantity} ={' '}
                          <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                            {formatCurrency(item.unitPricePaise * item.quantity)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleUpdateQty(item.id, -1)}
                          className="h-7 w-7 p-0"
                        >
                          -
                        </Button>
                        <span className="w-6 text-center text-xs font-bold">{item.quantity}</span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleUpdateQty(item.id, 1)}
                          className="h-7 w-7 p-0"
                        >
                          +
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleUpdateQty(item.id, -item.quantity)}
                          className="h-7 w-7 p-0 text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="border-t border-neutral-200 dark:border-neutral-800 pt-3 space-y-3">
              <div className="flex items-center justify-between text-sm font-bold text-neutral-900 dark:text-neutral-100">
                <span>{tLang('restaurant.running_total')}</span>
                <span>{formatCurrency(orderTotalPaise)}</span>
              </div>

              {orderTotalPaise > 0 && (
                <div className="flex items-center justify-between text-xs bg-neutral-50 dark:bg-neutral-950 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800">
                  <span className="flex items-center gap-1 text-neutral-600 dark:text-neutral-400">
                    <Split className="w-3.5 h-3.5" />
                    {tLang('restaurant.split_by')}
                    <input
                      type="number"
                      min={2}
                      max={20}
                      value={splitCount}
                      onChange={(e) => setSplitCount(Math.max(2, parseInt(e.target.value, 10) || 2))}
                      className="w-10 px-1 py-0.5 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900 text-center"
                    />
                  </span>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    {formatCurrency(splitShares[0] || 0)} {tLang('restaurant.per_guest')}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={() => handleFireKot(false)} className="gap-1.5">
                  <Printer className="w-4 h-4" />
                  <span>{tLang('restaurant.fire_kot')}</span>
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleFireKot(true)} className="gap-1.5">
                  <Printer className="w-4 h-4" />
                  <span>{tLang('restaurant.reprint_kot')}</span>
                </Button>
              </div>

              <Button
                variant="primary"
                fullWidth
                onClick={handleBillTable}
                className="gap-1.5"
              >
                <Receipt className="w-4 h-4" />
                <span>{tLang('restaurant.bill_table')}</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {kotPreviewText && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-neutral-600 dark:text-neutral-400">
              Latest KOT Thermal Preview
            </span>
            <Button variant="ghost" size="sm" onClick={() => setKotPreviewText(null)}>
              Close
            </Button>
          </div>
          <pre className="text-xs font-mono bg-neutral-100 dark:bg-neutral-950 p-3 rounded-lg overflow-x-auto text-neutral-900 dark:text-neutral-100">
            {kotPreviewText}
          </pre>
        </div>
      )}
    </div>
  );
};
