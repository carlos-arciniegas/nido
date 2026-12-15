"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Camera,
  Check,
  Plus,
  ShoppingBasket,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { useNido } from "@/lib/data/provider";
import {
  CATEGORY_MAP,
  getStockStatus,
  needsToBuy,
  type InventoryItem,
} from "@/lib/types";
import {
  formatCurrency,
  formatQty,
  guessCategory,
  normalizeText,
} from "@/lib/utils";

export default function ComprasPage() {
  const {
    state,
    saveItem,
    markAsPurchased,
    toggleNeedsPurchase,
  } = useNido();

  const [quickName, setQuickName] = useState("");
  const [adding, setAdding] = useState(false);

  // Estado para confirmar compra rápida de un ítem
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [buyQty, setBuyQty] = useState("1");
  const [buyPrice, setBuyPrice] = useState("");
  const [buyStore, setBuyStore] = useState("");

  const groups = useMemo(() => {
    const out: InventoryItem[] = [];
    const low: InventoryItem[] = [];
    const manual: InventoryItem[] = [];

    for (const item of state.inventory) {
      if (!needsToBuy(item)) continue;
      const status = getStockStatus(item);
      if (status === "out") out.push(item);
      else if (status === "low") low.push(item);
      else manual.push(item);
    }

    low.sort((a, b) => Number(b.is_habitual) - Number(a.is_habitual));
    return { out, low, manual, total: out.length + low.length + manual.length };
  }, [state.inventory]);

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    const clean = quickName.trim();
    if (!clean) return;
    setAdding(true);

    try {
      const norm = normalizeText(clean);
      const existing = state.inventory.find(
        (i) => i.normalized_name === norm
      );

      if (existing) {
        await toggleNeedsPurchase(existing.id, true);
      } else {
        await saveItem({
          name: clean,
          category: guessCategory(clean),
          unit: "u",
          quantity: 0,
          min_quantity: 0,
          is_habitual: false,
          needs_purchase: true,
        });
      }
      setQuickName("");
    } finally {
      setAdding(false);
    }
  }

  function startBuy(item: InventoryItem) {
    const suggested = Math.max(1, item.min_quantity + 1 - item.quantity);
    setBuyingId(item.id);
    setBuyQty(String(Math.round(suggested * 100) / 100));
    setBuyPrice(item.last_price !== null ? String(item.last_price) : "");
    setBuyStore(item.last_store ?? "");
  }

  async function confirmBuy(item: InventoryItem) {
    const qty = Math.max(0.01, Number(buyQty) || 1);
    const parsedPrice = buyPrice.trim() ? Number(buyPrice) : null;
    await markAsPurchased(
      item.id,
      qty,
      parsedPrice !== null && Number.isFinite(parsedPrice) ? parsedPrice : null,
      buyStore.trim() || null
    );
    setBuyingId(null);
  }

  function renderSection(
    title: string,
    subtitle: string,
    items: InventoryItem[],
    accent: "danger" | "warning" | "sage"
  ) {
    if (items.length === 0) return null;

    const badgeStyle =
      accent === "danger"
        ? "bg-[#FBECEC] text-[#C94A4A]"
        : accent === "warning"
        ? "bg-[#FEF3E7] text-[#D97736]"
        : "bg-[#EAF5EE] text-[#25573D]";

    return (
      <section className="rounded-2xl border border-[#E8E4DC] bg-white p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#1F2421]">{title}</h2>
            <p className="text-xs text-[#6B726E]">{subtitle}</p>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${badgeStyle}`}
          >
            {items.length}
          </span>
        </div>

        <div className="divide-y divide-[#E8E4DC]/70">
          {items.map((item) => {
            const cat = CATEGORY_MAP[item.category];
            const isBuying = buyingId === item.id;

            return (
              <div key={item.id} className="py-3 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat?.dotColor ?? "#6B726E" }}
                      />
                      <span className="font-semibold text-sm text-[#1F2421] truncate">
                        {item.name}
                      </span>
                      {item.is_habitual && (
                        <Star className="h-3.5 w-3.5 text-[#D97736] fill-[#D97736] shrink-0" />
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6B726E]">
                      <span className="font-mono tabular-nums">
                        En casa: {formatQty(item.quantity)} {item.unit}
                      </span>
                      {item.min_quantity > 0 && (
                        <span>· Mín: {formatQty(item.min_quantity)}</span>
                      )}
                      {item.last_price !== null && (
                        <span className="font-mono tabular-nums">
                          · Ref:{" "}
                          {formatCurrency(
                            item.last_price,
                            state.household.currency
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.needs_purchase && getStockStatus(item) === "ok" && (
                      <button
                        type="button"
                        onClick={() => toggleNeedsPurchase(item.id, false)}
                        title="Quitar de la lista"
                        className="rounded-lg p-2 text-[#6B726E] hover:bg-[#FAF8F5] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        isBuying ? setBuyingId(null) : startBuy(item)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-3 py-2 text-xs font-semibold text-white hover:bg-[#264c41] transition-colors cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Compré
                    </button>
                  </div>
                </div>

                {isBuying && (
                  <div className="rounded-xl border border-[#2F5D50]/25 bg-[#FAF8F5] p-3 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                    <div>
                      <label className="block text-[11px] font-medium text-[#6B726E] mb-1">
                        Cantidad ({item.unit})
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.01"
                        value={buyQty}
                        onChange={(e) => setBuyQty(e.target.value)}
                        className="w-full rounded-lg border border-[#E8E4DC] bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#6B726E] mb-1">
                        Precio unit. (opc.)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={buyPrice}
                        onChange={(e) => setBuyPrice(e.target.value)}
                        placeholder="0.00"
                        className="w-full rounded-lg border border-[#E8E4DC] bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#6B726E] mb-1">
                        Comercio (opc.)
                      </label>
                      <input
                        type="text"
                        value={buyStore}
                        onChange={(e) => setBuyStore(e.target.value)}
                        placeholder="Supermercado"
                        className="w-full rounded-lg border border-[#E8E4DC] bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => confirmBuy(item)}
                        className="flex-1 rounded-lg bg-[#2F5D50] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#264c41] cursor-pointer"
                      >
                        Sumar stock
                      </button>
                      <button
                        type="button"
                        onClick={() => setBuyingId(null)}
                        className="rounded-lg border border-[#E8E4DC] bg-white px-2.5 py-1.5 text-xs text-[#6B726E] cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2421]">
            Por comprar
          </h1>
          <p className="text-sm text-[#6B726E]">
            Lo que se agotó, lo que se está acabando y cosas puntuales que
            necesitas en casa.
          </p>
        </div>

        <Link
          href="/escanear"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2F5D50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#264c41] transition-colors shrink-0"
        >
          <Camera className="h-4 w-4" />
          Escanear factura de compra
        </Link>
      </div>

      {/* Entrada rápida de necesidad */}
      <form
        onSubmit={handleQuickAdd}
        className="rounded-2xl border border-[#E8E4DC] bg-white p-3.5 sm:p-4 flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          value={quickName}
          onChange={(e) => setQuickName(e.target.value)}
          placeholder="¿Qué necesitas comprar? Ej: Papel aluminio, pilas AA, queso..."
          className="flex-1 rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-4 py-2.5 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={adding || !quickName.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D97736] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#c2672c] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Agregar a la lista
        </button>
      </form>

      {groups.total === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E8E4DC] bg-white p-10 text-center">
          <ShoppingBasket className="mx-auto h-10 w-10 text-[#2F5D50] mb-2" />
          <div className="text-base font-semibold text-[#1F2421]">
            Tu lista de compras está vacía
          </div>
          <p className="text-sm text-[#6B726E] mt-1">
            A medida que baje tu stock o agregues cosas arriba, aparecerán aquí.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {renderSection(
            "Agotados y urgentes",
            "Productos con cantidad en cero",
            groups.out,
            "danger"
          )}
          {renderSection(
            "Se están acabando",
            "Por debajo o igual a tu stock mínimo configurado",
            groups.low,
            "warning"
          )}
          {renderSection(
            "Necesidades puntuales",
            "Agregados manualmente a tu lista",
            groups.manual,
            "sage"
          )}
        </div>
      )}

      {/* Recordatorio útil */}
      <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B726E]">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#2F5D50]" />
          <span>
            ¿Compraste varios productos de golpe? Sube la factura y actualiza
            todo de una sola vez.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 text-[#D97736]" />
          <span>{groups.total} ítems pendientes</span>
        </div>
      </div>
    </div>
  );
}
