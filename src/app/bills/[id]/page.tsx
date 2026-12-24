"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { deleteBill, getBillWithItems, getCategories } from "@/lib/db";
import { formatCurrency } from "@/lib/grouping";
import type { Bill, BillItem, Category } from "@/lib/types";
import { ArrowLeft, Trash2, Loader2, CloudOff } from "lucide-react";

export default function BillDetailPage() {
  return (
    <React.Suspense fallback={null}>
      <BillDetail />
    </React.Suspense>
  );
}

function BillDetail() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const billId = params.id;
  // Set by the scan screen when the save hasn't reached the server yet (no signal).
  const pendingSync = useSearchParams().get("pending") === "1";

  const [bill, setBill] = useState<Bill | null>(null);
  const [items, setItems] = useState<BillItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user || !billId) return;
    let active = true;
    setLoading(true);
    Promise.all([getBillWithItems(user.uid, billId), getCategories(user.uid)])
      .then(([res, cats]) => {
        if (!active) return;
        setBill(res.bill);
        setItems(res.items);
        setCategories(cats);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, billId]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const handleDelete = async () => {
    if (!user || !bill) return;
    if (!window.confirm(`Delete bill from ${bill.merchant}?`)) return;
    setDeleting(true);
    try {
      await deleteBill(user.uid, bill.id);
      router.push("/bills");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <header className="page-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Link href="/bills" className="btn btn-secondary btn-sm" aria-label="Back to bills">
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h1 className="page-title" style={{ fontSize: "1.15rem" }}>
              {bill ? bill.merchant : "Bill Detail"}
            </h1>
            {bill && (
              <p className="page-subtitle mono">
                {bill.date} · {bill.currency}
              </p>
            )}
          </div>
        </div>
        {bill && (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={handleDelete}
            disabled={deleting}
            aria-label="Delete bill"
          >
            {deleting ? <Loader2 size={16} className="spin" /> : <Trash2 size={16} />}
          </button>
        )}
      </header>

      <main className="page-content">
        {pendingSync && (
          <div className="alert alert-info">
            <CloudOff size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>Saved on this phone. It will sync to the cloud when you&apos;re back online.</span>
          </div>
        )}
        {loading ? (
          <div className="card empty-state">
            <Loader2 size={24} className="spin" />
            <p>Loading receipt...</p>
          </div>
        ) : !bill ? (
          <div className="card empty-state">
            <h3>Bill not found</h3>
            <Link href="/bills" className="btn btn-secondary btn-sm">
              Back to Bills
            </Link>
          </div>
        ) : (
          <>
            <section className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span className="field-label">Total</span>
                <span className="mono" style={{ fontSize: "1.6rem", fontWeight: 700 }}>
                  {formatCurrency(bill.total, bill.currency)}
                </span>
              </div>
              {typeof bill.printedTotal === "number" &&
                Math.round(bill.printedTotal * 100) !== Math.round(bill.total * 100) && (
                  <p style={{ fontSize: "0.84rem", color: "var(--warning)", marginTop: 6 }}>
                    The receipt says {formatCurrency(bill.printedTotal, bill.currency)}.
                  </p>
                )}
              {bill.notes && (
                <p style={{ fontSize: "0.86rem", color: "var(--text-muted)", marginTop: 8 }}>
                  {bill.notes}
                </p>
              )}
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Line Items ({items.length})</h2>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {items.map((item) => {
                  const cat = categoryMap.get(item.categoryId);
                  return (
                    <div
                      key={item.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        paddingBottom: 10,
                        borderBottom: "1px solid var(--border)",
                        gap: 10,
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: "0.94rem" }}>{item.name}</div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            marginTop: 4,
                            fontSize: "0.78rem",
                            color: "var(--text-muted)",
                          }}
                        >
                          <span className="mono">
                            {item.quantity} x {formatCurrency(item.unitPrice, item.currency)}
                          </span>
                          {cat && (
                            <span className="cat-chip">
                              <span className="cat-dot" style={{ background: cat.color }} />
                              {cat.name}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {formatCurrency(item.totalPrice, item.currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
