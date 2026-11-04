export type DomainPackId = 'kirana-general' | 'blank-custom' | string;

export interface TerminologyDict {
  item: string;            // e.g. "Item", "Medicine", "Seva", "Service"
  itemPlural: string;      // e.g. "Items", "Medicines", "Sevas", "Services"
  customer: string;        // e.g. "Customer", "Patient", "Devotee", "Client"
  customerPlural: string;  // e.g. "Customers", "Patients", "Devotees", "Clients"
  bill: string;            // e.g. "Bill", "Invoice", "Receipt", "Seva Slip"
  billPlural: string;      // e.g. "Bills", "Invoices", "Receipts", "Seva Slips"
  stock: string;           // e.g. "Stock", "Inventory", "Prasadam Stock"
  discount: string;        // e.g. "Discount", "Concession"
  supplier: string;        // e.g. "Supplier", "Distributor", "Vendor"
  staff: string;           // e.g. "Staff", "Pharmacist", "Priest", "Stylist"
  subtotal: string;
  total: string;
  tax: string;
  payment: string;
}

export type ModuleId =
  | 'billing'
  | 'products'
  | 'customers'
  | 'invoices'
  | 'reports'
  | 'khata'
  | 'settings';

export interface DomainFieldConfig {
  key: string;
  label: string;
  type: 'text' | 'number' | 'boolean' | 'select' | 'date';
  required?: boolean;
  visible?: boolean;
  options?: string[];
  helperText?: string;
  placeholder?: string;
}

export interface DomainPackConfig {
  id: DomainPackId;
  version: number;
  name: string;
  description: string;
  iconName: string;
  terminology: TerminologyDict;
  enabledModules: ModuleId[];
  defaultBillingLayout: 'grid' | 'list' | 'quick-table';
  productFields: DomainFieldConfig[];
  customerFields: DomainFieldConfig[];
  defaultUnits: string[];
  defaultGstSlabs: number[];
  starterCategories: string[];
  sampleProducts?: Array<{
    name: string;
    category: string;
    unit: string;
    sellingPricePaise: number;
    gstRate: number;
  }>;
}

export interface UserLayoutOverrides {
  density: 'comfortable' | 'compact';
  easyMode: boolean;
  navOrder: ModuleId[];
  hiddenNavItems: ModuleId[];
  billingLayout: 'grid' | 'list' | 'quick-table';
  terminologyOverrides: Partial<TerminologyDict>;
  hiddenProductFields: string[];
  hiddenCustomerFields: string[];
}

export interface DomainPackState {
  activePackId: DomainPackId;
  customPacks: Record<string, DomainPackConfig>;
  overrides: Record<DomainPackId, Partial<UserLayoutOverrides>>;
}

