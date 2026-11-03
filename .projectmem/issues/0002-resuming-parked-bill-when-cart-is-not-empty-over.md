# #0002 Resuming parked bill when cart is not empty overwrites active cart without warning or parking

- 2026-11-03T04:56:12Z `issue`: Resuming parked bill when cart is not empty overwrites active cart without warning or parking [src/features/billing/BillingView.tsx:325]
- 2026-11-03T04:59:05Z `fix`: Added auto-park safeguard before resuming a held bill when cart already has active items [src/features/billing/BillingView.tsx:378]
