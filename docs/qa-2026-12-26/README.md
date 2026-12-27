# PocketBill retest, 26 December 2026

**Hold unrestricted commercial release.** Tested local Git revision 2e9d0c3bd2529089bc78998a0ffe5fa988af2657 on Windows in isolated headless Chrome profiles. Tests used fictional data. The production bundle ran locally for offline tests. No live transactions or customer records were involved. The public deployment was not retested. This report describes the tested revision, without product fixes.

## Follow-up changes

The findings below describe the original revision. The follow-up uses cumulative line amounts and invoice rounding for refunds, retains service and delivery fees, and keeps damaged or quarantined goods out of saleable stock. The five browser refund scenarios now reconcile exactly. New receipts settle oldest invoices first only when invoice dues reconcile to the customer balance. Review historical unmatched receipts manually. No historical invoices were rewritten.

Settings, backup, restore, safety snapshots and delta packages require the owner role. Linked business records prevent a reset. Medicine lot registration checks product eligibility, duplicate lots and available quantity. These controls apply inside the application. They cannot secure browser storage against someone controlling the device.

Keep the release review open for physical devices, regulated workflows, finance sign-off and the pack-specific checks below.

### Verification on 27 December

The production build and 208 tests across 44 files passed. Browser checks covered 1,107 route, language and viewport combinations, ten onboarding packs, nine offline locales, offline checkout and return, recovery, branches, service workflows and owner restrictions. Layout checks do not validate translation quality. Settings and catalogue tests passed with 100,000 products and 250,000 customers.

The final build exported 1,000,000 synthetic invoices into a 3,178,808,080-byte archive. Restore attempts were interrupted, including a closed Chrome target and a development reload. The previous revision's million-invoice restore result does not certify this build. A separate run with PB_TEST_BLOCKS=1 restored 50,000 invoices from 158,720,570 bytes and verified the count, selected fields, history lookup and date index. Investigate browser exits and repeat on target hardware before relying on large restores.

### Follow-up verification on 27 December

The isolated desktop Chrome rerun completed the 3,178,808,080-byte PBAR restore. The test deliberately changed the first customer name after export. After restoring, it verified 1,000,000 invoices, the original first customer name and the last invoice's ten items. After closing and reopening Chrome with the same temporary profile it repeated the checks by invoice number and counted 1,000 rows in the first day’s date index. The previous interruptions remain relevant to reliability. This is a sampled recovery test on one desktop, not a full comparison or a phone capacity guarantee.

Run tools/visual-qa/invoice-volume.mjs against a local Vite server with hot reload disabled. The test creates a fresh profile and deletes it on success. A failure retains the logged temporary profile for diagnosis. Allow several GB of free disk space.

Revision 48a49df fixed direct navigation to Settings, which returned HTTP 404 before deployment. With the service worker bypassed, the public mobile page loaded the matching production entry and all 17 direct routes served it. Run node tools/visual-qa/deployment.mjs after deployment. The new temple test verified slot switching, cancelled booking exclusion, escaped names and seven printed column labels against the screen across nine locales. All 1,107 layout checks and 208 tests passed. Only virtual printers were installed. Physical output, native-language review and regulated sign-off remain open.

### Print and finance follow-up

The new receipt checks compare the current dictionary with cancellation, price, payment and grand total labels on 58 mm, 80 mm and A4 layouts. A Tamil 58 mm header exceeded the 181 px print area by 5 px. The narrow layout now places the product description on a separate line and groups each pair of rows for pagination. Browser printing and the HTML invoice PDF path share these labels. Raw ESC/POS uses English labels. Verify the printer code page and item names before relying on that path. Browser kitchen tickets use device-local time.

Run the constrained mobile check in PowerShell with `$env:PB_CONSTRAINED='1'` and `node tools/visual-qa/mobile.mjs http://127.0.0.1:4179`. It uses a 4× CPU slowdown and 128 MiB V8 old-space limit. This does not constrain total device RAM or reproduce Android storage eviction.

The settlement tests include a three-part return with ₹100.01 taxable value, ₹18 GST, ₹5 retained delivery fee and −₹0.01 rounding. The original ₹123 payment produces ₹118 in cumulative refunds. Both the ₹9 CGST plus ₹9 SGST case and the ₹18 IGST case reverse the tax in full. A ₹5 debit remains in sales control. This tests the specified fee policy without establishing the tax treatment of the fee.

### Remaining evidence required for release

- On the shop's 58 mm and 80 mm printers, record model, connection, paper width and character support. Verify long names, cancellation, totals, barcode scanning, QR readability, feed, cut, disconnect and reprint. Check A4 page breaks on a physical print. Use a test account without sending money.
- On the lowest supported phone, record OS, browser, free storage and catalogue size. Complete an offline sale, restart, check stock and payment, issue a return and restore a disposable backup. Confirm that no invoice was duplicated.
- Native reviewers should check each supported language against actual shop terminology, including cancellation notices, tax labels, kitchen order types, delivery challans and error messages.
- A qualified reviewer should sign off on fee taxation, refund rounding, charge allocation, GST classification and applicable regulatory records. Keep tax certificates disabled until eligibility is established.

## Original release blockers

### 1. A full return can refund the wrong amount or fail

Run refund.mjs against the local development server. The fixture uses the application calculator, IndexedDB invoice rows and the actual credit-note operation. Results are integer paise. The agreed test rule is that a full cash return of all goods with no extra charges should reverse the final amount tendered. Confirm the rounding policy with finance.

| Sale | Expected | Actual |
| --- | --- | --- |
| 0.25 kg at ₹155/kg, rounded up | ₹39.00 | ₹38.75, leaving ₹0.25 |
| 0.25 kg at ₹153/kg, rounded down | ₹38.00 | No refund. Refund exceeds payment |
| Three ₹35 units, ₹5 discount, three one-unit returns | ₹100.00 | ₹99.99 |
| Three ₹35 units, ₹4.99 discount, three one-unit returns | ₹100.01 | ₹66.68. Third return refused |
| ₹100 Khata sale, full cash collection, full return | Trace repayment or offer an explicit settlement workflow | Customer balance reached zero. Cash return refused |

In src/lib/calculations/credit-note.ts each return rounds its share independently and checks the sum against the invoice payment. Final rounding on the invoice is missing from that calculation. Allocate cumulative amounts less previously credited amounts. Reconcile the final quantity against the remaining refundable amount, tax and original stock. Separate refundable charges from retained fees. Retest tax-inclusive, split tender, late returns and the document journal, including its rounding tolerance.

In customer-ledger.ts, collectBalance reduces customer debt without allocating cash to individual invoices. For a fully repaid credit invoice, its original totalPaidPaise is still zero. Add payment allocation and a reviewed unallocated-credit path. Do not simply remove the refund cap. Test customers with multiple unpaid bills and an advance.

### 2. Cashier access to owner operations

role.mjs signs into a clean test store as an active cashier and lists enabled Settings controls. Full backup, PBAR export, restore, counter export, spreadsheets, demo cleanup and Factory Reset were enabled. No destructive control was activated. SettingsView.tsx exposes these handlers without a visible owner check. The cancellation and refund restrictions passed separately. Enforce authorization at the operation and UI boundaries. Test direct navigation, shortcuts and role changes. Require owner authentication for data export, replacement and reset.

### 3. Reset can leave partial financial history

Source inspection only. resetDatabase in src/lib/database/seed.ts clears six stores. Credit notes, held bills, Khata history, supplier entries, medicine batches and other linked stores are outside that transaction. Disable reset for linked businesses until a complete scope, backup and rollback policy is approved. Preserve security records explicitly. No reset was run.

### 4. Returned goods and industry separation

Source inspection only. Eligible tracked returns replenish stock even when the free-text reason describes damage. Add saleable, damaged and quarantine dispositions. The pharmacy batch picker reads every active product in the branch. Batch entry checks positive quantity and duplicate lot number but does not reconcile the assigned total with product inventory. Add a stock reconciliation rule and require a mapping or separate business when changing industries. Do not use pack switching as tenant isolation.

## Results and scope

- Production build including TypeScript passed. 196 automated tests in 43 files passed, zero failed or skipped. No lint script is defined.
- 1,107 route checks passed across 41 pack/route pairs, nine languages and three widths (390, 820, 1440). These check rendering, pathname, language and document overflow. They do not certify translation quality, every modal, or every action.
- Ten independent non-GST onboarding runs at alternating 320 and 360 px showed a missing-state alert and retained Karnataka, shop name and selected pack on reload. All had zero products with starter items off. No horizontal document overflow was observed on the reloaded screens.
- Mobile suite passed alone after an 8-second navigation timeout under parallel load. Widths 320, 375, 430 and touch checkout at 360 included fractional sales, invalid discount, quotation, payment, inventory, barcode and batch flows.
- Manual UPI confirmation test disabled submission before confirmation, enabled it after confirmation, and disabled it on revocation and switching back from cash. No money moved. No bank verification was tested.
- The ₹245 ordinary cash refund passed, including simultaneous returns, preserved sale, one note, restored stock and zero net totals. The separate edge cases above still failed.
- Two-tab checkout, stale retry, clean-context restore, wrong PIN denial, protected owner login, cashier refund denial and Overview cancellation passed. Automated tests covered encrypted backup passwords and corruption. This does not simulate device loss or abrupt power failure.
- Production offline startup passed in nine languages. A ₹245 sale, reload and full return preserved the original sale, cash movement and stock without networking.
- 1,000,000 ten-line invoices passed last-receipt lookup, date-index count, PBAR export, restore and selected value checks. Archive size was 3,178,808,080 bytes. No whole-dataset equality, storage exhaustion or phone performance guarantee follows. BillingView still loads the full product catalogue into memory.
- The original settings-volume.mjs failed twice at pack confirmation. The temporary replacement settings.mjs handles native confirmation, targets the business field instead of a branch input, and uses the mobile selector. It passed seven sections, keyboard save, industry change, 100,000 products, CSV, menu paging, SKU search, KOT and 250,000 customers with last-customer selection. Update the repository runner before treating the unmodified suite as green.
- Print simulation measured 181, 272 and 784 px layouts and a six-page PDF. Physical output, cutters, scanners, scales, drawers and Bluetooth reconnection remain unverified.

## Pack evidence and next acceptance checks

All ten packs passed the fresh setup described above. Listed gaps include both missing functionality and scenarios without end-to-end proof. Do not infer certification from calculator or route coverage.

| Pack | Checked | Missing proof or work |
| --- | --- | --- |
| Kirana | Fractional pricing, quotation, customer payment and cash return | Fix rounded returns, link loose SKU stock, reconcile repaid Khata |
| Supermarket | Valid and invalid weighted labels and checkout | Scanner and scale hardware, promotions, duplicate scans, stock count |
| Pharmacy | Expired rejection, batch allocation, Schedule H, return concurrency | Prevent unrelated products, reconcile lot stock, quarantine and recall, pharmacist approval |
| Garments | Matrix creation, zero opening stock, attributes and inventory | Exchange between variants with price difference and alteration tracking |
| Electronics | Estimate, repair creation and delivery, IMEI validation tests | Duplicate serial custody, replacement and warranty claim lifecycle |
| Hardware | Fractional pricing, cut waste calculation, invalid cuts | Saved offcut stock, repeated cuts and contractor pricing reconciliation |
| Restaurant | Table order, KOT, reprint, kitchen recovery, recipe consumption, payment and release | Independently paid seats, transfer conflicts, wastage, real kitchen printer |
| Salon | Booking, checkout, completion, slot and commission calculations | Multi-slot overlap, package balances, commission reversals |
| Temple | Route checks and service tests for capacity, receipts, rescheduling, Hundi and ordinary donations | Full operator walkthrough, independent cash count and statutory review. Unverified 80G certification remains disabled |
| Blank | Empty setup and shared POS, overview and products routes | Custom field persistence, historical document preservation and full sale lifecycle |

## Reproduction

Use only a disposable local checkout and synthetic data. No production URL or real personal data. Start the project with npm run dev -- --host 127.0.0.1 --port 4179. From the project root run node docs/qa-2026-12-26/refund.mjs http://127.0.0.1:4179. Repeat for packs, role and tender. Run node tools/visual-qa/settings-volume.mjs http://127.0.0.1:4179 separately. Diagnostic probes print observations and may exit normally even when the result is incorrect. Compare against the tables above. Run high-volume tests separately on a machine with sufficient disk space.

Repository checks used npm run build and npm test -- --maxWorkers=2 --testTimeout=30000. Under tools/visual-qa run routes-print, workspace-flows, financial-audit, recovery, branches, service-flows, archive-reports, mobile and invoice-volume with the same local origin. Use npm run preview -- --host 127.0.0.1 --port 4181 for offline-locales.mjs.

Finance should approve refund and credit allocation rules. Engineering should enforce permissions, repair reset scope and reconcile stock. QA should rerun these checks on low-memory devices and actual shop peripherals. Obtain industry and tax review before regulated deployment.
