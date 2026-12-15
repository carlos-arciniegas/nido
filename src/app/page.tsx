"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Plus,
  ReceiptText,
  ShoppingBasket,
  Sparkles,
  Star,
} from "lucide-react";
import { ItemModal } from "@/components/ItemModal";
import { useNido } from "@/lib/data/provider";
import {
  CATEGORY_MAP,
  getStockStatus,
  needsToBuy,
  type InventoryItem,
} from "@/lib/types";
import { formatCurrency, formatQty, formatShortDate } from "@/lib/utils";

export default function HomePage() {
  const { state, adjustStock, loading } = useNido();
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDefaultNeed, setModalDefaultNeed] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const stats = useMemo(() => {
    let outCount = 0;
    let lowCount = 0;
    let toBuyCount = 0;

    for (const item of state.inventory) {
      const status = getStockStatus(item);
      if (status === "out") outCount += 1;
      else if (status === "low") lowCount += 1;
      if (needsToBuy(item)) toBuyCount += 1;
    }

    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}`;
    const monthSpend = state.receipts
      .filter((r) => r.purchased_at.startsWith(ym))
      .reduce((sum, r) => sum + r.total_amount, 0);

    return {
      outCount,
      lowCount,
      toBuyCount,
      monthSpend,
      totalItems: state.inventory.length,
    };
  }, [state.inventory, state.receipts]);

  const urgentItems = useMemo(() => {
    return state.inventory
      .filter((item) => needsToBuy(item))
      .sort((a, b) => {
        const score = (i: InventoryItem) => {
          const st = getStockStatus(i);
          if (st === "out") return 0;
          if (st === "low") return i.is_habitual ? 1 : 2;
          return 3;
        };
        return score(a) - score(b);
      })
      .slice(0, 6);
  }, [state.inventory]);

  const recentReceipts = useMemo(
    () => state.receipts.slice(0, 3),
    [state.receipts]
  );

  function openNew(defaultNeed = false) {
    setEditingItem(null);
    setModalDefaultNeed(defaultNeed);
    setModalOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* Saludo y acciones rápidas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2421]">
            Hola, bienvenido a {state.household.name}
          </h1>
          <p className="text-sm text-[#6B726E] mt-1">
            {stats.toBuyCount > 0
              ? `Tienes ${stats.toBuyCount} productos por reponer o comprar.`
              : "Tu hogar está al día y bien abastecido."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openNew(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E4DC] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1F2421] hover:bg-[#FAF8F5] transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4 text-[#D97736]" />
            Necesito algo
          </button>
          <button
            type="button"
            onClick={() => openNew(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#264c41] transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Agregar producto
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Link
          href="/compras"
          className="rounded-2xl border border-[#E8E4DC] bg-white p-4 hover:border-[#D97736]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6B726E]">
            <span>Por comprar</span>
            <ShoppingBasket className="h-4 w-4 text-[#D97736]" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-[#1F2421] tabular-nums">
            {loading ? "—" : stats.toBuyCount}
          </div>
          <div className="mt-1 text-xs text-[#6B726E]">
            Ver lista de compras →
          </div>
        </Link>

        <Link
          href="/inventario?estado=out"
          className="rounded-2xl border border-[#E8E4DC] bg-white p-4 hover:border-[#C94A4A]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6B726E]">
            <span>Agotados</span>
            <AlertTriangle className="h-4 w-4 text-[#C94A4A]" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-[#C94A4A] tabular-nums">
            {loading ? "—" : stats.outCount}
          </div>
          <div className="mt-1 text-xs text-[#6B726E]">Sin stock en casa</div>
        </Link>

        <Link
          href="/inventario?estado=low"
          className="rounded-2xl border border-[#E8E4DC] bg-white p-4 hover:border-[#D97736]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6B726E]">
            <span>Stock bajo</span>
            <Sparkles className="h-4 w-4 text-[#D97736]" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-[#D97736] tabular-nums">
            {loading ? "—" : stats.lowCount}
          </div>
          <div className="mt-1 text-xs text-[#6B726E]">
            De {stats.totalItems} en inventario
          </div>
        </Link>

        <Link
          href="/facturas"
          className="rounded-2xl border border-[#E8E4DC] bg-white p-4 hover:border-[#2F5D50]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6B726E]">
            <span>Gasto este mes</span>
            <ReceiptText className="h-4 w-4 text-[#2F5D50]" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono text-[#1F2421] tabular-nums">
            {loading
              ? "—"
              : formatCurrency(stats.monthSpend, state.household.currency)}
          </div>
          <div className="mt-1 text-xs text-[#6B726E]">
            {state.receipts.length} facturas guardadas
          </div>
        </Link>
      </div>

      {/* Banner principal de escaneo */}
      <div className="rounded-2xl bg-[#2F5D50] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1.5 max-w-xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-medium">
            <Camera className="h-3.5 w-3.5" />
            OCR local directo en tu navegador
          </div>
          <h2 className="text-lg sm:text-xl font-bold">
            ¿Acabas de hacer mercado? Escanea tu factura
          </h2>
          <p className="text-sm text-white/85">
            Sube una foto o PDF, revisa la vista previa editable de lo que se
            va a sumar y actualiza tu inventario y precios en segundos.
          </p>
        </div>

        <Link
          href="/escanear"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#2F5D50] hover:bg-[#FAF8F5] transition-colors shrink-0"
        >
          <Camera className="h-4 w-4" />
          Escanear factura
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Atención hoy */}
        <section className="lg:col-span-7 rounded-2xl border border-[#E8E4DC] bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#1F2421]">
                Atención hoy
              </h2>
              <p className="text-xs text-[#6B726E]">
                Productos agotados, acabándose o marcados en tu lista
              </p>
            </div>
            <Link
              href="/compras"
              className="text-xs font-semibold text-[#2F5D50] hover:underline"
            >
              Ver todos →
            </Link>
          </div>

          {urgentItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E8E4DC] bg-[#FAF8F5] p-6 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#2F5D50] mb-2" />
              <div className="text-sm font-semibold">
                ¡Todo en orden en tu despensa!
              </div>
              <p className="text-xs text-[#6B726E] mt-1">
                No tienes productos agotados ni alertas de stock bajo.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E8E4DC]/70">
              {urgentItems.map((item) => {
                const status = getStockStatus(item);
                const cat = CATEGORY_MAP[item.category];
                return (
                  <div
                    key={item.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(item);
                        setModalOpen(true);
                      }}
                      className="min-w-0 text-left flex-1 cursor-pointer group"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat?.dotColor ?? "#6B726E" }}
                        />
                        <span className="font-medium text-sm text-[#1F2421] truncate group-hover:text-[#2F5D50]">
                          {item.name}
                        </span>
                        {item.is_habitual && (
                          <Star className="h-3.5 w-3.5 text-[#D97736] fill-[#D97736] shrink-0" />
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs">
                        {status === "out" ? (
                          <span className="rounded-full bg-[#FBECEC] px-2 py-0.5 font-semibold text-[#C94A4A]">
                            Agotado
                          </span>
                        ) : status === "low" ? (
                          <span className="rounded-full bg-[#FEF3E7] px-2 py-0.5 font-semibold text-[#D97736]">
                            Stock bajo
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#EAF5EE] px-2 py-0.5 font-semibold text-[#25573D]">
                            En lista
                          </span>
                        )}
                        <span className="text-[#6B726E] font-mono tabular-nums">
                          {formatQty(item.quantity)} {item.unit} (mín.{" "}
                          {formatQty(item.min_quantity)})
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => adjustStock(item.id, -1)}
                        disabled={item.quantity <= 0}
                        className="h-8 w-8 rounded-lg border border-[#E8E4DC] bg-[#FAF8F5] text-sm font-semibold hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer"
                        aria-label={`Restar 1 ${item.name}`}
                      >
                        -
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustStock(item.id, 1)}
                        className="h-8 px-2.5 rounded-lg bg-[#2F5D50]/10 text-xs font-semibold text-[#2F5D50] hover:bg-[#2F5D50]/20 cursor-pointer"
                        aria-label={`Sumar 1 ${item.name}`}
                      >
                        +1
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Últimas facturas */}
        <section className="lg:col-span-5 rounded-2xl border border-[#E8E4DC] bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#1F2421]">
                Últimas facturas
              </h2>
              <p className="text-xs text-[#6B726E]">
                Compras registradas recientemente
              </p>
            </div>
            <Link
              href="/facturas"
              className="text-xs font-semibold text-[#2F5D50] hover:underline"
            >
              Historial →
            </Link>
          </div>

          {recentReceipts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E8E4DC] bg-[#FAF8F5] p-6 text-center text-xs text-[#6B726E]">
              Aún no has guardado facturas. Escanea la primera para ver tu
              historial aquí.
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentReceipts.map((rec) => (
                <Link
                  key={rec.id}
                  href="/facturas"
                  className="block rounded-xl border border-[#E8E4DC] bg-[#FAF8F5]/70 p-3.5 hover:bg-[#FAF8F5] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#1F2421] truncate">
                      {rec.store_name}
                    </span>
                    <span className="font-mono text-sm font-bold text-[#2F5D50] tabular-nums shrink-0">
                      {formatCurrency(rec.total_amount, rec.currency)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-[#6B726E]">
                    <span>{formatShortDate(rec.purchased_at)}</span>
                    <span>{rec.items?.length ?? 0} productos</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <ItemModal
        open={modalOpen}
        item={editingItem}
        defaultNeedsPurchase={modalDefaultNeed}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
