import Dexie, { Table } from 'dexie';
import {
  AppSettings,
  CashMovement,
  CashShift,
  Customer,
  HeldBill,
  Invoice,
  KhataTransaction,
  Product,
  StockMovement,
  DEFAULT_PRINTER_SETTINGS,
  MedicineBatch,
  ScheduleHEntry,
  DiningTable,
  RunningOrder,
  KotTicket,
  SevaItem,
  Devotee,
  SevaBooking,
  TempleDonation,
  HundiCollection,
  ElectronicJobCard,
  CreditNote,
  Supplier,
  PurchaseEntry,
  PrintQueueJob,
  Quotation,
  SalonStylist,
  SalonAppointment,
} from '@/types/models';
import { AuditLogEntry, StaffUser } from '@/types/auth';

// Global diagnostic flag to surface upgrade errors to the UI
export interface MigrationDiagnostic {
  hasError: boolean;
  version?: number;
  error?: string;
  timestamp?: string;
}

export let lastMigrationDiagnostic: MigrationDiagnostic = {
  hasError: false,
};

export interface BillDraft {
  id: string; // 'current_draft'
  savedAt: string;
  data: any;
}

export class PocketBillDatabase extends Dexie {
  products!: Table<Product, number>;
  customers!: Table<Customer, number>;
  invoices!: Table<Invoice, number>;
  stockMovements!: Table<StockMovement, number>;
  settings!: Table<AppSettings, string>;
  drafts!: Table<BillDraft, string>;
  heldBills!: Table<HeldBill, number>;
  khataTransactions!: Table<KhataTransaction, number>;
  cashShifts!: Table<CashShift, number>;
  cashMovements!: Table<CashMovement, number>;
  auditLogs!: Table<AuditLogEntry, number>;
  staffUsers!: Table<StaffUser, string>;
  medicineBatches!: Table<MedicineBatch, number>;
  scheduleHRegister!: Table<ScheduleHEntry, number>;
  diningTables!: Table<DiningTable, number>;
  runningOrders!: Table<RunningOrder, number>;
  kotTickets!: Table<KotTicket, number>;
  sevas!: Table<SevaItem, number>;
  devotees!: Table<Devotee, number>;
  sevaBookings!: Table<SevaBooking, number>;
  donations!: Table<TempleDonation, number>;
  hundiCollections!: Table<HundiCollection, number>;
  jobCards!: Table<ElectronicJobCard, number>;
  creditNotes!: Table<CreditNote, number>;
  suppliers!: Table<Supplier, number>;
  purchaseEntries!: Table<PurchaseEntry, number>;
  printQueue!: Table<PrintQueueJob, number>;
  quotations!: Table<Quotation, number>;
  salonStylists!: Table<SalonStylist, number>;
  salonAppointments!: Table<SalonAppointment, number>;

  constructor() {
    super('PocketBillDB');

    this.version(1).stores({
      products: '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt',
      customers: '++id, name, phone, gstin, updatedAt',
      invoices: '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt, grandTotalPaise',
      stockMovements: '++id, productId, type, date',
      settings: '&id',
      drafts: '&id',
    });

    this.version(2)
      .stores({
        products: '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt',
        customers: '++id, name, phone, gstin, updatedAt',
        invoices: '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt, grandTotalPaise',
        stockMovements: '++id, productId, type, date',
        settings: '&id',
        drafts: '&id',
        heldBills: '++id, heldAt, customerName',
        khataTransactions: '++id, customerId, date, type, createdAt',
        cashShifts: '++id, date, status, openedAt',
        cashMovements: '++id, shiftId, type, date',
      })
      .upgrade(async (tx) => {
        // Safe migration: populate new PocketBill 2.0 defaults into existing v1 settings without overwriting user data
        try {
          const settingsTable = tx.table('settings');
          const current = await settingsTable.get('current');
          if (current) {
            let changed = false;
            if (!current.billing) current.billing = {} as any;
            if (!current.billing.experienceMode) {
              current.billing.experienceMode = 'standard';
              changed = true;
            }
            if (!current.billing.industry) {
              current.billing.industry = 'kirana';
              changed = true;
            }
            if (current.billing.voiceAnnounce === undefined) {
              current.billing.voiceAnnounce = true;
              changed = true;
            }
            if (current.billing.voiceLanguage === undefined) {
              current.billing.voiceLanguage = 'en-IN';
              changed = true;
            }
            if (current.billing.showSavingsOnReceipt === undefined) {
              current.billing.showSavingsOnReceipt = true;
              changed = true;
            }
            if (current.billing.showMrpOnReceipt === undefined) {
              current.billing.showMrpOnReceipt = true;
              changed = true;
            }
            if (!current.printer) {
              current.printer = { ...DEFAULT_PRINTER_SETTINGS };
              changed = true;
            }
            if (changed) {
              await settingsTable.put(current);
            }
          }
        } catch (e: any) {
          lastMigrationDiagnostic = {
            hasError: true,
            version: 2,
            error: e?.message || String(e),
            timestamp: new Date().toISOString(),
          };
          // Do not swallow: rethrow to abort migration transaction and refuse to mark DB as upgraded
          throw new Error(`Database migration to version 2 failed: ${e?.message || e}`);
        }
      });

    this.version(3)
      .stores({
        products:
          '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt, sellingPricePaise, [category+name], [isActive+category]',
        customers:
          '++id, name, phone, gstin, updatedAt, outstandingBalancePaise, [name+phone]',
        invoices:
          '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt, grandTotalPaise, [customerId+date], [status+date]',
        stockMovements: '++id, productId, type, date, [productId+date]',
        settings: '&id',
        drafts: '&id',
        heldBills: '++id, heldAt, customerName',
        khataTransactions: '++id, customerId, date, type, createdAt, [customerId+date]',
        cashShifts: '++id, date, status, openedAt',
        cashMovements: '++id, shiftId, type, date, [shiftId+date]',
      })
      .upgrade(async (tx) => {
        try {
          // 1. Migrate Products: populate integer paise fields
          const productsTable = tx.table('products');
          await productsTable.toCollection().modify((product: any) => {
            if (product.sellingPrice !== undefined && product.sellingPricePaise === undefined) {
              product.sellingPricePaise = Math.round(Number(product.sellingPrice) * 100);
            }
            if (product.costPrice !== undefined && product.costPricePaise === undefined) {
              product.costPricePaise = Math.round(Number(product.costPrice) * 100);
            }
            if (product.mrp !== undefined && product.mrpPaise === undefined) {
              product.mrpPaise = Math.round(Number(product.mrp) * 100);
            }
          });

          // 2. Migrate Customers: populate integer paise fields
          const customersTable = tx.table('customers');
          await customersTable.toCollection().modify((customer: any) => {
            if (customer.outstandingBalance !== undefined && customer.outstandingBalancePaise === undefined) {
              customer.outstandingBalancePaise = Math.round(Number(customer.outstandingBalance) * 100);
            }
            if (customer.totalPurchases !== undefined && customer.totalPurchasesPaise === undefined) {
              customer.totalPurchasesPaise = Math.round(Number(customer.totalPurchases) * 100);
            }
          });
        } catch (e: any) {
          lastMigrationDiagnostic = {
            hasError: true,
            version: 3,
            error: e?.message || String(e),
            timestamp: new Date().toISOString(),
          };
          throw new Error(`Database migration to version 3 failed: ${e?.message || e}`);
        }
      });

    this.version(4)
      .stores({
        products:
          '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt, sellingPricePaise, [category+name], [isActive+category]',
        customers:
          '++id, name, phone, gstin, updatedAt, outstandingBalancePaise, [name+phone]',
        invoices:
          '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt, grandTotalPaise, [customerId+date], [status+date]',
        stockMovements: '++id, productId, type, date, [productId+date]',
        settings: '&id',
        drafts: '&id',
        heldBills: '++id, heldAt, customerName',
        khataTransactions: '++id, customerId, date, type, createdAt, [customerId+date]',
        cashShifts: '++id, date, status, openedAt',
        cashMovements: '++id, shiftId, type, date, [shiftId+date]',
        auditLogs: '++id, timestamp, actorRole, action, severity, [actorRole+timestamp]',
        staffUsers: '&id, role, isActive',
      })
      .upgrade(async (tx) => {
        try {
          const staffTable = tx.table('staffUsers');
          const count = await staffTable.count();
          if (count === 0) {
            await staffTable.add({
              id: 'owner-default',
              name: 'Store Owner',
              role: 'owner',
              pinHash: '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4',
              pinSalt: 'default_salt_owner',
              isActive: true,
              createdAt: new Date().toISOString(),
            });
          }
        } catch (e: any) {
          lastMigrationDiagnostic = {
            hasError: true,
            version: 4,
            error: e?.message || String(e),
            timestamp: new Date().toISOString(),
          };
          throw new Error(`Database migration to version 4 failed: ${e?.message || e}`);
        }
      });

    this.version(5)
      .stores({
        products:
          '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt, sellingPricePaise, [category+name], [isActive+category]',
        customers:
          '++id, name, phone, gstin, updatedAt, outstandingBalancePaise, [name+phone]',
        invoices:
          '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt, grandTotalPaise, [customerId+date], [status+date]',
        stockMovements: '++id, productId, type, date, [productId+date]',
        settings: '&id',
        drafts: '&id',
        heldBills: '++id, heldAt, customerName',
        khataTransactions: '++id, customerId, date, type, createdAt, [customerId+date]',
        cashShifts: '++id, date, status, openedAt',
        cashMovements: '++id, shiftId, type, date, [shiftId+date]',
        auditLogs: '++id, timestamp, actorRole, action, severity, [actorRole+timestamp]',
        staffUsers: '&id, role, isActive',
        medicineBatches: '++id, productId, batchNumber, expiryDate, stockQuantity, [productId+expiryDate]',
        scheduleHRegister: '++id, date, patientName, doctorName, medicineName, invoiceNumber',
        diningTables: '++id, tableNumber, capacity, status',
        runningOrders: '++id, tableNumber, status, createdAt',
        kotTickets: '++id, orderId, tableNumber, printedAt',
        sevas: '++id, name, category, pricePaise, isActive',
        devotees: '++id, name, phone, gothra, nakshatra',
        sevaBookings: '++id, sevaId, devoteeId, date, slipNumber',
        donations: '++id, devoteeId, receiptNumber, date, is80GEligible',
        hundiCollections: '++id, date, boxNumber',
        jobCards: '++id, jobNumber, customerPhone, status, createdAt',
      })
      .upgrade(async (tx) => {
        try {
          const tablesTable = tx.table('diningTables');
          const tCount = await tablesTable.count();
          if (tCount === 0) {
            await tablesTable.bulkAdd([
              { tableNumber: 'T1', capacity: 4, status: 'available' },
              { tableNumber: 'T2', capacity: 4, status: 'available' },
              { tableNumber: 'T3', capacity: 2, status: 'available' },
              { tableNumber: 'T4', capacity: 6, status: 'available' },
              { tableNumber: 'Parcel', capacity: 1, status: 'available' },
            ]);
          }
        } catch (e: any) {
          lastMigrationDiagnostic = {
            hasError: true,
            version: 5,
            error: e?.message || String(e),
            timestamp: new Date().toISOString(),
          };
          throw new Error(`Database migration to version 5 failed: ${e?.message || e}`);
        }
      });

    this.version(6)
      .stores({
        products:
          '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt, sellingPricePaise, [category+name], [isActive+category]',
        customers:
          '++id, name, phone, gstin, updatedAt, outstandingBalancePaise, [name+phone]',
        invoices:
          '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt, grandTotalPaise, [customerId+date], [status+date]',
        stockMovements: '++id, productId, type, date, [productId+date]',
        settings: '&id',
        drafts: '&id',
        heldBills: '++id, heldAt, customerName',
        khataTransactions: '++id, customerId, date, type, createdAt, [customerId+date]',
        cashShifts: '++id, date, status, openedAt',
        cashMovements: '++id, shiftId, type, date, [shiftId+date]',
        auditLogs: '++id, timestamp, actorRole, action, severity, [actorRole+timestamp]',
        staffUsers: '&id, role, isActive',
        medicineBatches: '++id, productId, batchNumber, expiryDate, stockQuantity, [productId+expiryDate]',
        scheduleHRegister: '++id, date, patientName, doctorName, medicineName, invoiceNumber',
        diningTables: '++id, tableNumber, capacity, status',
        runningOrders: '++id, tableNumber, status, createdAt',
        kotTickets: '++id, orderId, tableNumber, printedAt',
        sevas: '++id, name, category, pricePaise, isActive, scheduleType',
        devotees: '++id, name, phone, gothra, nakshatra, panNumber',
        sevaBookings: '++id, &receiptNo, sevaId, date, slot, status, createdAt, [date+slot], [sevaId+date]',
        donations: '++id, &receiptNumber, head, date, is80GEligible, devoteeId',
        hundiCollections: '++id, date, boxNumber',
        jobCards: '++id, jobNumber, customerPhone, status, createdAt',
      })
      .upgrade(async (tx) => {
        try {
          const sevasTable = tx.table('sevas');
          const sCount = await sevasTable.count();
          if (sCount === 0) {
            await sevasTable.bulkAdd([
              {
                name: 'Nitya Archana & Kumkuma Archana',
                nameKn: 'ನಿತ್ಯ ಅರ್ಚನೆ ಮತ್ತು ಕುಂಕುಮಾರ್ಚನೆ',
                nameHi: 'नित्य अर्चना एवं कुमकुमार्चना',
                category: 'Daily Pooja',
                pricePaise: 5100,
                isVariableAmount: false,
                scheduleType: 'daily',
                maxCapacityDaily: 50,
                deityOrShrine: 'Main Sanctum',
                isActive: true,
                description: 'Daily morning floral Archana with Ashtothara',
              },
              {
                name: 'Maha Rudrabhisheka with Prasadam',
                nameKn: 'ಮಹಾ ರುದ್ರಾಭಿಷೇಕ ಮತ್ತು ಪ್ರಸಾದ',
                nameHi: 'महा रुद्राभिषेक एवं प्रसाद',
                category: 'Abhisheka & Homa',
                pricePaise: 50100,
                isVariableAmount: false,
                scheduleType: 'daily',
                maxCapacityDaily: 5,
                deityOrShrine: 'Shiva Shrine',
                isActive: true,
                description: 'Panchamrutha Abhisheka with Rudra Prashna chanting',
              },
              {
                name: 'Anna Daana Seva (Feeding 50 Devotees)',
                nameKn: 'ಅನ್ನದಾನ ಸೇವೆ (50 ಭಕ್ತರಿಗೆ)',
                nameHi: 'अन्नदान सेवा (50 भक्तों के लिए)',
                category: 'Anna Daana',
                pricePaise: 250000,
                isVariableAmount: true,
                scheduleType: 'daily',
                maxCapacityDaily: 10,
                deityOrShrine: 'Annapurna Hall',
                isActive: true,
                description: 'Sponsoring afternoon prasadam for pilgrims and needy',
              },
              {
                name: 'Navagraha Shanti Homa',
                nameKn: 'ನವಗ್ರಹ ಶಾಂತಿ ಹೋಮ',
                nameHi: 'नवग्रह शांति होम',
                category: 'Abhisheka & Homa',
                pricePaise: 110000,
                isVariableAmount: false,
                scheduleType: 'weekly',
                scheduleDetails: 'Saturdays',
                maxCapacityDaily: 3,
                deityOrShrine: 'Yagashala',
                isActive: true,
                description: 'Navagraha propitiation homa for family peace and health',
              },
            ]);
          }
        } catch (e: any) {
          lastMigrationDiagnostic = {
            hasError: true,
            version: 6,
            error: e?.message || String(e),
            timestamp: new Date().toISOString(),
          };
          throw new Error(`Database migration to version 6 failed: ${e?.message || e}`);
        }
      });

    this.version(7)
      .stores({
        products:
          '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt, sellingPricePaise, [category+name], [isActive+category]',
        customers:
          '++id, name, phone, gstin, updatedAt, outstandingBalancePaise, [name+phone]',
        invoices:
          '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt, grandTotalPaise, [customerId+date], [status+date]',
        stockMovements: '++id, productId, type, date, [productId+date]',
        settings: '&id',
        drafts: '&id',
        heldBills: '++id, heldAt, customerName',
        khataTransactions: '++id, customerId, date, type, createdAt, [customerId+date]',
        cashShifts: '++id, date, status, openedAt',
        cashMovements: '++id, shiftId, type, date, [shiftId+date]',
        auditLogs: '++id, timestamp, actorRole, action, severity, [actorRole+timestamp]',
        staffUsers: '&id, role, isActive',
        medicineBatches: '++id, productId, batchNumber, expiryDate, stockQuantity, [productId+expiryDate]',
        scheduleHRegister: '++id, date, patientName, doctorName, medicineName, invoiceNumber',
        diningTables: '++id, tableNumber, capacity, status',
        runningOrders: '++id, tableNumber, status, createdAt',
        kotTickets: '++id, orderId, tableNumber, printedAt',
        sevas: '++id, name, category, pricePaise, isActive, scheduleType',
        devotees: '++id, name, phone, gothra, nakshatra, panNumber',
        sevaBookings: '++id, &receiptNo, sevaId, date, slot, status, createdAt, [date+slot], [sevaId+date]',
        donations: '++id, &receiptNumber, head, date, is80GEligible, devoteeId',
        hundiCollections: '++id, date, boxNumber',
        jobCards: '++id, jobNumber, customerPhone, status, createdAt',
        creditNotes: '++id, &creditNoteNumber, originalInvoiceId, date, customerId, createdAt',
        suppliers: '++id, name, phone, gstin, updatedAt',
        purchaseEntries: '++id, billNumber, supplierId, date, paymentStatus, createdAt',
        printQueue: '++id, invoiceNumber, status, createdAt',
      })
      .upgrade(async (tx) => {
        try {
          // Automatic pre-migration safety snapshot in localStorage/meta before v7 schema extension
          const [invCount, prodCount] = await Promise.all([
            tx.table('invoices').count(),
            tx.table('products').count(),
          ]);
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(
              'pocketbill_pre_v7_snapshot_meta',
              JSON.stringify({ timestamp: new Date().toISOString(), invoices: invCount, products: prodCount })
            );
          }
        } catch (e: any) {
          lastMigrationDiagnostic = {
            hasError: true,
            version: 7,
            error: e?.message || String(e),
            timestamp: new Date().toISOString(),
          };
          throw new Error(`Database migration to version 7 failed: ${e?.message || e}`);
        }
      });

    this.version(8)
      .stores({
        products:
          '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt, sellingPricePaise, [category+name], [isActive+category]',
        customers:
          '++id, name, phone, gstin, updatedAt, outstandingBalancePaise, [name+phone]',
        invoices:
          '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt, grandTotalPaise, [customerId+date], [status+date]',
        stockMovements: '++id, productId, type, date, [productId+date]',
        settings: '&id',
        drafts: '&id',
        heldBills: '++id, heldAt, customerName',
        khataTransactions: '++id, customerId, date, type, createdAt, [customerId+date]',
        cashShifts: '++id, date, status, openedAt',
        cashMovements: '++id, shiftId, type, date, [shiftId+date]',
        auditLogs: '++id, timestamp, actorRole, action, severity, [actorRole+timestamp]',
        staffUsers: '&id, role, isActive',
        medicineBatches: '++id, productId, batchNumber, expiryDate, stockQuantity, [productId+expiryDate]',
        scheduleHRegister: '++id, date, patientName, doctorName, medicineName, invoiceNumber',
        diningTables: '++id, tableNumber, capacity, status',
        runningOrders: '++id, tableNumber, status, createdAt',
        kotTickets: '++id, orderId, tableNumber, printedAt',
        sevas: '++id, name, category, pricePaise, isActive, scheduleType',
        devotees: '++id, name, phone, gothra, nakshatra, panNumber',
        sevaBookings: '++id, &receiptNo, sevaId, date, slot, status, createdAt, [date+slot], [sevaId+date]',
        donations: '++id, &receiptNumber, head, date, is80GEligible, devoteeId',
        hundiCollections: '++id, date, boxNumber',
        jobCards: '++id, jobNumber, customerPhone, status, createdAt',
        creditNotes: '++id, &creditNoteNumber, originalInvoiceId, date, customerId, createdAt',
        suppliers: '++id, name, phone, gstin, updatedAt',
        purchaseEntries: '++id, billNumber, supplierId, date, paymentStatus, createdAt',
        printQueue: '++id, invoiceNumber, status, createdAt',
        quotations: '++id, &quoteNumber, date, customerId, status, createdAt',
      })
      .upgrade(async (tx) => {
        try {
          const [invCount, prodCount] = await Promise.all([
            tx.table('invoices').count(),
            tx.table('products').count(),
          ]);
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(
              'pocketbill_pre_v8_snapshot_meta',
              JSON.stringify({ timestamp: new Date().toISOString(), invoices: invCount, products: prodCount })
            );
          }
        } catch (e: any) {
          lastMigrationDiagnostic = {
            hasError: true,
            version: 8,
            error: e?.message || String(e),
            timestamp: new Date().toISOString(),
          };
          throw new Error(`Database migration to version 8 failed: ${e?.message || e}`);
        }
      });

    this.version(9)
      .stores({
        products:
          '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt, sellingPricePaise, [category+name], [isActive+category]',
        customers:
          '++id, name, phone, gstin, updatedAt, outstandingBalancePaise, [name+phone]',
        invoices:
          '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt, grandTotalPaise, [customerId+date], [status+date]',
        stockMovements: '++id, productId, type, date, [productId+date]',
        settings: '&id',
        drafts: '&id',
        heldBills: '++id, heldAt, customerName',
        khataTransactions: '++id, customerId, date, type, createdAt, [customerId+date]',
        cashShifts: '++id, date, status, openedAt',
        cashMovements: '++id, shiftId, type, date, [shiftId+date]',
        auditLogs: '++id, timestamp, actorRole, action, severity, [actorRole+timestamp]',
        staffUsers: '&id, role, isActive',
        medicineBatches: '++id, productId, batchNumber, expiryDate, stockQuantity, [productId+expiryDate]',
        scheduleHRegister: '++id, date, patientName, doctorName, medicineName, invoiceNumber',
        diningTables: '++id, tableNumber, capacity, status',
        runningOrders: '++id, tableNumber, status, createdAt',
        kotTickets: '++id, orderId, tableNumber, printedAt',
        sevas: '++id, name, category, pricePaise, isActive, scheduleType',
        devotees: '++id, name, phone, gothra, nakshatra, panNumber',
        sevaBookings: '++id, &receiptNo, sevaId, date, slot, status, createdAt, [date+slot], [sevaId+date]',
        donations: '++id, &receiptNumber, head, date, is80GEligible, devoteeId',
        hundiCollections: '++id, date, boxNumber',
        jobCards: '++id, jobNumber, customerPhone, status, createdAt',
        creditNotes: '++id, &creditNoteNumber, originalInvoiceId, date, customerId, createdAt',
        suppliers: '++id, name, phone, gstin, updatedAt',
        purchaseEntries: '++id, billNumber, supplierId, date, paymentStatus, createdAt',
        printQueue: '++id, invoiceNumber, status, createdAt',
        quotations: '++id, &quoteNumber, date, customerId, status, createdAt',
        salonStylists: '++id, name, isActive',
        salonAppointments: '++id, date, slotTime, stylistName, status, [date+stylistName]',
      })
      .upgrade(async (tx) => {
        try {
          const [invCount, prodCount] = await Promise.all([
            tx.table('invoices').count(),
            tx.table('products').count(),
          ]);
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(
              'pocketbill_pre_v9_snapshot_meta',
              JSON.stringify({ timestamp: new Date().toISOString(), invoices: invCount, products: prodCount })
            );
          }
        } catch (e: any) {
          lastMigrationDiagnostic = {
            hasError: true,
            version: 9,
            error: e?.message || String(e),
            timestamp: new Date().toISOString(),
          };
          throw new Error(`Database migration to version 9 failed: ${e?.message || e}`);
        }
      });

    // Historical tickets have no stage and must never appear as new orders.
    this.version(10).stores({
      kotTickets: '++id, orderId, tableNumber, printedAt, stage',
    });
  }
}

export const db = new PocketBillDatabase();

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'current',
  business: {
    name: 'Apollo Retail & Traders',
    tagline: 'Premium Goods & Daily Essentials',
    address: 'Shop No. 12, Commercial Plaza, M.G. Road',
    phone: '+91 98765 43210',
    email: 'contact@apolloretail.in',
    gstin: '27AABCU9603R1ZM',
    state: 'Maharashtra',
    stateCode: '27',
    bankDetails: {
      bankName: 'HDFC Bank',
      accountNumber: '50200012345678',
      ifsc: 'HDFC0001234',
      branch: 'M.G. Road Branch',
      upiId: 'apolloretail@hdfcbank',
    },
    currencySymbol: '₹',
    financialYearStartMonth: 4,
  },
  invoice: {
    prefix: 'PB-',
    nextNumber: 101,
    padLength: 4,
    invoiceFooterText: 'Thank you for your business! Please visit us again.',
    termsAndConditions: '1. Goods once sold will not be taken back without original bill.\n2. Warranty claims as per manufacturer policy.',
    defaultNotes: 'Authorized Signatory',
    receiptSize: '80mm',
    showHsn: true,
    showGstin: true,
    showBankDetails: true,
    showUpiQr: true,
  },
  tax: {
    gstEnabled: true,
    defaultPricingType: 'exclusive',
    sellerState: 'Maharashtra',
    defaultGstRate: 18,
    enableCompositionScheme: false,
  },
  billing: {
    defaultPaymentMethod: 'cash',
    defaultUnit: 'pcs',
    trackInventory: true,
    allowNegativeStock: false,
    allowPriceEditing: true,
    quantityDecimals: 2,
    requireCustomer: false,
    autoPrintAfterFinalize: false,
    quickBillDefault: false,
    experienceMode: 'standard',
    industry: 'kirana',
    voiceAnnounce: true,
    voiceLanguage: 'en-IN',
    showSavingsOnReceipt: true,
    showMrpOnReceipt: true,
  },
  ui: {
    theme: 'light',
    compactMode: false,
    soundEffects: true,
    confirmDelete: true,
    confirmFinalize: true,
    textSize: 'normal',
  },
  printer: DEFAULT_PRINTER_SETTINGS,
};

