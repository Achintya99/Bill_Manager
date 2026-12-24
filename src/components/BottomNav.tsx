"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PieChart, ShoppingBag, Camera, Receipt, Settings } from "lucide-react";

export function BottomNav() {
  const pathname = usePathname();

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      <Link href="/" className={`nav-item ${pathname === "/" ? "active" : ""}`}>
        <PieChart size={20} />
        <span>Overview</span>
      </Link>

      <Link
        href="/items"
        className={`nav-item ${pathname.startsWith("/items") ? "active" : ""}`}
      >
        <ShoppingBag size={20} />
        <span>Items</span>
      </Link>

      <Link href="/scan" className="nav-scan-btn" aria-label="Scan a bill">
        <span className="nav-scan-circle">
          <Camera size={22} />
        </span>
        <span className="nav-scan-label">Scan</span>
      </Link>

      <Link
        href="/bills"
        className={`nav-item ${pathname.startsWith("/bills") ? "active" : ""}`}
      >
        <Receipt size={20} />
        <span>Bills</span>
      </Link>

      <Link
        href="/settings"
        className={`nav-item ${pathname.startsWith("/settings") ? "active" : ""}`}
      >
        <Settings size={20} />
        <span>Settings</span>
      </Link>
    </nav>
  );
}
