# PocketBill release review, 26 December 2026

**Hold unrestricted commercial rollout.** This review follows the 24 December audit. Findings below describe local tests with fictional data. No live payments, messages, customer records, production migrations or plan changes were used.

## Architecture and financial boundaries

React views use Dexie over browser IndexedDB. Settings choose the active pack within a business. Switching packs does not partition records. Branch selection and pack selection have different meanings. A branch has separate local storage. A pack changes the operating tools and terminology. Before changing packs, export an archive and check product compatibility.

BillingView calculates a preview with invoice-calculator, checks payment eligibility, and enters the existing Dexie transaction for finalization. The transaction rechecks current shop tax settings, active pack and stock. The new optional invoice item field `saleCostPaise` stores the **whole line** cost at sale, rounded to paise. No schema migration or backfill is needed. Older items with no historical cost or recipe cost keep an unknown cost. Do not reconstruct historical profit from current prices.

Credit notes remain separate from original receipts. The signed read model in `posted-sales.ts` reads invoices and notes in a single read transaction. It attributes adjustments to note date, reverses units, tax components and available line cost, and separates paid refunds from Khata adjustments. Reports and Overview use the same projection. Day close subtracts refunds from sales, subtracts UPI refunds from UPI, and includes cash refunds once through existing drawer movements. GST CSV credit rows are reconciliation data and require review before filing.

## Regression ledger

Use a clean Chromium profile and a local Vite server on 127.0.0.1 port 4179. Browser scripts launch disposable profiles. Never aim fixture scripts at a live store.

| Audit | Evidence and current boundary |
| --- | --- |
| PB-001 | mobile.mjs enters 150%, presses F8 and checks for zero invoices. bill-discount-gst.test.ts covers nonfinite, negative, excessive percentage and flat amounts. Zero payable is blocked. The manager-only discount policy blocks cashier discounts. Numeric approval thresholds and authorized complimentary bills are pending. |
| PB-002 | financial-audit.mjs seeds a paid 245 INR sale with stock 4, submits two simultaneous cash returns and checks one note, one stock increment, original amount and zero net report totals. Original sale creation and physical drawer were outside this fixture. Validate split-method, multi-day and fractional rounding separately. |
| PB-003 | The same fixture checks unknown-cost display. Profit is unavailable without full cost coverage. Estimates exclude adjustments outside the invoice model. Validate recipe returns and costing policy with finance. |
| PB-004 | Available return quantity subtracts issued notes. Full returns disable another return and prior notes disable cancellation. Test damaged goods, multiple lots, adjustment reasons and partial rounding separately. |
| PB-005 | Setup requires a state. GST seller format and state prefix are checked. New settings start without GST or a fabricated state. Non-GST calculation uses zero rate. Verify legacy setup, GSTIN validity, registration schemes, document titles and interstate rules with a tax professional. |
| PB-006 | Pending UPI blocks completion and replaces the settled message. Manual confirmation is not bank verification. Test split payments, changed allocations and stale confirmation on devices. |
| PB-007 | Cart stock guard totals duplicate product rows and loose units. Write-time stock checks remain. Reproduce across two tabs and held bills. |
| PB-008 | Unit fixture checks 250 g at 155 INR/kg, 3875 paise before rounding, 25 paise rounding. Verify each paper format and linked scale SKU separately. |
| PB-009 | New donations always record ordinary status, including a caller requesting eligibility. Historic records remain. No tax certificate workflow is approved. |
| PB-010 | Settings confirms shared product and invoice counts. Record mapping, isolation of incompatible items and setup-wizard changes require more work. |
| PB-011 | Backup tests cover legacy JSON, tampering, incorrect encryption password and archive rollback. archive-reports.mjs exercises export and restore. Independent clean-device recovery of all tables, files, permissions and counters remains unverified. |
| PB-012 | The current draft carries a revision. recovery.mjs opens two payment dialogs, closes the winner after commit and verifies the stale retry is rejected. Physical power interruption and retry after restoring an old backup remain unverified. |

## Pack inventory and launch gates

These are identified workflows, not certifications. Each pilot requires an owner-approved fixture, refund, close, backup and restore.

| Pack | Current workflow or tool | Next acceptance case |
| --- | --- | --- |
| Kirana | Loose pricing, tracked stock, Khata and customer payments | Sell fractional stock, collect part of credit and reconcile after a return. Confirm custom loose items do not pretend to move a SKU. |
| Supermarket | Scale barcode validation and scan checkout | Run real scanner and scale with duplicate labels, promotions and counted stock. |
| Pharmacy | Expiry rejection, batch allocation and Schedule H register | Validate lots, prescriptions, substitutions and recalls with a licensed pharmacist. |
| Garments | Size and colour matrix creates variants | Reconcile cross-size exchange and price differences, then alterations. |
| Electronics | Repair estimate and delivery | Verify serial custody, warranty and replacement chain. |
| Hardware | Cut calculator and quantity checks | Confirm offcut stock and contractor pricing. Calculator alone does not establish stock movement. |
| Restaurant | Floor, tickets, kitchen, recipes, payment and release | Trial concurrent KOT edits, split seats, wastage and actual kitchen printers. |
| Salon | Stylist appointments, service and billing | Verify overlapping bookings, packages and payout reversals. |
| Temple | Seva bookings, ordinary donations and Hundi | Reconcile independent counts. Obtain statutory approval before any 80G workflow. |
| Blank | Generic catalogue and billing | Verify empty start, custom fields and historic invoice preservation before switching. |

## Reproduction and sign-off

- Run `npm test -- --maxWorkers=2 --testTimeout=30000`, `npx tsc --noEmit` and `npm run build`. No lint script is defined. A loaded parallel run failed the fake IndexedDB performance test. Treat that as a performance risk, not device evidence.
- Run `npm run dev -- --host 127.0.0.1 --port 4179`. Run `node tools/visual-qa/financial-audit.mjs http://127.0.0.1:4179`. Repeat with mobile, routes-print, workspace-flows, branches, archive-reports and service-flows. Set CHROME_PATH where needed.
- Serve the production build using `npm run preview -- --host 127.0.0.1 --port 4181`. Run `node tools/visual-qa/offline-locales.mjs`. The production test also completes an offline sale, reloads, issues a full cash return and verifies stock, invoice and drawer entries after another reload.
- QA owns traces for the remaining audit matrix, keyboard operation, zoom, translations, low-memory Android, iOS, thermal printers, cutters and cash drawers. Record revision, device, role, input, expected and actual state, screenshot and recovery outcome.
- Engineering owns retry safety, restore drills, mapping and performance. Verify clean-device restore before clearing any source storage. Compare counts, totals, permissions, files, sequences and next invoice. Keep an independent encrypted copy.
- Finance owns refund rounding, ledger reconciliation and tax review. Operations owns pilot approval and staff training. Release engineering must verify the deployment SHA against the tested Git commit. A pushed branch alone does not prove deployment.

## Recovery and role checks

The current draft uses an optional revision field. Old carts use their save timestamp until edited. Writes compare the stored revision within the same transaction as the operation. Saving edits, parking, resuming and completing a POS sale reject stale drafts. A successful checkout deletes the draft with the invoice write. If a cart conflict appears, reload and check Invoice History before starting another sale. This protects a shared draft. It cannot identify a manually re-entered sale or an old archive replay.

PBAR and JSON restoration mark active owners with configured PINs inside the restore transaction. A clean installation requires a PIN after restoring a configured owner, even if the previous device did not require one. Keep that PIN available. The factory PIN cannot unlock a protected shop. Local timeout and other browser preferences are device settings. The lock screen replaces the workspace until authentication succeeds. Avoid locking during unsaved form edits. No IndexedDB version change is required for the optional staff and draft fields.

Run `node tools/visual-qa/recovery.mjs http://127.0.0.1:4179` in a disposable browser. The fixture uses a 50 INR item with ten units. It verifies one invoice, nine remaining units, one number consumed and no surviving cart after a competing checkout. A separate browser context rejects a corrupt archive without losing a marker, then imports the working file. It compares all table counts except the audit log, which gains a restore entry, and checks selected values including the tender, counter, image data, pack, role and owner PIN. It also checks cashier denials and an authorized cancellation from Overview. Both Overview and Invoice History use the same cancellation transaction.

The production offline fixture sells one 245 INR item at 360px with networking disabled. It opens Overview after navigation, returns that item, reloads the page and checks that stock is five, one original invoice and one credit note remain, and one cash movement records 245 INR. This run uses headless Chrome on Windows. It does not simulate OS termination, real payments, a physical device or a printer.

Regression evidence for this change includes 196 passing unit tests in 43 files with zero failures or skips, a TypeScript production build, nine offline locale starts, mobile checkout and desktop register, financial audit, branches, service and archive scenarios. Re-run on the candidate release device before sign-off. The pilot gate remains closed for unrestricted rollout.
