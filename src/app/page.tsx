"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { getAllItems, getBills, getCategories, getSettings } from "@/lib/db";
import {
  aggregateSpendByCategory,
  formatCurrency,
  getAvailableCurrencies,
  isDateInPeriod,
  type PeriodFilter,
} from "@/lib/grouping";
import type { Bill, BillItem, Category } from "@/lib/types";
import { Camera, ChevronRight, Receipt, Loader2 } from "lucide-react";

const PERIOD_LABELS: { key: PeriodFilter; label: string }[] = [
  { key: "this_month", label: "This Month" },
  { key: "last_month", label: "Last Month" },
  { key: "last_3_months", label: "3 Months" },
  { key: "all", label: "All Time" },
];

export default function OverviewPage() {
  const { user } = useAuth();
  const [bills, setBills] = useState<Bill[]>([]);
  const [items, setItems] = useState<BillItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [period, setPeriod] = useState<PeriodFilter>("this_month");
  const [currency, setCurrency] = useState<string>("INR");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [b, it, cats, settings] = await Promise.all([
          getBills(user!.uid),
          getAllItems(user!.uid),
          getCategories(user!.uid),
          getSettings(user!.uid),
        ]);
        if (!active) return;
        setBills(b);
        setItems(it);
        setCategories(cats);
        const available = getAvailableCurrencies(it, settings.defaultCurrency || "INR");
        setCurrency(
          available.includes(settings.defaultCurrency) ? settings.defaultCurrency : available[0]
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user]);

  const currencies = useMemo(() => getAvailableCurrencies(items, currency), [items, currency]);

  const periodItems = useMemo(
    () => items.filter((item) => isDateInPeriod(item.date, period)),
    [items, period]
  );

  const periodBills = useMemo(
    () => bills.filter((b) => isDateInPeriod(b.date, period) && b.currency === currency),
    [bills, period, currency]
  );

  const { total, breakdown } = useMemo(
    () => aggregateSpendByCategory(periodItems, categories, currency),
    [periodItems, categories, currency]
  );

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-subtitle">Your spending at a glance</p>
        </div>
        {currencies.length > 1 && (
          <select
            aria-label="Filter by currency"
            className="select"
            style={{ width: "auto", minHeight: 36, padding: "4px 10px" }}
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
      </header>

      <main className="page-content">
        <div className="pill-row" role="tablist" aria-label="Time period">
          {PERIOD_LABELS.map((p) => (
            <button
              key={p.key}
              role="tab"
              aria-selected={period === p.key}
              className={`pill ${period === p.key ? "active" : ""}`}
              onClick={() => setPeriod(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="card empty-state">
            <Loader2 size={24} className="spin" />
            <p>Loading your spending...</p>
          </div>
        ) : bills.length === 0 ? (
          <div className="card empty-state">
            <Receipt size={34} color="var(--accent)" />
            <h3>No bills scanned yet</h3>
            <p style={{ fontSize: "0.9rem" }}>
              Snap a photo of your first receipt to see where your money goes.
            </p>
            <Link href="/scan" className="btn btn-primary" style={{ marginTop: 8 }}>
              <Camera size={18} />
              Scan Your First Bill
            </Link>
          </div>
        ) : (
          <>
            <section className="card">
              <p className="field-label">Total Spent ({currency})</p>
              <div
                className="mono"
                style={{ fontSize: "2rem", fontWeight: 700, marginTop: 4, letterSpacing: "-0.02em" }}
              >
                {formatCurrency(total, currency)}
              </div>
              <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", marginTop: 4 }}>
                Across {periodBills.length} {periodBills.length === 1 ? "bill" : "bills"} and{" "}
                {periodItems.filter((i) => i.currency === currency).length} items
              </p>
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Spend by Category</h2>
                <Link href="/items" style={{ fontSize: "0.84rem", color: "var(--accent)", fontWeight: 600 }}>
                  View Items
                </Link>
              </div>

              {breakdown.length === 0 ? (
                <p style={{ fontSize: "0.9rem", color: "var(--text-muted)" }}>
                  No items in this period for {currency}.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {breakdown.map((entry) => (
                    <Link
                      key={entry.category.id}
                      href={`/items?category=${encodeURIComponent(entry.category.id)}`}
                      style={{ display: "block" }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: 6,
                          fontSize: "0.9rem",
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                          <span className="cat-dot" style={{ background: entry.category.color }} />
                          {entry.category.name}
                          <span style={{ fontSize: "0.78rem", color: "var(--text-muted)", fontWeight: 500 }}>
                            ({entry.itemCount})
                          </span>
                        </span>
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {formatCurrency(entry.total, currency)}{" "}
                          <span style={{ color: "var(--text-muted)", fontSize: "0.78rem" }}>
                            {entry.percentage}%
                          </span>
                        </span>
                      </div>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{
                            width: `${Math.max(entry.percentage, 3)}%`,
                            background: entry.category.color,
                          }}
                        />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Recent Bills</h2>
                <Link href="/bills" style={{ fontSize: "0.84rem", color: "var(--accent)", fontWeight: 600 }}>
                  See All
                </Link>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {periodBills.slice(0, 5).map((bill) => (
                  <Link
                    key={bill.id}
                    href={`/bills/${bill.id}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "10px 0",
                      borderBottom: "1px solid var(--border)",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "0.94rem" }}>{bill.merchant}</div>
                      <div className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                        {bill.date} · {bill.itemCount} {bill.itemCount === 1 ? "item" : "items"}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span className="mono" style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                        {formatCurrency(bill.total, bill.currency)}
                      </span>
                      <ChevronRight size={16} color="var(--text-muted)" />
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
