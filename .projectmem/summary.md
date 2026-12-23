# projectmem - billibob

_Last updated: 2026-12-23_

## Project purpose
**PocketBill** is a compact, high-speed, mobile-first Point of Sale and Billing application built for retailers, traders, and small businesses. It operates **100% offline**, stores all business data locally in the browser using **IndexedDB (Dexie.js)**, and requires **zero backend servers, zero…

## Recent issues
- [DONE] #0011 Add PWA install prompt with first-visit banner, persistent install button, and fix mobile topbar spacing/pills on management and POS pages [src/] (fixed)
- [DONE] #0010 Separate desktop into dedicated full-screen POS terminal workspace and collapsible management workspace [src/App.tsx] (fixed)
- [DONE] #0009 Post-redesign visual QA and UX polish: investigate catalogue count, fix clipped categories, advance POS card and cart styling, create reusable data table system, overhaul Help guide and Settings, ensure responsive and accessible layouts. [src/] (fixed)
- [DONE] #0008 PocketBill 2.0 UX Redesign: full product catalogue in POS, Quick Bill unification, simplified modals, onboarding help guide [src/features/billing/BillingView.tsx] (fixed)
- [DONE] #0007 Printer audit: missing line wrap, missing cancelled banner, non-GST 0% tax lines, WebUSB hardcoded interface, silent retry duplicate risk [src/lib/printing/escpos.ts] (fixed)
- [DONE] #0006 Day close double-deducted same-day cancelled invoice cash from expected drawer cash [src/features/reports/DayCloseModal.tsx:85] (fixed)
- [DONE] #0005 Invoice cancellation did not offset Khata balance or record cash drawer refund [src/features/invoices/InvoicesView.tsx:136] (fixed)
- [DONE] #0004 Backup missing 4 new PocketBill 2.0 tables (heldBills, khataTransactions, cashShifts, cashMovements) [src/lib/export/json-backup.ts:24] (fixed)
- [DONE] #0003 Invoice cancellation rolls back customer balance but does not record offsetting Khata transaction or cash refund movement [src/features/invoices/InvoicesView.tsx:117] (fixed)
- [DONE] #0002 Resuming parked bill when cart is not empty overwrites active cart without warning or parking [src/features/billing/BillingView.tsx:325] (fixed)
- ...and 1 older fixed issue not shown (`pjm search`, or `get_issue(issue_id)` via MCP)

## Decisions
- Initialize PocketBill - Premium Offline Billing & POS Application [package.json:1]
- Financial calculation engine and 10 unit test cases verified with Vitest [src/lib/calculations:1]
- Implemented Easy Printer Setup with ESC/POS binary encoding, Web Bluetooth, WebUSB, and universal system print fallback [src/lib/printing/printer-service.ts]
- Use inventory tracking to determine which stock controls appear. Keep empty catalogues, filtered results, and loading states distinct.
- PocketBill large archives require matching Dexie versions. Chrome restored 1000000 synthetic invoices with 10 lines each from a 3178808306-byte archive. Keep Vite source stable during the test to avoid reloads.
- Customer collection rechecks balance in the same transaction as ledger and cash writes. Keep financial fields out of customer profile edits and protect linked customers from deletion.
- Preserve PocketBillDB for MAIN and scope additional local branch databases, security preferences, and backups by branch code. Legacy files belong to MAIN. Document journal controls measure turnover and exclude payments.
- Use verified batch allocations for pharmacy expiry checks. Starter products begin with zero stock. Mobile regression tests cover touch checkout and quote recovery.

## Notes
- New feature: feat: add Indic/Rupee HTML-to-PDF export, operating expense ledger & net profit, Pharmacy Schedule H auto-log, Electroni [dist/assets/BarcodeLabelModal-Dde_pi4f.js]
- New feature: feat: add customer loyalty points, inline variant/stylist line tag, indexed product/customer cap, and i18n on Quotations [dist/assets/BarcodeLabelModal-CcC3BE85.js]
- New feature: feat: add Box/Loose multi-unit cart toggle & fractional stock deduction, 1-tap Loyalty Points redemption, and i18n on Pu [dist/assets/BarcodeLabelModal-BbqHAbIr.js]
- New feature: feat(printing): add Shop UPI QR standee poster and A4 Delivery Challan printing [dist/assets/BarcodeLabelModal-BR1GIIPR.js]
- New feature: feat(i18n): complete translation wiring on DomainToolsModal, SecuritySettingsTab, and PaymentModal [dist/assets/BarcodeLabelModal-XjqHyygK.js]
- New feature: feat: add multi-counter delta sync and dedicated restaurant floor & salon appointment views [dist/assets/BarcodeLabelModal-CMceqP82.js]
- New feature: feat: add Dexie v9 salon persistence, thermal KOT printing, suppliers ITC view, and full i18n [dist/assets/BarcodeLabelModal-DYcmvjHI.js]
- New feature: feat: add purchase return debit notes, printable khata ledger statement, and overview quick actions [dist/assets/BarcodeLabelModal-CG8i4DXt.js]
- New feature: feat: rebuild OverviewView executive layout, unify view headers, and add rich Web Audio sound effects [dist/assets/BarcodeLabelModal-CVdlMRnx.js]
- New feature: feat: add executive KPI strips to Products, Customers, Invoices, Reports and unify dark-mode hover states [dist/assets/BarcodeLabelModal-BGM_73vT.js]

## Key files
- `2.0`
- `Dexie.js`
- `dist/assets/BillingView-oR6DDc-R.js`
- `dist/assets/BillingView-CaSvgLbZ.js`
- `dist/assets/CustomerModal-BruTDwyl.js`
- `dist/assets/CustomerModal-DWw1JncT.js`
- `dist/assets/CustomersView-3AXFZo9P.js`
- `dist/assets/DataTable-C_AONeQe.js`
- `dist/assets/DevoteeView-BrZhILhx.js`
- `dist/assets/DomainToolsModal-DobkZ3Z6.js`
- `dist/assets/DonationView-Dmn_ny_f.js`
- `dist/assets/FirstRunWizardModal-CCe2IhOv.js`
- `dist/assets/BillingView-8MvSJ3l3.js`
- `dist/assets/CustomerModal-mf2S2HlU.js`
- `dist/assets/CustomersView-LpR1yoPA.js`
- `dist/assets/DataTable-BMZB1H81.js`
- `dist/assets/DevoteeView-ClWeQ3U5.js`
- `dist/assets/DomainToolsModal-CFXAxbzp.js`
- `dist/assets/DonationView-Bnusg353.js`
- `dist/assets/FirstRunWizardModal-D8Cu1tjI.js`

## Open questions
- None logged yet.
