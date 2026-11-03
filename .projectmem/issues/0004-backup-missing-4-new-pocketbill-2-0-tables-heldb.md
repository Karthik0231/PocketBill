# #0004 Backup missing 4 new PocketBill 2.0 tables (heldBills, khataTransactions, cashShifts, cashMovements)

- 2026-11-03T05:08:38Z `issue`: Backup missing 4 new PocketBill 2.0 tables (heldBills, khataTransactions, cashShifts, cashMovements) [src/lib/export/json-backup.ts:24]
- 2026-11-03T05:08:42Z `attempt`: Upgraded BackupData to version 2 schema with backward-compatible v1 restore support [src/lib/export/json-backup.ts:24] (worked)
- 2026-11-03T05:08:47Z `fix`: Backup v2 serializes all 12 tables and deserializes v1/v2 archives with automated integrity tests passing [src/lib/export/json-backup.ts:24]
