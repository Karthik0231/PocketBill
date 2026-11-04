import { UserRole } from '@/types/auth';
import { Product, Invoice } from '@/types/models';
import { logAuditEvent } from './audit-logger';

/**
 * Role-Based Access Control (RBAC) definitions:
 * - 'owner': Full access (all capabilities, cost prices, profit reports, settings, PIN administration).
 * - 'manager': Operational management (reports, invoice cancellation, stock adjustments, discounts, price overrides). Cannot read/change owner PIN.
 * - 'cashier': POS point of sale operations only. Strictly forbidden from viewing cost prices, margins, reports, or cancelling invoices.
 */

export function canViewCostPrice(role?: UserRole): boolean {
  if (!role) return true; // Single-user default
  return role === 'owner' || role === 'manager';
}

export function canViewReports(role?: UserRole): boolean {
  if (!role) return true;
  return role === 'owner' || role === 'manager';
}

export function canCancelInvoice(role?: UserRole): boolean {
  if (!role) return true;
  return role === 'owner' || role === 'manager';
}

export function canEditProductPrices(role?: UserRole): boolean {
  if (!role) return true;
  return role === 'owner' || role === 'manager';
}

export function canAdjustStock(role?: UserRole): boolean {
  if (!role) return true;
  return role === 'owner' || role === 'manager';
}

/**
 * Sanitizes product entity before returning to a caller with limited privileges.
 * Cashier role has costPrice and costPricePaise strictly erased.
 */
export function sanitizeProductForRole<T extends Partial<Product>>(product: T, role?: UserRole): T {
  if (role === 'cashier') {
    const sanitized = { ...product };
    delete sanitized.costPrice;
    delete sanitized.costPricePaise;
    return sanitized;
  }
  return product;
}

/**
 * Batch sanitization for product listings.
 */
export function sanitizeProductsForRole(products: Product[], role?: UserRole): Product[] {
  if (role === 'cashier') {
    return products.map((p) => sanitizeProductForRole(p, role));
  }
  return products;
}

/**
 * Guard that enforces invoice cancellation permissions.
 * Throws security exception and logs a warning audit event if violated.
 */
export function assertCanCancelInvoice(role?: UserRole, invoiceNumber?: string): void {
  if (role === 'cashier') {
    logAuditEvent(
      'Unauthorized Cancellation Attempt',
      `Cashier attempted to cancel invoice #${invoiceNumber || 'unknown'} without manager authorization`,
      'warning'
    );
    throw new Error('Permission denied: Cashier role cannot cancel invoices. Manager or Owner authorization required.');
  }
}

/**
 * Guard that enforces access to reports and financial analytics.
 */
export function assertCanViewReports(role?: UserRole): void {
  if (role === 'cashier') {
    logAuditEvent(
      'Unauthorized Reports Access',
      'Cashier attempted to access business analytics or tax reports',
      'warning'
    );
    throw new Error('Permission denied: Cashier role cannot view profit margins, tax summaries, or business reports.');
  }
}

/**
 * Audited data helpers that log security events automatically.
 */
export function auditPriceChange(productName: string, oldPricePaise: number, newPricePaise: number, actorName = 'User'): void {
  logAuditEvent(
    'Price Changed',
    `Product "${productName}" price modified from ₹${(oldPricePaise / 100).toFixed(2)} to ₹${(newPricePaise / 100).toFixed(2)} by ${actorName}`,
    'warning'
  );
}

export function auditStockEdit(productName: string, oldStock: number, newStock: number, reason?: string): void {
  logAuditEvent(
    'Stock Adjusted',
    `Stock for "${productName}" adjusted from ${oldStock} to ${newStock}${reason ? ` (${reason})` : ''}`,
    'info'
  );
}

export function auditInvoiceCancel(invoiceNumber: string, grandTotalPaise: number, reason?: string): void {
  logAuditEvent(
    'Invoice Cancelled',
    `Invoice #${invoiceNumber} (Total ₹${(grandTotalPaise / 100).toFixed(2)}) was cancelled${reason ? `: ${reason}` : ''}`,
    'critical'
  );
}

export function auditBackupPerformed(tableCountsSummary: string): void {
  logAuditEvent(
    'Database Backup',
    `Database backup created (${tableCountsSummary})`,
    'info'
  );
}

export function auditRestorePerformed(backupDate: string): void {
  logAuditEvent(
    'Database Restore',
    `Database restored from backup archive dated ${backupDate}`,
    'critical'
  );
}

export function auditPinChanged(targetUserName: string, actorName = 'Admin'): void {
  logAuditEvent(
    'PIN Changed',
    `Security PIN updated for user "${targetUserName}" by ${actorName}`,
    'critical'
  );
}

