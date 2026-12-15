"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Link2,
  PackagePlus,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useNido } from "@/lib/data/provider";
import {
  CATEGORIES,
  CURRENCIES,
  UNITS,
  type CategoryId,
  type ReceiptImportDraft,
  type ReceiptImportLine,
} from "@/lib/types";
import { createId, formatCurrency, formatQty } from "@/lib/utils";

interface ReceiptPreviewEditorProps {
  initialDraft: ReceiptImportDraft;
  previewUrls: string[];
  onReset: () => void;
}

export function ReceiptPreviewEditor({
  initialDraft,
  previewUrls,
  onReset,
}: ReceiptPreviewEditorProps) {
  const { state, commitReceipt } = useNido();

  const [storeName, setStoreName] = useState(initialDraft.storeName);
  const [purchasedAt, setPurchasedAt] = useState(initialDraft.purchasedAt);
  const [currency, setCurrency] = useState(
    initialDraft.currency || state.household.currency
  );
  const [lines, setLines] = useState<ReceiptImportLine[]>(initialDraft.lines);
  const [manualTotal, setManualTotal] = useState<string>(
    initialDraft.totalAmount > 0 ? String(initialDraft.totalAmount) : ""
  );
  const [showRawText, setShowRawText] = useState(false);
  const [showImagePreview, setShowImagePreview] = useState(true);
  const [committing, setCommitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<{
    updatedCount: number;
    createdCount: number;
    total: number;
  } | null>(null);

  const inventoryMap = useMemo(
    () => new Map(state.inventory.map((i) => [i.id, i])),
    [state.inventory]
  );

  const computedLinesSum = useMemo(() => {
    return (
      Math.round(
        lines
          .filter((l) => l.include)
          .reduce((sum, l) => sum + (Number(l.totalPrice) || 0), 0) * 100
      ) / 100
    );
  }, [lines]);

  const effectiveTotal = useMemo(() => {
    const parsed = Number(manualTotal);
    if (manualTotal.trim() !== "" && Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
    return computedLinesSum;
  }, [manualTotal, computedLinesSum]);

  const impactSummary = useMemo(() => {
    const included = lines.filter((l) => l.include);
    const updates: Array<{
      id: string;
      name: string;
      before: number;
      after: number;
      unit: string;
    }> = [];
    const created: Array<{ name: string; qty: number; unit: string }> = [];

    const accumulatedDelta = new Map<string, number>();

    for (const line of included) {
      if (line.action === "match" && line.matchedItemId) {
        const existing = inventoryMap.get(line.matchedItemId);
        if (existing) {
          accumulatedDelta.set(
            existing.id,
            (accumulatedDelta.get(existing.id) ?? 0) + (Number(line.quantity) || 0)
          );
          continue;
        }
      }
      created.push({
        name: line.productName.trim() || line.rawName || "Nuevo producto",
        qty: Number(line.quantity) || 1,
        unit: line.unit || "u",
      });
    }

    for (const [id, delta] of accumulatedDelta.entries()) {
      const existing = inventoryMap.get(id);
      if (!existing) continue;
      updates.push({
        id,
        name: existing.name,
        before: existing.quantity,
        after: Math.round((existing.quantity + delta) * 100) / 100,
        unit: existing.unit,
      });
    }

    return { updates, created, includedCount: included.length };
  }, [lines, inventoryMap]);

  function updateLine(tempId: string, patch: Partial<ReceiptImportLine>) {
    setLines((prev) =>
      prev.map((line) => (line.tempId === tempId ? { ...line, ...patch } : line))
    );
  }

  function removeLine(tempId: string) {
    setLines((prev) => prev.filter((line) => line.tempId !== tempId));
  }

  function addBlankLine() {
    const newLine: ReceiptImportLine = {
      tempId: createId("line"),
      include: true,
      rawName: "Línea manual",
      productName: "",
      action: "create",
      matchedItemId: null,
      matchConfidence: "none",
      category: "despensa",
      quantity: 1,
      unit: "u",
      unitPrice: 0,
      totalPrice: 0,
      isHabitual: false,
    };
    setLines((prev) => [...prev, newLine]);
  }

  async function handleConfirm() {
    if (impactSummary.includedCount === 0) {
      setErrorMsg("Selecciona o agrega al menos un producto para guardar.");
      return;
    }

    setCommitting(true);
    setErrorMsg(null);
    try {
      const res = await commitReceipt({
        storeName: storeName.trim() || "Comercio",
        purchasedAt,
        currency,
        totalAmount: effectiveTotal,
        sourceType: initialDraft.sourceType,
        rawOcrText: initialDraft.rawOcrText,
        lines,
      });
      setSavedResult({
        updatedCount: res.updatedCount,
        createdCount: res.createdCount,
        total: effectiveTotal,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "No se pudo guardar la factura en el inventario."
      );
    } finally {
      setCommitting(false);
    }
  }

  if (savedResult) {
    return (
      <div className="rounded-2xl border border-[#2F5D50]/30 bg-white p-6 sm:p-8 text-center max-w-xl mx-auto shadow-xs space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF5EE] text-[#2F5D50]">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-[#1F2421]">
            ¡Factura guardada e inventario actualizado!
          </h2>
          <p className="mt-1.5 text-sm text-[#4A524D]">
            Se registró la compra en <strong>{storeName}</strong> por{" "}
            <strong className="font-mono tabular-nums">
              {formatCurrency(savedResult.total, currency)}
            </strong>
            .
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 text-left rounded-xl bg-[#FAF8F5] border border-[#E8E4DC] p-4">
          <div>
            <div className="text-xs text-[#6B726E]">Stock actualizado</div>
            <div className="text-xl font-bold text-[#2F5D50] tabular-nums">
              {savedResult.updatedCount} productos
            </div>
          </div>
          <div>
            <div className="text-xs text-[#6B726E]">Nuevos creados</div>
            <div className="text-xl font-bold text-[#D97736] tabular-nums">
              {savedResult.createdCount} productos
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <Link
            href="/inventario"
            className="flex-1 rounded-xl bg-[#2F5D50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#264c41] transition-colors"
          >
            Ver inventario
          </Link>
          <Link
            href="/facturas"
            className="flex-1 rounded-xl border border-[#E8E4DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#1F2421] hover:bg-[#FAF8F5] transition-colors"
          >
            Ver facturas y precios
          </Link>
          <button
            type="button"
            onClick={onReset}
            className="rounded-xl border border-[#E8E4DC] px-4 py-2.5 text-sm font-medium text-[#4A524D] hover:bg-[#FAF8F5] cursor-pointer"
          >
            Escanear otra
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabecera de vista previa */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E4DC] bg-white p-4 sm:p-5">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF5EE] px-2.5 py-0.5 text-xs font-semibold text-[#25573D] mb-1">
            <Sparkles className="h-3.5 w-3.5" />
            Vista previa editable antes de guardar
          </div>
          <h2 className="text-lg font-bold text-[#1F2421]">
            Revisa qué datos se van a agregar a Nido
          </h2>
          <p className="text-xs sm:text-sm text-[#6B726E]">
            Ajusta cantidades, precios o vincula cada línea con un producto que
            ya tengas en tu hogar.
          </p>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="rounded-xl border border-[#E8E4DC] bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-[#4A524D] hover:bg-[#FAF8F5] cursor-pointer"
        >
          Cargar otra factura
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#C94A4A]/30 bg-[#C94A4A]/10 px-4 py-3 text-sm text-[#992F2F]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Columna izquierda: Imagen / PDF + Texto crudo */}
        {(previewUrls.length > 0 || initialDraft.rawOcrText) && (
          <div className="lg:col-span-4 space-y-3">
            {previewUrls.length > 0 && (
              <div className="rounded-2xl border border-[#E8E4DC] bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowImagePreview((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-[#1F2421] border-b border-[#E8E4DC] cursor-pointer"
                >
                  <span>Documento cargado</span>
                  {showImagePreview ? (
                    <ChevronUp className="h-4 w-4 text-[#6B726E]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#6B726E]" />
                  )}
                </button>
                {showImagePreview && (
                  <div className="p-3 bg-[#FAF8F5] max-h-[420px] overflow-y-auto space-y-2">
                    {previewUrls.map((url, idx) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={idx}
                        src={url}
                        alt={`Vista previa factura ${idx + 1}`}
                        className="w-full rounded-xl border border-[#E8E4DC] object-contain bg-white"
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {initialDraft.rawOcrText && (
              <div className="rounded-2xl border border-[#E8E4DC] bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowRawText((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-[#1F2421] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[#6B726E]" />
                    Ver texto detectado por OCR
                  </span>
                  {showRawText ? (
                    <ChevronUp className="h-4 w-4 text-[#6B726E]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#6B726E]" />
                  )}
                </button>
                {showRawText && (
                  <pre className="border-t border-[#E8E4DC] bg-[#FAF8F5] p-3.5 text-[11px] font-mono text-[#4A524D] whitespace-pre-wrap max-h-72 overflow-y-auto">
                    {initialDraft.rawOcrText}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}

        {/* Columna derecha: Metadatos + Líneas editables + Resumen de impacto */}
        <div
          className={
            previewUrls.length > 0 || initialDraft.rawOcrText
              ? "lg:col-span-8 space-y-4"
              : "lg:col-span-12 space-y-4"
          }
        >
          {/* Datos generales de la factura */}
          <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[#1F2421] mb-3">
              Datos de la factura
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#6B726E] mb-1">
                  Comercio / Tienda
                </label>
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B726E] mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={purchasedAt}
                  onChange={(e) => setPurchasedAt(e.target.value)}
                  className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3 py-2 text-sm font-mono focus:border-[#2F5D50] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B726E] mb-1">
                  Total ({currency})
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    aria-label="Moneda"
                    className="rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-2 py-2 text-xs font-medium focus:border-[#2F5D50] focus:outline-none"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={manualTotal}
                    placeholder={String(computedLinesSum)}
                    onChange={(e) => setManualTotal(e.target.value)}
                    className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-2.5 py-2 text-sm font-mono tabular-nums focus:border-[#2F5D50] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Lista editable de productos detectados */}
          <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#1F2421]">
                  Productos detectados ({lines.length})
                </h3>
                <p className="text-xs text-[#6B726E]">
                  Desmarca cualquier línea que no quieras llevar al inventario.
                </p>
              </div>
              <button
                type="button"
                onClick={addBlankLine}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#2F5D50] hover:bg-[#EAF5EE] transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar línea
              </button>
            </div>

            {lines.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E8E4DC] bg-[#FAF8F5] p-6 text-center text-sm text-[#6B726E]">
                No se detectaron líneas de productos automáticamente. Usa{" "}
                <strong>Agregar línea</strong> para cargarlas manualmente.
              </div>
            ) : (
              <div className="space-y-3">
                {lines.map((line) => {
                  const matchedItem = line.matchedItemId
                    ? inventoryMap.get(line.matchedItemId)
                    : null;

                  return (
                    <div
                      key={line.tempId}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        line.include
                          ? "border-[#E8E4DC] bg-[#FAF8F5]/60"
                          : "border-[#E8E4DC]/60 bg-[#FAF8F5]/30 opacity-60"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={line.include}
                            onChange={(e) =>
                              updateLine(line.tempId, {
                                include: e.target.checked,
                              })
                            }
                            className="mt-1 h-4 w-4 accent-[#2F5D50]"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-medium text-[#6B726E] truncate">
                                OCR: {line.rawName}
                              </span>
                              {line.action === "match" &&
                                line.matchConfidence !== "none" && (
                                  <span className="inline-flex items-center rounded-full bg-[#EAF5EE] px-2 py-0.5 text-[10px] font-semibold text-[#25573D]">
                                    {line.matchConfidence === "high"
                                      ? "Coincidencia alta"
                                      : "Sugerencia"}
                                  </span>
                                )}
                            </div>
                          </div>
                        </label>

                        <button
                          type="button"
                          onClick={() => removeLine(line.tempId)}
                          className="rounded-lg p-1 text-[#6B726E] hover:bg-[#FBECEC] hover:text-[#C94A4A] cursor-pointer"
                          title="Quitar línea"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Modo: vincular existente vs crear nuevo */}
                      <div className="flex flex-wrap items-center gap-2 mb-2.5">
                        <button
                          type="button"
                          disabled={state.inventory.length === 0}
                          onClick={() => {
                            const fallbackId =
                              line.matchedItemId ??
                              state.inventory[0]?.id ??
                              null;
                            const fallback = fallbackId
                              ? inventoryMap.get(fallbackId)
                              : null;
                            updateLine(line.tempId, {
                              action: "match",
                              matchedItemId: fallbackId,
                              productName: fallback?.name ?? line.productName,
                              category: fallback?.category ?? line.category,
                              unit: fallback?.unit ?? line.unit,
                            });
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer disabled:opacity-40 ${
                            line.action === "match"
                              ? "bg-[#2F5D50] text-white"
                              : "bg-white border border-[#E8E4DC] text-[#4A524D]"
                          }`}
                        >
                          <Link2 className="h-3 w-3" />
                          Sumar a existente
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateLine(line.tempId, {
                              action: "create",
                              matchedItemId: null,
                            })
                          }
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                            line.action === "create"
                              ? "bg-[#D97736] text-white"
                              : "bg-white border border-[#E8E4DC] text-[#4A524D]"
                          }`}
                        >
                          <PackagePlus className="h-3 w-3" />
                          Crear producto nuevo
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        {line.action === "match" ? (
                          <div className="sm:col-span-5">
                            <label className="block text-[11px] font-medium text-[#6B726E] mb-1">
                              Producto en tu inventario
                            </label>
                            <select
                              value={line.matchedItemId ?? ""}
                              onChange={(e) => {
                                const target = inventoryMap.get(e.target.value);
                                updateLine(line.tempId, {
                                  matchedItemId: e.target.value || null,
                                  productName: target?.name ?? line.productName,
                                  category: target?.category ?? line.category,
                                  unit: target?.unit ?? line.unit,
                                });
                              }}
                              className="w-full rounded-lg border border-[#E8E4DC] bg-white px-2.5 py-1.5 text-sm focus:border-[#2F5D50] focus:outline-none"
                            >
                              {state.inventory.map((inv) => (
                                <option key={inv.id} value={inv.id}>
                                  {inv.name} (actual: {formatQty(inv.quantity)}{" "}
                                  {inv.unit})
                                </option>
                              ))}
                            </select>
                            {matchedItem && (
                              <div className="mt-1 text-[11px] text-[#2F5D50]">
                                Stock pasará de {formatQty(matchedItem.quantity)}{" "}
                                →{" "}
                                {formatQty(
                                  matchedItem.quantity +
                                    (Number(line.quantity) || 0)
                                )}{" "}
                                {matchedItem.unit}
                              </div>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-medium text-[#6B726E] mb-1">
                                Nombre del producto
                              </label>
                              <input
                                type="text"
                                value={line.productName}
                                onChange={(e) =>
                                  updateLine(line.tempId, {
                                    productName: e.target.value,
                                  })
                                }
                                placeholder="Nombre"
                                className="w-full rounded-lg border border-[#E8E4DC] bg-white px-2.5 py-1.5 text-sm focus:border-[#2F5D50] focus:outline-none"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-medium text-[#6B726E] mb-1">
                                Categoría
                              </label>
                              <select
                                value={line.category}
                                onChange={(e) =>
                                  updateLine(line.tempId, {
                                    category: e.target.value as CategoryId,
                                  })
                                }
                                className="w-full rounded-lg border border-[#E8E4DC] bg-white px-2 py-1.5 text-xs focus:border-[#2F5D50] focus:outline-none"
                              >
                                {CATEGORIES.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </>
                        )}

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-[#6B726E] mb-1">
                            Cantidad
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min="0.01"
                            value={line.quantity}
                            onChange={(e) => {
                              const qty = Math.max(0.01, Number(e.target.value) || 0);
                              updateLine(line.tempId, {
                                quantity: qty,
                                totalPrice:
                                  Math.round(qty * line.unitPrice * 100) / 100,
                              });
                            }}
                            className="w-full rounded-lg border border-[#E8E4DC] bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums focus:border-[#2F5D50] focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-1">
                          <label className="block text-[11px] font-medium text-[#6B726E] mb-1">
                            Unidad
                          </label>
                          <select
                            value={line.unit}
                            onChange={(e) =>
                              updateLine(line.tempId, { unit: e.target.value })
                            }
                            className="w-full rounded-lg border border-[#E8E4DC] bg-white px-1.5 py-1.5 text-xs focus:border-[#2F5D50] focus:outline-none"
                          >
                            {UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-[#6B726E] mb-1">
                            Precio unit.
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={line.unitPrice}
                            onChange={(e) => {
                              const unitPrice = Math.max(
                                0,
                                Number(e.target.value) || 0
                              );
                              updateLine(line.tempId, {
                                unitPrice,
                                totalPrice:
                                  Math.round(line.quantity * unitPrice * 100) /
                                  100,
                              });
                            }}
                            className="w-full rounded-lg border border-[#E8E4DC] bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums focus:border-[#2F5D50] focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-[#6B726E] mb-1">
                            Subtotal
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={line.totalPrice}
                            onChange={(e) => {
                              const totalPrice = Math.max(
                                0,
                                Number(e.target.value) || 0
                              );
                              const unitPrice =
                                line.quantity > 0
                                  ? Math.round(
                                      (totalPrice / line.quantity) * 100
                                    ) / 100
                                  : totalPrice;
                              updateLine(line.tempId, { totalPrice, unitPrice });
                            }}
                            className="w-full rounded-lg border border-[#E8E4DC] bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums focus:border-[#2F5D50] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Previsualización del impacto antes de confirmar */}
          <div className="rounded-2xl border border-[#2F5D50]/25 bg-[#EAF5EE]/50 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1F2421]">
                Resumen de lo que se agregará al confirmar
              </h3>
              <span className="font-mono text-base font-bold text-[#2F5D50] tabular-nums">
                Total: {formatCurrency(effectiveTotal, currency)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-white border border-[#E8E4DC] p-3">
                <div className="font-semibold text-[#2F5D50] mb-1.5">
                  Stock actualizado ({impactSummary.updates.length})
                </div>
                {impactSummary.updates.length === 0 ? (
                  <p className="text-[#6B726E]">Ninguno vinculado aún.</p>
                ) : (
                  <ul className="space-y-1 text-[#4A524D]">
                    {impactSummary.updates.slice(0, 5).map((u) => (
                      <li key={u.id} className="flex justify-between gap-2">
                        <span className="truncate">{u.name}</span>
                        <span className="font-mono shrink-0 tabular-nums font-medium text-[#1F2421]">
                          {formatQty(u.before)} → {formatQty(u.after)} {u.unit}
                        </span>
                      </li>
                    ))}
                    {impactSummary.updates.length > 5 && (
                      <li className="text-[#6B726E]">
                        +{impactSummary.updates.length - 5} más...
                      </li>
                    )}
                  </ul>
                )}
              </div>

              <div className="rounded-xl bg-white border border-[#E8E4DC] p-3">
                <div className="font-semibold text-[#D97736] mb-1.5">
                  Productos nuevos a crear ({impactSummary.created.length})
                </div>
                {impactSummary.created.length === 0 ? (
                  <p className="text-[#6B726E]">
                    Todos se sumarán a productos existentes.
                  </p>
                ) : (
                  <ul className="space-y-1 text-[#4A524D]">
                    {impactSummary.created.slice(0, 5).map((c, i) => (
                      <li key={i} className="flex justify-between gap-2">
                        <span className="truncate">{c.name}</span>
                        <span className="font-mono shrink-0 tabular-nums font-medium text-[#1F2421]">
                          +{formatQty(c.qty)} {c.unit}
                        </span>
                      </li>
                    ))}
                    {impactSummary.created.length > 5 && (
                      <li className="text-[#6B726E]">
                        +{impactSummary.created.length - 5} más...
                      </li>
                    )}
                  </ul>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-xs text-[#4A524D]">
                También se guardará el historial de precios de cada producto con
                valor unitario.
              </p>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={committing || impactSummary.includedCount === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2F5D50] px-5 py-3 text-sm font-semibold text-white hover:bg-[#264c41] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              >
                <CheckCircle2 className="h-4 w-4" />
                {committing
                  ? "Guardando en Nido..."
                  : "Confirmar y guardar en inventario"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
