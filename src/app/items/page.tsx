"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { getAllItems, getCategories } from "@/lib/db";
import { formatCurrency, groupItemsByName } from "@/lib/grouping";
import type { BillItem, Category } from "@/lib/types";
import { Search, ShoppingBag, ChevronDown, ChevronUp, Loader2 } from "lucide-react";

type GroupMode = "item" | "category" | "date";

function ItemsContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialCat = searchParams.get("category") || "all";

  const [items, setItems] = useState<BillItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(initialCat);
  const [groupMode, setGroupMode] = useState<GroupMode>("item");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    Promise.all([getAllItems(user.uid), getCategories(user.uid)])
      .then(([it, cats]) => {
        if (!active) return;
        setItems(it);
        setCategories(cats);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== "all" && item.categoryId !== selectedCategory) {
        return false;
      }
      if (q) {
        const matchName = item.name.toLowerCase().includes(q);
        const matchMerchant = item.merchant.toLowerCase().includes(q);
        return matchName || matchMerchant;
      }
      return true;
    });
  }, [items, selectedCategory, search]);

  const groupedByItem = useMemo(() => groupItemsByName(filteredItems), [filteredItems]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, BillItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.categoryId) || [];
      list.push(item);
      map.set(item.categoryId, list);
    }
    return Array.from(map.entries()).map(([catId, list]) => ({
      category: categoryMap.get(catId) || { id: catId, name: "Other", color: "#64748b" },
      items: list,
    }));
  }, [filteredItems, categoryMap]);

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Bought Items</h1>
          <p className="page-subtitle">
            {filteredItems.length} {filteredItems.length === 1 ? "item" : "items"} across bills
          </p>
        </div>
      </header>

      <main className="page-content">
        <div style={{ position: "relative" }}>
          <Search
            size={18}
            color="var(--text-muted)"
            style={{ position: "absolute", left: 12, top: 13 }}
          />
          <input
            aria-label="Search items or merchants"
            className="input"
            style={{ paddingLeft: 38 }}
            placeholder="Search items or stores..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="pill-row" role="tablist" aria-label="Group items by">
          {(
            [
              { id: "item", label: "Group by Item" },
              { id: "category", label: "By Category" },
              { id: "date", label: "By Date" },
            ] as { id: GroupMode; label: string }[]
          ).map((mode) => (
            <button
              key={mode.id}
              role="tab"
              aria-selected={groupMode === mode.id}
              className={`pill ${groupMode === mode.id ? "active" : ""}`}
              onClick={() => setGroupMode(mode.id)}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="pill-row" aria-label="Filter by category">
          <button
            className={`pill ${selectedCategory === "all" ? "active" : ""}`}
            onClick={() => setSelectedCategory("all")}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              className={`pill ${selectedCategory === cat.id ? "active" : ""}`}
              onClick={() => setSelectedCategory(cat.id)}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="card empty-state">
            <Loader2 size={24} className="spin" />
            <p>Loading items...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="card empty-state">
            <ShoppingBag size={30} color="var(--text-muted)" />
            <h3>No matching items</h3>
            <p style={{ fontSize: "0.88rem" }}>
              Try clearing your search or scan a new bill to populate your item history.
            </p>
          </div>
        ) : groupMode === "item" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {groupedByItem.map((group) => {
              const key = `${group.normalizedName}_${group.currency}`;
              const isOpen = expandedKey === key;
              const cat = categoryMap.get(group.categoryId);
              return (
                <div key={key} className="card">
                  <button
                    type="button"
                    style={{
                      width: "100%",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      textAlign: "left",
                      gap: 10,
                    }}
                    onClick={() => setExpandedKey(isOpen ? null : key)}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "0.96rem" }}>
                        {group.displayName}
                      </div>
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
                          Bought {group.purchaseCount}x · Qty {group.totalQuantity}
                        </span>
                        {cat && (
                          <span className="cat-chip">
                            <span className="cat-dot" style={{ background: cat.color }} />
                            {cat.name}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {formatCurrency(group.totalSpent, group.currency)}
                      </span>
                      {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                  </button>

                  {isOpen && (
                    <div
                      style={{
                        marginTop: 12,
                        paddingTop: 10,
                        borderTop: "1px solid var(--border)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      {group.occurrences.map((occ) => (
                        <Link
                          key={occ.id}
                          href={`/bills/${occ.billId}`}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: "0.84rem",
                            color: "var(--text-muted)",
                          }}
                        >
                          <span>
                            <span className="mono">{occ.date}</span> · {occ.merchant} (x
                            {occ.quantity})
                          </span>
                          <span className="mono" style={{ color: "var(--text)", fontWeight: 600 }}>
                            {formatCurrency(occ.totalPrice, occ.currency)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : groupMode === "category" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {groupedByCategory.map((group) => (
              <section key={group.category.id} className="card">
                <div className="card-header">
                  <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                    <span className="cat-dot" style={{ background: group.category.color }} />
                    {group.category.name}
                  </span>
                  <span className="mono" style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    {group.items.length} items
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {group.items.map((item) => (
                    <Link
                      key={item.id}
                      href={`/bills/${item.billId}`}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "0.88rem",
                        padding: "6px 0",
                        borderBottom: "1px solid var(--border)",
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>{item.name}</div>
                        <div className="mono" style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                          {item.date} · {item.merchant}
                        </div>
                      </div>
                      <span className="mono" style={{ fontWeight: 600 }}>
                        {formatCurrency(item.totalPrice, item.currency)}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {filteredItems.map((item) => {
              const cat = categoryMap.get(item.categoryId);
              return (
                <Link
                  key={item.id}
                  href={`/bills/${item.billId}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "8px 0",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "0.92rem" }}>{item.name}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 2 }}>
                      <span className="mono">{item.date}</span> · {item.merchant}
                      {cat ? ` · ${cat.name}` : ""}
                    </div>
                  </div>
                  <span className="mono" style={{ fontWeight: 700, fontSize: "0.92rem" }}>
                    {formatCurrency(item.totalPrice, item.currency)}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}

export default function ItemsPage() {
  return (
    <Suspense
      fallback={
        <div className="page-content">
          <div className="card empty-state">
            <Loader2 size={24} className="spin" />
            <p>Loading items...</p>
          </div>
        </div>
      }
    >
      <ItemsContent />
    </Suspense>
  );
}
