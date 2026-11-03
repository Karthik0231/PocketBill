# #0007 Printer audit: missing line wrap, missing cancelled banner, non-GST 0% tax lines, WebUSB hardcoded interface, silent retry duplicate risk

- 2026-11-03T06:25:51Z `issue`: Printer audit: missing line wrap, missing cancelled banner, non-GST 0% tax lines, WebUSB hardcoded interface, silent retry duplicate risk [src/lib/printing/escpos.ts]
- 2026-11-03T06:31:08Z `fix`: Fixed word wrapping, added cancelled void banner, omitted 0% GST lines for non-GST bills, dynamic WebUSB endpoint discovery, prevented duplicate print retry [src/lib/printing/escpos.ts:85]
