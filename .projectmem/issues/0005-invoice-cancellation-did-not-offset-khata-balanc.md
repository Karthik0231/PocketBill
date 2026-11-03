# #0005 Invoice cancellation did not offset Khata balance or record cash drawer refund

- 2026-11-03T05:08:50Z `issue`: Invoice cancellation did not offset Khata balance or record cash drawer refund [src/features/invoices/InvoicesView.tsx:136]
- 2026-11-03T05:08:55Z `attempt`: Added credit khataTransaction for balanceDuePaise and out cashMovement for cash payment on invoice cancellation [src/features/invoices/InvoicesView.tsx:136] (worked)
- 2026-11-03T05:08:58Z `fix`: Invoice cancellation atomically restores Khata ledger balance and records cash drawer refund transaction [src/features/invoices/InvoicesView.tsx:136]
