# #0001 Backup and restore missing new tables: khataTransactions, cashMovements, cashShifts, heldBills

- 2026-11-03T04:55:52Z `issue`: Backup and restore missing new tables: khataTransactions, cashMovements, cashShifts, heldBills [src/lib/export/json-backup.ts:7]
- 2026-11-03T04:58:38Z `fix`: Included all v2 tables (heldBills, khataTransactions, cashShifts, cashMovements) in BackupData and restore transaction with backwards compatibility [src/lib/export/json-backup.ts:1]
