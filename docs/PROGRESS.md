# PocketBill 2.0 Autonomous Engineering Progress Log

## Active Execution Track
Starting Block 1 (D2: Design System, i18n, Transliteration, Devices, Rebuilt Components).

### Standing Assumptions
1. Self-hosted fonts: System fallbacks with font-face declarations for Plex/Noto Sans without external Google Fonts network calls to preserve strict offline-first integrity.
2. i18n system: Zero-dependency lightweight formatter supporting variable interpolation, pluralization, and instant switch in top bar without page reload. Full strings for `en`, `hi`, `kn`; clean stub dictionaries for `ta`, `te`, `mr`, `ml`, `gu`, `bn`.
3. Native review notes: Created in `NEEDS_NATIVE_REVIEW.md` listing all Hindi and Kannada translations for domain terminology.
4. Transliteration search: In-memory phonetic transliteration map for common Indian retail terms (e.g., cheeni/sugar/shakkara, akki/rice/chawal).
5. Numbers & Currency formatting: Strict integer paise formatted with Indian lakh/crore commas and optional regional words generator.

---
