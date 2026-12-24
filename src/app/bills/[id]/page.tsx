"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { deleteBill, getBillWithItems, getCategories } from "@/lib/db";
import { formatCurrency } from "@/lib/grouping";
import { formatFriendlyDate } from "@/lib/insights";
import { CategoryIcon } from "@/components/CategoryIcon";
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
          <h1 className="page-title" style={{ fontSize: "1.15rem" }}>
            Receipt
          </h1>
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
          <ReceiptCard bill={bill} items={items} categoryMap={categoryMap} />
        )}
      </main>
    </>
  );
}

/** The bill drawn as a paper receipt, with a bar showing how it splits across categories. */
function ReceiptCard({
  bill,
  items,
  categoryMap,
}: {
  bill: Bill;
  items: BillItem[];
  categoryMap: Map<string, Category>;
}) {
  const byCategory = new Map<string, number>();
  for (const item of items) {
    byCategory.set(item.categoryId, (byCategory.get(item.categoryId) ?? 0) + Math.max(Number(item.totalPrice) || 0, 0));
  }
  const positiveTotal = [...byCategory.values()].reduce((a, b) => a + b, 0);
  // When every line is in one category, say it once instead of on every line.
  const singleCategory = byCategory.size === 1 ? categoryMap.get([...byCategory.keys()][0]) : undefined;
  const printedDiffers =
    typeof bill.printedTotal === "number" && Math.round(bill.printedTotal * 100) !== Math.round(bill.total * 100);

  return (
    <article className="receipt fade-in">
      <header className="receipt-head">
        <div className="receipt-merchant">{bill.merchant}</div>
        <div className="receipt-sub">
          {formatFriendlyDate(bill.date)} · {bill.itemCount} {bill.itemCount === 1 ? "item" : "items"}
        </div>
        {singleCategory && (
          <span className="cat-chip" style={{ marginTop: 8 }}>
            <CategoryIcon category={singleCategory} size={18} />
            {singleCategory.name}
          </span>
        )}
      </header>

      <hr className="receipt-rule" />

      {items.map((item) => {
        const cat = categoryMap.get(item.categoryId);
        const showUnit = item.quantity !== 1;
        const showCategory = !singleCategory;
        return (
          <div key={item.id} className="receipt-line">
            <div style={{ minWidth: 0 }}>
              <div className="receipt-line-name">{item.name}</div>
              {(showCategory || showUnit) && (
                <div className="receipt-line-meta">
                  {showCategory && cat && <CategoryIcon category={cat} size={18} />}
                  {showCategory && <span>{cat?.name ?? "Other"}</span>}
                  {showUnit && (
                    <span className="mono">
                      {showCategory ? "· " : ""}
                      {item.quantity} × {formatCurrency(item.unitPrice, item.currency)}
                    </span>
                  )}
                </div>
              )}
            </div>
            <span
              className="mono"
              style={{ fontWeight: 600, color: item.totalPrice < 0 ? "var(--positive)" : undefined, whiteSpace: "nowrap" }}
            >
              {formatCurrency(item.totalPrice, item.currency)}
            </span>
          </div>
        );
      })}

      <hr className="receipt-rule" />

      <div className="receipt-total">
        <span>TOTAL</span>
        <span className="mono" style={{ fontSize: "1.5rem" }}>
          {formatCurrency(bill.total, bill.currency)}
        </span>
      </div>
      {printedDiffers && (
        <p style={{ fontSize: "0.82rem", color: "var(--warning)", marginTop: 6 }}>
          The receipt says {formatCurrency(bill.printedTotal!, bill.currency)}.
        </p>
      )}

      {positiveTotal > 0 && byCategory.size > 1 && (
        <>
          <div className="stack-bar" aria-hidden="true">
            {[...byCategory.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([catId, amount]) => (
                <span
                  key={catId}
                  style={{ width: `${(amount / positiveTotal) * 100}%`, background: categoryMap.get(catId)?.color ?? "#64748b" }}
                />
              ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", marginTop: 8, fontSize: "0.76rem", color: "var(--text-muted)" }}>
            {[...byCategory.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([catId, amount]) => (
                <span key={catId} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <span className="cat-dot" style={{ background: categoryMap.get(catId)?.color ?? "#64748b" }} />
                  {categoryMap.get(catId)?.name ?? "Other"} {Math.round((amount / positiveTotal) * 100)}%
                </span>
              ))}
          </div>
        </>
      )}

      {bill.notes && (
        <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", marginTop: 14, fontStyle: "italic" }}>
          {bill.notes}
        </p>
      )}
    </article>
  );
}
