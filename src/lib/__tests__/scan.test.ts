import { describe, expect, it } from "vitest";
import { localToday, parseAmount, sanitizeScanResult, sumAmounts, toIsoDate, totalMismatch } from "../scan";

describe("parseAmount", () => {
  it.each([
    [12.5, 12.5],
    ["12,50", 12.5],
    ["1.299,00", 1299],
    ["1,299.00", 1299],
    ["-0,50 €", -0.5],
    ["−0,50", -0.5],
    ["abc", null],
    ["", null],
    [null, null],
  ])("%j -> %j", (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });
});

describe("toIsoDate", () => {
  it.each([
    ["2026-10-30", "2026-10-30"],
    ["30/10/2026", "2026-10-30"],
    ["30-10-2026", "2026-10-30"],
    ["30.10.26", "2026-10-30"],
    ["31/02/2026", null],
    ["", null],
    [null, null],
    ["yesterday", null],
  ])("%j -> %j", (input, expected) => {
    expect(toIsoDate(input)).toBe(expected);
  });
});

describe("localToday", () => {
  it("uses the device's local date, not UTC", () => {
    // 00:30 on 31 Dec local time is still 30 Dec in UTC for anyone east of Greenwich.
    expect(localToday(new Date(2026, 11, 31, 0, 30))).toBe("2026-12-31");
  });
});

describe("totalMismatch", () => {
  it("is null when the items match the printed total to the cent", () => {
    expect(totalMismatch([2.4, 0.96, 0.75, 16.0 - 0.03], 20.08)).toBeNull();
    expect(sumAmounts([0.1, 0.2])).toBe(0.3);
  });
  it("reports a shifted or misread price", () => {
    expect(totalMismatch([2.5, 0.96], 3.36)).toEqual({ itemsTotal: 3.46, printedTotal: 3.36 });
  });
  it("is null when no printed total is known", () => {
    expect(totalMismatch([1, 2], null)).toBeNull();
  });
});

describe("sanitizeScanResult", () => {
  it("keeps an unreadable date and total as null instead of guessing", () => {
    const r = sanitizeScanResult({ merchant: "Mercadona", date: "3?/10/2026", total: "", items: [] }, "EUR");
    expect(r.date).toBeNull();
    expect(r.total).toBeNull();
    expect(r.currency).toBe("EUR");
  });

  it("converts Spanish dates and amounts", () => {
    const r = sanitizeScanResult(
      {
        merchant: " Mercadona ",
        date: "30/10/2026",
        currency: "eur",
        total: "20,08",
        items: [{ name: "Potatoes", quantity: "0,722", unitPrice: "1,90", totalPrice: "1,37", categoryName: "Groceries" }],
      },
      "INR"
    );
    expect(r).toEqual({
      merchant: "Mercadona",
      date: "2026-10-30",
      currency: "EUR",
      total: 20.08,
      items: [{ name: "Potatoes", quantity: 0.722, unitPrice: 1.9, totalPrice: 1.37, categoryName: "Groceries" }],
    });
  });

  it("keeps discount lines negative", () => {
    const r = sanitizeScanResult(
      { merchant: "Lidl", date: "2026-11-02", total: 2.5, items: [
        { name: "Bread", totalPrice: 3 },
        { name: "Discount", totalPrice: -0.5 },
      ] },
      "EUR"
    );
    expect(r.items.map((i) => [i.quantity, i.unitPrice, i.totalPrice])).toEqual([
      [1, 3, 3],
      [1, -0.5, -0.5],
    ]);
    expect(totalMismatch(r.items.map((i) => i.totalPrice), r.total)).toBeNull();
  });

  it("derives a missing line total from quantity x unit price", () => {
    const r = sanitizeScanResult({ items: [{ name: "Napolitana", quantity: 2, unitPrice: 0.95 }] }, "EUR");
    expect(r.items[0]).toMatchObject({ quantity: 2, unitPrice: 0.95, totalPrice: 1.9 });
    expect(r.merchant).toBe("Unknown Merchant");
  });
});
