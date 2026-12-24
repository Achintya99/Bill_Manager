"use client";

import React, { useState } from "react";
import { formatCurrency } from "@/lib/grouping";
import type { MonthTotal, PricePoint } from "@/lib/insights";

/** Monthly spend as bars, the current month highlighted. Tap a bar to see its amount. */
export function MonthBars({ months, currency }: { months: MonthTotal[]; currency: string }) {
  const [selected, setSelected] = useState(months.length - 1);
  const max = Math.max(...months.map((m) => m.total), 0);
  const active = months[selected];
  return (
    <div>
      <div className="month-bars-caption">
        <span>{active ? `${active.label}` : ""}</span>
        <span className="mono">{active ? formatCurrency(active.total, currency) : ""}</span>
      </div>
      <div className="month-bars" role="list" aria-label="Spending per month">
        {months.map((m, i) => (
          <button
            key={m.key}
            type="button"
            role="listitem"
            className={`month-bar ${i === selected ? "active" : ""}`}
            aria-label={`${m.label}: ${formatCurrency(m.total, currency)}`}
            aria-pressed={i === selected}
            onClick={() => setSelected(i)}
          >
            <span className="month-bar-track">
              <span
                className="month-bar-fill"
                style={{ height: `${max > 0 ? Math.max((m.total / max) * 100, m.total > 0 ? 4 : 0) : 0}%` }}
              />
            </span>
            <span className="month-bar-label">{m.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export interface DonutSlice {
  key: string;
  value: number;
  color: string;
}

/** A ring chart of shares, with whatever `children` say in the middle. */
export function Donut({
  slices,
  size = 148,
  thickness = 18,
  children,
}: {
  slices: DonutSlice[];
  size?: number;
  thickness?: number;
  children?: React.ReactNode;
}) {
  const total = slices.reduce((s, x) => s + Math.max(x.value, 0), 0);
  const r = (size - thickness) / 2;
  const circumference = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 3 : 0;
  let offset = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Spending by category">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-muted)" strokeWidth={thickness} />
        {total > 0 &&
          slices.map((s) => {
            const length = (Math.max(s.value, 0) / total) * circumference;
            const dash = Math.max(length - gap, 0.001);
            const el = (
              <circle
                key={s.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={thickness}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            offset += length;
            return el;
          })}
      </svg>
      <div className="donut-center">{children}</div>
    </div>
  );
}

/** A tiny line of unit prices over time. */
export function Sparkline({ points, width = 120, height = 32 }: { points: PricePoint[]; width?: number; height?: number }) {
  if (points.length < 2) return null;
  const values = points.map((p) => p.unitPrice);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = 3;
  const x = (i: number) => pad + (i / (points.length - 1)) * (width - pad * 2);
  const y = (v: number) => (max === min ? height / 2 : pad + (1 - (v - min) / (max - min)) * (height - pad * 2));
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.unitPrice).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="sparkline">
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(points.length - 1)} cy={y(last.unitPrice)} r={3} fill="var(--accent)" />
    </svg>
  );
}
