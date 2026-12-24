"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { getBills } from "@/lib/db";
import { formatCurrency } from "@/lib/grouping";
import type { Bill } from "@/lib/types";
import { Receipt, ChevronRight, Camera, Loader2 } from "lucide-react";

export default function BillsPage() {
  const { user } = useAuth();
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);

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
          <div className="card empty-state">
            <Loader2 size={24} className="spin" />
            <p>Loading bills...</p>
          </div>
        ) : bills.length === 0 ? (
          <div className="card empty-state">
            <Receipt size={32} color="var(--text-muted)" />
            <h3>No bills yet</h3>
            <p style={{ fontSize: "0.88rem" }}>Tap Scan below to add your first receipt.</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {bills.map((bill) => (
              <Link
                key={bill.id}
                href={`/bills/${bill.id}`}
                className="card"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: "0.98rem" }}>{bill.merchant}</div>
                  <div className="mono" style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: 2 }}>
                    {bill.date} · {bill.itemCount} {bill.itemCount === 1 ? "item" : "items"}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span className="mono" style={{ fontWeight: 700, fontSize: "1rem" }}>
                    {formatCurrency(bill.total, bill.currency)}
                  </span>
                  <ChevronRight size={18} color="var(--text-muted)" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
