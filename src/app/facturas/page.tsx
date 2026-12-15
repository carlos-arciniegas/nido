"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Camera,
  ChevronDown,
  ChevronUp,
  ReceiptText,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { PriceTrendChart } from "@/components/PriceTrendChart";
import { useNido } from "@/lib/data/provider";
import type { PriceHistoryEntry } from "@/lib/types";
import {
  formatCurrency,
  formatDate,
  formatQty,
  normalizeText,
} from "@/lib/utils";

type Tab = "receipts" | "prices";

export default function FacturasPage() {
  const { state, deleteReceipt } = useNido();
  const [tab, setTab] = useState<Tab>("receipts");
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(
    null
  );
  const [priceQuery, setPriceQuery] = useState("");
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    null
  );

  const monthStats = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}`;
    const monthReceipts = state.receipts.filter((r) =>
      r.purchased_at.startsWith(ym)
    );
    const monthTotal = monthReceipts.reduce(
      (sum, r) => sum + r.total_amount,
      0
    );
    const totalAll = state.receipts.reduce((sum, r) => sum + r.total_amount, 0);
    return {
      monthTotal,
      monthCount: monthReceipts.length,
      totalAll,
      countAll: state.receipts.length,
    };
  }, [state.receipts]);

  const trackedProducts = useMemo(() => {
    const grouped = new Map<string, PriceHistoryEntry[]>();
    for (const entry of state.priceHistory) {
      const list = grouped.get(entry.inventory_item_id) ?? [];
      list.push(entry);
      grouped.set(entry.inventory_item_id, list);
    }

    const q = normalizeText(priceQuery);
    const results = [];

    for (const item of state.inventory) {
      const entries = grouped.get(item.id);
      if (!entries || entries.length === 0) continue;
      if (q && !item.normalized_name.includes(q)) continue;

      const sorted = [...entries].sort((a, b) =>
        b.recorded_at.localeCompare(a.recorded_at)
      );
      const latest = sorted[0];
      const previous = sorted[1] ?? null;

      let minEntry = sorted[0];
      let maxPrice = sorted[0].unit_price;
      for (const e of sorted) {
        if (e.unit_price < minEntry.unit_price) minEntry = e;
        if (e.unit_price > maxPrice) maxPrice = e.unit_price;
      }

      const deltaPct =
        previous && previous.unit_price > 0
          ? Math.round(
              ((latest.unit_price - previous.unit_price) /
                previous.unit_price) *
                1000
            ) / 10
          : null;

      results.push({
        item,
        entries: sorted,
        latest,
        minEntry,
        maxPrice,
        deltaPct,
      });
    }

    return results.sort((a, b) =>
      b.latest.recorded_at.localeCompare(a.latest.recorded_at)
    );
  }, [state.inventory, state.priceHistory, priceQuery]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2421]">
            Facturas y Precios
          </h1>
          <p className="text-sm text-[#6B726E]">
            Revisa tus compras pasadas y cómo cambian los precios entre
            comercios.
          </p>
        </div>

        <Link
          href="/escanear"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2F5D50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#264c41] transition-colors shrink-0"
        >
          <Camera className="h-4 w-4" />
          Nueva factura
        </Link>
      </div>

      {/* Resumen de gasto */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4">
          <div className="text-xs text-[#6B726E]">Gasto este mes</div>
          <div className="mt-1 text-xl sm:text-2xl font-bold font-mono text-[#1F2421] tabular-nums">
            {formatCurrency(monthStats.monthTotal, state.household.currency)}
          </div>
          <div className="text-[11px] text-[#6B726E] mt-0.5">
            {monthStats.monthCount} facturas este mes
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4">
          <div className="text-xs text-[#6B726E]">Total acumulado</div>
          <div className="mt-1 text-xl sm:text-2xl font-bold font-mono text-[#2F5D50] tabular-nums">
            {formatCurrency(monthStats.totalAll, state.household.currency)}
          </div>
          <div className="text-[11px] text-[#6B726E] mt-0.5">
            {monthStats.countAll} compras registradas
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 rounded-2xl border border-[#E8E4DC] bg-white p-4">
          <div className="text-xs text-[#6B726E]">Productos con historial</div>
          <div className="mt-1 text-xl sm:text-2xl font-bold text-[#D97736] tabular-nums">
            {trackedProducts.length}
          </div>
          <div className="text-[11px] text-[#6B726E] mt-0.5">
            Con seguimiento de precio
          </div>
        </div>
      </div>

      {/* Selector de pestaña */}
      <div className="inline-flex rounded-xl border border-[#E8E4DC] bg-white p-1">
        <button
          type="button"
          onClick={() => setTab("receipts")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
            tab === "receipts"
              ? "bg-[#2F5D50] text-white"
              : "text-[#4A524D] hover:bg-[#FAF8F5]"
          }`}
        >
          Historial de facturas ({state.receipts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("prices")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
            tab === "prices"
              ? "bg-[#2F5D50] text-white"
              : "text-[#4A524D] hover:bg-[#FAF8F5]"
          }`}
        >
          Seguimiento de precios ({trackedProducts.length})
        </button>
      </div>

      {tab === "receipts" ? (
        state.receipts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E8E4DC] bg-white p-10 text-center">
            <ReceiptText className="mx-auto h-10 w-10 text-[#9CA39E] mb-2" />
            <div className="text-base font-semibold">
              No hay facturas registradas aún
            </div>
            <p className="text-sm text-[#6B726E] mt-1">
              Escanea tu primera compra para empezar a construir el historial.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {state.receipts.map((rec) => {
              const expanded = expandedReceiptId === rec.id;
              return (
                <div
                  key={rec.id}
                  className="rounded-2xl border border-[#E8E4DC] bg-white overflow-hidden"
                >
                  <div className="p-4 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedReceiptId(expanded ? null : rec.id)
                      }
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-base text-[#1F2421] truncate">
                          {rec.store_name}
                        </span>
                        <span className="rounded-full bg-[#FAF8F5] border border-[#E8E4DC] px-2 py-0.5 text-[11px] font-medium text-[#6B726E] uppercase">
                          {rec.source_type === "image"
                            ? "Foto"
                            : rec.source_type === "pdf"
                            ? "PDF"
                            : "Manual"}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-[#6B726E]">
                        {formatDate(rec.purchased_at)} ·{" "}
                        {rec.items?.length ?? 0} productos
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-base font-bold text-[#2F5D50] tabular-nums">
                        {formatCurrency(rec.total_amount, rec.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedReceiptId(expanded ? null : rec.id)
                        }
                        className="rounded-lg p-1.5 text-[#6B726E] hover:bg-[#FAF8F5] cursor-pointer"
                        aria-label="Ver detalle"
                      >
                        {expanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="border-t border-[#E8E4DC] bg-[#FAF8F5] p-4 space-y-3">
                      {rec.items && rec.items.length > 0 ? (
                        <div className="divide-y divide-[#E8E4DC] rounded-xl border border-[#E8E4DC] bg-white">
                          {rec.items.map((line) => (
                            <div
                              key={line.id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                            >
                              <div className="min-w-0">
                                <div className="font-medium text-[#1F2421] truncate">
                                  {line.raw_name}
                                </div>
                                <div className="text-xs text-[#6B726E] font-mono tabular-nums">
                                  {formatQty(line.quantity)} {line.unit} ×{" "}
                                  {formatCurrency(
                                    line.unit_price,
                                    rec.currency
                                  )}
                                </div>
                              </div>
                              <div className="font-mono font-semibold text-[#1F2421] tabular-nums shrink-0">
                                {formatCurrency(line.total_price, rec.currency)}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-[#6B726E]">
                          Sin detalle de líneas guardado.
                        </p>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => deleteReceipt(rec.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-[#C94A4A] hover:bg-[#FBECEC] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Eliminar factura
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B726E]" />
            <input
              type="text"
              value={priceQuery}
              onChange={(e) => setPriceQuery(e.target.value)}
              placeholder="Buscar producto para ver evolución de precio..."
              className="w-full rounded-xl border border-[#E8E4DC] bg-white pl-10 pr-4 py-2.5 text-sm focus:border-[#2F5D50] focus:outline-none"
            />
          </div>

          {trackedProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E8E4DC] bg-white p-10 text-center text-sm text-[#6B726E]">
              No hay productos con historial de precios todavía.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {trackedProducts.map(
                ({ item, entries, latest, minEntry, maxPrice, deltaPct }) => {
                  const isExpanded = selectedProductId === item.id;

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#E8E4DC] bg-white p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-bold text-base text-[#1F2421] truncate">
                            {item.name}
                          </h3>
                          <div className="text-xs text-[#6B726E] mt-0.5">
                            {entries.length} registros · Mejor precio en{" "}
                            <strong className="text-[#1F2421]">
                              {minEntry.store_name ?? "Comercio"}
                            </strong>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono text-lg font-bold text-[#1F2421] tabular-nums">
                            {formatCurrency(
                              latest.unit_price,
                              state.household.currency
                            )}
                          </div>
                          {deltaPct !== null && deltaPct !== 0 && (
                            <div
                              className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${
                                deltaPct > 0
                                  ? "text-[#C94A4A]"
                                  : "text-[#2F5D50]"
                              }`}
                            >
                              {deltaPct > 0 ? (
                                <TrendingUp className="h-3.5 w-3.5" />
                              ) : (
                                <TrendingDown className="h-3.5 w-3.5" />
                              )}
                              {deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                            </div>
                          )}
                        </div>
                      </div>

                      <PriceTrendChart
                        entries={entries}
                        currency={state.household.currency}
                        height={110}
                      />

                      <div className="flex items-center justify-between text-xs text-[#6B726E] pt-1 border-t border-[#E8E4DC]/60">
                        <span className="font-mono tabular-nums">
                          Rango:{" "}
                          {formatCurrency(
                            minEntry.unit_price,
                            state.household.currency
                          )}{" "}
                          –{" "}
                          {formatCurrency(maxPrice, state.household.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedProductId(isExpanded ? null : item.id)
                          }
                          className="font-semibold text-[#2F5D50] hover:underline cursor-pointer"
                        >
                          {isExpanded ? "Ocultar tabla" : "Ver compras"}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="divide-y divide-[#E8E4DC]/60 rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] text-xs">
                          {entries.map((e) => (
                            <div
                              key={e.id}
                              className="flex items-center justify-between px-3 py-2"
                            >
                              <span className="text-[#4A524D]">
                                {formatDate(e.recorded_at)} ·{" "}
                                {e.store_name ?? "Comercio"}
                              </span>
                              <span className="font-mono font-semibold tabular-nums">
                                {formatCurrency(
                                  e.unit_price,
                                  state.household.currency
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
