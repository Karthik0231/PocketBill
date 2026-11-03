import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Customer } from '@/types/models';
import { formatCurrency } from '@/lib/calculations/money';
import { CustomerModal } from './CustomerModal';
import { KhataModal } from './KhataModal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/context/ToastContext';
import { Plus, Search, Users, Edit2, Trash2, Phone, Mail, MapPin, BookOpen } from 'lucide-react';

interface CustomersViewProps {
  onSelectForBilling?: (customer: Customer) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({ onSelectForBilling }) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [selectedKhataCustomer, setSelectedKhataCustomer] = useState<Customer | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  const customers = useLiveQuery(() => db.customers.toArray(), []) || [];

  const filteredCustomers = customers.filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.phone && c.phone.includes(q)) ||
      (c.gstin && c.gstin.toLowerCase().includes(q)) ||
      (c.email && c.email.toLowerCase().includes(q))
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / pageSize));
  const paginatedCustomers = filteredCustomers.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleSaveCustomer = async (data: Partial<Customer>) => {
    try {
      const now = new Date().toISOString();
      if (editingCustomer?.id) {
        await db.customers.update(editingCustomer.id, {
          ...data,
          updatedAt: now,
        });
        showToast(`Updated customer "${data.name}"`, 'success');
      } else {
        await db.customers.add({
          ...data,
          totalPurchases: 0,
          outstandingBalance: 0,
          createdAt: now,
          updatedAt: now,
        } as Customer);
        showToast(`Added customer "${data.name}"`, 'success');
      }
    } catch (e: any) {
      showToast('Error saving customer: ' + e.message, 'error');
    }
  };

  const handleDeleteCustomer = async (customer: Customer) => {
    if (!customer.id) return;
    if (window.confirm(`Delete customer "${customer.name}"?`)) {
      await db.customers.delete(customer.id);
      showToast(`Deleted "${customer.name}"`, 'info');
    }
  };

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-neutral-900 p-3.5 sm:p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Input
            prefixText={<Search className="w-4 h-4 text-neutral-400" /> as any}
            placeholder="Search customer by name, mobile, GSTIN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setEditingCustomer(null);
            setIsModalOpen(true);
          }}
        >
          <Plus className="w-4 h-4 mr-1.5" />
          <span>Add Customer</span>
        </Button>
      </div>

      {/* Customer List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {filteredCustomers.length === 0 ? (
          <div className="col-span-full bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 p-12 text-center">
            <Users className="w-12 h-12 text-neutral-300 dark:text-neutral-700 mx-auto mb-3" />
            <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">No customers found</p>
            <p className="text-xs text-neutral-500 mt-1">Add your frequent or B2B customers for quick invoicing</p>
          </div>
        ) : (
          paginatedCustomers.map((c) => (
            <div
              key={c.id}
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs flex flex-col justify-between hover:border-brand-500/40 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-sm sm:text-base text-neutral-900 dark:text-neutral-100">
                      {c.name}
                    </h3>
                    {c.gstin && (
                      <Badge variant="brand" size="xs" className="mt-1">
                        GST: {c.gstin}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setEditingCustomer(c);
                        setIsModalOpen(true);
                      }}
                      className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteCustomer(c)}
                      className="p-1 rounded text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-neutral-600 dark:text-neutral-400">
                  {c.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      <span>{c.phone}</span>
                    </div>
                  )}
                  {c.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      <span className="truncate">{c.email}</span>
                    </div>
                  )}
                  {(c.address || c.state) && (
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      <span className="truncate">{c.address ? `${c.address}, ` : ''}{c.state || ''}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] text-neutral-400 uppercase tracking-wider block">Outstanding</span>
                  <span
                    className={`text-xs font-bold ${
                      (c.outstandingBalance || 0) > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {formatCurrency(c.outstandingBalance || 0, { isPaise: false })}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setSelectedKhataCustomer(c)}
                    className="gap-1 text-neutral-700 dark:text-neutral-300"
                    title="Open Customer Ledger / Khata"
                  >
                    <BookOpen className="w-3 h-3 text-brand-600 dark:text-brand-400" />
                    <span>Khata</span>
                  </Button>

                  {onSelectForBilling && (
                    <Button
                      size="xs"
                      variant="primary"
                      onClick={() => onSelectForBilling(c)}
                    >
                      Bill
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {filteredCustomers.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs">
          <span className="text-neutral-500">
            Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, filteredCustomers.length)} of {filteredCustomers.length} customers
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

      <CustomerModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingCustomer(null);
        }}
        onSave={handleSaveCustomer}
        customerToEdit={editingCustomer}
      />

      {selectedKhataCustomer && (
        <KhataModal
          isOpen={!!selectedKhataCustomer}
          onClose={() => setSelectedKhataCustomer(null)}
          customer={selectedKhataCustomer}
          onCustomerUpdated={async () => {
            if (selectedKhataCustomer.id) {
              const updated = await db.customers.get(selectedKhataCustomer.id);
              if (updated) setSelectedKhataCustomer(updated);
            }
          }}
        />
      )}
    </div>
  );
};

