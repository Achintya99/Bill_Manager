"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { MerchantAvatar } from "@/components/CategoryIcon";
import { ListSkeleton } from "@/components/Skeleton";
import { getBills } from "@/lib/db";
import { formatCurrency } from "@/lib/grouping";
import { formatFriendlyDate, groupBillsByDay, merchantColor } from "@/lib/insights";
import type { Bill } from "@/lib/types";
import { Receipt, ChevronRight, Camera, Search } from "lucide-react";

export default function BillsPage() {
  const { user } = useAuth();
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    getBills(user.uid)
      .then((b) => {
        if (active) setBills(b);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const days = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groupBillsByDay(q ? bills.filter((b) => b.merchant.toLowerCase().includes(q)) : bills);
  }, [bills, search]);

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Bills</h1>
          <p className="page-subtitle">
            {bills.length} {bills.length === 1 ? "receipt" : "receipts"} saved
          </p>
        </div>
        <Link href="/scan" className="btn btn-primary btn-sm">
          <Camera size={16} />
          Scan
        </Link>
      </header>

      <main className="page-content">
        {loading ? (
          <ListSkeleton rows={6} />
        ) : bills.length === 0 ? (
          <div className="card empty-state">
            <Receipt size={32} color="var(--text-muted)" />
            <h3>No bills yet</h3>
            <p style={{ fontSize: "0.88rem" }}>Tap Scan below to add your first receipt.</p>
          </div>
        ) : (
          <>
            <div style={{ position: "relative" }}>
              <Search size={18} color="var(--text-muted)" style={{ position: "absolute", left: 12, top: 13 }} />
              <input
                aria-label="Search stores"
                className="input"
                style={{ paddingLeft: 38 }}
                placeholder="Search stores..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {days.length === 0 && (
              <p style={{ textAlign: "center", color: "var(--text-muted)", fontSize: "0.9rem" }}>
                No bills from a store matching &ldquo;{search}&rdquo;.
              </p>
            )}

            {days.map((day) => (
              <section key={day.date} className="fade-in">
                <div className="day-header">
                  <span>{formatFriendlyDate(day.date)}</span>
                  <span className="mono">
                    {day.totals.map((t) => formatCurrency(t.total, t.currency)).join(" + ")}
                  </span>
                </div>
                <div className="card list-card">
                  {day.bills.map((bill) => (
                    <Link key={bill.id} href={`/bills/${bill.id}`} className="list-row">
                      <MerchantAvatar name={bill.merchant} color={merchantColor(bill.merchant)} />
                      <div className="list-row-main">
                        <div className="list-row-title">{bill.merchant}</div>
                        <div className="list-row-meta">
                          {bill.itemCount} {bill.itemCount === 1 ? "item" : "items"}
                          {bill.notes ? ` · ${bill.notes}` : ""}
                        </div>
                      </div>
                      <span className="mono list-row-amount">{formatCurrency(bill.total, bill.currency)}</span>
                      <ChevronRight size={16} color="var(--text-muted)" />
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
      </main>
    </>
  );
}
