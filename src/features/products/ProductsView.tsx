import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Product } from '@/types/models';
import { formatCurrency } from '@/lib/calculations/money';
import { ProductModal } from './ProductModal';
import { StockAdjustModal } from './StockAdjustModal';
import { ProductImportModal } from './ProductImportModal';
import { exportProductsToCsv } from '@/lib/export/csv-export';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/context/ToastContext';
import {
  Plus,
  Search,
  Download,
  Upload,
  Star,
  Edit2,
  Trash2,
  Sliders,
  AlertTriangle,
  Package,
} from 'lucide-react';

export const ProductsView: React.FC = () => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low_stock' | 'out_of_stock'>('all');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  const products = useLiveQuery(() => db.products.toArray(), []) || [];

  // Derive unique categories
  const categories = ['all', ...Array.from(new Set(products.map((p) => p.category || 'General')))];

  // Filtering
  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.sku && p.sku.toLowerCase().includes(search.toLowerCase())) ||
      (p.barcode && p.barcode.includes(search));

    const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;

    let matchesStock = true;
    if (stockFilter === 'low_stock') {
      matchesStock = p.trackInventory && p.stockQuantity <= (p.lowStockThreshold || 5) && p.stockQuantity > 0;
    } else if (stockFilter === 'out_of_stock') {
      matchesStock = p.trackInventory && p.stockQuantity <= 0;
    }

    return matchesSearch && matchesCategory && matchesStock;
  });

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const paginatedProducts = filteredProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleSaveProduct = async (productData: Partial<Product>) => {
    try {
      const now = new Date().toISOString();
      if (editingProduct?.id) {
        await db.products.update(editingProduct.id, {
          ...productData,
          updatedAt: now,
        });
        showToast(`Updated "${productData.name}"`, 'success');
      } else {
        await db.products.add({
          ...productData,
          createdAt: now,
          updatedAt: now,
        } as Product);
        showToast(`Added product "${productData.name}"`, 'success');
      }
    } catch (e: any) {
      showToast('Error saving product: ' + e.message, 'error');
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!product.id) return;
    if (window.confirm(`Are you sure you want to delete "${product.name}"?`)) {
      await db.products.delete(product.id);
      showToast(`Deleted "${product.name}"`, 'info');
    }
  };

  const handleToggleFavorite = async (product: Product) => {
    if (!product.id) return;
    await db.products.update(product.id, { isFavorite: !product.isFavorite });
  };

  const handleAdjustStock = async (
    delta: number,
    type: 'manual_adjustment' | 'purchase' | 'damage',
    notes?: string
  ) => {
    if (!adjustingProduct?.id) return;
    const prev = adjustingProduct.stockQuantity;
    const updated = Math.max(0, Math.round((prev + delta) * 10000) / 10000);

    await db.products.update(adjustingProduct.id, {
      stockQuantity: updated,
      updatedAt: new Date().toISOString(),
    });

    await db.stockMovements.add({
      productId: adjustingProduct.id,
      productName: adjustingProduct.name,
      change: delta,
      previousStock: prev,
      newStock: updated,
      type,
      notes,
      date: new Date().toISOString(),
    });

    showToast(`Stock updated for ${adjustingProduct.name}`, 'success');
  };

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-neutral-900 p-3.5 sm:p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Input
            prefixText={<Search className="w-4 h-4 text-neutral-400" /> as any}
            placeholder="Search by name, SKU, or barcode..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsImportModalOpen(true)}
            title="Bulk import products from CSV"
          >
            <Upload className="w-3.5 h-3.5 mr-1.5" />
            <span>Import CSV</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => exportProductsToCsv(products)}
            title="Export products to CSV spreadsheet"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            <span>CSV</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingProduct(null);
              setIsModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4 mr-1.5" />
            <span>Add Product</span>
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1 text-xs">
        <div className="flex items-center gap-1.5 shrink-0">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg font-medium capitalize transition-all shrink-0 ${
                selectedCategory === cat
                  ? 'bg-[#162d24] text-white shadow-xs'
                  : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setStockFilter(stockFilter === 'low_stock' ? 'all' : 'low_stock')}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium ${
              stockFilter === 'low_stock'
                ? 'bg-amber-500/20 border-amber-500 text-amber-800 dark:text-amber-300'
                : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            <span>Low Stock</span>
          </button>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden shadow-xs">
        {filteredProducts.length === 0 ? (
          <div className="p-12 text-center">
            <Package className="w-12 h-12 text-neutral-300 dark:text-neutral-700 mx-auto mb-3" />
            <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">No products found</p>
            <p className="text-xs text-neutral-500 mt-1">Try adjusting your search or add a new product</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-[#FAF8F5] dark:bg-neutral-850 text-neutral-600 dark:text-neutral-400 font-semibold">
                  <th className="py-3 px-3 sm:px-4 w-8"></th>
                  <th className="py-3 px-3 sm:px-4">Product Details</th>
                  <th className="py-3 px-3 sm:px-4">Category</th>
                  <th className="py-3 px-3 sm:px-4 text-right">Selling Price</th>
                  <th className="py-3 px-3 sm:px-4 text-right">MRP</th>
                  <th className="py-3 px-3 sm:px-4 text-center">GST Rate</th>
                  <th className="py-3 px-3 sm:px-4 text-center">Stock</th>
                  <th className="py-3 px-3 sm:px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {paginatedProducts.map((p) => {
                  const isLow = p.trackInventory && p.stockQuantity <= (p.lowStockThreshold || 5);
                  const isOut = p.trackInventory && p.stockQuantity <= 0;

                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-neutral-50/70 dark:hover:bg-neutral-850/60 transition-colors"
                    >
                      <td className="py-3 px-2 sm:px-4">
                        <button
                          onClick={() => handleToggleFavorite(p)}
                          className="p-1 text-neutral-300 hover:text-amber-500 dark:text-neutral-600"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              p.isFavorite ? 'text-amber-400 fill-amber-400' : ''
                            }`}
                          />
                        </button>
                      </td>

                      <td className="py-3 px-3 sm:px-4">
                        <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                          {p.name}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-neutral-500 mt-0.5">
                          {p.sku && <span>SKU: {p.sku}</span>}
                          {p.barcode && <span>• Barcode: {p.barcode}</span>}
                          {p.hsnSac && <span>• HSN: {p.hsnSac}</span>}
                        </div>
                      </td>

                      <td className="py-3 px-3 sm:px-4 text-neutral-600 dark:text-neutral-400">
                        <Badge variant="neutral">{p.category || 'General'}</Badge>
                      </td>

                      <td className="py-3 px-3 sm:px-4 text-right font-medium text-neutral-900 dark:text-neutral-100">
                        <div>{formatCurrency(p.sellingPrice, { isPaise: false })}</div>
                        <span className="text-[10px] text-neutral-500">
                          {p.pricingType === 'inclusive' ? 'Inc. Tax' : '+ Tax Excl'}
                        </span>
                      </td>

                      <td className="py-3 px-3 sm:px-4 text-right text-neutral-500 font-medium">
                        {p.mrp ? formatCurrency(p.mrp, { isPaise: false }) : '—'}
                      </td>

                      <td className="py-3 px-3 sm:px-4 text-center">
                        <Badge variant={p.gstRate > 0 ? 'brand' : 'neutral'}>
                          {p.gstRate}%
                        </Badge>
                      </td>

                      <td className="py-3 px-3 sm:px-4 text-center">
                        {p.trackInventory ? (
                          <div className="flex flex-col items-center">
                            <span
                              className={`font-semibold ${
                                isOut
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : isLow
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-neutral-800 dark:text-neutral-200'
                              }`}
                            >
                              {p.stockQuantity} {p.unit}
                            </span>
                            {isOut ? (
                              <Badge variant="danger" size="xs">Out of Stock</Badge>
                            ) : isLow ? (
                              <Badge variant="warning" size="xs">Low Stock</Badge>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-neutral-400 text-xs">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 sm:px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {p.trackInventory && (
                            <button
                              onClick={() => setAdjustingProduct(p)}
                              title="Adjust Stock (+ / -)"
                              className="p-1.5 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                            >
                              <Sliders className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setEditingProduct(p);
                              setIsModalOpen(true);
                            }}
                            title="Edit Product"
                            className="p-1.5 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(p)}
                            title="Delete Product"
                            className="p-1.5 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/60 text-neutral-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {filteredProducts.length > pageSize && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 text-xs">
            <span className="text-neutral-500">
              Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, filteredProducts.length)} of {filteredProducts.length} products
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="xs"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-neutral-600 dark:text-neutral-400 font-medium">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="xs"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Product Add / Edit Modal */}
      <ProductModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingProduct(null);
        }}
        onSave={handleSaveProduct}
        productToEdit={editingProduct}
      />

      {/* Stock Adjust Modal */}
      {adjustingProduct && (
        <StockAdjustModal
          isOpen={!!adjustingProduct}
          onClose={() => setAdjustingProduct(null)}
          product={adjustingProduct}
          onAdjust={handleAdjustStock}
        />
      )}

      {/* Product Import Modal */}
      <ProductImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImportComplete={() => {
          showToast('Products imported successfully', 'success');
        }}
      />
    </div>
  );
};
