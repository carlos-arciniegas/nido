"use client";

import React, { useMemo, useState } from "react";
import type { PriceHistoryEntry } from "@/lib/types";
import { formatCurrency, formatShortDate } from "@/lib/utils";

interface PriceTrendChartProps {
  entries: PriceHistoryEntry[];
  currency: string;
  height?: number;
}

export function PriceTrendChart({
  entries,
  currency,
  height = 150,
}: PriceTrendChartProps) {
  const sorted = useMemo(
    () =>
      [...entries].sort((a, b) =>
        a.recorded_at.localeCompare(b.recorded_at)
      ),
    [entries]
  );

  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (sorted.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#E8E4DC] bg-[#FAF8F5] px-4 py-6 text-center text-xs text-[#6B726E]">
        Sin historial de precios registrado todavía.
      </div>
    );
  }

  const width = 460;
  const padX = 24;
  const padY = 20;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  const prices = sorted.map((e) => e.unit_price);
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const range = maxP - minP || Math.max(1, maxP * 0.2);

  const points = sorted.map((entry, idx) => {
    const x =
      sorted.length === 1
        ? width / 2
        : padX + (idx / (sorted.length - 1)) * chartW;
    const normY = (entry.unit_price - minP) / range;
    const y =
      sorted.length === 1
        ? height / 2
        : padY + chartH - normY * chartH;
    return { x, y, entry };
  });

  const polylinePoints = points
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 1
      ? `M ${points[0].x.toFixed(1)} ${(padY + chartH).toFixed(1)} ` +
        points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") +
        ` L ${points[points.length - 1].x.toFixed(1)} ${(padY + chartH).toFixed(1)} Z`
      : "";

  const inspected =
    activeIdx !== null ? points[activeIdx] : points[points.length - 1];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-[#6B726E]">
        <span>
          {formatShortDate(inspected.entry.recorded_at)}
          {inspected.entry.store_name
            ? ` · ${inspected.entry.store_name}`
            : ""}
        </span>
        <span className="font-mono font-semibold text-[#1F2421] tabular-nums">
          {formatCurrency(inspected.entry.unit_price, currency)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible rounded-xl bg-[#FAF8F5] border border-[#E8E4DC]/80"
        role="img"
        aria-label="Gráfica de evolución de precio"
      >
        <line
          x1={padX}
          y1={padY}
          x2={width - padX}
          y2={padY}
          stroke="#E8E4DC"
          strokeDasharray="3 3"
        />
        <line
          x1={padX}
          y1={padY + chartH}
          x2={width - padX}
          y2={padY + chartH}
          stroke="#E8E4DC"
          strokeDasharray="3 3"
        />

        {areaPath && <path d={areaPath} fill="#2F5D50" fillOpacity={0.1} />}

        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#2F5D50"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />
        )}

        {points.map((pt, idx) => {
          const isCurrent =
            activeIdx !== null ? activeIdx === idx : idx === points.length - 1;
          return (
            <g key={pt.entry.id}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isCurrent ? 6 : 4}
                fill={isCurrent ? "#D97736" : "#2F5D50"}
                stroke="#FFFFFF"
                strokeWidth="2"
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              />
            </g>
          );
        })}
      </svg>

      <div className="flex items-center justify-between text-[11px] text-[#6B726E] tabular-nums">
        <span>Mín: {formatCurrency(minP, currency)}</span>
        <span>Máx: {formatCurrency(maxP, currency)}</span>
      </div>
    </div>
  );
}
