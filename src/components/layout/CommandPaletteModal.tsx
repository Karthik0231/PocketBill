import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  ShoppingCart,
  Package,
  Users,
  FileText,
  BarChart3,
  Settings,
  HelpCircle,
  Moon,
  Sun,
  Zap,
  Download,
  Languages,
  Plus,
  Clock,
  Layers,
  ArrowRight,
  CalendarCheck,
  Heart,
  ScrollText,
  Building2,
  UtensilsCrossed,
  Scissors,
  Truck,
} from 'lucide-react';
import { db } from '@/lib/database/db';
import { Product } from '@/types/models';
import { formatCurrency } from '@/lib/calculations/money';
import { useSettings } from '@/context/SettingsContext';
import { useDomain } from '@/context/DomainContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { matchesTransliterated } from '@/lib/utils/transliteration';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectView: (view: string) => void;
  onToggleQuickBill?: () => void;
  onNewBill?: () => void;
  onOpenShortcuts?: () => void;
  onOpenHelp?: () => void;
  onOpenTour?: () => void;
  onAddProductToBill?: (product: Product) => void;
}

interface PaletteAction {
  id: string;
  category: 'Navigation' | 'Actions' | 'Settings';
  title: string;
  subtitle?: string;
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
  handler: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  onSelectView,
  onToggleQuickBill,
  onNewBill,
  onOpenShortcuts,
  onOpenHelp,
  onOpenTour,
  onAddProductToBill,
}) => {
  const { settings, updateSettings } = useSettings();
  const { activePack } = useDomain();
  const { locale, setLocale } = useTranslation();
  const isTemple = activePack.id === 'temple-trust';
  const isRestaurant = activePack.id === 'restaurant-qsr';
  const isSalon = activePack.id === 'salon-spa';
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [products, setProducts] = useState<Product[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load products when open
  useEffect(() => {
    if (isOpen) {
      db.products.limit(100).toArray().then(setProducts).catch(() => {});
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const toggleTheme = () => {
    const next = settings.ui.theme === 'dark' ? 'light' : 'dark';
    updateSettings({ ui: { ...settings.ui, theme: next } });
  };

  const baseActions: PaletteAction[] = useMemo(
    () => [
      // Navigation
      ...(isTemple
        ? [
            {
              id: 'nav-temple-booking',
              category: 'Navigation' as const,
              title: 'Seva Booking (POS)',
              subtitle: 'Book sevas, generate sankalpa, print slips and tokens',
              icon: CalendarCheck,
              handler: () => onSelectView('temple_booking'),
            },
            {
              id: 'nav-temple-seva',
              category: 'Navigation' as const,
              title: 'Seva Master',
              subtitle: 'Configure sevas, poojas, schedules and capacity',
              icon: Building2,
              handler: () => onSelectView('temple_seva'),
            },
            {
              id: 'nav-temple-donations',
              category: 'Navigation' as const,
              title: 'Donations & Hundi',
              subtitle: 'Record donations, hundi count, 80G receipts',
              icon: Heart,
              handler: () => onSelectView('temple_donations'),
            },
            {
              id: 'nav-temple-devotees',
              category: 'Navigation' as const,
              title: 'Devotees & Donors',
              subtitle: 'Devotee directory, family sankalpa, WhatsApp reminders',
              icon: Users,
              handler: () => onSelectView('temple_devotees'),
            },
            {
              id: 'nav-temple-priests-list',
              category: 'Navigation' as const,
              title: "Priest's Daily List",
              subtitle: "Today's booked sevas, tokens, gothra and sankalpa",
              icon: ScrollText,
              handler: () => onSelectView('temple_priests_list'),
            },
            {
              id: 'nav-temple-reports',
              category: 'Navigation' as const,
              title: 'Temple Reports',
              subtitle: 'Seva collections, hundi reconciliation, 80G register',
              icon: BarChart3,
              handler: () => onSelectView('temple_reports'),
            },
          ]
        : []),
      ...(isRestaurant
        ? [
            {
              id: 'nav-restaurant-floor',
              category: 'Navigation' as const,
              title: 'Restaurant Floor & KOT',
              subtitle: 'Manage dining tables, running orders and KOT tickets',
              icon: UtensilsCrossed,
              handler: () => onSelectView('restaurant_floor'),
            },
          ]
        : []),
      ...(isSalon
        ? [
            {
              id: 'nav-salon-appointments',
              category: 'Navigation' as const,
              title: 'Salon Appointments',
              subtitle: 'Stylist daily slots, bookings and commission summary',
              icon: Scissors,
              handler: () => onSelectView('salon_appointments'),
            },
          ]
        : []),
      {
        id: 'nav-suppliers',
        category: 'Navigation',
        title: 'Suppliers & Purchase ITC',
        subtitle: 'Distributor payables, purchase bills and input GST',
        icon: Truck,
        handler: () => onSelectView('suppliers'),
      },
      {
        id: 'nav-billing',
        category: 'Navigation',
        title: 'Billing Terminal (POS)',
        subtitle: 'Switch to active register',
        shortcut: 'F1',
        icon: ShoppingCart,
        handler: () => onSelectView('billing'),
      },
      {
        id: 'nav-products',
        category: 'Navigation',
        title: 'Products & Inventory',
        subtitle: 'Catalogue, stock and prices',
        icon: Package,
        handler: () => onSelectView('products'),
      },
      {
        id: 'nav-customers',
        category: 'Navigation',
        title: 'Customers & Khata',
        subtitle: 'Directory and ledger balances',
        icon: Users,
        handler: () => onSelectView('customers'),
      },
      {
        id: 'nav-invoices',
        category: 'Navigation',
        title: 'Invoice History',
        subtitle: 'Past bills, refunds and duplicates',
        icon: FileText,
        handler: () => onSelectView('invoices'),
      },
      {
        id: 'nav-reports',
        category: 'Navigation',
        title: 'Reports & GST',
        subtitle: 'GSTR-1, tax summary and sales',
        icon: BarChart3,
        handler: () => onSelectView('reports'),
      },
      {
        id: 'nav-settings',
        category: 'Navigation',
        title: 'Settings & Hardware',
        subtitle: 'Printer, store details and tax setup',
        icon: Settings,
        handler: () => onSelectView('settings'),
      },
      {
        id: 'nav-help',
        category: 'Navigation',
        title: 'Help Manual',
        subtitle: 'Operational tutorials and guide',
        icon: HelpCircle,
        handler: () => (onOpenHelp ? onOpenHelp() : onSelectView('help')),
      },

      // POS Actions
      {
        id: 'act-new-bill',
        category: 'Actions',
        title: 'New Bill (Clear Active Cart)',
        subtitle: 'Reset cart to start a new sale',
        shortcut: 'Ctrl+N',
        icon: Plus,
        handler: () => {
          onSelectView('billing');
          if (onNewBill) onNewBill();
        },
      },
      {
        id: 'act-toggle-quick',
        category: 'Actions',
        title: 'Toggle Quick Bill Mode',
        subtitle: 'High-speed barcode and cash billing',
        shortcut: 'Ctrl+B',
        icon: Zap,
        handler: () => {
          if (onToggleQuickBill) onToggleQuickBill();
        },
      },
      {
        id: 'act-shortcuts',
        category: 'Actions',
        title: 'View Keyboard Shortcuts',
        subtitle: 'Complete list of shortcut keys',
        shortcut: '?',
        icon: Layers,
        handler: () => {
          if (onOpenShortcuts) onOpenShortcuts();
        },
      },
      {
        id: 'act-guided-tour',
        category: 'Actions',
        title: 'Guided Tour for First-Time Users',
        subtitle: '3 steps: Add product, make bill, print/share',
        icon: HelpCircle,
        handler: () => {
          if (onOpenTour) onOpenTour();
        },
      },

      // Language & Theme Settings
      {
        id: 'act-lang-en',
        category: 'Settings',
        title: 'Switch Language to English',
        subtitle: 'Current: ' + locale.toUpperCase(),
        icon: Languages,
        handler: () => setLocale('en'),
      },
      {
        id: 'act-lang-hi',
        category: 'Settings',
        title: 'भाषा बदलें: हिन्दी (Hindi)',
        subtitle: 'दुकानदार इंटरफ़ेस',
        icon: Languages,
        handler: () => setLocale('hi'),
      },
      {
        id: 'act-lang-kn',
        category: 'Settings',
        title: 'ಭಾಷೆ ಬದಲಾಯಿಸಿ: ಕನ್ನಡ (Kannada)',
        subtitle: 'ವ್ಯಾಪಾರಿ ಇಂಟರ್ಫೇಸ್',
        icon: Languages,
        handler: () => setLocale('kn'),
      },
      {
        id: 'act-theme',
        category: 'Settings',
        title: 'Toggle Light / Dark Theme',
        subtitle: 'Currently ' + settings.ui.theme + ' mode',
        icon: settings.ui.theme === 'dark' ? Sun : Moon,
        handler: toggleTheme,
      },
    ],
    [locale, settings.ui.theme, onSelectView, onToggleQuickBill, onNewBill, onOpenShortcuts, onOpenHelp, onOpenTour, toggleTheme, setLocale, isTemple]
  );

  // Filter actions based on query
  const filteredActions = useMemo(() => {
    if (!query.trim()) return baseActions;
    const q = query.toLowerCase().trim();
    return baseActions.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        (a.subtitle && a.subtitle.toLowerCase().includes(q)) ||
        a.category.toLowerCase().includes(q)
    );
  }, [baseActions, query]);

  // Matching products
  const matchingProducts = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => matchesTransliterated(p.name, q) || (p.barcode && p.barcode.includes(q)))
      .slice(0, 5);
  }, [products, query]);

  // Combined selectable list for arrow key navigation
  const allItems = useMemo(() => {
    return [
      ...filteredActions.map((a) => ({ type: 'action' as const, item: a })),
      ...matchingProducts.map((p) => ({ type: 'product' as const, item: p })),
    ];
  }, [filteredActions, matchingProducts]);

  // Handle arrow keys and Enter
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, allItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + allItems.length) % Math.max(1, allItems.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const current = allItems[selectedIndex];
      if (current) {
        if (current.type === 'action') {
          current.item.handler();
          onClose();
        } else if (current.type === 'product') {
          if (onAddProductToBill) {
            onAddProductToBill(current.item);
          }
          onSelectView('billing');
          onClose();
        }
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-neutral-950/50 backdrop-blur-xs">
      <div
        className="fixed inset-0 -z-10"
        onClick={onClose}
      />
      <div className="w-full max-w-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-850/50">
          <Search className="w-5 h-5 text-neutral-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            className="w-full ml-3 bg-transparent text-sm sm:text-base text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 focus:outline-hidden"
            placeholder="Search commands, screens, or products... (Esc to close)"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
          />
          <kbd className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-semibold text-neutral-400 bg-neutral-200 dark:bg-neutral-800 rounded border border-neutral-300 dark:border-neutral-700">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/60 p-2 space-y-1">
          {allItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
              No matching actions or products found.
            </div>
          ) : (
            allItems.map((entry, idx) => {
              const isSelected = idx === selectedIndex;
              if (entry.type === 'action') {
                const act = entry.item;
                const IconComponent = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      act.handler();
                      onClose();
                    }}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-colors ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100'
                        : 'hover:bg-neutral-100 dark:hover:bg-neutral-800/70 text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-emerald-600 text-white'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        <IconComponent className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{act.title}</div>
                        {act.subtitle && (
                          <div className="text-[11px] text-neutral-400 truncate">{act.subtitle}</div>
                        )}
                      </div>
                    </div>
                    {act.shortcut && (
                      <kbd className="text-[10px] px-2 py-0.5 rounded font-mono bg-neutral-200/70 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 border border-neutral-300 dark:border-neutral-700">
                        {act.shortcut}
                      </kbd>
                    )}
                  </button>
                );
              }

              // Product item
              const p = entry.item;
              return (
                <button
                  key={`prod-${p.id}`}
                  type="button"
                  onClick={() => {
                    if (onAddProductToBill) onAddProductToBill(p);
                    onSelectView('billing');
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition-colors ${
                    isSelected
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100'
                      : 'hover:bg-neutral-100 dark:hover:bg-neutral-800/70 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-7 h-7 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <Package className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{p.name}</div>
                      <div className="text-[10px] text-neutral-400 truncate">
                        {p.category || 'General'} • {formatCurrency(p.sellingPrice)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                    <span>Add to Bill</span>
                    <ArrowRight className="w-3 h-3" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 bg-neutral-50 dark:bg-neutral-850 border-t border-neutral-200 dark:border-neutral-800 text-[10px] text-neutral-400 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="font-semibold text-neutral-600 dark:text-neutral-300">↑↓</kbd> Navigate
            </span>
            <span>
              <kbd className="font-semibold text-neutral-600 dark:text-neutral-300">Enter</kbd> Select
            </span>
            <span>
              <kbd className="font-semibold text-neutral-600 dark:text-neutral-300">Esc</kbd> Close
            </span>
          </div>
          <div>PocketBill Quick Palette</div>
        </div>
      </div>
    </div>
  );
};

