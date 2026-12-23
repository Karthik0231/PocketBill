import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Eye,
  SlidersHorizontal,
  X,
  Check,
} from 'lucide-react';
import { Button } from './Button';
import { Input } from './Input';
import { createSearchMatcher } from '@/lib/utils/transliteration';

export type TableDensity = 'compact' | 'normal' | 'spacious';

export interface ColumnDef<T> {
  key: string;
  header: string;
  accessor?: (item: T) => any;
  render?: (item: T, index: number) => React.ReactNode;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  width?: string;
  defaultVisible?: boolean;
  exportValue?: (item: T) => string | number;
}

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  keyExtractor: (item: T) => string | number;
  title?: string;
  searchPlaceholder?: string;
  searchableFields?: (keyof T | ((item: T) => string))[];
  initialSortKey?: string;
  initialSortDirection?: 'asc' | 'desc';
  pageSizeOptions?: number[];
  defaultPageSize?: number;
  filtersSlot?: React.ReactNode;
  activeFilterBadges?: { label: string; onRemove: () => void }[];
  onClearAllFilters?: () => void;
  selectable?: boolean;
  selectedIds?: Set<string | number>;
  onSelectionChange?: (selectedIds: Set<string | number>) => void;
  bulkActions?: {
    label: string;
    icon?: React.ComponentType<{ className?: string }>;
    variant?: 'primary' | 'secondary' | 'danger' | 'outline';
    onClick: (selectedItems: T[]) => void;
  }[];
  primaryAction?: React.ReactNode;
  exportFileName?: string;
  emptyState?: {
    icon?: React.ComponentType<{ className?: string }>;
    title: string;
    description: string;
    action?: React.ReactNode;
  };
}

export function DataTable<T extends Record<string, any>>({
  data,
  columns,
  keyExtractor,
  title,
  searchPlaceholder,
  searchableFields,
  initialSortKey,
  initialSortDirection = 'asc',
  pageSizeOptions = [10, 25, 50, 100],
  defaultPageSize = 25,
  filtersSlot,
  activeFilterBadges = [],
  onClearAllFilters,
  selectable = false,
  selectedIds = new Set(),
  onSelectionChange,
  bulkActions = [],
  primaryAction,
  exportFileName = 'export',
  emptyState,
}: DataTableProps<T>) {
  const { t, locale } = useTranslation();
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const [showTools, setShowTools] = useState(false);
  const [searchColumn, setSearchColumn] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortKey, setSortKey] = useState<string | undefined>(initialSortKey);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>(initialSortDirection);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const preferenceKey = `pocketbill.table.${exportFileName}.${columns.map((col) => col.key).join('.')}`;
  const defaults = () => Object.fromEntries(columns.map((col) => [col.key, col.defaultVisible !== false]));
  const [preferences, setPreferences] = useState(() => {
    const visible = defaults();
    const widths: Record<string, number> = {};
    let density: TableDensity = 'normal';
    try {
      const saved = JSON.parse(localStorage.getItem(preferenceKey) ?? 'null');
      if (saved) {
        for (const key of Object.keys(visible)) {
          if (typeof saved.visible?.[key] === 'boolean') visible[key] = saved.visible[key];
          const width = saved.widths?.[key];
          if (Number.isInteger(width) && width >= 80 && width <= 480) widths[key] = width;
        }
        if (saved.density === 'compact' || saved.density === 'spacious') density = saved.density;
      }
    } catch { /* Storage can be unavailable during private browsing. */ }
    if (!Object.values(visible).some(Boolean)) Object.assign(visible, defaults());
    return { visible, widths, density };
  });
  const { visible: visibleColumns, density, widths } = preferences;
  const setDensity = (value: TableDensity) => setPreferences((prev) => ({ ...prev, density: value }));
  const setVisibleColumns = (change: (prev: Record<string, boolean>) => Record<string, boolean>) =>
    setPreferences((prev) => ({ ...prev, visible: change(prev.visible) }));
  const [isColumnPickerOpen, setIsColumnPickerOpen] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(preferenceKey, JSON.stringify(preferences)); } catch { /* Optional preferences. */ }
  }, [preferenceKey, preferences]);

  const toggleColumn = (key: string) => {
    setVisibleColumns((prev) => {
      // Don't allow hiding the last visible column
      const visibleCount = Object.values(prev).filter(Boolean).length;
      if (prev[key] && visibleCount <= 1) return prev;
      return { ...prev, [key]: !prev[key] };
    });
  };

  const resetColumns = () => {
    setPreferences((prev) => ({ ...prev, visible: defaults(), widths: {} }));
  };

  const [filters, setFilters] = useState<{ column: string; term: string }[]>([]);
  const addFilter = () => {
    const term = searchTerm.trim();
    if (!term) return;
    if (!filters.some(filter => filter.column === searchColumn && filter.term === term)) {
      setFilters([...filters, { column: searchColumn, term }]);
    }
    setSearchTerm('');
    setSearchColumn('');
    setCurrentPage(1);
  };
  const searchedData = useMemo(() => {
    const active = searchTerm.trim() ? [...filters, { column: searchColumn, term: searchTerm }] : filters;
    if (!active.length) return data;
    const checks = active.map(({ column, term }) => {
      const matches = createSearchMatcher(term);
      const field = columns.find(entry => entry.key === column);
      if (column) return (item: T) => matches(String((field?.accessor ? field.accessor(item) : item[column]) ?? ''));
      if (searchableFields?.length) return (item: T) => searchableFields.some(key =>
        matches(String((typeof key === 'function' ? key(item) : item[key]) ?? '')));
      return (item: T) => columns.some(col =>
        matches(String((col.accessor ? col.accessor(item) : item[col.key]) ?? '')));
    });
    return data.filter(item => checks.every(check => check(item)));
  }, [data, filters, searchTerm, searchColumn, searchableFields, columns]);

  // 2. Sorting
  const sortedData = useMemo(() => {
    if (!sortKey) return searchedData;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return searchedData;

    return [...searchedData].sort((a, b) => {
      let aVal: any = col.accessor ? col.accessor(a) : a[sortKey];
      let bVal: any = col.accessor ? col.accessor(b) : b[sortKey];

      if (aVal === undefined || aVal === null) aVal = '';
      if (bVal === undefined || bVal === null) bVal = '';

      // Number comparison
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
      }

      // Date or String comparison
      const aStr = String(aVal).toLowerCase();
      const bStr = String(bVal).toLowerCase();

      if (aStr < bStr) return sortDirection === 'asc' ? -1 : 1;
      if (aStr > bStr) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [searchedData, sortKey, sortDirection, columns]);

  // 3. Pagination
  const totalRecords = sortedData.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedData = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, safeCurrentPage, pageSize]);

  // Selection handlers
  const handleSelectAllCurrentPage = () => {
    if (!onSelectionChange) return;
    const next = new Set(selectedIds);
    const pageKeys = paginatedData.map(keyExtractor);
    const allSelected = pageKeys.every((k) => next.has(k));

    if (allSelected) {
      pageKeys.forEach((k) => next.delete(k));
    } else {
      pageKeys.forEach((k) => next.add(k));
    }
    onSelectionChange(next);
  };

  const handleToggleSelectRow = (key: string | number) => {
    if (!onSelectionChange) return;
    const next = new Set(selectedIds);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onSelectionChange(next);
  };

  const handleSortHeader = (key: string) => {
    const col = columns.find((c) => c.key === key);
    if (!col || !col.sortable) return;

    if (sortKey === key) {
      if (sortDirection === 'asc') setSortDirection('desc');
      else {
        // Reset sort
        setSortKey(undefined);
        setSortDirection('asc');
      }
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  // CSV Export
  const handleExportCSV = () => {
    const visibleCols = columns.filter((c) => visibleColumns[c.key] !== false && c.key !== 'actions');
    const headers = visibleCols.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(',');

    // Export selected rows if any, else all currently filtered data
    const exportDataset =
      selectedIds.size > 0
        ? sortedData.filter((item) => selectedIds.has(keyExtractor(item)))
        : sortedData;

    const rows = exportDataset.map((item) => {
      return visibleCols
        .map((c) => {
          let val: any;
          if (c.exportValue) val = c.exportValue(item);
          else if (c.accessor) val = c.accessor(item);
          else val = item[c.key];

          if (val === undefined || val === null) val = '';
          const text = typeof val === 'string' && /^[\s]*[=+@-]/.test(val) ? "'" + val : String(val);
          return '"' + text.replace(/"/g, '""') + '"';
        })
        .join(',');
    });

    const csvContent = [headers, ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${exportFileName}_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Row padding based on density
  const rowPaddingClass =
    density === 'compact'
      ? 'py-2 px-3 text-xs'
      : density === 'spacious'
      ? 'py-4 px-4 text-sm'
      : 'py-3 px-3.5 text-sm';

  const isAllPageSelected =
    paginatedData.length > 0 && paginatedData.every((item) => selectedIds.has(keyExtractor(item)));

  const selectedItemsList = useMemo(() => {
    if (selectedIds.size === 0) return [];
    return data.filter((item) => selectedIds.has(keyExtractor(item)));
  }, [data, selectedIds, keyExtractor]);

  return (
    <div className="record-browser">
      {/* 1. TOP TOOLBAR */}
      <div className="flex flex-col gap-3">
        <div className="record-tools">
          {/* Left: Search input */}
          <div className="record-search">
            <select
              aria-label={t('table.all')}
              value={searchColumn}
              onChange={(event) => { setSearchColumn(event.target.value); setCurrentPage(1); }}
              className="max-w-[40%] rounded-md border border-border bg-surface-raised px-2 py-2 text-xs text-content"
            >
              <option value="">{t('table.all')}</option>
              {columns.filter((col) => col.accessor || (data[0] && col.key in data[0])).map((col) => (
                <option key={col.key} value={col.key}>{col.header}</option>
              ))}
            </select>
            <div className="relative w-full">
              <Input
                data-workspace-search
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    addFilter();
                  }
                }}
                prefixText={<Search className="w-4 h-4 text-neutral-400" />}
                aria-label={searchPlaceholder ?? t('table.search')}
                placeholder={searchPlaceholder ?? t('table.search')}
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
              />
              {searchTerm && (
                <button
                  type="button"
                  aria-label={t('table.clear')}
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {searchTerm.trim() && <Button type="button" variant="outline" size="sm" onClick={addFilter}>
            + {t('common.filter')} ↵
          </Button>}
          {/* Right: Actions, Column Picker, Density, Export & Primary CTA */}
          <div className="flex flex-wrap items-center gap-2 xl:justify-end">
            {data.length > 0 && <>
            <button type="button" aria-expanded={showTools} onClick={() => setShowTools(!showTools)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-raised px-3 text-xs font-semibold sm:hidden">
              <SlidersHorizontal size={15} /> {t('ui.tools')}
            </button>
            <div className={`record-options ${showTools ? 'flex' : 'hidden'} sm:contents`}>

            <select aria-label={t('table.density')} value={density} className="density-select"
              onChange={(event) => setDensity(event.target.value as TableDensity)}>
              {(['compact', 'normal', 'spacious'] as const).map((option) => (
                <option key={option} value={option}>{t('table.' + option)}</option>
              ))}
            </select>

            {/* Column Visibility Menu (Desktop & Tablet) */}
            <div className="relative" onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setIsColumnPickerOpen(false);
            }} onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setIsColumnPickerOpen(false);
                event.currentTarget.querySelector('button')?.focus();
              }
            }}>
              <Button
                variant="outline"
                size="sm"
                aria-expanded={isColumnPickerOpen}
                onClick={() => setIsColumnPickerOpen(!isColumnPickerOpen)}
                className="gap-1.5 h-9 text-xs"
                title={t('table.columns')}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-500" />
                <span>{t('table.columns')}</span>
              </Button>

              {isColumnPickerOpen && (
                <div className="absolute left-0 sm:left-auto sm:right-0 mt-1 w-56 bg-surface-raised border border-border rounded-xl shadow-lg p-2.5 z-30 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-neutral-700 dark:text-neutral-300 pb-1.5 border-b border-border">
                    <span>{t('table.columns')}</span>
                    <button
                      onClick={resetColumns}
                      className="text-[11px] text-brand-600 hover:underline"
                    >
                      {t('table.reset')}
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-1 text-xs">
                    {columns.map((col) => (
                      <div key={col.key}>
                      <label
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-surface-subtle cursor-pointer text-neutral-700 dark:text-neutral-300"
                      >
                        <input
                          type="checkbox"
                          checked={visibleColumns[col.key] !== false}
                          onChange={() => toggleColumn(col.key)}
                          className="rounded border-neutral-300 text-brand-600 focus:ring-brand-500 w-3.5 h-3.5"
                        />
                        <span className="truncate">{col.header}</span>
                      </label>
                      {visibleColumns[col.key] !== false && (
                        <input type="range" min="80" max="480" step="8"
                          aria-label={`${col.header} · ${t('table.width')}`}
                          className="mx-2 w-[90%] accent-accent"
                          value={widths[col.key] ?? 160}
                          onChange={(event) => {
                            const width = event.target.valueAsNumber;
                            setPreferences((prev) => ({ ...prev, widths: { ...prev.widths, [col.key]: width } }));
                          }}
                        />
                      )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Export CSV Button */}
            <Button
              variant="outline"
              size="sm"
              disabled={!totalRecords}
              onClick={handleExportCSV}
              className="gap-1.5 h-9 text-xs"
              title={t('table.export')}
            >
              <Download className="w-3.5 h-3.5 text-neutral-500" />
              <span className="hidden sm:inline">{t('table.export')}</span>
            </Button>

              </div>
          </>}
            {/* Primary Action Slot (e.g. Add Product / Add Customer) */}
            {primaryAction}
          </div>
        </div>

        {/* Custom Filter Slot (Category chips, date filters, etc.) */}
        {filtersSlot && <div className="pt-1">{filtersSlot}</div>}

        {/* Active Filter Chips & Clear All */}
        {activeFilterBadges.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-neutral-500 font-medium">{t('table.filters')}</span>
            {activeFilterBadges.map((badge, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-subtle text-content text-xs border border-border font-medium"
              >
                <span>{badge.label}</span>
                <button
                  type="button"
                  onClick={badge.onRemove}
                  className="text-neutral-400 hover:text-rose-600"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {onClearAllFilters && (
              <button
                type="button"
                onClick={onClearAllFilters}
                className="text-xs text-brand-600 dark:text-brand-400 hover:underline font-semibold ml-1"
              >
                {t('table.clear')}
              </button>
            )}
          </div>
        )}

        {/* Bulk Action Bar when rows selected */}
        {selectable && selectedIds.size > 0 && (
          <div className="record-bulk flex items-center justify-between p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs text-emerald-900 dark:text-emerald-200 animate-in fade-in duration-150">
            <div className="flex items-center gap-2 font-medium">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[11px] font-bold">
                {selectedIds.size}
              </span>
              <span>
                {t('table.selected', { count: number.format(selectedIds.size) })}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {bulkActions.map((action, idx) => {
                const Icon = action.icon;
                return (
                  <Button
                    key={idx}
                    size="sm"
                    variant={action.variant || 'outline'}
                    onClick={() => action.onClick(selectedItemsList)}
                    className="h-8 text-xs gap-1.5"
                  >
                    {Icon && <Icon className="w-3.5 h-3.5" />}
                    <span>{action.label}</span>
                  </Button>
                );
              })}
              <button
                type="button"
                onClick={() => onSelectionChange && onSelectionChange(new Set())}
                className="text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 p-1"
                title={t('table.clear')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {filters.length > 0 && (
        <div className="flex flex-wrap gap-2 items-center text-xs" aria-label={t('table.filters')}>
          {filters.map(({ column, term }, index) => (
            <button type="button" key={index} className="inline-flex max-w-full items-center gap-2 rounded-md bg-accent/10 px-3 py-2 text-accent"
              title={t('table.clear')} onClick={() => { setFilters(filters.filter((_, i) => i !== index)); setCurrentPage(1); }}>
              <span className="break-all">{columns.find(col => col.key === column)?.header ?? t('table.all')} · {term}</span>
              <X size={14} className="shrink-0" />
            </button>
          ))}
          <button type="button" className="p-2 text-content-muted hover:text-content" onClick={() => {
            setFilters([]); setSearchTerm(''); setSearchColumn(''); setCurrentPage(1);
          }}>{t('ui.clear_filters')}</button>
        </div>
      )}

      {/* 2. MAIN DATA TABLE */}
      <div className="records-panel bg-surface-raised border border-border rounded-xl overflow-hidden">
        {totalRecords > 0 && <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-subtle px-3 py-2 text-xs sm:hidden">
          {selectable && <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={isAllPageSelected} onChange={handleSelectAllCurrentPage} className="h-5 w-5" />
            {t('table.select_page')}
          </label>}
          <select aria-label={t('table.order')} value={sortKey ?? ''}
            className="min-w-0 flex-1 rounded-md border border-border bg-surface-raised p-2"
            onChange={e => { setSortKey(e.target.value || undefined); setSortDirection('asc'); setCurrentPage(1); }}>
            <option value="">{t('table.order')}</option>
            {columns.filter(col => col.sortable).map(col => <option key={col.key} value={col.key}>{col.header}</option>)}
          </select>
          <button type="button" className="h-10 w-10 rounded-md border border-border bg-surface-raised disabled:opacity-40"
            disabled={!sortKey} aria-label={t('table.order') + (sortDirection === 'asc' ? ' ↓' : ' ↑')}
            onClick={() => { setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc'); setCurrentPage(1); }}>
            {sortDirection === 'asc' ? <ChevronUp className="mx-auto" size={17} /> : <ChevronDown className="mx-auto" size={17} />}
          </button>
        </div>}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" role="table">
            <thead hidden={!totalRecords}>
              <tr className="border-b border-border bg-neutral-50/80 dark:bg-neutral-800/50 text-xs font-semibold text-content-muted uppercase tracking-wider">
                {/* Select All Checkbox */}
                {selectable && (
                  <th scope="col" className="w-10 px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={isAllPageSelected}
                      onChange={handleSelectAllCurrentPage}
                      className="rounded border-neutral-300 text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                      title={t('table.select_page')}
                    />
                  </th>
                )}

                {/* Visible Columns */}
                {columns
                  .filter((col) => visibleColumns[col.key] !== false)
                  .map((col) => {
                    const isSorted = sortKey === col.key;
                    const alignClass =
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-left';

                    return (
                      <th
                        key={col.key}
                        scope="col"
                        style={{ width: widths[col.key] ?? col.width, minWidth: widths[col.key] }}
                        className={`px-3.5 py-3 select-none ${alignClass} ${
                          col.sortable
                            ? 'cursor-pointer hover:bg-surface-subtle transition-colors'
                            : ''
                        }`}
                        aria-sort={isSorted ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
                      >
                        <div
                          className={`inline-flex items-center gap-1.5 ${
                            col.align === 'right' ? 'flex-row-reverse' : ''
                          }`}
                        >
                          {col.sortable ? (
                            <button type="button" onClick={() => handleSortHeader(col.key)}>{col.header}</button>
                          ) : <span>{col.header}</span>}
                          {col.sortable && (
                            <span className="text-neutral-400">
                              {isSorted ? (
                                sortDirection === 'asc' ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-brand-700 dark:text-brand-300" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-brand-700 dark:text-brand-300" />
                                )
                              ) : (
                                <ChevronsUpDown className="w-3.5 h-3.5 opacity-40 hover:opacity-100" />
                              )}
                            </span>
                          )}
                        </div>
                      </th>
                    );
                  })}
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {paginatedData.length === 0 ? (
                <tr>
                  <td
                    colSpan={
                      columns.filter((c) => visibleColumns[c.key] !== false).length +
                      (selectable ? 1 : 0)
                    }
                    className="py-12 px-4 text-center"
                  >
                    {searchTerm.trim() ? (
                      <div className="mx-auto max-w-sm space-y-3" role="status">
                        <p className="font-semibold text-content">{t('table.empty')} · {searchTerm.trim()}</p>
                        <button type="button" className="text-sm font-semibold text-accent underline" onClick={() => setSearchTerm('')}>{t('table.clear')}</button>
                      </div>
                    ) : emptyState ? (
                      <div className="max-w-sm mx-auto space-y-3">
                        {emptyState.icon && (
                          <div className="w-12 h-12 rounded-full bg-surface-subtle flex items-center justify-center mx-auto text-neutral-400">
                            <emptyState.icon className="w-6 h-6" />
                          </div>
                        )}
                        <h4 className="text-base font-semibold text-content">
                          {emptyState.title}
                        </h4>
                        <p className="text-xs text-neutral-500">{emptyState.description}</p>
                        {emptyState.action && <div className="pt-1">{emptyState.action}</div>}
                      </div>
                    ) : (
                      <p className="text-xs text-neutral-500">{t('table.empty')}</p>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedData.map((item, index) => {
                  const key = keyExtractor(item);
                  const isSelected = selectedIds.has(key);

                  return (
                    <tr
                      key={key}
                      data-selected={isSelected}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-brand-50/60 dark:bg-brand-950/20'
                          : 'hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40'
                      }`}
                    >
                      {selectable && (
                        <td className="w-10 px-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={t('table.select', { row: (safeCurrentPage - 1) * pageSize + index + 1 })}
                            checked={isSelected}
                            onChange={() => handleToggleSelectRow(key)}
                            className="rounded border-neutral-300 text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                          />
                        </td>
                      )}

                      {columns
                        .filter((col) => visibleColumns[col.key] !== false)
                        .map((col) => {
                          const alignClass =
                            col.align === 'right'
                              ? 'text-right'
                              : col.align === 'center'
                              ? 'text-center'
                              : 'text-left';

                          let content: React.ReactNode;
                          if (col.render) {
                            content = col.render(item, index);
                          } else if (col.accessor) {
                            content = col.accessor(item);
                          } else {
                            content = item[col.key];
                          }

                          return (
                            <td
                              key={col.key}
                              data-label={col.header}
                              data-field={col.key}
                              className={`${rowPaddingClass} ${alignClass} text-content`}
                            >
                              {content}
                            </td>
                          );
                        })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 3. PAGINATION & RECORD COUNTER FOOTER */}
        {totalRecords > 0 && <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-neutral-50/60 dark:bg-neutral-800/30 border-t border-border text-xs text-content-muted">
          {/* Record range */}
          <div className="flex items-center gap-3">
            <span>
              {number.format((safeCurrentPage - 1) * pageSize + 1)}–{number.format(Math.min(safeCurrentPage * pageSize, totalRecords))} / {number.format(totalRecords)}
            </span>

            {/* Page size dropdown */}
            <div className="flex items-center gap-1.5 pl-3 border-l border-border-strong">
              <span className="text-neutral-500">{t('table.rows')}</span>
              <select
                aria-label={t('table.rows')}
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-surface-raised border border-border-strong rounded-md py-1 px-2 text-xs font-medium text-neutral-700 dark:text-neutral-300 focus:ring-1 focus:ring-brand-500"
              >
                {pageSizeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Page controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCurrentPage(1)}
              disabled={safeCurrentPage === 1}
              className="p-1.5 rounded-md border border-border-strong bg-surface-raised text-neutral-600 dark:text-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface-subtle"
              title={t('table.first')}
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage(Math.max(1, safeCurrentPage - 1))}
              disabled={safeCurrentPage === 1}
              className="p-1.5 rounded-md border border-border-strong bg-surface-raised text-neutral-600 dark:text-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface-subtle"
              title={t('table.previous')}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <span className="px-2 font-medium">
              {number.format(safeCurrentPage)} / {number.format(totalPages)}
            </span>

            <button
              type="button"
              onClick={() => setCurrentPage(Math.min(totalPages, safeCurrentPage + 1))}
              disabled={safeCurrentPage === totalPages}
              className="p-1.5 rounded-md border border-border-strong bg-surface-raised text-neutral-600 dark:text-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface-subtle"
              title={t('table.next')}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage(totalPages)}
              disabled={safeCurrentPage === totalPages}
              className="p-1.5 rounded-md border border-border-strong bg-surface-raised text-neutral-600 dark:text-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface-subtle"
              title={t('table.last')}
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>}
      </div>
    </div>
  );
}

