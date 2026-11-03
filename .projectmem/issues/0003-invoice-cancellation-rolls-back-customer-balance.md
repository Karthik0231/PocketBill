# #0003 Invoice cancellation rolls back customer balance but does not record offsetting Khata transaction or cash refund movement

- 2026-11-03T04:57:18Z `issue`: Invoice cancellation rolls back customer balance but does not record offsetting Khata transaction or cash refund movement [src/features/invoices/InvoicesView.tsx:117]
- 2026-11-03T04:59:53Z `fix`: Invoice cancellation now atomically creates reversing Khata credit and cash refund drawer movement [src/features/invoices/InvoicesView.tsx:74]
