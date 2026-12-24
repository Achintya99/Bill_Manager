import type { BillItem, Category } from "./types";

export type PeriodFilter = "this_month" | "last_month" | "last_3_months" | "all";

export interface CategorySpend {
  category: Category;
  total: number;
  itemCount: number;
  percentage: number;
}

export interface GroupedItemEntry {
  normalizedName: string;
  displayName: string;
  purchaseCount: number;
  totalQuantity: number;
  totalSpent: number;
  currency: string;
  lastBoughtDate: string;
  categoryId: string;
  occurrences: BillItem[];
}

export function normalizeItemName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatCurrency(amount: number, currency = "INR"): string {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "JPY" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function isDateInPeriod(
  dateStr: string,
  period: PeriodFilter,
  referenceDate: Date = new Date()
): boolean {
  if (period === "all") return true;
  if (!dateStr) return false;

  const [y, m] = dateStr.split("-").map(Number);
  if (!y || !m) return false;

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1; // 1-12

  if (period === "this_month") {
    return y === refYear && m === refMonth;
  }

  if (period === "last_month") {
    const lastMonthDate = new Date(refYear, refMonth - 2, 1);
    return y === lastMonthDate.getFullYear() && m === lastMonthDate.getMonth() + 1;
  }

  if (period === "last_3_months") {
    const start = new Date(refYear, refMonth - 3, 1);
    const itemMonthStart = new Date(y, m - 1, 1);
    return itemMonthStart >= start;
  }

  return true;
}

export function getAvailableCurrencies(items: { currency: string }[], fallback = "INR"): string[] {
  const set = new Set(items.map((i) => i.currency).filter(Boolean));
  if (set.size === 0) return [fallback];
  return Array.from(set);
}

export function aggregateSpendByCategory(
  items: BillItem[],
  categories: Category[],
  currency: string
): { total: number; breakdown: CategorySpend[] } {
  const filtered = items.filter((i) => i.currency === currency);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const fallbackCategory: Category = categoryMap.get("other") || {
    id: "other",
    name: "Other",
    color: "#64748b",
  };

  const totals = new Map<string, { total: number; count: number }>();
  let grandTotal = 0;

  for (const item of filtered) {
    const catId = categoryMap.has(item.categoryId) ? item.categoryId : fallbackCategory.id;
    const prev = totals.get(catId) || { total: 0, count: 0 };
    const price = Number(item.totalPrice) || 0;
    totals.set(catId, { total: prev.total + price, count: prev.count + 1 });
    grandTotal += price;
  }

  const breakdown: CategorySpend[] = Array.from(totals.entries())
    .map(([catId, data]) => ({
      category: categoryMap.get(catId) || fallbackCategory,
      total: Number(data.total.toFixed(2)),
      itemCount: data.count,
      percentage: grandTotal > 0 ? Math.round((data.total / grandTotal) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return { total: Number(grandTotal.toFixed(2)), breakdown };
}

export function groupItemsByName(items: BillItem[]): GroupedItemEntry[] {
  const groups = new Map<string, GroupedItemEntry>();

  for (const item of items) {
    const norm = item.normalizedName || normalizeItemName(item.name);
    const key = `${norm}__${item.currency}`;
    const existing = groups.get(key);

    if (!existing) {
      groups.set(key, {
        normalizedName: norm,
        displayName: item.name,
        purchaseCount: 1,
        totalQuantity: Number(item.quantity) || 1,
        totalSpent: Number(item.totalPrice) || 0,
        currency: item.currency,
        lastBoughtDate: item.date,
        categoryId: item.categoryId,
        occurrences: [item],
      });
    } else {
      existing.purchaseCount += 1;
      existing.totalQuantity += Number(item.quantity) || 1;
      existing.totalSpent = Number((existing.totalSpent + (Number(item.totalPrice) || 0)).toFixed(2));
      if (item.date > existing.lastBoughtDate) {
        existing.lastBoughtDate = item.date;
        existing.displayName = item.name;
      }
      existing.occurrences.push(item);
    }
  }

  return Array.from(groups.values()).sort((a, b) => b.totalSpent - a.totalSpent);
}
