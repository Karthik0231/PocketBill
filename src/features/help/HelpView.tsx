import React, { useState } from 'react';
import {
  HelpCircle,
  Search,
  ShoppingCart,
  Package,
  Scan,
  Zap,
  CreditCard,
  Percent,
  Users,
  PauseCircle,
  Printer,
  History,
  HardDrive,
  Keyboard,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  BookOpen,
  FileText,
} from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/lib/i18n/i18n-context';

interface HelpTopic {
  id: string;
  title: string;
  category: 'Billing' | 'Store Setup' | 'Hardware & Data' | 'Accounting';
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  steps: {
    title: string;
    description: string;
  }[];
  tips?: string[];
  shortcuts?: { key: string; action: string }[];
}

const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'setup',
    title: '1. First-Time Store & GST Setup',
    category: 'Store Setup',
    icon: BookOpen,
    summary: 'Configure your shop name, address, GSTIN, and default billing preferences in under 2 minutes.',
    steps: [
      {
        title: 'Open Settings',
        description: 'Click Settings in the left sidebar to open the configuration dashboard.',
      },
      {
        title: 'Enter Business Information',
        description: 'Provide your Shop / Enterprise Name, contact phone number, address, and 15-digit GSTIN (e.g. 27AABCU9603R1ZM). These appear automatically on printed and PDF bills.',
      },
      {
        title: 'Choose Billing Experience Mode',
        description: 'Select Simple (1-click cash retail), Standard (split payments & parked bills), or Advanced (HSN, IGST interstate supply & custom charges).',
      },
      {
        title: 'Save Preferences',
        description: 'Click "Save Settings". All settings are stored locally in your browser with zero cloud dependency.',
      },
    ],
    tips: [
      'If you operate under the GST Composition Scheme, toggle "Enable Composition Scheme" in Settings to hide separate tax lines on retail bills.',
      'Bank and UPI VPA details entered in Business Profile automatically render a dynamic Bharat UPI QR code on A4 tax invoices.',
    ],
  },
  {
    id: 'products',
    title: '2. Adding & Managing Products',
    category: 'Store Setup',
    icon: Package,
    summary: 'Build your catalogue with selling prices, tax slabs, units of measure, and low-stock alerts.',
    steps: [
      {
        title: 'Navigate to Products & Stock',
        description: 'Click "Products & Stock" in the sidebar and tap the "+ Add Product" button.',
      },
      {
        title: 'Enter Essential Product Details',
        description: 'Type the item name (e.g. Basmati Rice 5kg), selling price (₹), unit (kg, pcs, pkt, ltr), and category.',
      },
      {
        title: 'Set GST Rate & Stock',
        description: 'Select tax rate (0%, 5%, 12%, 18%, 28%) and initial stock quantity. Check "Pin to Quick Picks" for top-selling items to feature on the POS home screen.',
      },
      {
        title: 'Bulk Import from CSV (Optional)',
        description: 'Have hundreds of items in Excel? Click "Import CSV" to upload your entire product catalog in one second.',
      },
    ],
    tips: [
      'PocketBill automatically tracks stock movements on every bill finalized or cancelled.',
      'Items with stock below their threshold automatically show a warning badge in the POS catalogue.',
    ],
  },
  {
    id: 'non-scanner-billing',
    title: '3. Create a Bill Without a Scanner',
    category: 'Billing',
    icon: ShoppingCart,
    summary: 'No barcode scanner? PocketBill is designed for ultra-fast touch and keyboard counter billing.',
    steps: [
      {
        title: 'Tap Any Product Card',
        description: 'On the New Bill (POS) screen, click or tap any product tile in the catalogue. It instantly adds 1 unit to the bill.',
      },
      {
        title: 'Filter by Category Chips',
        description: 'Tap category chips (All, Favourites, Groceries, Dairy, Beverages) to narrow down items in your catalogue instantly.',
      },
      {
        title: 'Instant Search by Typing',
        description: 'Press F2 to focus the search box. Type 2-3 letters of any product name, and press Enter to add the matching item.',
      },
      {
        title: 'Fast Keyboard Quantity Stepping',
        description: 'In the cart, click + or - or type the exact quantity (supports decimals like 1.25 kg for weighed produce).',
      },
    ],
    tips: [
      'Click the ₹ calculator icon on any weight-based product (like grains or ghee) to compute grams automatically from a rupee budget (e.g., ₹50 gives 312g).',
    ],
  },
  {
    id: 'barcode-scanning',
    title: '4. Barcode Scanning (Physical & Camera)',
    category: 'Billing',
    icon: Scan,
    summary: 'Use any USB or Bluetooth barcode scanner, or your laptop/phone camera as a scanner.',
    steps: [
      {
        title: 'Physical Handheld Barcode Scanners',
        description: 'Connect your USB or wireless handheld barcode scanner. No driver needed! Any barcode scanned while on the POS screen adds the product immediately.',
      },
      {
        title: 'Camera Barcode Scanner',
        description: 'Tap the "Camera" button next to search. Allow camera permissions to use your smartphone or webcam to scan EAN-13, UPC, and Code-128 barcodes.',
      },
      {
        title: 'Continuous Scan Mode',
        description: 'In camera mode, audio chime confirms each scan. Items are added successively without closing the viewfinder.',
      },
    ],
    tips: [
      'Ensure barcode field in product edit matches the 12/13-digit EAN code printed on packaging.',
    ],
  },
  {
    id: 'quick-bill',
    title: '5. High-Velocity Quick Bill Mode',
    category: 'Billing',
    icon: Zap,
    summary: 'Optimized for high-rush kirana counters, supermarkets, and peak evening billing.',
    steps: [
      {
        title: 'Turn On Quick Bill',
        description: 'Toggle Quick Bill Mode in the sidebar or top bar (or press shortcut).',
      },
      {
        title: 'Auto-Focused Input',
        description: 'The search field stays persistently focused. Scan or type and press Enter repeatedly without touching the mouse.',
      },
      {
        title: 'Quantity Multipliers (1x, 2x, 5x, 10x)',
        description: 'Click 2x or 5x in the top banner to add quantities in bulk with single taps.',
      },
      {
        title: '1-Click Exact Cash Checkout',
        description: 'Click "Exact Cash [Pay]" to finalize the invoice in 1 click, print the receipt, and reset the cart for the next customer.',
      },
    ],
    tips: [
      'Quick Bill retains 100% of GST compliance, inventory deduction, and invoice serialization.',
    ],
  },
  {
    id: 'payments',
    title: '6. Payment Methods & Split Payments',
    category: 'Accounting',
    icon: CreditCard,
    summary: 'Accept Cash with change returned calculator, Bharat UPI QR codes, Cards, and Split Payments.',
    steps: [
      {
        title: 'Open Payment Screen',
        description: 'Click "Proceed to Payment [F8]" or press Ctrl+Enter from the cart.',
      },
      {
        title: 'Cash Payment with Tender Calculation',
        description: 'Type customer tendered amount (e.g. ₹500 note for ₹380 bill). PocketBill displays the exact change to return (₹120).',
      },
      {
        title: 'Instant Bharat UPI QR Code',
        description: 'Select UPI. A dynamic QR code encoded with your shop UPI VPA and exact paise total appears for the customer to scan with PhonePe, GPay, or Paytm.',
      },
      {
        title: 'Split Payment Across Methods',
        description: 'Collect part cash (e.g. ₹200) and balance via UPI or Credit (Udhar). PocketBill tracks multi-split tender entries on the invoice.',
      },
    ],
    tips: [
      'Credit (Khata) payment option is enabled whenever a registered customer is selected.',
    ],
  },
  {
    id: 'gst',
    title: '7. Indian GST Rates & Interstate Rules',
    category: 'Accounting',
    icon: Percent,
    summary: 'Autonomous CGST, SGST, and IGST calculation with backward and forward inclusive/exclusive tax engines.',
    steps: [
      {
        title: 'Intrastate Supply (Within Same State)',
        description: 'When buyer and seller are in the same state (e.g. Maharashtra), tax is automatically split 50/50 into CGST and SGST.',
      },
      {
        title: 'Interstate Supply (B2B Across States)',
        description: 'When place of supply differs from your registered state, PocketBill automatically switches to single-tier IGST.',
      },
      {
        title: 'Tax Inclusive vs Exclusive Pricing',
        description: 'Configure products with inclusive pricing (tax built into consumer shelf price) or exclusive pricing. Calculator accurately computes backwards without penny drift.',
      },
      {
        title: 'Auto Round-Off',
        description: 'Automatic Indian 50-paise commercial round-off ensures exact rupee totals for cash registers.',
      },
    ],
    tips: [
      'View summary GST reports under "Reports & GST" for easy GSTR-1 and GSTR-3B monthly filing.',
    ],
  },
  {
    id: 'khata',
    title: '8. Customer Khata (Udhar & Repayments)',
    category: 'Accounting',
    icon: Users,
    summary: 'Maintain clean digital Khata ledgers with zero math errors and WhatsApp payment reminders.',
    steps: [
      {
        title: 'Add a Customer',
        description: 'Go to Customers and click "+ Add Customer". Enter their name and phone number.',
      },
      {
        title: 'Sell on Credit (Udhar)',
        description: 'In POS, select the customer (F4). At payment, choose "Credit (Khata)". The bill total is debited to their Khata balance.',
      },
      {
        title: 'Record Cash or UPI Repayments',
        description: 'Open Customers -> tap "Khata" -> click "+ Record Payment". Enter amount received. Outstanding balance decreases immediately.',
      },
      {
        title: 'Send WhatsApp Balance Reminder',
        description: 'Click "WhatsApp Reminder" to draft a friendly reminder message with outstanding balance and UPI payment link.',
      },
    ],
    tips: [
      'Khata ledger entries are cryptographically linked to original invoice numbers for complete audit safety.',
    ],
  },
  {
    id: 'held-bills',
    title: '9. Parking & Resuming Held Bills',
    category: 'Billing',
    icon: PauseCircle,
    summary: 'Customer forgot their wallet or stepped away? Park their cart and serve the next person.',
    steps: [
      {
        title: 'Hold Current Bill (F6)',
        description: 'Click the "Hold (F6)" button in the POS header toolbar. The current cart items, customer, and discounts are safely parked.',
      },
      {
        title: 'Serve Next Customer',
        description: 'Your billing workspace immediately resets to a fresh cart so you can bill the next customer without delay.',
      },
      {
        title: 'Resume Parked Bill',
        description: 'Click "Parked" button (displays active count badge). Review parked bills and tap "Resume" to restore the cart.',
      },
    ],
    tips: [
      'Multiple bills can be parked simultaneously without any data loss.',
    ],
  },
  {
    id: 'printers',
    title: '10. Thermal Printer Setup (58mm / 80mm / A4)',
    category: 'Hardware & Data',
    icon: Printer,
    summary: 'Connect 2-inch or 3-inch thermal POS receipt printers via Bluetooth, USB, or browser print.',
    steps: [
      {
        title: 'Open Printer Setup',
        description: 'Go to Settings -> Printer Setup tab -> click "Easy Connection Wizard".',
      },
      {
        title: 'Select Printer Type & Width',
        description: 'Choose 58mm (2-inch pocket thermal), 80mm (3-inch counter POS), or A4 Full Tax Invoice.',
      },
      {
        title: 'Pair Bluetooth or USB Device',
        description: 'Select Bluetooth or USB. Browser will display nearby ESC/POS devices. Select your thermal printer to pair.',
      },
      {
        title: 'Print Test Receipt',
        description: 'Click "Test Print" to verify alignment, font density, paper cutting, and store header.',
      },
    ],
    tips: [
      'Chrome or Edge on Android and Windows provide native Web Bluetooth and WebUSB support.',
      'For standard desktop printers, the System Default printer mode works universally across all browsers.',
    ],
  },
  {
    id: 'invoices',
    title: '11. Invoice History, Reprints & WhatsApp',
    category: 'Billing',
    icon: History,
    summary: 'Search past bills, reprint receipts anytime, share bills via WhatsApp, or process refunds.',
    steps: [
      {
        title: 'Search Past Invoices',
        description: 'Open Invoice History. Search by invoice number (#PB-0101), customer name, or phone number.',
      },
      {
        title: 'Reprint Thermal Receipt or A4 PDF',
        description: 'Click "View" on any invoice. Tap "Print Thermal" or "Download PDF" to reissue a bill.',
      },
      {
        title: 'Share Digital Bill on WhatsApp',
        description: 'Click the WhatsApp icon to generate an formatted message with bill breakdown and direct customer link.',
      },
      {
        title: 'Safe Cancellation & Stock Reversal',
        description: 'Need to cancel a bill? Click "Cancel Bill". Enter the reason. Inventory and customer balances are atomically restored.',
      },
    ],
    tips: [
      'Cancelled invoices retain their serialized invoice number and are flagged as CANCELLED in GST audits.',
    ],
  },
  {
    id: 'backup',
    title: '12. Offline Backup & Data Restoration',
    category: 'Hardware & Data',
    icon: HardDrive,
    summary: 'PocketBill is 100% offline. Create secure JSON backups to safeguard your business records.',
    steps: [
      {
        title: 'Export Backup File',
        description: 'In Settings -> "Backup & Storage" tab (or Sidebar footer), click "Export Backup".',
      },
      {
        title: 'Save to USB Drive or Google Drive',
        description: 'A single JSON file containing all products, customers, invoices, and settings is downloaded to your device.',
      },
      {
        title: 'Restoring on a New Device',
        description: 'Opening PocketBill on a new laptop or tablet? Go to Settings -> Backup -> click "Restore Backup" and select your JSON file.',
      },
      {
        title: 'Verify Restore',
        description: 'PocketBill atomically verifies data integrity and migrates tables without losing historical records.',
      },
    ],
    tips: [
      'We recommend exporting a backup at the end of every business day.',
      'Your data never leaves your computer; zero third-party cloud servers can access your business financials.',
    ],
  },
  {
    id: 'hardware_troubleshooting',
    title: 'Hardware Troubleshooting Cheat Sheet',
    category: 'Hardware & Data',
    icon: Printer,
    summary: 'Serial baud rates, USB vendor IDs (VID), thermal paper widths, and print alignment reference for counter hardware.',
    steps: [
      {
        title: 'Baud Rates & Communication Settings',
        description: 'Standard serial / COM port thermal printers require 9600 bps or 115200 bps (8 data bits, no parity, 1 stop bit, RTS/CTS or DTR/DSR flow control). Bluetooth SPP profiles default to 9600 bps.',
      },
      {
        title: 'Common Thermal Printer USB Vendor IDs (VID)',
        description: 'Epson: 0x04B8 | Star Micronics: 0x0519 | Xprinter: 0x1FC9 / 0x0416 | Citizen: 0x2730 | Posiflex: 0x0D3A | Generic POS-58/80: 0x0483 / 0x0493. Ensure browser site permissions allow WebUSB connection.',
      },
      {
        title: 'Print Widths & Dot Density Calibration',
        description: '58mm Paper Roll: 384 dots per line (48mm printable area). 80mm Paper Roll: 576 dots per line (72mm printable area). Use integer raster scaling to prevent blurry barcodes.',
      },
      {
        title: 'Cash Drawer Trigger Pulse',
        description: 'Pin 2 connection using standard ESC/POS command ESC p 0 25 250 (50ms pulse duration). Verified compatible with RJ11 / RJ12 cash drawers.',
      },
    ],
    tips: [
      'If test prints feed paper but print blank, check thermal paper orientation - thermal coating is only on one side.',
      'For Android USB OTG connections, accept the USB device permission prompt when plugging in the printer.',
    ],
  },
  {
    id: 'tax_legal_checklist',
    title: 'Tax & Statutory Legal Checklist for Shop Owners',
    category: 'Accounting',
    icon: FileText,
    summary: 'Statutory compliance guide covering GST registration thresholds, e-invoicing mandates, pharmacy drug licenses, and FSSAI rules.',
    steps: [
      {
        title: 'GST Registration Thresholds',
        description: 'Goods Suppliers: Mandatory registration above Rs 40 Lakhs annual aggregate turnover (Rs 20 Lakhs for special category states). Services Providers: Threshold is Rs 20 Lakhs (Rs 10 Lakhs for special category). Composition Scheme: Eligible up to Rs 1.5 Crore annual turnover with flat 1% rate for traders/manufacturers.',
      },
      {
        title: 'e-Invoicing Mandate (Rule 48(4))',
        description: 'Mandatory for all B2B and export invoices if aggregate turnover exceeded Rs 5 Crore in any preceding financial year since 2017-18. B2C retail sales remain exempt from IRN generation.',
      },
      {
        title: 'Pharmacy Statutory Compliance (Drugs & Cosmetics Act)',
        description: 'Retail Form 20 / 21 Drug License numbers must be clearly printed on tax invoice headers. Schedule H and H1 prescription drugs require doctor registration details and mandatory entry in Form 35 register retained for 2 years.',
      },
      {
        title: 'FSSAI Food License Display Requirement',
        description: 'Under Food Safety and Standards (Licensing and Registration) Regulations, every food business operator must print their 14-digit FSSAI license number on all cash receipts and display the certificate at the billing counter.',
      },
    ],
    tips: [
      'Statutory compliance advisory: Verify applicable thresholds, tax rates, and filing deadlines with your Chartered Accountant (CA) or certified tax practitioner.',
      'Always retain physical or offline encrypted digital backup registers for the statutory minimum of 6 years under Section 36 of GST Act.',
    ],
  },
];

const KEYBOARD_SHORTCUTS = [
  { key: 'F2', action: 'Focus product search / barcode input' },
  { key: 'F4', action: 'Select or change customer' },
  { key: 'F6', action: 'Hold / Park active bill' },
  { key: 'F8', action: 'Open payment & checkout modal' },
  { key: 'Ctrl + Enter', action: 'Quick checkout / Proceed to payment' },
  { key: 'Enter', action: 'Add highlighted item / Barcode submit' },
  { key: 'Esc', action: 'Close active modal / Clear focus' },
];

const FAQS = [
  {
    q: 'Does PocketBill work without an internet connection?',
    a: 'Yes! PocketBill is 100% offline-first. All data lives securely inside your device\'s local IndexedDB database. You can bill, print receipts, and manage stock completely offline.',
  },
  {
    q: 'Can I use PocketBill on my Android phone or tablet?',
    a: 'Absolutely. PocketBill is a Progressive Web App (PWA). Open Chrome on your phone, navigate to PocketBill, tap the three dots menu, and select "Add to Home screen" to install it like a native app.',
  },
  {
    q: 'What happens if my browser cache gets cleared?',
    a: 'PocketBill uses persistent browser storage which is protected from ordinary cache clears. However, regular weekly JSON backups (Settings -> Backup) are strongly recommended for absolute peace of mind.',
  },
  {
    q: 'How do I handle loose items sold by weight (kg/gm)?',
    a: 'In product setup, select "kg" or "gm" as the unit. In cart, enter decimal quantities like 0.75 kg. You can also tap the ₹ Calculator icon to convert any rupee amount to exact grams.',
  },
];

export const HelpView: React.FC = () => {
  const { t: tLang } = useTranslation();
  const [selectedTopicId, setSelectedTopicId] = useState<string>('setup');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const categories = ['all', 'Billing', 'Store Setup', 'Hardware & Data', 'Accounting'];

  const getCategoryLabel = (cat: string) => {
    if (cat === 'all') return tLang('help.all_topics');
    if (cat === 'Billing') return tLang('help.billing_cat');
    if (cat === 'Store Setup') return tLang('help.store_cat');
    if (cat === 'Hardware & Data') return tLang('help.hardware_cat');
    if (cat === 'Accounting') return tLang('help.accounting_cat');
    return cat;
  };

  const filteredTopics = HELP_TOPICS.filter((topic) => {
    const matchesCat = selectedCategory === 'all' || topic.category === selectedCategory;
    const matchesQuery =
      !searchQuery ||
      topic.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      topic.summary.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesQuery;
  });

  const activeTopic = HELP_TOPICS.find((t) => t.id === selectedTopicId) || HELP_TOPICS[0];
  const IconComponent = activeTopic.icon;

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-16">
      {/* 1. HEADER BANNER */}
      <div className="bg-[#162d24] text-white p-5 sm:p-6 rounded-2xl shadow-sm border border-brand-800">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-800/60 text-emerald-200 text-xs font-semibold">
              <BookOpen className="w-3.5 h-3.5" />
              <span>PocketBill Knowledge Base & Manual</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              {tLang('help.title')}
            </h1>
            <p className="text-xs sm:text-sm text-neutral-300 max-w-xl">
              {tLang('help.subtitle')}
            </p>
          </div>

          <div className="w-full sm:w-72">
            <Input
              prefixText={<Search className="w-4 h-4 text-neutral-400" /> as any}
              placeholder={tLang('help.search_placeholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-white/10 border-white/20 text-white placeholder:text-neutral-400"
            />
          </div>
        </div>
      </div>

      {/* 2. MAIN 2-COLUMN DOCUMENTATION LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT COLUMN: TOPIC SELECTION (4 cols) */}
        <div className="lg:col-span-4 space-y-3">
          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 capitalize ${
                  selectedCategory === cat
                    ? 'bg-[#162d24] text-white font-semibold shadow-xs'
                    : 'bg-white dark:bg-neutral-850 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100'
                }`}
              >
                {getCategoryLabel(cat)}
              </button>
            ))}
          </div>

          {/* Topics List */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-800 shadow-xs max-h-[640px] overflow-y-auto">
            {filteredTopics.length === 0 ? (
              <div className="p-6 text-center text-xs text-neutral-500">
                No guides matching "{searchQuery}"
              </div>
            ) : (
              filteredTopics.map((topic) => {
                const isSelected = topic.id === activeTopic.id;
                const TopicIcon = topic.icon;

                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setSelectedTopicId(topic.id)}
                    className={`w-full text-left p-3.5 transition-colors flex items-start gap-3 ${
                      isSelected
                        ? 'bg-brand-50/70 dark:bg-brand-950/30 border-l-4 border-brand-700 dark:border-brand-400'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-850'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-brand-700 text-white'
                          : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      <TopicIcon className="w-4 h-4" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate">
                          {topic.title}
                        </span>
                        <span className="text-[10px] text-neutral-400 shrink-0 font-medium">
                          {topic.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-500 line-clamp-1 mt-0.5">
                        {topic.summary}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Quick Keyboard Shortcuts Widget */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-neutral-900 dark:text-neutral-100">
              <Keyboard className="w-4 h-4 text-brand-700" />
              <span>Keyboard POS Shortcuts</span>
            </div>
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
              {KEYBOARD_SHORTCUTS.map((sc, i) => (
                <div key={i} className="py-1.5 flex items-center justify-between">
                  <kbd className="px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded text-[11px] font-bold text-neutral-800 dark:text-neutral-200">
                    {sc.key}
                  </kbd>
                  <span className="text-neutral-600 dark:text-neutral-400 text-[11px]">{sc.action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: ACTIVE GUIDE DETAILS (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
            {/* Guide Header */}
            <div className="flex items-start gap-4 pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div className="w-12 h-12 rounded-xl bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800 flex items-center justify-center text-brand-800 dark:text-brand-300 shrink-0">
                <IconComponent className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                  {activeTopic.category}
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100">
                  {activeTopic.title}
                </h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {activeTopic.summary}
                </p>
              </div>
            </div>

            {/* Step-by-Step Instructions */}
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 uppercase tracking-wide">
                Action Steps:
              </h3>

              <div className="space-y-3">
                {activeTopic.steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#FAF8F5]/60 dark:bg-neutral-850/50 flex items-start gap-3.5"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#162d24] text-white flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <div className="space-y-1">
                      <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                        {step.title}
                      </h4>
                      <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pro Tips Section */}
            {activeTopic.tips && activeTopic.tips.length > 0 && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200 uppercase tracking-wide">
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                  <span>Shopkeeper Pro Tips:</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                  {activeTopic.tips.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Frequently Asked Questions Accordion */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-brand-700" />
              <span>Frequently Asked Questions (FAQ)</span>
            </h3>

            <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
              {FAQS.map((faq, i) => (
                <div key={i} className="py-3 space-y-1">
                  <h4 className="font-semibold text-neutral-900 dark:text-neutral-100 text-xs sm:text-sm">
                    {faq.q}
                  </h4>
                  <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {faq.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

