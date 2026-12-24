"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { getAllItems, getCategories } from "@/lib/db";
import { formatCurrency, groupItemsByName } from "@/lib/grouping";
import { formatChange, formatFriendlyDate, priceHistory } from "@/lib/insights";
import { CategoryIcon } from "@/components/CategoryIcon";
import { Sparkline } from "@/components/Charts";
import { ListSkeleton } from "@/components/Skeleton";
import type { BillItem, Category } from "@/lib/types";
import { Search, ShoppingBag, ChevronDown, ChevronUp } from "lucide-react";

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
  const [showAllFor, setShowAllFor] = useState<string | null>(null);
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
          <ListSkeleton rows={6} />
        ) : filteredItems.length === 0 ? (
          <div className="card empty-state">
            <ShoppingBag size={30} color="var(--text-muted)" />
            <h3>No matching items</h3>
            <p style={{ fontSize: "0.88rem" }}>
              Try clearing your search or scan a new bill to populate your item history.
            </p>
          </div>
        ) : groupMode === "item" ? (
          <div className="card list-card fade-in">
            {groupedByItem.map((group) => {
              const key = `${group.normalizedName}_${group.currency}`;
              const isOpen = expandedKey === key;
              const cat = categoryMap.get(group.categoryId);
              const history = isOpen ? priceHistory(group.occurrences) : null;
              return (
                <div key={key} className="list-row" style={{ flexDirection: "column", alignItems: "stretch", gap: 0 }}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    style={{ display: "flex", alignItems: "center", gap: 12, textAlign: "left", width: "100%" }}
                    onClick={() => setExpandedKey(isOpen ? null : key)}
                  >
                    <CategoryIcon category={cat} />
                    <div className="list-row-main">
                      <div className="list-row-title">{group.displayName}</div>
                      <div className="list-row-meta">
                        Bought {group.purchaseCount}× · latest {formatFriendlyDate(group.lastBoughtDate).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase())}
                      </div>
                    </div>
                    <span className="mono list-row-amount">{formatCurrency(group.totalSpent, group.currency)}</span>
                    {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>

                  {isOpen && history && (
                    <div className="fade-in" style={{ marginTop: 12, paddingLeft: 48, display: "flex", flexDirection: "column", gap: 8 }}>
                      {history.points.length >= 2 && (
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <Sparkline points={history.points} width={140} height={36} />
                          <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                            <div>
                              Price now{" "}
                              <span className="mono" style={{ color: "var(--text)", fontWeight: 700 }}>
                                {formatCurrency(history.points[history.points.length - 1].unitPrice, group.currency)}
                              </span>
                            </div>
                            {history.change !== null && Math.abs(history.change) >= 0.005 && (
                              <div
                                style={{ color: history.change > 0 ? "var(--warning)" : "var(--positive)", fontWeight: 600 }}
                              >
                                {formatChange(history.change)} since {formatFriendlyDate(history.points[0].date)}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      {[...group.occurrences]
                        .sort((a, b) => (a.date < b.date ? 1 : -1))
                        .slice(0, showAllFor === key ? undefined : 5)
                        .map((occ) => (
                          <Link
                            key={occ.id}
                            href={`/bills/${occ.billId}`}
                            style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.84rem", color: "var(--text-muted)" }}
                          >
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {formatFriendlyDate(occ.date)} · {occ.merchant}
                              {occ.quantity !== 1 ? ` · ×${occ.quantity}` : ""}
                            </span>
                            <span className="mono" style={{ color: "var(--text)", fontWeight: 600 }}>
                              {formatCurrency(occ.totalPrice, occ.currency)}
                            </span>
                          </Link>
                        ))}
                      {group.occurrences.length > 5 && showAllFor !== key && (
                        <button
                          type="button"
                          onClick={() => setShowAllFor(key)}
                          style={{ alignSelf: "flex-start", color: "var(--accent)", fontWeight: 600, fontSize: "0.84rem" }}
                        >
                          Show all {group.occurrences.length} purchases
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : groupMode === "category" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {groupedByCategory.map((group) => (
              <section key={group.category.id} className="fade-in">
                <div className="day-header" style={{ alignItems: "center" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <CategoryIcon category={group.category} size={24} />
                    {group.category.name}
                  </span>
                  <span className="mono">{group.items.length} items</span>
                </div>
                <div className="card list-card">
                  {group.items.map((item) => (
                    <Link key={item.id} href={`/bills/${item.billId}`} className="list-row">
                      <div className="list-row-main">
                        <div className="list-row-title">{item.name}</div>
                        <div className="list-row-meta">
                          {formatFriendlyDate(item.date)} · {item.merchant}
                        </div>
                      </div>
                      <span className="mono list-row-amount">{formatCurrency(item.totalPrice, item.currency)}</span>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="card list-card fade-in">
            {filteredItems.map((item) => {
              const cat = categoryMap.get(item.categoryId);
              return (
                <Link key={item.id} href={`/bills/${item.billId}`} className="list-row">
                  <CategoryIcon category={cat} size={34} />
                  <div className="list-row-main">
                    <div className="list-row-title">{item.name}</div>
                    <div className="list-row-meta">
                      {formatFriendlyDate(item.date)} · {item.merchant}
                    </div>
                  </div>
                  <span className="mono list-row-amount">{formatCurrency(item.totalPrice, item.currency)}</span>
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
          <ListSkeleton rows={6} />
        </div>
      }
    >
      <ItemsContent />
    </Suspense>
  );
}
