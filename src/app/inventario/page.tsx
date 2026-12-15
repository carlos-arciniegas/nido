"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Package,
  Plus,
  Search,
  ShoppingBasket,
  Star,
} from "lucide-react";
import { ItemModal } from "@/components/ItemModal";
import { useNido } from "@/lib/data/provider";
import {
  CATEGORIES,
  CATEGORY_MAP,
  getStockStatus,
  type CategoryId,
  type InventoryItem,
} from "@/lib/types";
import { formatCurrency, formatQty, normalizeText } from "@/lib/utils";

type StatusFilter = "all" | "out" | "low" | "habitual" | "ok";

function InventarioContent() {
  const searchParams = useSearchParams();
  const initialStatus = (searchParams.get("estado") as StatusFilter) || "all";

  const { state, adjustStock, toggleHabitual, toggleNeedsPurchase } = useNido();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialStatus);
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | "all">(
    "all"
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    return state.inventory.filter((item) => {
      if (q && !item.normalized_name.includes(q)) return false;
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      const status = getStockStatus(item);
      if (statusFilter === "out") return status === "out";
      if (statusFilter === "low") return status === "low";
      if (statusFilter === "ok") return status === "ok";
      if (statusFilter === "habitual") return item.is_habitual;
      return true;
    });
  }, [state.inventory, query, categoryFilter, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2421]">
            Inventario del hogar
          </h1>
          <p className="text-sm text-[#6B726E]">
            Controla qué tienes en casa, tus productos habituales y sus niveles
            mínimos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingItem(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2F5D50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#264c41] transition-colors cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Nuevo producto
        </button>
      </div>

      {/* Buscador y filtros de estado */}
      <div className="space-y-3 rounded-2xl border border-[#E8E4DC] bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B726E]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar leche, café, detergente..."
            className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] pl-10 pr-4 py-2.5 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: "Todos" },
              { id: "out", label: "Agotados" },
              { id: "low", label: "Stock bajo" },
              { id: "habitual", label: "Habituales" },
              { id: "ok", label: "Suficiente" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-[#2F5D50] text-white"
                  : "bg-[#FAF8F5] text-[#4A524D] hover:bg-[#EFECE4]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filtro por categorías */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium border transition-colors cursor-pointer ${
              categoryFilter === "all"
                ? "border-[#1F2421] bg-[#1F2421] text-white"
                : "border-[#E8E4DC] bg-white text-[#4A524D] hover:bg-[#FAF8F5]"
            }`}
          >
            Todas las categorías
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                categoryFilter === cat.id
                  ? "border-[#2F5D50] bg-[#EAF5EE] text-[#25573D]"
                  : "border-[#E8E4DC] bg-white text-[#4A524D] hover:bg-[#FAF8F5]"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: cat.dotColor }}
              />
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de productos */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E8E4DC] bg-white p-10 text-center">
          <Package className="mx-auto h-10 w-10 text-[#9CA39E] mb-2" />
          <div className="text-base font-semibold text-[#1F2421]">
            No hay productos que coincidan
          </div>
          <p className="text-sm text-[#6B726E] mt-1">
            Prueba limpiar los filtros o agrega un nuevo producto al hogar.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((item) => {
            const cat = CATEGORY_MAP[item.category];
            const status = getStockStatus(item);

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-[#E8E4DC] bg-white p-4 flex flex-col justify-between gap-3 hover:border-[#CFC8BA] transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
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
                      <span className="font-semibold text-sm sm:text-base text-[#1F2421] truncate group-hover:text-[#2F5D50]">
                        {item.name}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                      <span
                        className="rounded-full px-2 py-0.5 font-medium"
                        style={{
                          backgroundColor: cat?.badgeBg ?? "#F0EFEA",
                          color: cat?.badgeText ?? "#4A504D",
                        }}
                      >
                        {cat?.label ?? item.category}
                      </span>

                      {status === "out" ? (
                        <span className="rounded-full bg-[#FBECEC] px-2 py-0.5 font-semibold text-[#C94A4A]">
                          Agotado
                        </span>
                      ) : status === "low" ? (
                        <span className="rounded-full bg-[#FEF3E7] px-2 py-0.5 font-semibold text-[#D97736]">
                          Bajo (mín. {formatQty(item.min_quantity)})
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#EAF5EE] px-2 py-0.5 font-semibold text-[#25573D]">
                          Suficiente
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        toggleHabitual(item.id, !item.is_habitual)
                      }
                      title={
                        item.is_habitual
                          ? "Quitar de habituales"
                          : "Marcar como habitual"
                      }
                      className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                        item.is_habitual
                          ? "text-[#D97736] bg-[#FEF3E7]"
                          : "text-[#9CA39E] hover:bg-[#FAF8F5]"
                      }`}
                    >
                      <Star
                        className={`h-4 w-4 ${
                          item.is_habitual ? "fill-[#D97736]" : ""
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        toggleNeedsPurchase(item.id, !item.needs_purchase)
                      }
                      title={
                        item.needs_purchase
                          ? "Quitar de Por comprar"
                          : "Agregar a Por comprar"
                      }
                      className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                        item.needs_purchase
                          ? "text-[#2F5D50] bg-[#EAF5EE]"
                          : "text-[#9CA39E] hover:bg-[#FAF8F5]"
                      }`}
                    >
                      <ShoppingBasket className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E8E4DC]/60">
                  <div className="text-xs text-[#6B726E] min-w-0 truncate">
                    {item.last_price !== null ? (
                      <span>
                        Último:{" "}
                        <strong className="font-mono text-[#1F2421] tabular-nums">
                          {formatCurrency(
                            item.last_price,
                            state.household.currency
                          )}
                        </strong>
                        {item.last_store ? ` · ${item.last_store}` : ""}
                      </span>
                    ) : (
                      <span>Sin precio registrado</span>
                    )}
                  </div>

                  {/* Stepper de stock */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => adjustStock(item.id, -1)}
                      disabled={item.quantity <= 0}
                      className="h-8 w-8 rounded-lg border border-[#E8E4DC] bg-[#FAF8F5] text-sm font-bold hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer"
                      aria-label={`Restar 1 ${item.name}`}
                    >
                      -
                    </button>
                    <span className="min-w-16 text-center font-mono text-sm font-semibold text-[#1F2421] tabular-nums">
                      {formatQty(item.quantity)} {item.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustStock(item.id, 1)}
                      className="h-8 w-8 rounded-lg border border-[#E8E4DC] bg-[#FAF8F5] text-sm font-bold hover:bg-[#EFECE4] cursor-pointer"
                      aria-label={`Sumar 1 ${item.name}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ItemModal
        open={modalOpen}
        item={editingItem}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}

export default function InventarioPage() {
  return (
    <Suspense
      fallback={
        <div className="py-10 text-center text-sm text-[#6B726E]">
          Cargando inventario...
        </div>
      }
    >
      <InventarioContent />
    </Suspense>
  );
}
