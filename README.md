# PocketBill — Premium Offline Billing & POS Application

**PocketBill** is a compact, high-speed, mobile-first Point of Sale and Billing application built for retailers, traders, and small businesses. It operates **100% offline**, stores all business data locally in the browser using **IndexedDB (Dexie.js)**, and requires **zero backend servers, zero database hosting fees, and zero cloud subscriptions**.

---

## ⚡ Key Highlights & Architecture

- **Zero-Cost Architecture**: No Node.js server, no MongoDB/Postgres/Firebase, no third-party telemetry, no cloud costs.
- **Offline-First PWA**: Powered by `vite-plugin-pwa` with automatic precaching and Service Worker for seamless offline operation.
- **Accurate Financial Engine**:
  - All monetary values stored and calculated in integer **paise** (1 Rupee = 100 Paise) to avoid JavaScript floating-point drift.
  - Full Indian GST tax calculation engine supporting intra-state (CGST + SGST) and inter-state (IGST) split, inclusive/exclusive pricing, line-level discounts, bill-level discounts, and mathematical rounding to the nearest rupee.
  - Fully tested with Vitest test cases covering all statutory GST scenarios.
- **Thermal & A4 Printing**:
  - **80mm Thermal Receipt** (Standard 3-inch POS printer).
  - **58mm Thermal Receipt** (Compact 2-inch pocket mobile POS).
  - **A4 Tax Invoice** (Detailed B2B/B2C GST Tax Invoice with HSN summary, seller/buyer GSTIN, and bank/UPI details).
- **Client-Side PDF Generation & Sharing**:
  - Instant offline PDF generation using `jsPDF` without relying on server-side rendering or network connectivity.
  - Native Web Share API integration (`navigator.share`) to share invoices directly via WhatsApp, Email, or device apps.
- **Quick Bill Mode**:
  - Instant 1-tap POS mode for peak counter hours: barcode/SKU search, live line editing, and immediate checkout.
- **Local Data Protection**:
  - Full database export and restoration via `.json` backup files.
  - Real-time draft autosave in IndexedDB so cart items survive accidental tab closes or reloads.

---

## 🧭 Navigation Modules

1. **New Bill (POS Workspace)**:
   - Barcode scanning & keyboard search (`F2`).
   - Quick Favorites row and Category filter tabs.
   - Stepper quantity adjustment, direct quantity edit, and line discounts (% or ₹).
   - Customer picker (`F4`) with Walk-in default or quick-add.
   - Bill-level controls: Overall discount, delivery charges, packaging charges, auto round-off.
   - Multi-method checkout modal (`F8` / `Ctrl+Enter`): Cash, UPI, Card, NetBanking, Split Payments, Cash Change Calculator.
2. **Overview**:
   - Real-time financial metrics computed strictly from local database records (Today's Sales, Invoices Count, Cash in Drawer, UPI/Card Collections, Average Bill Value, Outstanding Credit).
   - Date range filters: Today, Yesterday, Last 7 Days, Last 30 Days.
   - Top-selling products by revenue and transaction feed.
3. **Products & Stock**:
   - Product catalog with SKU, barcode, unit, GST slab, pricing mode (inclusive/exclusive), and inventory tracking.
   - Low-stock warning indicators.
   - Stock adjustment modal (+/- stock) with audit movement logging (`stockMovements`).
   - CSV product catalog export.
4. **Customers**:
   - Customer directory with mobile number, GSTIN, place of supply, notes, total purchases, and outstanding credit balances.
   - Direct "Bill Customer" shortcut from customer list.
5. **Invoice History**:
   - Searchable invoice archive with sequential invoice numbering (`PB-0101`, `PB-0102`, etc.).
   - Status filters (Paid, Unpaid, Cancelled) and date filters.
   - Detailed invoice preview modal with 1-click reprint (A4, 80mm, 58mm), PDF download, sharing, and invoice duplication.
   - Controlled cancellation workflow that automatically restores billed inventory back to stock.
6. **Reports & GST**:
   - Financial sales summary with period filters.
   - **GST Summary Table by Tax Slab**: Taxable value, CGST, SGST, IGST, and total tax grouped by rate for easy GSTR-1 and GSTR-3B filing.
   - Payment method breakdown (Cash vs UPI vs Card vs Credit).
   - CSV export for GST filing.
7. **Settings**:
   - **Business Profile**: Store name, tagline, address, phone, email, seller GSTIN, registered state, bank details (A/C, IFSC, UPI ID).
   - **Invoice Settings**: Prefix, next sequence number, padding, footer notes, terms & conditions, receipt size default.
   - **GST Settings**: Enable/disable GST, default pricing mode, default tax rate.
   - **Billing Preferences**: Inventory tracking, negative stock permission, cashier price editing, sound cues.
   - **Backup & Storage**: Full JSON backup export, backup restoration, storage quota monitor, clear demo data, factory reset.

---

## ⌨️ POS Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| **`F2`** | Focus product search input in billing |
| **`F4`** | Open customer selector dialog |
| **`F8`** | Proceed to payment & checkout |
| **`Ctrl + Enter`** | Finalize bill after validating inputs |
| **`Esc`** | Close any modal, bottom sheet, or dropdown |

---

## 🛠️ Technology Stack

- **Framework**: React 18 + Vite 6 + TypeScript
- **Styling**: Tailwind CSS (Custom palette: Deep Forest Green, Charcoal, Warm Ivory, Muted Gold)
- **Database**: IndexedDB via Dexie.js + `dexie-react-hooks`
- **Offline & PWA**: `vite-plugin-pwa` + Workbox
- **Icons**: Lucide React
- **PDF Engine**: jsPDF (client-side offline rendering)
- **Audio Feedback**: Synthesized Web Audio API (zero audio file assets required)
- **Testing**: Vitest unit testing

---

## 🚀 Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Start Development Server
```bash
npm run dev
```

### 3. Run Calculation Unit Tests
```bash
npm test
```

### 4. Build for Production
```bash
npm run build
```

---

## 🌐 Free Static Deployment Instructions

Since PocketBill has zero server dependencies, you can deploy the generated `dist/` folder to any free static host:

- **Netlify**: Drag and drop the `dist/` directory or connect repository with build command `npm run build` and publish directory `dist`.
- **Vercel**: Run `npx vercel` or link Git repo (Framework preset: `Vite`).
- **Cloudflare Pages**: Connect repo with build command `npm run build` and output directory `dist`.
- **GitHub Pages**: Deploy the `dist` directory using `gh-pages` branch.

All data created by users remains securely inside their device's IndexedDB storage.

