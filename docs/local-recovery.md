# Local backups and recovery

PocketBill stores records in the current browser profile and site. Clearing site data, losing the device, or deleting the profile can remove the records. Browser storage limits depend on device space and browser policy.

## End of day

1. Finish billing and close other PocketBill tabs. Open Settings and find the backup controls.
2. Export a large archive (.pbar) for large datasets. This file contains unencrypted business data. Save it on encrypted storage with restricted access. Keep another copy off the device.
3. Keep the previous known-good backup. Periodically restore a copy in a separate browser profile using the same database version. Compare invoice counts, recent payments, customer balances and stock with the original.
4. For smaller datasets, the encrypted backup option protects the file with a password. Keep that password separately. JSON and encrypted backups need more memory.

## Recovery

Use only files from a trusted source. Block checksums detect corruption but do not prove who created an archive. The preview checks the manifest. Individual blocks are checked during restore.

Pause sales and make a separate backup first. Review the incoming and current counts carefully. Restore replaces local records, including newer sales. It does not merge changes. Keep the tab open and the device awake until completion.

Settings saves a local safety copy before replacing data. It needs additional free space and shares the same device failure risk. Download that copy before another restore. If a restore fails, check available storage and file compatibility before retrying. Do not clear site data to make space.

Archives require a matching database schema version. Export before updating and test recovery after updating. Use a compatible build in a separate profile to recover older archives. Large archives require browser support for Web Crypto and sufficient space for temporary files and the database transaction.

## Local branches

Open Settings, Business, Local branches. The original database is MAIN. An owner can create a branch using 2–10 uppercase letters or digits starting with a letter. Choose a stable code. It becomes part of the database name and initial invoice prefix. Check the printed invoice series and business details before billing.

Save pending work before switching. Switching reloads this tab. Check the branch code after opening or duplicating a tab. Other open tabs can continue billing in their existing branch. Staff, PIN settings, stock, customers, receipts, and safety copies belong to the selected branch. Set up an owner PIN for each branch that needs a terminal lock. A branch is a local workspace, not a separate device account or an access boundary against someone who controls the browser.

Export every branch separately. Archive, JSON, encrypted JSON and counter sync files carry a branch code. Files predating branch support belong to MAIN. On a replacement device, create the same branch code before restoring. All local branches share the site's storage quota. Clearing site data affects all branches. There is no automatic replication, consolidated balance sheet or stock transfer between devices.

## Document journal

Open Reports, choose the date range and expand Document journal. Each posted sale debits the sales control account and credits taxable revenue, output tax and any adjustments. Credit notes reverse the corresponding amounts. Supplier invoices debit purchases and input tax and credit the purchase control account. CSV exports contain document references and separate debit and credit columns.

The control accounts measure document turnover. They do not represent unpaid balances. Review customer and supplier ledgers for balances. This report excludes payment timing, cash expenses, opening balances and inventory valuation. Check separately for changes after cancellations. An invalid purchase total prevents export.

## Receipt calibration

Choose the printer and paper width in Settings. On a compatible ESC/POS printer, print the test receipt. Check that the last digit and both end bars fit on one physical line. The scale uses 32 columns on 58 mm rolls and 48 on 80 mm rolls. Confirm the sample total is Rs.350.00, then verify a long name, fractional quantities, local script and a multi-page receipt on the actual device. Browser preview cannot verify cutting, drawer operation or printer transport.
