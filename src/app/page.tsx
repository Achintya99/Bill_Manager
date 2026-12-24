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
import { compareWithLastMonth, formatChange, formatFriendlyDate, merchantColor, monthlyTotals } from "@/lib/insights";
import type { Bill, BillItem, Category } from "@/lib/types";
import { CategoryIcon, MerchantAvatar } from "@/components/CategoryIcon";
import { Donut, MonthBars } from "@/components/Charts";
import { ListSkeleton } from "@/components/Skeleton";
import { Camera, ChevronRight, Receipt, TrendingDown, TrendingUp } from "lucide-react";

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

  const months = useMemo(() => monthlyTotals(items, currency, 6), [items, currency]);
  const comparison = useMemo(() => compareWithLastMonth(items, currency), [items, currency]);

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
        {loading ? (
          <ListSkeleton rows={5} />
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
            <section className="card hero fade-in">
              <p className="field-label">Spent this month</p>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div className="hero-amount mono">{formatCurrency(comparison.thisMonth, currency)}</div>
                {comparison.change !== null && Math.abs(comparison.change) >= 0.005 && (
                  <span
                    className={`delta ${comparison.change > 0 ? "up" : "down"}`}
                    title="Compared with the same days of last month"
                  >
                    {comparison.change > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                    {formatChange(comparison.change)}
                  </span>
                )}
              </div>
              <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: 4 }}>
                {comparison.change === null
                  ? "Nothing to compare with last month yet"
                  : `vs ${formatCurrency(comparison.lastMonthSoFar, currency)} by this day last month`}
              </p>
              <MonthBars months={months} currency={currency} />
            </section>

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

            <section className="card fade-in">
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
                <>
                  <div style={{ display: "flex", justifyContent: "center", margin: "4px 0 10px" }}>
                    <Donut
                      slices={breakdown.map((b) => ({ key: b.category.id, value: b.total, color: b.category.color }))}
                    >
                      <span className="mono" style={{ fontSize: "1.15rem", fontWeight: 700 }}>
                        {formatCurrency(total, currency)}
                      </span>
                      <span style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>
                        {periodBills.length} {periodBills.length === 1 ? "bill" : "bills"}
                      </span>
                    </Donut>
                  </div>
                  {breakdown.map((entry) => (
                    <Link
                      key={entry.category.id}
                      href={`/items?category=${encodeURIComponent(entry.category.id)}`}
                      className="legend-row"
                    >
                      <CategoryIcon category={entry.category} size={34} />
                      <div className="list-row-main">
                        <div className="list-row-title">{entry.category.name}</div>
                        <div className="list-row-meta">
                          {entry.itemCount} {entry.itemCount === 1 ? "item" : "items"} · {entry.percentage}%
                        </div>
                      </div>
                      <span className="mono list-row-amount">{formatCurrency(entry.total, currency)}</span>
                    </Link>
                  ))}
                </>
              )}
            </section>

            {periodBills.length > 0 && (
              <section className="fade-in">
                <div className="card-header" style={{ padding: "0 4px" }}>
                  <h2 className="card-title">Recent Bills</h2>
                  <Link href="/bills" style={{ fontSize: "0.84rem", color: "var(--accent)", fontWeight: 600 }}>
                    See All
                  </Link>
                </div>
                <div className="card list-card">
                  {periodBills.slice(0, 5).map((bill) => (
                    <Link key={bill.id} href={`/bills/${bill.id}`} className="list-row">
                      <MerchantAvatar name={bill.merchant} color={merchantColor(bill.merchant)} />
                      <div className="list-row-main">
                        <div className="list-row-title">{bill.merchant}</div>
                        <div className="list-row-meta">
                          {formatFriendlyDate(bill.date)} · {bill.itemCount} {bill.itemCount === 1 ? "item" : "items"}
                        </div>
                      </div>
                      <span className="mono list-row-amount">{formatCurrency(bill.total, bill.currency)}</span>
                      <ChevronRight size={16} color="var(--text-muted)" />
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
