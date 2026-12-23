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
