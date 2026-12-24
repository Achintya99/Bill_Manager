"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import {
  deleteCategory,
  exportAllData,
  getCategories,
  getSettings,
  importAllData,
  saveCategory,
  saveSettings,
} from "@/lib/db";
import {
  SUPPORTED_CURRENCIES,
  type AppSettings,
  type Category,
  type ExportPayload,
} from "@/lib/types";
import { Download, Upload, LogOut, Plus, Trash2, Check, Loader2 } from "lucide-react";

const PRESET_COLORS = [
  "#0f766e",
  "#d97706",
  "#2563eb",
  "#db2777",
  "#059669",
  "#4f46e5",
  "#9333ea",
  "#dc2626",
];

export default function SettingsPage() {
  const { user, signOut } = useAuth();
  const importInputRef = useRef<HTMLInputElement>(null);

  const [settings, setSettings] = useState<AppSettings>({ defaultCurrency: "INR" });
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState(PRESET_COLORS[0]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    Promise.all([getSettings(user.uid), getCategories(user.uid)]).then(([s, cats]) => {
      setSettings(s);
      setCategories(cats);
    });
  }, [user]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      await saveSettings(user.uid, settings);
      setStatusMsg("Settings saved.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newCatName.trim()) return;
    const id = newCatName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");
    const cat: Category = {
      id: `${id}_${Date.now().toString(36)}`,
      name: newCatName.trim(),
      color: newCatColor,
      isDefault: false,
    };
    await saveCategory(user.uid, cat);
    setCategories((prev) => [...prev, cat]);
    setNewCatName("");
  };

  const handleDeleteCategory = async (catId: string) => {
    if (!user) return;
    await deleteCategory(user.uid, catId);
    setCategories((prev) => prev.filter((c) => c.id !== catId));
  };

  const handleExport = async () => {
    if (!user) return;
    const payload = await exportAllData(user.uid);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bill-manager-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (file: File | undefined) => {
    if (!user || !file) return;
    try {
      const text = await file.text();
      const payload = JSON.parse(text) as ExportPayload;
      await importAllData(user.uid, payload);
      const [s, cats] = await Promise.all([getSettings(user.uid), getCategories(user.uid)]);
      setSettings(s);
      setCategories(cats);
      setStatusMsg(`Imported ${payload.bills?.length || 0} bills successfully.`);
    } catch {
      setStatusMsg("Invalid backup JSON file.");
    }
  };

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">{user?.email || "Account & preferences"}</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={signOut}>
          <LogOut size={16} />
          Sign Out
        </button>
      </header>

      <main className="page-content">
        {statusMsg && (
          <div className="alert alert-info">
            <Check size={18} />
            <span>{statusMsg}</span>
          </div>
        )}

        <form onSubmit={handleSaveSettings} className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 className="card-title">Preferences & Gemini Key</h2>

          <div className="field">
            <label className="field-label" htmlFor="default-currency">
              Default Currency
            </label>
            <select
              id="default-currency"
              className="select"
              value={settings.defaultCurrency}
              onChange={(e) => setSettings({ ...settings, defaultCurrency: e.target.value })}
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="gemini-key">
              Gemini Free API Key (Optional)
            </label>
            <input
              id="gemini-key"
              type="password"
              className="input mono"
              placeholder="AIza... (leave blank if set on server)"
              value={settings.geminiApiKey || ""}
              onChange={(e) => setSettings({ ...settings, geminiApiKey: e.target.value })}
            />
            <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              Get a free key at Google AI Studio (aistudio.google.com) — no credit card required.
            </span>
          </div>

          <button type="submit" className="btn btn-primary btn-full" disabled={saving}>
            {saving ? <Loader2 size={18} className="spin" /> : <Check size={18} />}
            Save Preferences
          </button>
        </form>

        <section className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 className="card-title">Spending Categories</h2>

          <form onSubmit={handleAddCategory} style={{ display: "flex", gap: 8 }}>
            <input
              aria-label="New category name"
              className="input"
              placeholder="New category (e.g. Pets)"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
            />
            <input
              aria-label="Category color"
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              style={{
                width: 46,
                height: 44,
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-sm)",
                background: "var(--surface)",
                padding: 4,
              }}
            />
            <button type="submit" className="btn btn-secondary" style={{ minWidth: 46, padding: 10 }}>
              <Plus size={18} />
            </button>
          </form>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {categories.map((cat) => (
              <div
                key={cat.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 0",
                  borderBottom: "1px solid var(--border)",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 500 }}>
                  <span className="cat-dot" style={{ background: cat.color, width: 12, height: 12 }} />
                  {cat.name}
                </span>
                {!cat.isDefault && (
                  <button
                    type="button"
                    aria-label={`Delete ${cat.name}`}
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDeleteCategory(cat.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 className="card-title">Backup & Restore</h2>
          <p style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
            Export all your bills, items, and categories as a portable JSON file.
          </p>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            style={{ display: "none" }}
            onChange={(e) => handleImport(e.target.files?.[0])}
          />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={handleExport}>
              <Download size={18} />
              Export JSON
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => importInputRef.current?.click()}
            >
              <Upload size={18} />
              Import JSON
            </button>
          </div>
        </section>
      </main>
    </>
  );
}
