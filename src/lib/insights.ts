import type { Bill, BillItem } from "./types";
import { localToday, sumAmounts } from "./scan";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parseIso(iso: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) } : null;
}

/** "Today", "Yesterday", "Mon, 21 Dec", or "Mon, 21 Dec 2025" for another year. */
export function formatFriendlyDate(iso: string, today: string = localToday()): string {
  const p = parseIso(iso);
  const t = parseIso(today);
  if (!p || !t) return iso;
  if (iso === today) return "Today";
  const dayMs = 86_400_000;
  const diff = (Date.UTC(t.y, t.m - 1, t.d) - Date.UTC(p.y, p.m - 1, p.d)) / dayMs;
  if (diff === 1) return "Yesterday";
  const weekday = WEEKDAYS[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()];
  const base = `${weekday}, ${p.d} ${MONTHS[p.m - 1]}`;
  return p.y === t.y ? base : `${base} ${p.y}`;
}

/** "Dec" for "2026-12"; "Dec 25" when the year differs from `currentYear`. */
export function monthLabel(key: string, currentYear?: number): string {
  const [y, m] = key.split("-").map(Number);
  const name = MONTHS[m - 1] ?? key;
  return currentYear !== undefined && y !== currentYear ? `${name} ${String(y).slice(2)}` : name;
}

export interface MonthTotal {
  key: string; // YYYY-MM
  label: string;
  total: number;
}

/** Spend per calendar month for one currency, oldest first, ending with the month of `today`. */
export function monthlyTotals(
  items: Pick<BillItem, "date" | "currency" | "totalPrice">[],
  currency: string,
  months = 6,
  today: string = localToday()
): MonthTotal[] {
  const t = parseIso(today);
  if (!t) return [];
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(t.y, t.m - 1 - i, 1));
    keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  const byMonth = new Map<string, number[]>(keys.map((k) => [k, []]));
  for (const item of items) {
    if (item.currency !== currency) continue;
    byMonth.get(item.date.slice(0, 7))?.push(Number(item.totalPrice) || 0);
  }
  return keys.map((key) => ({ key, label: monthLabel(key, t.y), total: sumAmounts(byMonth.get(key) ?? []) }));
}

/**
 * This month so far, compared with the same days of last month (1st up to today's day), so a
 * half-finished month isn't compared with a whole one. `change` is a fraction (0.12 = +12%),
 * or null when last month had no spending to compare with.
 */
export function compareWithLastMonth(
  items: Pick<BillItem, "date" | "currency" | "totalPrice">[],
  currency: string,
  today: string = localToday()
): { thisMonth: number; lastMonthSoFar: number; change: number | null } {
  const t = parseIso(today);
  if (!t) return { thisMonth: 0, lastMonthSoFar: 0, change: null };
  const prev = new Date(Date.UTC(t.y, t.m - 2, 1));
  const prevKey = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}`;
  const thisKey = today.slice(0, 7);
  const thisMonth: number[] = [];
  const last: number[] = [];
  for (const item of items) {
    if (item.currency !== currency) continue;
    const p = parseIso(item.date);
    if (!p) continue;
    const key = item.date.slice(0, 7);
    if (key === thisKey && p.d <= t.d) thisMonth.push(Number(item.totalPrice) || 0);
    else if (key === prevKey && p.d <= t.d) last.push(Number(item.totalPrice) || 0);
  }
  const a = sumAmounts(thisMonth);
  const b = sumAmounts(last);
  return { thisMonth: a, lastMonthSoFar: b, change: b > 0 ? (a - b) / b : null };
}

export interface DayGroup {
  date: string;
  /** Total per currency, e.g. [{ currency: "EUR", total: 40.67 }]. */
  totals: { currency: string; total: number }[];
  bills: Bill[];
}

/** Bills grouped by day, newest day first; within a day, the newest saved first. */
export function groupBillsByDay(bills: Bill[]): DayGroup[] {
  const byDate = new Map<string, Bill[]>();
  for (const bill of bills) {
    const list = byDate.get(bill.date) ?? [];
    list.push(bill);
    byDate.set(bill.date, list);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([date, list]) => {
      const sorted = [...list].sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1));
      const currencies = [...new Set(sorted.map((b) => b.currency))];
      return {
        date,
        bills: sorted,
        totals: currencies.map((currency) => ({
          currency,
          total: sumAmounts(sorted.filter((b) => b.currency === currency).map((b) => b.total)),
        })),
      };
    });
}

export interface PricePoint {
  date: string;
  unitPrice: number;
}

/**
 * Unit price of one product over time (oldest first) and the change from the first to the latest
 * price as a fraction; null when there is only one price or the first was not positive.
 */
export function priceHistory(occurrences: Pick<BillItem, "date" | "unitPrice">[]): {
  points: PricePoint[];
  change: number | null;
} {
  const points = occurrences
    .filter((o) => Number.isFinite(Number(o.unitPrice)))
    .map((o) => ({ date: o.date, unitPrice: Number(o.unitPrice) }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (points.length < 2 || points[0].unitPrice <= 0) return { points, change: null };
  const first = points[0].unitPrice;
  const last = points[points.length - 1].unitPrice;
  return { points, change: (last - first) / first };
}

/** "+12%", "-3%", "0%": a fraction as a signed whole percentage. */
export function formatChange(change: number): string {
  const pct = Math.round(change * 100);
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

/** A stable colour for a store name, for its avatar. */
export function merchantColor(name: string): string {
  const palette = ["#0f766e", "#b45309", "#2563eb", "#be185d", "#047857", "#4f46e5", "#7c3aed", "#0369a1"];
  let hash = 0;
  for (const ch of name.trim().toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
}
