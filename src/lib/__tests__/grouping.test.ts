import { describe, expect, it } from "vitest";
import {
  aggregateSpendByCategory,
  getAvailableCurrencies,
  groupItemsByName,
  isDateInPeriod,
  normalizeItemName,
} from "../grouping";
import { DEFAULT_CATEGORIES, type BillItem } from "../types";

const sampleItems: BillItem[] = [
  {
    id: "1",
    billId: "b1",
    merchant: "FreshMart",
    date: "2026-12-10",
    currency: "INR",
    name: "Whole Milk 1L",
    normalizedName: "whole milk 1l",
    quantity: 2,
    unitPrice: 65,
    totalPrice: 130,
    categoryId: "groceries",
  },
  {
    id: "2",
    billId: "b2",
    merchant: "Corner Store",
    date: "2026-12-15",
    currency: "INR",
    name: "Whole Milk (1L)",
    normalizedName: normalizeItemName("Whole Milk (1L)"),
    quantity: 1,
    unitPrice: 68,
    totalPrice: 68,
    categoryId: "groceries",
  },
  {
    id: "3",
    billId: "b3",
    merchant: "Cafe Aroma",
    date: "2026-11-05",
    currency: "INR",
    name: "Cappuccino",
    normalizedName: "cappuccino",
    quantity: 1,
    unitPrice: 220,
    totalPrice: 220,
    categoryId: "dining",
  },
  {
    id: "4",
    billId: "b4",
    merchant: "Airport Coffee",
    date: "2026-12-18",
    currency: "USD",
    name: "Cappuccino",
    normalizedName: "cappuccino",
    quantity: 1,
    unitPrice: 5.5,
    totalPrice: 5.5,
    categoryId: "dining",
  },
];

describe("grouping utilities", () => {
  it("normalizes item names consistently", () => {
    expect(normalizeItemName("Whole Milk (1L)!")).toBe("whole milk 1l");
    expect(normalizeItemName("  Coffee   Beans ")).toBe("coffee beans");
  });

  it("groups recurring items by normalized name and currency", () => {
    const grouped = groupItemsByName(sampleItems);
    const milkGroup = grouped.find((g) => g.normalizedName === "whole milk 1l");
    expect(milkGroup).toBeDefined();
    expect(milkGroup?.purchaseCount).toBe(2);
    expect(milkGroup?.totalQuantity).toBe(3);
    expect(milkGroup?.totalSpent).toBe(198);
    expect(milkGroup?.lastBoughtDate).toBe("2026-12-15");

    // Different currencies stay separate
    const capGroups = grouped.filter((g) => g.normalizedName === "cappuccino");
    expect(capGroups).toHaveLength(2);
  });

  it("aggregates spend by category for a specific currency", () => {
    const { total, breakdown } = aggregateSpendByCategory(
      sampleItems,
      DEFAULT_CATEGORIES,
      "INR"
    );
    expect(total).toBe(418);
    expect(breakdown[0].category.id).toBe("dining");
    expect(breakdown[0].total).toBe(220);
    expect(breakdown[1].category.id).toBe("groceries");
    expect(breakdown[1].total).toBe(198);
  });

  it("filters dates by period accurately", () => {
    const ref = new Date("2026-12-23T12:00:00Z");
    expect(isDateInPeriod("2026-12-10", "this_month", ref)).toBe(true);
    expect(isDateInPeriod("2026-11-05", "this_month", ref)).toBe(false);
    expect(isDateInPeriod("2026-11-05", "last_month", ref)).toBe(true);
    expect(isDateInPeriod("2026-10-01", "last_3_months", ref)).toBe(true);
    expect(isDateInPeriod("2026-08-01", "last_3_months", ref)).toBe(false);
  });

  it("lists available currencies with fallback", () => {
    expect(getAvailableCurrencies(sampleItems)).toEqual(["INR", "USD"]);
    expect(getAvailableCurrencies([], "INR")).toEqual(["INR"]);
  });
});
