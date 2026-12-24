import { describe, expect, it } from "vitest";
import {
  compareWithLastMonth,
  formatChange,
  formatFriendlyDate,
  groupBillsByDay,
  merchantColor,
  monthLabel,
  monthlyTotals,
  priceHistory,
} from "../insights";
import type { Bill } from "../types";

const TODAY = "2026-12-24";
const item = (date: string, totalPrice: number, currency = "EUR") => ({ date, totalPrice, currency });

describe("formatFriendlyDate", () => {
  it.each([
    ["2026-12-24", "Today"],
    ["2026-12-23", "Yesterday"],
    ["2026-12-21", "Mon, 21 Dec"],
    ["2025-12-31", "Wed, 31 Dec 2025"],
    ["not-a-date", "not-a-date"],
  ])("%s -> %s", (iso, expected) => {
    expect(formatFriendlyDate(iso, TODAY)).toBe(expected);
  });

  it("handles yesterday across a month boundary", () => {
    expect(formatFriendlyDate("2026-11-30", "2026-12-01")).toBe("Yesterday");
  });
});

describe("monthlyTotals", () => {
  it("returns the last N months oldest first, exact to the cent, one currency only", () => {
    const totals = monthlyTotals(
      [item("2026-12-01", 0.1), item("2026-12-20", 0.2), item("2026-10-05", 10), item("2026-12-02", 99, "INR"), item("2026-05-01", 5)],
      "EUR",
      3,
      TODAY
    );
    expect(totals).toEqual([
      { key: "2026-10", label: "Oct", total: 10 },
      { key: "2026-11", label: "Nov", total: 0 },
      { key: "2026-12", label: "Dec", total: 0.3 },
    ]);
  });

  it("labels months of another year with the year", () => {
    expect(monthlyTotals([], "EUR", 3, "2027-01-10").map((m) => m.label)).toEqual(["Nov 26", "Dec 26", "Jan"]);
    expect(monthLabel("2026-12")).toBe("Dec");
  });
});

describe("compareWithLastMonth", () => {
  it("compares this month so far with the same days of last month", () => {
    const r = compareWithLastMonth(
      [item("2026-12-03", 60), item("2026-11-10", 40), item("2026-11-24", 10), item("2026-11-28", 500)],
      "EUR",
      TODAY
    );
    // Nov 28 is after day 24, so it is not part of the comparison.
    expect(r).toEqual({ thisMonth: 60, lastMonthSoFar: 50, change: 0.2 });
  });

  it("has no change figure when last month had no spending", () => {
    expect(compareWithLastMonth([item("2026-12-03", 60)], "EUR", TODAY).change).toBeNull();
  });

  it("works across a year boundary", () => {
    const r = compareWithLastMonth([item("2027-01-02", 30), item("2026-12-01", 60)], "EUR", "2027-01-05");
    expect(r.change).toBe(-0.5);
  });
});

describe("groupBillsByDay", () => {
  const bill = (id: string, date: string, total: number, createdAt: string, currency = "EUR"): Bill => ({
    id, merchant: id, date, currency, total, itemCount: 1, createdAt,
  });

  it("groups newest day first with per-currency day totals", () => {
    const groups = groupBillsByDay([
      bill("a", "2026-12-20", 10.1, "2026-12-20T10:00:00Z"),
      bill("b", "2026-12-24", 20.08, "2026-12-24T09:00:00Z"),
      bill("c", "2026-12-24", 20.59, "2026-12-24T12:00:00Z"),
      bill("d", "2026-12-24", 5, "2026-12-24T13:00:00Z", "USD"),
    ]);
    expect(groups.map((g) => g.date)).toEqual(["2026-12-24", "2026-12-20"]);
    expect(groups[0].bills.map((b) => b.id)).toEqual(["d", "c", "b"]);
    expect(groups[0].totals).toEqual([
      { currency: "USD", total: 5 },
      { currency: "EUR", total: 40.67 },
    ]);
  });
});

describe("priceHistory", () => {
  it("sorts by date and reports the change from first to latest price", () => {
    const r = priceHistory([
      { date: "2026-12-01", unitPrice: 2.09 },
      { date: "2026-07-01", unitPrice: 1.9 },
      { date: "2026-09-01", unitPrice: 1.99 },
    ]);
    expect(r.points.map((p) => p.date)).toEqual(["2026-07-01", "2026-09-01", "2026-12-01"]);
    expect(formatChange(r.change!)).toBe("+10%");
  });

  it("has no change with a single price", () => {
    expect(priceHistory([{ date: "2026-07-01", unitPrice: 1.9 }]).change).toBeNull();
  });
});

describe("formatChange and merchantColor", () => {
  it("formats signed percentages", () => {
    expect([0.123, -0.031, 0].map(formatChange)).toEqual(["+12%", "-3%", "0%"]);
  });
  it("gives the same colour to the same store regardless of case or spacing", () => {
    expect(merchantColor("Mercadona")).toBe(merchantColor(" mercadona "));
  });
});
