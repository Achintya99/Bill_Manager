import type { ScanResult } from "./types";

/** Converts a number or a printed amount ("12,50", "1.299,00", "-0,50 €") to a number; null if unreadable. */
export function parseAmount(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  let s = value.trim().replace(/[^\d,.\-−]/g, "").replace("−", "-");
  if (s === "" || s === "-") return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    // Both present: the later one is the decimal separator.
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma !== -1) {
    s = s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Returns a real calendar date as YYYY-MM-DD from "2026-10-30", "30/10/2026", "30-10-2026" or "30.10.26"; else null. */
export function toIsoDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  let y: number, m: number, d: number;
  let match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else {
    match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s);
    if (!match) return null;
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (match[3].length === 2) y += 2000;
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Today's date on this device (not UTC), as YYYY-MM-DD. */
export function localToday(now: Date = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${m}-${d}`;
}

const toCents = (n: number) => Math.round(n * 100);

/** Sum of amounts, exact to the cent. */
export function sumAmounts(amounts: number[]): number {
  return amounts.reduce((acc, a) => acc + toCents(Number(a) || 0), 0) / 100;
}

/**
 * Compares the items with the total printed on the receipt. Returns the two amounts when they differ
 * by at least a cent, or null when they match or no printed total is known.
 */
export function totalMismatch(
  itemTotals: number[],
  printedTotal: number | null
): { itemsTotal: number; printedTotal: number } | null {
  if (printedTotal === null || !Number.isFinite(printedTotal)) return null;
  const itemsTotal = sumAmounts(itemTotals);
  return toCents(itemsTotal) === toCents(printedTotal) ? null : { itemsTotal, printedTotal };
}

type RawItem = { name?: unknown; quantity?: unknown; unitPrice?: unknown; totalPrice?: unknown; categoryName?: unknown };
type RawScan = { merchant?: unknown; date?: unknown; currency?: unknown; total?: unknown; items?: unknown };

/** Cleans Gemini's JSON into a ScanResult. An unreadable date or total becomes null, never a guess. */
export function sanitizeScanResult(raw: RawScan, defaultCurrency: string): ScanResult {
  const items = Array.isArray(raw.items) ? (raw.items as RawItem[]) : [];
  const total = parseAmount(raw.total);
  return {
    merchant: String(raw.merchant || "Unknown Merchant").trim(),
    date: toIsoDate(raw.date),
    currency:
      typeof raw.currency === "string" && /^[A-Za-z]{3}$/.test(raw.currency.trim())
        ? raw.currency.trim().toUpperCase()
        : defaultCurrency,
    total: total !== null && total !== 0 ? total : null,
    items: items.map((item) => {
      const rawQty = parseAmount(item.quantity);
      const qty = rawQty !== null && rawQty > 0 ? rawQty : 1;
      const unit = parseAmount(item.unitPrice);
      const totalPrice = parseAmount(item.totalPrice) ?? (unit !== null ? Number((unit * qty).toFixed(2)) : 0);
      // Keep a printed unit price; otherwise derive it (negative for discount lines).
      const unitPrice = unit !== null && unit !== 0 ? unit : Number((totalPrice / qty).toFixed(2));
      return {
        name: String(item.name || "Item").trim(),
        quantity: qty,
        unitPrice,
        totalPrice,
        categoryName: String(item.categoryName || "Other"),
      };
    }),
  };
}
