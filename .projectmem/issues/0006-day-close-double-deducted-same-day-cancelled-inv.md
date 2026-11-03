# #0006 Day close double-deducted same-day cancelled invoice cash from expected drawer cash

- 2026-11-03T05:49:28Z `issue`: Day close double-deducted same-day cancelled invoice cash from expected drawer cash [src/features/reports/DayCloseModal.tsx:85]
- 2026-11-03T05:49:39Z `attempt`: Count gross cash received across all invoices generated today; deduct refunds through cash movements [src/features/reports/DayCloseModal.tsx:85] (worked)
- 2026-11-03T05:49:45Z `fix`: Reconciliation counts gross cash sales and drawer cash refunds cleanly with exact 1-to-1 matching [src/features/reports/DayCloseModal.tsx:85]
