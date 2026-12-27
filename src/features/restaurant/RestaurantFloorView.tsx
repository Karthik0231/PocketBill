import { KitchenBoard } from './KitchenBoard';
import { createSearchMatcher } from '@/lib/utils/transliteration';
import { pricePaise, orderPrice, stageTable, moveTableOrder } from '@/lib/domain-packs/checkout';
import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { DiningTable, RunningOrder, RunningOrderItem, Product } from '@/types/models';
import { formatCurrency } from '@/lib/calculations/money';
import { type KotTicket, formatKotTicketText, splitBillPaise } from '@/lib/domain-packs/restaurant-pack';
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

  const products = useLiveQuery(() => db.products.filter(product => !!product.isActive).toArray(), []) || [];

  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
  const [targetId, setTargetId] = useState('');
  const [newTableNo, setNewTableNo] = useState('');
  const [newTableCap, setNewTableCap] = useState('4');
  const [menuSearch, setMenuSearch] = useState('');
  const [modifierInput, setModifierInput] = useState('');
  const [splitCount, setSplitCount] = useState(2);
  const [previewTicket, setPreviewTicket] = useState<KotTicket | null>(null);
  const kotPreviewText = previewTicket && formatKotTicketText(previewTicket, tLang);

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

  const [category, setCategory] = useState('');
  const [menuPage, setMenuPage] = useState(0);
  const categories = useMemo(() => Array.from(new Set(products.map(p => p.category).filter(Boolean))).sort(), [products]);
  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    const matches = createSearchMatcher(q);
    return products.filter(p => (!category || p.category === category) &&
      (!q || matches(p.name) || matches(p.category || '') || p.barcode?.includes(q) || p.sku?.toLowerCase().includes(q)));
  }, [products, menuSearch, category]);
  const pageSize = 24;
  const pageCount = Math.max(1, Math.ceil(filteredMenu.length / pageSize));
  const page = Math.min(menuPage, pageCount - 1);


  const orderTotalPaise = useMemo(() => {
    if (!activeOrder) return 0;
    return activeOrder.items.reduce((sum, item) => sum + orderPrice(item) * item.quantity, 0);
  }, [activeOrder]);

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const tableNumber = newTableNo.trim();
    if (!tableNumber) {
      showToast(tLang('ui.enter_a_table_number_e_g_t1_or_parcel_1'), 'error');
      return;
    }
    const id = await db.transaction('rw', db.diningTables, async () => {
      if (await db.diningTables.where('tableNumber').equalsIgnoreCase(tableNumber).first()) return null;
      return db.diningTables.add({
        tableNumber,
        capacity: Math.max(1, parseInt(newTableCap, 10) || 4),
        status: 'available',
      });
    });
    if (id == null) {
      showToast(`${tLang('notice.table_already_exists')}: ${tableNumber}`, 'error');
      return;
    }
    setSelectedTableId(Number(id));
    setNewTableNo('');
    showToast(`${tLang('notice.table_added')}: ${tableNumber}`, 'success');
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
      showToast(tLang('ui.select_or_add_a_table_first'), 'error');
      return;
    }
    await db.transaction('rw', db.diningTables, db.runningOrders, async () => {
      const table = await db.diningTables.get(selectedTable.id!);
      if (!table) return;
      const order = await ensureActiveOrder(table);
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
          unitPricePaise: pricePaise(product),
          priceRecordedInPaise: true,
          modifiers: mod ? [mod] : undefined,
          kotPrinted: false,
        });
      }
      await db.runningOrders.update(order.id!, {
        items: nextItems,
        updatedAt: new Date().toISOString(),
      });
    });
    if (modifierInput) setModifierInput('');
  };

  const handleUpdateQty = async (itemId: string, delta: number) => {
    if (!activeOrder) return;
    const target = activeOrder.items.find(item => item.id === itemId);
    if (!target) return;
    if (target.kotPrinted && delta < 0 && !window.confirm(tLang('form.discard'))) return;
    await db.transaction('rw', db.runningOrders, db.kotTickets, async () => {
      const latest = await db.runningOrders.get(activeOrder.id!);
      if (!latest || latest.status === 'settled') return;
      const line = latest.items.find(item => item.id === itemId);
      if (!line || line.quantity !== target.quantity || line.kotPrinted !== target.kotPrinted) {
        showToast(tLang('service.changed'), 'warning');
        return;
      }
      const now = new Date().toISOString();
      if (line.kotPrinted && delta > 0) {
        await db.runningOrders.update(activeOrder.id!, {
          items: [...latest.items, { ...line, id: crypto.randomUUID(), quantity: delta, kotPrinted: false }],
          updatedAt: now,
        });
        return;
      }
      if (line.kotPrinted && delta < 0) {
        const previous = await db.kotTickets.orderBy('id').last();
        await db.kotTickets.add({
          orderId: latest.id!, tableNumber: latest.tableNumber, ticketNumber: (previous?.ticketNumber ?? 0) + 1,
          stage: 'new', isReprint: false, printedAt: now, isCancellation: true,
          itemsJson: JSON.stringify([{ name: line.name, quantity: -delta, modifiers: line.modifiers }]),
        });
      }
      const nextItems = latest.items
        .map((i) => (i.id === itemId ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0);
      await db.runningOrders.update(activeOrder.id!, {
        items: nextItems,
        updatedAt: new Date().toISOString(),
      });
    });
  };

  const handleFireKot = async (isReprint = false) => {
    if (!selectedTable || !activeOrder || activeOrder.items.length === 0) {
      showToast(tLang('ui.add_items_to_the_table_before_firing_kot'), 'error');
      return;
    }
    const itemsToPrint = isReprint
      ? activeOrder.items
      : activeOrder.items.filter((i) => !i.kotPrinted);

    if (itemsToPrint.length === 0) {
      showToast(tLang('ui.no_new_unprinted_items_use_reprint_kot_if_nee'), 'info');
      return;
    }

    const now = new Date().toISOString();
    const ticketNumber = await db.transaction('rw', db.runningOrders, db.kotTickets, async () => {
      const current = await db.runningOrders.get(activeOrder.id!);
      if (!current || current.status === 'settled' || current.updatedAt !== activeOrder.updatedAt ||
          (!isReprint && current.items.filter(item => !item.kotPrinted).length !== itemsToPrint.length)) return null;
      const last = await db.kotTickets.orderBy('id').last();
      const ticketNumber = (last?.ticketNumber ?? 0) + 1;
      await db.kotTickets.add({
        orderId: activeOrder.id!,
        tableNumber: selectedTable.tableNumber,
        ticketNumber,
        itemsJson: JSON.stringify(
          itemsToPrint.map((i) => ({ name: i.name, quantity: i.quantity, modifiers: i.modifiers }))
        ),
        printedAt: now,
        isReprint,
        stage: isReprint ? undefined : 'new',
      });

      if (!isReprint) {
        const updatedItems = activeOrder.items.map((i) => ({ ...i, kotPrinted: true }));
        await db.runningOrders.update(activeOrder.id!, {
          items: updatedItems, updatedAt: now,

        });
      }

      return ticketNumber;
    });
    if (!ticketNumber) return showToast(tLang('service.changed'), 'warning');
    const ticket: KotTicket = {
      kotNumber: ticketNumber,
      tableNumber: selectedTable.tableNumber,
      timestamp: now,
      orderType: activeOrder.isParcel ? 'takeaway' : 'dine-in',
      items: itemsToPrint.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        notes: i.modifiers?.join(', '),
      })),
    };
    setPreviewTicket(ticket);
    if (printerService.getStatus() === 'connected') {
      try {
        const bytes = new EscPosBuilder().init().text(formatKotTicketText(ticket)).feed(3).cut().toBytes();
        const sent = await printerService.sendRawBytes(bytes);
        if (!sent) {
          showToast(tLang('notice.kitchen_ticket_saved_but_printing_failed'), 'error');
          return;
        }
        showToast(`${tLang('notice.kitchen_ticket_printed')}: ${ticketNumber}`, 'success');
        return;
      } catch (err: any) {
        showToast(`${tLang('notice.kitchen_ticket_saved_but_printing_failed')}: ${err?.message || err}`, 'error');
        return;
      }
    }
    showToast(`${tLang('notice.kitchen_ticket_preview_ready')}: ${ticketNumber}`, 'info');
  };

  const handleBillTable = async () => {
    if (!selectedTable || !activeOrder || activeOrder.items.length === 0) {
      showToast(tLang('ui.no_items_on_this_table_to_bill'), 'error');
      return;
    }
    try {
      const result = await stageTable(selectedTable.id!, activeOrder.id!);
      if (result !== 'billing') {
        showToast(tLang('service.' + result), 'warning');
        return;
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : tLang('common.error'), 'error');
      return;
    }
    window.dispatchEvent(new CustomEvent('pocketbill:draft-updated'));
    showToast(`${tLang('notice.table_loaded_for_billing')}: ${selectedTable.tableNumber}`, 'success');
    onNavigate?.('billing');
  };

  const target = tables.find(table => table.id === Number(targetId) && table.id !== selectedTable?.id && table.status !== 'billed');
  const moveLabel = tLang(target?.activeOrderId ? 'kitchen.merge' : 'kitchen.move');
  const move = async () => {
    if (!target?.id || !selectedTable?.id || !activeOrder?.id) return;
    if (!window.confirm(moveLabel + ' · ' + selectedTable.tableNumber + ' → ' + target.tableNumber + '?')) return;
    try {
      const moved = await moveTableOrder(selectedTable.id, target.id, activeOrder.id, activeOrder.updatedAt, target.activeOrderId);
      setTargetId('');
      if (!moved) return showToast(tLang('service.changed'), 'warning');
      setSelectedTableId(target.id);
      showToast(moveLabel + ' · ' + target.tableNumber, 'success');
    } catch { showToast(tLang('common.error'), 'error'); }
  };

  const handleReleaseTable = async () => {
    if (!selectedTable) return;
    if (activeOrder?.items.length && !window.confirm(tLang('form.discard'))) return;
    const released = await db.transaction('rw', db.runningOrders, db.diningTables, db.kotTickets, async () => {
      const table = await db.diningTables.get(selectedTable.id!);
      if (!table || table.activeOrderId !== activeOrder?.id) return false;
      if (activeOrder?.id) {
        const current = await db.runningOrders.get(activeOrder.id);
        if (!current || current.updatedAt !== activeOrder.updatedAt) return false;
        await db.kotTickets.where('orderId').equals(activeOrder.id)
          .filter(ticket => !!ticket.stage && ticket.stage !== 'served' && ticket.stage !== 'cancelled')
          .modify({ stage: 'cancelled', stageChangedAt: new Date().toISOString() });
        await db.runningOrders.update(activeOrder.id, { status: 'settled', updatedAt: new Date().toISOString() });
      }
      await db.diningTables.update(selectedTable.id!, {
        status: 'available', activeOrderId: undefined, openedAt: undefined,
      });
      return true;
    });
    if (!released) return showToast(tLang('service.changed'), 'warning');
    showToast(`${tLang('notice.table_available')}: ${selectedTable.tableNumber}`, 'success');
  };

  const splitShares = useMemo(
    () => splitBillPaise(orderTotalPaise, splitCount),
    [orderTotalPaise, splitCount]
  );

  return (
    <div className="pb-page">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-content tracking-tight flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent/10 text-accent flex items-center justify-center shrink-0">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <span>{tLang('restaurant.title')}</span>
          </h1>
          <p className="text-xs text-content-muted mt-1">
            {tLang('restaurant.subtitle')}
          </p>
        </div>

        <KitchenBoard />
        <form onSubmit={handleAddTable} className="floor-setup">
          <Input
            required aria-label={tLang('customers.table_view')} value={newTableNo}
            onChange={(e) => setNewTableNo(e.target.value)}
            placeholder={tLang('ui.table_e_g_t1_or_parcel_1')}
            className="w-40"
          />
          <Input
            type="number"
            min={1}
            max={30}
            required aria-label={tLang('ui.seats')} step={1} value={newTableCap}
            onChange={(e) => setNewTableCap(e.target.value)}
            placeholder={tLang('ui.seats')}
            className="w-20"
          />
          <Button type="submit" size="sm" className="gap-1.5">
            <Plus className="w-4 h-4" />
            <span>{tLang('restaurant.add_table')}</span>
          </Button>
        </form>
      </div>

      {/* Floor Plan Grid */}
      <div className="floor-plan">
        {tables.length === 0 ? (
          <div className="col-span-full p-8 text-center rounded-xl border border-dashed border-border-strong text-sm text-neutral-500">
            {tLang('ui.no_tables_configured_yet_add_your_first_table')}
          </div>
        ) : (
          tables.map((table) => {
            const isSelected = selectedTable?.id === table.id;
            const tableOrder = orders.find(
              (o) => o.id === table.activeOrderId || (o.tableNumber === table.tableNumber && o.status !== 'settled')
            );
            const tableTotal = tableOrder
              ? tableOrder.items.reduce((s, i) => s + orderPrice(i) * i.quantity, 0)
              : 0;
            const statusColor =
              table.status === 'occupied'
                ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-700'
                : table.status === 'billed'
                ? 'border-blue-400 bg-blue-50 dark:bg-blue-950/30 dark:border-blue-700'
                : 'border-emerald-300 bg-surface-raised dark:border-emerald-800';

            return (
              <button
                key={table.id}
                aria-pressed={isSelected}
                type="button"
                onClick={() => { setSelectedTableId(table.id!); setTargetId(''); setModifierInput(''); }}
                className={`floor-place p-3.5 rounded-xl border text-left transition-all ${statusColor} ${
                  isSelected ? 'ring-2 ring-brand-600 shadow-sm' : 'hover:shadow-sm'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-content flex items-center gap-1">
                    {table.tableNumber.toLowerCase().includes('parcel') && <Package className="w-3.5 h-3.5" />}
                    {table.tableNumber}
                  </span>
                  <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-surface-subtle text-neutral-700 dark:text-neutral-300">
                    {table.status}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-content-muted">
                  <span className="flex items-center gap-1">
                    <Users className="w-3 h-3" /> {table.capacity}
                  </span>
                  <span className="font-semibold text-content">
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
          <div className="lg:col-span-7 bg-surface-raised border border-border rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={menuSearch}
                  data-workspace-search
                  aria-keyshortcuts="/"
                  type="search"
                  onChange={(e) => { setMenuSearch(e.target.value); setMenuPage(0); }}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && !event.repeat && !event.nativeEvent.isComposing &&
                        menuSearch.trim() && filteredMenu.length === 1) {
                      event.preventDefault();
                      void handleAddItemToTable(filteredMenu[0]);
                    }
                  }}
                  placeholder={tLang('ui.search_menu_items')}
                  className="pl-9"
                />
              </div>
              <Input
                value={modifierInput}
                onChange={(e) => setModifierInput(e.target.value)}
                placeholder={tLang('ui.kitchen_note_e_g_less_spicy')}
                className="sm:w-52"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select aria-label={tLang('product.category')} value={category}
                className="flex-1 rounded-lg border border-border bg-surface-raised p-2"
                onChange={event => { setCategory(event.target.value); setMenuPage(0); }}>
                <option value="">{tLang('products.all_categories')}</option>
                {categories.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
              <span className="tabular-nums text-content-muted">{filteredMenu.length} {tLang('pos.items')}</span>
              {pageCount > 1 && <>
                <Button size="sm" variant="outline" disabled={!page} onClick={() => setMenuPage(page - 1)}>{tLang('ui.previous')}</Button>
                <span>{page + 1} / {pageCount}</span>
                <Button size="sm" variant="outline" disabled={page + 1 >= pageCount} onClick={() => setMenuPage(page + 1)}>{tLang('ui.next')}</Button>
              </>}
            </div>
            <div key={page} className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-80 overflow-y-auto">
              {filteredMenu.slice(page * pageSize, (page + 1) * pageSize).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleAddItemToTable(item)}
                  className="p-2.5 rounded-lg border border-border hover:border-brand-500 bg-surface text-left transition-colors"
                >
                  <div className="text-xs font-semibold text-content break-words">
                    {item.name}
                  </div>
                  <div className="text-xs font-bold text-brand-600 mt-1">
                    {formatCurrency(pricePaise(item))}
                  </div>
                </button>
              ))}
              {filteredMenu.length === 0 && (
                <div className="col-span-full py-6 text-center text-xs text-neutral-500">
                  {tLang('ui.no_menu_items_found_add_items_in_products_fir')}
                </div>
              )}
            </div>
          </div>

          {/* Right: Running Order & KOT Actions */}
          <div className="lg:col-span-5 bg-surface-raised border border-border rounded-xl p-4 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <div>
                  <h2 className="font-bold text-base text-content">
                    {selectedTable.tableNumber} {tLang('ui.order')}
                  </h2>
                  <span className="text-[11px] text-neutral-500">
                    {tLang('ui.status')} {selectedTable.status}
                  </span>
                </div>
                {selectedTable.status !== 'available' && (
                  <Button variant="ghost" size="sm" onClick={handleReleaseTable} className="gap-1 text-xs">
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{tLang('restaurant.clear_table')}</span>
                  </Button>
                )}
              </div>

              {activeOrder?.status === 'open' && activeOrder.items.length > 0 && tables.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <select value={target?.id ?? ''} onChange={event => setTargetId(event.target.value)}
                    data-target-table aria-label={tLang('kitchen.move')}
                    className="min-w-0 flex-1 rounded-lg border border-border bg-surface-raised p-2 text-sm">
                    <option value="">{tLang('kitchen.move')}</option>
                    {tables.filter(table => table.id !== selectedTable.id && table.status !== 'billed').map(table =>
                      <option key={table.id} value={table.id}>{table.tableNumber} · {tLang(table.activeOrderId ? 'kitchen.merge' : 'kitchen.move')}</option>
                    )}
                  </select>
                  <Button variant="outline" size="sm" disabled={!target} onClick={move}>{moveLabel}</Button>
                </div>
              )}

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {!activeOrder || activeOrder.items.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-6 text-center">
                    {tLang('ui.tap_menu_items_on_the_left_to_add_to')} {selectedTable.tableNumber}.
                  </p>
                ) : (
                  activeOrder.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-surface border border-border"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-content break-words flex items-center gap-1.5">
                          <span>{item.name}</span>
                          {item.kotPrinted ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 text-amber-500 shrink-0" />
                          )}
                        </div>
                        {item.modifiers && item.modifiers.length > 0 && (
                          <div className="text-[10px] text-amber-600 dark:text-amber-400">
                            {tLang('ui.note')} {item.modifiers.join(', ')}
                          </div>
                        )}
                        <div className="text-[11px] text-neutral-500">
                          {formatCurrency(orderPrice(item))} x {item.quantity} ={' '}
                          <span className="font-semibold text-content">
                            {formatCurrency(orderPrice(item) * item.quantity)}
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

            <div className="border-t border-border pt-3 space-y-3">
              <div className="flex items-center justify-between text-sm font-bold text-content">
                <span>{tLang('restaurant.running_total')}</span>
                <span>{formatCurrency(orderTotalPaise)}</span>
              </div>

              {orderTotalPaise > 0 && (
                <div className="flex items-center justify-between text-xs bg-surface p-2 rounded-lg border border-border">
                  <span className="flex items-center gap-1 text-content-muted">
                    <Split className="w-3.5 h-3.5" />
                    {tLang('restaurant.split_by')}
                    <input
                      type="number"
                      min={2}
                      max={20}
                      value={splitCount}
                      onChange={(e) => setSplitCount(Math.max(2, parseInt(e.target.value, 10) || 2))}
                      className="w-10 px-1 py-0.5 border border-border-strong rounded bg-surface-raised text-center"
                    />
                  </span>
                  <span className="font-semibold text-content">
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
        <div className="bg-surface-raised border border-border rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-content-muted">
              {tLang('ui.latest_kot_thermal_preview')}
            </span>
            <Button variant="outline" size="sm" onClick={() => {
              const ticket = window.open('', '_blank', 'width=420,height=640');
              if (!ticket) return showToast(tLang('print.blocked'), 'error');
              ticket.document.title = 'KOT';
              const pre = ticket.document.createElement('pre');
              pre.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%;width:100%;font:12px monospace';
              pre.textContent = kotPreviewText;
              ticket.document.body.append(pre);
              ticket.focus();
              ticket.print();
            }}>{tLang('common.print')}</Button>
            <Button variant="ghost" size="sm" onClick={() => setPreviewTicket(null)}>{tLang('btn.close')}</Button>
          </div>
          <pre className="text-xs font-mono bg-neutral-100 dark:bg-neutral-950 p-3 rounded-lg whitespace-pre-wrap break-words text-content">
            {kotPreviewText}
          </pre>
        </div>
      )}
    </div>
  );
};
