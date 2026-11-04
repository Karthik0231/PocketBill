import React, { useState, useMemo } from 'react';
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
import { matchesTransliterated } from '@/lib/utils/transliteration';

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
  searchPlaceholder = 'Search records...',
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
  const [searchTerm, setSearchTerm] = useState('');
  const [sortKey, setSortKey] = useState<string | undefined>(initialSortKey);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>(initialSortDirection);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [density, setDensity] = useState<TableDensity>('normal');
  const [isColumnPickerOpen, setIsColumnPickerOpen] = useState(false);

  // Column visibility
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    columns.forEach((col) => {
      initial[col.key] = col.defaultVisible !== false;
    });
    return initial;
  });

  const toggleColumn = (key: string) => {
    setVisibleColumns((prev) => {
      // Don't allow hiding the last visible column
      const visibleCount = Object.values(prev).filter(Boolean).length;
      if (prev[key] && visibleCount <= 1) return prev;
      return { ...prev, [key]: !prev[key] };
    });
  };

  const resetColumns = () => {
    const initial: Record<string, boolean> = {};
    columns.forEach((col) => {
      initial[col.key] = col.defaultVisible !== false;
    });
    setVisibleColumns(initial);
  };

  // 1. Search Filter
  const searchedData = useMemo(() => {
    if (!searchTerm.trim()) return data;
    const query = searchTerm.toLowerCase().trim();

    return data.filter((item) => {
      if (searchableFields && searchableFields.length > 0) {
        return searchableFields.some((field) => {
          if (typeof field === 'function') {
            const val = field(item);
            return val ? matchesTransliterated(String(val), query) : false;
          }
          const val = item[field];
          return val !== undefined && val !== null ? matchesTransliterated(String(val), query) : false;
        });
      }

      // Default: inspect all visible column values
      return columns.some((col) => {
        let val: any;
        if (col.accessor) val = col.accessor(item);
        else val = item[col.key];
        return val !== undefined && val !== null ? matchesTransliterated(String(val), query) : false;
      });
    });
  }, [data, searchTerm, searchableFields, columns]);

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
    const visibleCols = columns.filter((c) => visibleColumns[c.key]);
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
          return `"${String(val).replace(/"/g, '""')}"`;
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
    <div className="space-y-3.5">
      {/* 1. TOP TOOLBAR */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Left: Search input */}
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative w-full">
              <Input
                prefixText={<Search className="w-4 h-4 text-neutral-400" /> as any}
                placeholder={searchPlaceholder}
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Right: Actions, Column Picker, Density, Export & Primary CTA */}
          <div className="flex flex-wrap items-center gap-2 justify-end">
            {/* Density Selector */}
            <div className="hidden md:flex items-center border border-neutral-300 dark:border-neutral-700 rounded-lg p-0.5 bg-neutral-50 dark:bg-neutral-800 text-xs">
              <button
                type="button"
                onClick={() => setDensity('compact')}
                className={`px-2 py-1 rounded font-medium ${
                  density === 'compact'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800'
                }`}
                title="Compact density"
              >
                Compact
              </button>
              <button
                type="button"
                onClick={() => setDensity('normal')}
                className={`px-2 py-1 rounded font-medium ${
                  density === 'normal'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800'
                }`}
                title="Normal density"
              >
                Normal
              </button>
              <button
                type="button"
                onClick={() => setDensity('spacious')}
                className={`px-2 py-1 rounded font-medium ${
                  density === 'spacious'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800'
                }`}
                title="Spacious density"
              >
                Spacious
              </button>
            </div>

            {/* Column Visibility Menu (Desktop & Tablet) */}
            <div className="relative hidden sm:block">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsColumnPickerOpen(!isColumnPickerOpen)}
                className="gap-1.5 h-9 text-xs"
                title="Customize table columns"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-500" />
                <span>Columns</span>
              </Button>

              {isColumnPickerOpen && (
                <div className="absolute right-0 mt-1 w-56 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-lg p-2.5 z-30 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-neutral-700 dark:text-neutral-300 pb-1.5 border-b border-neutral-100 dark:border-neutral-800">
                    <span>Display Columns</span>
                    <button
                      onClick={resetColumns}
                      className="text-[11px] text-brand-600 hover:underline"
                    >
                      Reset
                    </button>
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1 text-xs">
                    {columns.map((col) => (
                      <label
                        key={col.key}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-neutral-700 dark:text-neutral-300"
                      >
                        <input
                          type="checkbox"
                          checked={visibleColumns[col.key] !== false}
                          onChange={() => toggleColumn(col.key)}
                          className="rounded border-neutral-300 text-brand-600 focus:ring-brand-500 w-3.5 h-3.5"
                        />
                        <span className="truncate">{col.header}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Export CSV Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              className="gap-1.5 h-9 text-xs"
              title="Export filtered records to CSV"
            >
              <Download className="w-3.5 h-3.5 text-neutral-500" />
              <span className="hidden sm:inline">Export</span>
            </Button>

            {/* Primary Action Slot (e.g. Add Product / Add Customer) */}
            {primaryAction}
          </div>
        </div>

        {/* Custom Filter Slot (Category chips, date filters, etc.) */}
        {filtersSlot && <div className="pt-1">{filtersSlot}</div>}

        {/* Active Filter Chips & Clear All */}
        {activeFilterBadges.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-neutral-500 font-medium">Active filters:</span>
            {activeFilterBadges.map((badge, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs border border-neutral-200 dark:border-neutral-700 font-medium"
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
                Clear all
              </button>
            )}
          </div>
        )}

        {/* Bulk Action Bar when rows selected */}
        {selectable && selectedIds.size > 0 && (
          <div className="flex items-center justify-between p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs text-emerald-900 dark:text-emerald-200 animate-in fade-in duration-150">
            <div className="flex items-center gap-2 font-medium">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[11px] font-bold">
                {selectedIds.size}
              </span>
              <span>
                {selectedIds.size === 1 ? '1 item' : `${selectedIds.size} items`} selected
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
                title="Deselect all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. MAIN DATA TABLE */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" role="table">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-800/50 text-xs font-semibold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider">
                {/* Select All Checkbox */}
                {selectable && (
                  <th scope="col" className="w-10 px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={isAllPageSelected}
                      onChange={handleSelectAllCurrentPage}
                      className="rounded border-neutral-300 text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                      title="Select all on this page"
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
                        style={{ width: col.width }}
                        className={`px-3.5 py-3 select-none ${alignClass} ${
                          col.sortable
                            ? 'cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors'
                            : ''
                        }`}
                        onClick={() => col.sortable && handleSortHeader(col.key)}
                      >
                        <div
                          className={`inline-flex items-center gap-1.5 ${
                            col.align === 'right' ? 'flex-row-reverse' : ''
                          }`}
                        >
                          <span>{col.header}</span>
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

            <tbody className="divide-y divide-neutral-150 dark:divide-neutral-800">
              {paginatedData.length === 0 ? (
                <tr>
                  <td
                    colSpan={
                      columns.filter((c) => visibleColumns[c.key] !== false).length +
                      (selectable ? 1 : 0)
                    }
                    className="py-12 px-4 text-center"
                  >
                    {emptyState ? (
                      <div className="max-w-sm mx-auto space-y-3">
                        {emptyState.icon && (
                          <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mx-auto text-neutral-400">
                            <emptyState.icon className="w-6 h-6" />
                          </div>
                        )}
                        <h4 className="text-base font-semibold text-neutral-800 dark:text-neutral-200">
                          {emptyState.title}
                        </h4>
                        <p className="text-xs text-neutral-500">{emptyState.description}</p>
                        {emptyState.action && <div className="pt-1">{emptyState.action}</div>}
                      </div>
                    ) : (
                      <p className="text-xs text-neutral-500">No records found matching filters.</p>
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
                              className={`${rowPaddingClass} ${alignClass} text-neutral-800 dark:text-neutral-200`}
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
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-neutral-50/60 dark:bg-neutral-800/30 border-t border-neutral-200 dark:border-neutral-800 text-xs text-neutral-600 dark:text-neutral-400">
          {/* Record range */}
          <div className="flex items-center gap-3">
            <span>
              Showing{' '}
              <strong>
                {totalRecords === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1}
              </strong>{' '}
              to{' '}
              <strong>
                {Math.min(safeCurrentPage * pageSize, totalRecords)}
              </strong>{' '}
              of <strong>{totalRecords}</strong> entries
            </span>

            {/* Page size dropdown */}
            <div className="flex items-center gap-1.5 pl-3 border-l border-neutral-300 dark:border-neutral-700">
              <span className="text-neutral-500">Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-md py-1 px-2 text-xs font-medium text-neutral-700 dark:text-neutral-300 focus:ring-1 focus:ring-brand-500"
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
              className="p-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-neutral-100 dark:hover:bg-neutral-800"
              title="First page"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safeCurrentPage === 1}
              className="p-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-neutral-100 dark:hover:bg-neutral-800"
              title="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <span className="px-2 font-medium">
              Page {safeCurrentPage} of {totalPages}
            </span>

            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safeCurrentPage === totalPages}
              className="p-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-neutral-100 dark:hover:bg-neutral-800"
              title="Next page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage(totalPages)}
              disabled={safeCurrentPage === totalPages}
              className="p-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-neutral-100 dark:hover:bg-neutral-800"
              title="Last page"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

