"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Star, Trash2, X } from "lucide-react";
import { useNido } from "@/lib/data/provider";
import {
  CATEGORIES,
  UNITS,
  type CategoryId,
  type InventoryItem,
} from "@/lib/types";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { PriceTrendChart } from "./PriceTrendChart";

interface ItemModalProps {
  open: boolean;
  item: InventoryItem | null;
  defaultNeedsPurchase?: boolean;
  onClose: () => void;
}

export function ItemModal({
  open,
  item,
  defaultNeedsPurchase = false,
  onClose,
}: ItemModalProps) {
  const { state, saveItem, deleteItem } = useNido();

  const [name, setName] = useState("");
  const [category, setCategory] = useState<CategoryId>("despensa");
  const [unit, setUnit] = useState("u");
  const [quantity, setQuantity] = useState("1");
  const [minQuantity, setMinQuantity] = useState("1");
  const [isHabitual, setIsHabitual] = useState(true);
  const [needsPurchase, setNeedsPurchase] = useState(false);
  const [lastPrice, setLastPrice] = useState("");
  const [lastStore, setLastStore] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setConfirmDelete(false);

    if (item) {
      setName(item.name);
      setCategory(item.category);
      setUnit(item.unit);
      setQuantity(String(item.quantity));
      setMinQuantity(String(item.min_quantity));
      setIsHabitual(item.is_habitual);
      setNeedsPurchase(item.needs_purchase);
      setLastPrice(item.last_price !== null ? String(item.last_price) : "");
      setLastStore(item.last_store ?? "");
      setNotes(item.notes ?? "");
    } else {
      setName("");
      setCategory("despensa");
      setUnit("u");
      setQuantity(defaultNeedsPurchase ? "0" : "1");
      setMinQuantity("1");
      setIsHabitual(!defaultNeedsPurchase);
      setNeedsPurchase(defaultNeedsPurchase);
      setLastPrice("");
      setLastStore("");
      setNotes("");
    }
  }, [open, item, defaultNeedsPurchase]);

  const itemPriceHistory = useMemo(() => {
    if (!item) return [];
    return state.priceHistory.filter(
      (entry) => entry.inventory_item_id === item.id
    );
  }, [item, state.priceHistory]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg("Escribe el nombre del producto.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const parsedPrice = lastPrice.trim() ? Number(lastPrice) : null;
      await saveItem({
        id: item?.id,
        name: name.trim(),
        category,
        unit,
        quantity: Math.max(0, Number(quantity) || 0),
        min_quantity: Math.max(0, Number(minQuantity) || 0),
        is_habitual: isHabitual,
        needs_purchase: needsPurchase,
        last_price:
          parsedPrice !== null && Number.isFinite(parsedPrice)
            ? parsedPrice
            : null,
        last_store: lastStore.trim() || null,
        notes: notes.trim() || null,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "No se pudo guardar el producto."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!item) return;
    setSaving(true);
    try {
      await deleteItem(item.id);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "No se pudo eliminar el producto."
      );
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white border border-[#E8E4DC] shadow-xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-[#1F2421]">
            {item ? "Editar producto" : "Nuevo producto en Nido"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-[#6B726E] hover:bg-[#FAF8F5] cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-[#C94A4A]/30 bg-[#C94A4A]/10 px-3.5 py-2.5 text-sm text-[#992F2F]">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">
              Nombre del producto *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Leche entera 1L, Detergente..."
              required
              className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3.5 py-2.5 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryId)}
                className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3 py-2.5 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Unidad</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3 py-2.5 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">
                Cantidad actual
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-mono tabular-nums focus:border-[#2F5D50] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                Stock mínimo (aviso)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={minQuantity}
                onChange={(e) => setMinQuantity(e.target.value)}
                className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-mono tabular-nums focus:border-[#2F5D50] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center gap-3 rounded-xl border border-[#E8E4DC] p-3 cursor-pointer hover:bg-[#FAF8F5]">
              <input
                type="checkbox"
                checked={isHabitual}
                onChange={(e) => setIsHabitual(e.target.checked)}
                className="h-4 w-4 accent-[#2F5D50]"
              />
              <div>
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <Star className="h-3.5 w-3.5 text-[#D97736]" />
                  Compra habitual
                </div>
                <div className="text-xs text-[#6B726E]">
                  Lo repones seguido en casa
                </div>
              </div>
            </label>

            <label className="flex items-center gap-3 rounded-xl border border-[#E8E4DC] p-3 cursor-pointer hover:bg-[#FAF8F5]">
              <input
                type="checkbox"
                checked={needsPurchase}
                onChange={(e) => setNeedsPurchase(e.target.checked)}
                className="h-4 w-4 accent-[#2F5D50]"
              />
              <div>
                <div className="text-sm font-medium">En lista Por comprar</div>
                <div className="text-xs text-[#6B726E]">
                  Marcar aunque aún quede algo
                </div>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">
                Último precio ({state.household.currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={lastPrice}
                onChange={(e) => setLastPrice(e.target.value)}
                placeholder="Opcional"
                className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-mono tabular-nums focus:border-[#2F5D50] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                Último comercio
              </label>
              <input
                type="text"
                value={lastStore}
                onChange={(e) => setLastStore(e.target.value)}
                placeholder="Ej. Supermercado"
                className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3.5 py-2.5 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Notas</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Marca preferida, tamaño, pasillo..."
              className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3.5 py-2 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
            />
          </div>

          {item && (
            <div className="pt-2 border-t border-[#E8E4DC] space-y-2.5">
              <div className="text-sm font-semibold text-[#1F2421]">
                Historial de precios ({itemPriceHistory.length})
              </div>
              <PriceTrendChart
                entries={itemPriceHistory}
                currency={state.household.currency}
                height={120}
              />
              {itemPriceHistory.length > 0 && (
                <div className="max-h-28 overflow-y-auto divide-y divide-[#E8E4DC]/60 rounded-xl border border-[#E8E4DC]">
                  {itemPriceHistory.slice(0, 6).map((ph) => (
                    <div
                      key={ph.id}
                      className="flex items-center justify-between px-3 py-1.5 text-xs"
                    >
                      <span className="text-[#4A524D] truncate">
                        {formatShortDate(ph.recorded_at)} ·{" "}
                        {ph.store_name ?? "Comercio"}
                      </span>
                      <span className="font-mono font-medium tabular-nums">
                        {formatCurrency(
                          ph.unit_price,
                          state.household.currency
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E8E4DC]">
            {item ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={saving}
                    className="rounded-xl bg-[#C94A4A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#b03c3c] cursor-pointer"
                  >
                    Confirmar borrado
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-xl border border-[#E8E4DC] px-3 py-2 text-xs font-medium text-[#4A524D] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#C94A4A] hover:bg-[#FBECEC] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                  Eliminar
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E8E4DC] bg-white px-4 py-2 text-sm font-medium text-[#4A524D] hover:bg-[#FAF8F5] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#2F5D50] px-5 py-2 text-sm font-semibold text-white hover:bg-[#264c41] disabled:opacity-60 cursor-pointer"
              >
                {saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
