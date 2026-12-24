export interface Category {
  id: string;
  name: string;
  color: string;
  isDefault?: boolean;
}

export interface Bill {
  id: string;
  merchant: string;
  date: string; // YYYY-MM-DD
  currency: string; // ISO 4217 code e.g. INR, USD
  total: number; // sum of the items
  printedTotal?: number; // total printed on the receipt, when known
  itemCount: number;
  createdAt: string; // ISO timestamp
  notes?: string;
}

export interface BillItem {
  id: string;
  billId: string;
  merchant: string;
  date: string; // YYYY-MM-DD
  currency: string;
  name: string;
  normalizedName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  categoryId: string;
}

export interface AppSettings {
  defaultCurrency: string;
  geminiApiKey?: string;
}

export interface ScannedItemDraft {
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  categoryName: string;
}

export interface ScanResult {
  merchant: string;
  date: string | null; // null when the receipt's date could not be read
  currency: string;
  total: number | null; // total printed on the receipt; null when unreadable
  items: ScannedItemDraft[];
}

export interface ExportPayload {
  version: number;
  exportedAt: string;
  bills: Bill[];
  items: BillItem[];
  categories: Category[];
  settings: AppSettings;
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "groceries", name: "Groceries", color: "#0f766e", isDefault: true },
  { id: "dining", name: "Dining & Cafes", color: "#d97706", isDefault: true },
  { id: "utilities", name: "Utilities & Bills", color: "#2563eb", isDefault: true },
  { id: "shopping", name: "Shopping", color: "#db2777", isDefault: true },
  { id: "health", name: "Health & Pharmacy", color: "#059669", isDefault: true },
  { id: "transport", name: "Transport & Fuel", color: "#4f46e5", isDefault: true },
  { id: "entertainment", name: "Entertainment", color: "#9333ea", isDefault: true },
  { id: "other", name: "Other", color: "#64748b", isDefault: true },
];

export const SUPPORTED_CURRENCIES: { code: string; label: string; symbol: string }[] = [
  { code: "INR", label: "INR (₹)", symbol: "₹" },
  { code: "USD", label: "USD ($)", symbol: "$" },
  { code: "EUR", label: "EUR (€)", symbol: "€" },
  { code: "GBP", label: "GBP (£)", symbol: "£" },
  { code: "AED", label: "AED (د.إ)", symbol: "د.إ" },
  { code: "SGD", label: "SGD (S$)", symbol: "S$" },
  { code: "JPY", label: "JPY (¥)", symbol: "¥" },
];
