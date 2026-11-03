# projectmem - billibob

_Last updated: 2026-11-03_

## Project purpose
Replace this placeholder with a concise description of what this project does, who it serves, and the main technologies or runtime assumptions.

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

## Notes
- gotcha: PocketBill complete with zero server costs, client-side PDF, PWA precache, and 11 passed calculation tests [package.json:1]
- gotcha: Dexie.js unit tests in Vitest node environment require fake-indexeddb/auto to simulate IndexedDB transactions [package.json]
- gotcha: Standard thermal receipt printers encode characters using code page 0 (ASCII). Multi-byte Unicode Rupee symbol (₹) causes character corruption; sanitized to Rs. in EscPosBuilder [src/lib/printing/escpos.ts:58]

## Key files
- `2.0`
- `Dexie.js`

## Open questions
- None logged yet.
