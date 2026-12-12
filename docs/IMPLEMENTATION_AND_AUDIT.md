# PocketBill 2.0 — Implementation Inventory & Full Market Audit

Generated: 2026-12-12  
Scope: Complete codebase audit across POS/Billing, Money & GST, Customers/Khata, Inventory, Invoices, Reports, Printing, Security/RBAC, Domain Packs, Shortcuts/UX, i18n, and Mobile/Dark-Mode UI.

---

## 1. What Is Implemented Today

### Core Architecture & Storage
- **Offline-first PWA** built with React 18, TypeScript, Vite, Tailwind CSS, and Dexie (IndexedDB, 23 tables in schema v6).
- **Dual Workspace**: Full-screen POS Terminal (`BillingView` + `PosTopUtilityBar`) and Management Hub (`ManagementSidebar` + `ManagementTopNav` + lazy-loaded feature views).
- **Integer Paise Money Engine** (`src/lib/calculations/money.ts`): `toPaise`, `parseRupeesToPaise`, `formatPaiseToRupeeString`, `formatCurrency` with Indian lakh/crore grouping, and `calculateRoundOff`.
- **GST Engine** (`src/lib/calculations/gst.ts`, `invoice-calculator.ts`): Intra-state CGST + SGST (floor + remainder split) and inter-state IGST across 0%, 5%, 12%, 18%, 28% slabs, inclusive/exclusive pricing.

### POS, Billing & Payments
- Product grid/list toggle, category filter chips, stock filters, sorting, transliteration-aware search, `5*code` quantity multiplier on Enter.
- Atomic Dexie checkout transaction: invoice creation, stock deduction, `stockMovements`, and Khata debit.
- Hold/Park & Resume bills (`db.heldBills`), draft cart autosave/recovery (`db.drafts`).
- `PaymentModal`: Cash (with quick note pills & change return), UPI (offline dynamic QR + mandatory confirmation gate + UTR/RRN), Card, NetBanking, Credit (Udhar), and Split payments.
- `CustomItemModal`, `PriceToQtyModal` (rupee-to-weight calculator), `BarcodeScannerModal` (native `BarcodeDetector` + manual fallback), `InvoiceSuccessModal` (80mm/58mm/A4 print, PDF download/share, WhatsApp share).

### Customers, Products, Invoices & Reports
- **Customers & Khata**: CRUD, 15-char GSTIN validation, Place-of-Supply state sync, Khata ledger (`khataTransactions`), payment collection, WhatsApp reminder with UPI pay link.
- **Products**: CRUD, bulk delete, bulk active toggle, bulk price update, stock adjustment with audit trail, CSV export & chunked Web Worker CSV import.
- **Invoices**: Date/status filters, CSV export, detail view, duplicate bill, atomic cancellation (role check, stock restore, Khata reversal, cash refund entry).
- **Reports & Day Close**: Period KPIs, rate-wise GST breakdown + CSV, payment mode breakdown, physical cash denomination counter (`DayCloseModal`) with expected vs counted reconciliation and WhatsApp Galla report.

### Backup, Security, Printing & i18n
- **Backup**: Dynamic 23-table JSON export/restore with pre-restore safety snapshot (`PocketBill_SafetySnapshots`), AES-GCM 256-bit encrypted `.pbenc` backup (PBKDF2 200k iterations), File System Access API folder save with download fallback.
- **Security**: PBKDF2-SHA256 PIN hashing (100k iterations), 5-attempt 60s lockout, `auditLogs` writer + CSV export, Ed25519 offline license verification.
- **Printing**: Web Bluetooth (BLE) + WebUSB ESC/POS (58mm/80mm), cash drawer kick, auto-cut, Printer Doctor test print, HTML templates (58mm/80mm/A4), client-side `jspdf` A4 PDF.
- **i18n**: `en`, `hi`, `kn` locale dictionaries (345+ keys) with live language switcher.
- **Domain Packs**: 10 vertical configs (`kirana-general`, `supermarket-mart`, `pharmacy-retail`, `garments-apparel`, `electronics-mobile`, `hardware-electrical`, `restaurant-qsr`, `salon-spa`, `temple-trust`, `blank-custom`). **Temple Pack** has full DB tables, service layer, and 6 dedicated UI screens.

---

## 2. Critical Bugs & Market Reality Gaps Found in Audit

### A. Money, GST & Credit Integrity (CRITICAL)
1. **Bill-level discount did not reduce GST (`invoice-calculator.ts`)**: `billDiscountPaise` was subtracted post-tax without proportionally reducing `taxableTotalPaise`, `cgstTotalPaise`, `sgstTotalPaise`, `igstTotalPaise`, `taxTotalPaise`, and `taxSummary`.
2. **Credit/Udhar sales marked as Paid (`BillingView.tsx`)**: `totalPaidPaise` summed all payments including `method === 'credit'`, marking credit sales `paymentStatus: 'paid'` with `balanceDuePaise = 0`.
3. **Split credit & customer totals**: Only first credit payment was read (`.find()`); non-credit sales did not update `totalPurchasesPaise`; `totalSavingsPaise` used float math; `CustomersView` filtered on float `outstandingBalance` instead of `outstandingBalancePaise`.
4. **No Credit Limit (Udhar Cap)**: Customers lacked `creditLimitPaise` and Walk-in customers could be billed on Credit.
5. **No Partial Returns / Credit Notes**: Only full invoice cancellation existed; Indian shops need item-level returns/exchanges with proportional GST reversal.
6. **No HSN Summary or GSTR-1 Export**: `ReportsView` only had rate-wise GST; `CommandPaletteModal` advertised GSTR-1 without implementation.

### B. Security, Onboarding & Settings Bugs
7. **PIN Lock, Staff & Audit Log UI unexposed**: `SettingsView` had no Security/PIN/Staff/Audit Log tab; `AuditLogModal` was orphaned; `canViewCostPrice`, `canViewReports`, `canEditProductPrices`, `canAdjustStock` were not enforced in UI.
8. **FirstRunWizard settings overwrite**: `handleFinish` wrote `db.settings` directly, then `setActivePackId` spread stale React `settings` state and overwrote it. Wizard also only showed 2 of 10 packs.
9. **24h Backup Alert permanently stuck**: `json-backup.ts` wrote `lastBackupAt`, while `SettingsView` checked `lastBackupDate` (always undefined).
10. **Settings state clobbering**: Toggling dark mode in top nav wiped unsaved form edits in `SettingsView`.

### C. POS UX, Shortcuts & Mobile Reality
11. **Broken/Missing Shortcuts**: `PaymentModal` promised `Ctrl+Enter` to finalize with no handler; `F1` (POS) and `Ctrl+N` (New Bill) had no handlers; `F8` conflicted in Command Palette; `+`/`-`/`Delete` cart item keys were missing.
12. **Command Palette & Customer Billing half-wired**: Selecting a product in `CommandPaletteModal` did not add it to cart; "Bill Customer" from Customers view did not attach the customer to the bill.
13. **Experience / Easy Mode dead UI**: `ExperienceModeModal` was never triggerable; cart buttons were 28px instead of 56px in Easy Mode; `quickBillMultiplier` had no UI; `HeldBillsModal` resume skipped `0` discounts.
14. **Mobile Cart parity gaps**: Missing `PriceToQtyModal` trigger (and missing `ltr`/`ml`/`mtr` units), missing inline discount/delivery controls, no swipe actions, missing dark-mode text classes on mobile controls and product/modal buttons.
15. **Custom item bug**: Hardcoded `exclusive` tax mode and dropped `unitPricePaise`.

### D. Printing, Domain Packs & i18n
16. **UPI QR missing on receipts**: `showUpiQr` existed in settings, but neither HTML/A4 templates nor PDF rendered the UPI QR code.
17. **8 Domain Packs lacked UI wiring**: Pharmacy (FEFO/batches/Schedule H), Restaurant (tables/KOT/split/tokens), Electronics (IMEI/job cards), Garments (size-color matrix), Hardware (fractional/cutting waste), Supermarket (scale barcode/party rates), Salon (slots/commission) had helpers/tables without UI screens or dynamic form fields.
18. **i18n & Nav gaps**: Missing keys (`product.price`, `common.confirm`), hardcoded English in 12+ modals/views (`OverviewView`, `PaymentModal`, `DayCloseModal`, `ProductImportModal`, `StockAdjustModal`, `BulkPriceUpdateModal`, `ManagementTopNav`, `PosTopUtilityBar`, `SettingsView`), and `BottomNav`/`PosTopUtilityBar` not filtering by `isModuleEnabled` or showing all Temple routes.
