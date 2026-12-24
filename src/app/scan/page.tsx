"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { getCategories, getSettings, saveBillWithItems } from "@/lib/db";
import { compressReceiptImage } from "@/lib/image";
import { formatCurrency } from "@/lib/grouping";
import { localToday, totalMismatch } from "@/lib/scan";
import {
  DEFAULT_CATEGORIES,
  SUPPORTED_CURRENCIES,
  type Category,
  type ScanResult,
} from "@/lib/types";
import {
  Camera,
  ImagePlus,
  PenLine,
  Plus,
  Trash2,
  Loader2,
  Check,
  AlertCircle,
} from "lucide-react";

interface EditableItem {
  key: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  categoryId: string;
}

export default function ScanPage() {
  const { user } = useAuth();
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [geminiApiKey, setGeminiApiKey] = useState<string>("");
  const [defaultCurrency, setDefaultCurrency] = useState<string>("INR");

  const [step, setStep] = useState<"capture" | "scanning" | "review">("capture");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dateUnreadable, setDateUnreadable] = useState(false);
  const [printedTotal, setPrintedTotal] = useState<number | null>(null);

  // Editable bill draft
  const [merchant, setMerchant] = useState("");
  const [date, setDate] = useState(() => localToday());
  const [currency, setCurrency] = useState("INR");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<EditableItem[]>([]);

  useEffect(() => {
    if (!user) return;
    Promise.all([getCategories(user.uid), getSettings(user.uid)]).then(([cats, settings]) => {
      setCategories(cats);
      if (settings.defaultCurrency) {
        setDefaultCurrency(settings.defaultCurrency);
        setCurrency(settings.defaultCurrency);
      }
      if (settings.geminiApiKey) {
        setGeminiApiKey(settings.geminiApiKey);
      }
    });
  }, [user]);

  const matchCategoryId = (categoryName: string): string => {
    const lower = categoryName.toLowerCase();
    const exact = categories.find((c) => c.name.toLowerCase() === lower);
    if (exact) return exact.id;
    const partial = categories.find(
      (c) => lower.includes(c.name.toLowerCase()) || c.name.toLowerCase().includes(lower)
    );
    return partial ? partial.id : "other";
  };

  const handleFileSelected = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    // Reset so picking the same photo again (after "Retake") still triggers a scan.
    input.value = "";
    if (!file || !user) return;
    setError(null);
    setStep("scanning");

    try {
      const compressed = await compressReceiptImage(file);
      setPreviewUrl(compressed.previewUrl);
      const idToken = await user.getIdToken();
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
          ...(geminiApiKey ? { "x-gemini-api-key": geminiApiKey } : {}),
        },
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
          categories: categories.map((c) => c.name),
          defaultCurrency,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Could not scan receipt. You can enter items manually below.");
        startManualDraft();
        return;
      }

      const result = data as ScanResult;
      setMerchant(result.merchant || "");
      // Never guess the date: leave it empty for the user to fill in when it couldn't be read.
      setDate(result.date || "");
      setDateUnreadable(!result.date);
      setPrintedTotal(typeof result.total === "number" ? result.total : null);
      setCurrency(result.currency || defaultCurrency);
      setItems(
        result.items.length > 0
          ? result.items.map((it, idx) => ({
              key: `${Date.now()}_${idx}`,
              name: it.name,
              quantity: it.quantity || 1,
              unitPrice: it.unitPrice || it.totalPrice || 0,
              totalPrice: it.totalPrice || 0,
              categoryId: matchCategoryId(it.categoryName || "Other"),
            }))
          : [createBlankItem()]
      );
      setStep("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process image.");
      startManualDraft();
    }
  };

  const createBlankItem = (): EditableItem => ({
    key: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: "",
    quantity: 1,
    unitPrice: 0,
    totalPrice: 0,
    categoryId: categories[0]?.id || "other",
  });

  const startManualDraft = () => {
    setMerchant("");
    setDate(localToday());
    setDateUnreadable(false);
    setPrintedTotal(null);
    setCurrency(defaultCurrency);
    setItems([createBlankItem()]);
    setStep("review");
  };

  const updateItem = (key: string, patch: Partial<EditableItem>) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item;
        const next = { ...item, ...patch };
        if ("quantity" in patch || "unitPrice" in patch) {
          next.totalPrice = Number((next.quantity * next.unitPrice).toFixed(2));
        }
        return next;
      })
    );
  };

  const addItemRow = () => {
    setItems((prev) => [...prev, createBlankItem()]);
  };

  const removeItemRow = (key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  };

  const computedTotal = items.reduce((sum, i) => sum + (Number(i.totalPrice) || 0), 0);
  const mismatch = totalMismatch(
    items.map((i) => Number(i.totalPrice) || 0),
    printedTotal
  );

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || savingRef.current) return; // ignore double taps
    if (!date) {
      setError("Please enter the date of the bill.");
      return;
    }
    const validItems = items.filter((i) => i.name.trim().length > 0);
    if (validItems.length === 0) {
      setError("Please add at least one item with a name.");
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const { billId, synced } = await saveBillWithItems(user.uid, {
        merchant: merchant.trim() || "Unknown Merchant",
        date,
        currency,
        notes,
        printedTotal,
        items: validItems.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          totalPrice: i.totalPrice,
          categoryId: i.categoryId,
        })),
      });
      router.push(`/bills/${billId}${synced ? "" : "?pending=1"}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save bill.");
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Scan Bill</h1>
          <p className="page-subtitle">
            {step === "capture" && "Take a photo or enter items manually"}
            {step === "scanning" && "Reading items with Gemini..."}
            {step === "review" && "Review & confirm extracted items"}
          </p>
        </div>
        {step === "review" && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setStep("capture");
              setError(null);
              setPreviewUrl(null);
            }}
          >
            Retake
          </button>
        )}
      </header>

      <main className="page-content">
        {error && (
          <div className="alert alert-warning">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        {step === "capture" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: "none" }}
              onChange={(e) => handleFileSelected(e.target)}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={(e) => handleFileSelected(e.target)}
            />

            <button
              type="button"
              className="btn btn-primary btn-full"
              style={{ minHeight: 64, fontSize: "1.05rem" }}
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera size={22} />
              Take Photo of Bill
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-full"
              style={{ minHeight: 54 }}
              onClick={() => galleryInputRef.current?.click()}
            >
              <ImagePlus size={20} />
              Upload from Gallery
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-full"
              style={{ minHeight: 54 }}
              onClick={() => {
                setError(null);
                startManualDraft();
              }}
            >
              <PenLine size={20} />
              Enter Bill Manually
            </button>

            <div className="card" style={{ marginTop: 8 }}>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Photos are compressed on your phone, parsed by Gemini to extract items and categories,
                and then discarded so you don&apos;t use up cloud storage.
              </p>
            </div>
          </div>
        )}

        {step === "scanning" && (
          <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-live="polite">
            {previewUrl ? (
              <div className="scan-preview">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewUrl} alt="The receipt being read" />
                <span className="scan-line" aria-hidden="true" />
              </div>
            ) : (
              <div className="card empty-state" style={{ padding: "40px 20px" }}>
                <Loader2 size={32} className="spin" color="var(--accent)" />
              </div>
            )}
            <div style={{ textAlign: "center" }}>
              <h3 style={{ fontSize: "1.05rem" }}>Reading your bill…</h3>
              <p style={{ fontSize: "0.88rem", color: "var(--text-muted)", marginTop: 2 }}>
                Finding the store, date, items and prices.
              </p>
            </div>
          </div>
        )}

        {step === "review" && (
          <form onSubmit={handleSaveBill} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {previewUrl && (
              <section className="card" style={{ padding: 8 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Photo of the receipt, to compare with the items below"
                  style={{ width: "100%", maxHeight: 420, objectFit: "contain", borderRadius: "var(--radius-sm)" }}
                />
                <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 6, textAlign: "center" }}>
                  Compare the items below with the photo. Pinch to zoom.
                </p>
              </section>
            )}

            <section className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="field">
                <label className="field-label" htmlFor="merchant">
                  Merchant / Store
                </label>
                <input
                  id="merchant"
                  className="input"
                  placeholder="e.g. BigBasket, Reliance Fresh, Starbucks"
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="field">
                  <label className="field-label" htmlFor="bill-date">
                    Date
                  </label>
                  <input
                    id="bill-date"
                    type="date"
                    className="input mono"
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      if (e.target.value) setDateUnreadable(false);
                    }}
                    required
                  />
                  {dateUnreadable && (
                    <span style={{ fontSize: "0.78rem", color: "var(--warning)" }}>
                      The date couldn&apos;t be read. Please enter it.
                    </span>
                  )}
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="bill-currency">
                    Currency
                  </label>
                  <select
                    id="bill-currency"
                    className="select"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="card-header" style={{ marginBottom: 0 }}>
                <h2 className="card-title">Items ({items.length})</h2>
                <button type="button" className="btn btn-secondary btn-sm" onClick={addItemRow}>
                  <Plus size={16} />
                  Add Item
                </button>
              </div>

              {items.map((item, index) => (
                <div
                  key={item.key}
                  className="card"
                  style={{ display: "flex", flexDirection: "column", gap: 10 }}
                >
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input
                      aria-label={`Item ${index + 1} name`}
                      className="input"
                      placeholder="Item name (e.g. Milk 1L)"
                      value={item.name}
                      onChange={(e) => updateItem(item.key, { name: e.target.value })}
                    />
                    <button
                      type="button"
                      aria-label="Remove item"
                      className="btn btn-danger btn-sm"
                      style={{ minWidth: 40, padding: 8 }}
                      onClick={() => removeItemRow(item.key)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                    <div className="field">
                      <label className="field-label">Qty</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        className="input mono"
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(item.key, { quantity: parseFloat(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div className="field">
                      <label className="field-label">Unit Price</label>
                      <input
                        type="number"
                        step="any"
                        className="input mono"
                        value={item.unitPrice}
                        onChange={(e) =>
                          updateItem(item.key, { unitPrice: parseFloat(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div className="field">
                      <label className="field-label">Total</label>
                      <input
                        type="number"
                        step="any"
                        className="input mono"
                        value={item.totalPrice}
                        onChange={(e) =>
                          updateItem(item.key, { totalPrice: parseFloat(e.target.value) || 0 })
                        }
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label className="field-label">Category</label>
                    <select
                      className="select"
                      value={item.categoryId}
                      onChange={(e) => updateItem(item.key, { categoryId: e.target.value })}
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </section>

            <section className="card">
              <div className="field" style={{ marginBottom: 12 }}>
                <label className="field-label" htmlFor="bill-notes">
                  Notes (Optional)
                </label>
                <input
                  id="bill-notes"
                  className="input"
                  placeholder="e.g. Monthly groceries"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="field" style={{ marginBottom: 12 }}>
                <label className="field-label" htmlFor="printed-total">
                  Total on Receipt
                </label>
                <input
                  id="printed-total"
                  type="number"
                  step="any"
                  className="input mono"
                  placeholder="As printed on the receipt"
                  value={printedTotal ?? ""}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setPrintedTotal(Number.isFinite(v) ? v : null);
                  }}
                />
              </div>

              {mismatch && (
                <div className="alert alert-warning" role="alert" style={{ marginBottom: 12 }}>
                  <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    The items add up to {formatCurrency(mismatch.itemsTotal, currency)}, but the receipt
                    says {formatCurrency(mismatch.printedTotal, currency)}. Check the prices against the
                    photo.
                  </span>
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 14,
                }}
              >
                <span style={{ fontWeight: 600 }}>Bill Total</span>
                <span className="mono" style={{ fontSize: "1.25rem", fontWeight: 700 }}>
                  {formatCurrency(computedTotal, currency)}
                </span>
              </div>

              <button type="submit" className="btn btn-primary btn-full" disabled={saving}>
                {saving ? <Loader2 size={18} className="spin" /> : <Check size={18} />}
                {saving ? "Saving to Cloud..." : "Save Bill"}
              </button>
            </section>
          </form>
        )}
      </main>
    </>
  );
}
