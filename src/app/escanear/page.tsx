"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  ClipboardPaste,
  FileText,
  Sparkles,
  Upload,
} from "lucide-react";
import { ReceiptPreviewEditor } from "@/components/ReceiptPreviewEditor";
import { useNido } from "@/lib/data/provider";
import {
  extractTextFromFile,
  SAMPLE_RECEIPT_TEXT,
} from "@/lib/ocr/browser-ocr";
import { matchParsedLinesToInventory } from "@/lib/ocr/item-matcher";
import { parseReceiptText } from "@/lib/ocr/receipt-parser";
import type { ReceiptImportDraft } from "@/lib/types";

type Step = "upload" | "processing" | "preview";

export default function EscanearPage() {
  const { state } = useNido();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("upload");
  const [dragActive, setDragActive] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStage, setProgressStage] = useState("Preparando...");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState("");

  const [draft, setDraft] = useState<ReceiptImportDraft | null>(null);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);

  function buildDraftFromText(
    rawText: string,
    sourceType: "image" | "pdf" | "manual"
  ): ReceiptImportDraft {
    const parsed = parseReceiptText(rawText);
    const matchedLines = matchParsedLinesToInventory(
      parsed.lines,
      state.inventory
    );
    const fallbackTotal =
      Math.round(
        matchedLines.reduce((sum, l) => sum + l.totalPrice, 0) * 100
      ) / 100;

    return {
      storeName: parsed.storeName,
      purchasedAt: parsed.purchasedAt,
      currency: state.household.currency,
      totalAmount: parsed.detectedTotal ?? fallbackTotal,
      sourceType,
      rawOcrText: rawText,
      lines: matchedLines,
    };
  }

  async function processFile(file: File) {
    setErrorMsg(null);
    setStep("processing");
    setProgressPct(5);
    setProgressStage(`Analizando ${file.name}...`);

    try {
      const result = await extractTextFromFile(file, (pct, stage) => {
        setProgressPct(pct);
        setProgressStage(stage);
      });

      const nextDraft = buildDraftFromText(result.text, result.sourceType);
      setPreviewUrls(result.previewUrls);
      setDraft(nextDraft);
      setStep("preview");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "No se pudo leer la factura. Puedes intentar otra foto o pegar el texto."
      );
      setStep("upload");
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = "";
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  function handleLoadSample() {
    setErrorMsg(null);
    setPreviewUrls([]);
    setDraft(buildDraftFromText(SAMPLE_RECEIPT_TEXT, "manual"));
    setStep("preview");
  }

  function handleParsePasted() {
    if (!pastedText.trim()) return;
    setErrorMsg(null);
    setPreviewUrls([]);
    setDraft(buildDraftFromText(pastedText, "manual"));
    setStep("preview");
  }

  function handleReset() {
    setDraft(null);
    setPreviewUrls([]);
    setErrorMsg(null);
    setProgressPct(0);
    setStep("upload");
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#1F2421]">
          Escanear factura
        </h1>
        <p className="text-sm text-[#6B726E]">
          Sube una foto o PDF de tu ticket. Todo el OCR corre localmente en tu
          navegador y siempre ves una vista previa editable antes de guardar.
        </p>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#C94A4A]/30 bg-[#C94A4A]/10 px-4 py-3 text-sm text-[#992F2F]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {step === "upload" && (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center transition-colors ${
              dragActive
                ? "border-[#2F5D50] bg-[#EAF5EE]/60"
                : "border-[#D8D2C7] bg-white hover:border-[#2F5D50]/50"
            }`}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF5EE] text-[#2F5D50] mb-4">
              <Upload className="h-7 w-7" />
            </div>

            <h2 className="text-lg font-bold text-[#1F2421]">
              Arrastra tu factura aquí o elige un archivo
            </h2>
            <p className="mt-1 text-sm text-[#6B726E] max-w-md mx-auto">
              Acepta imágenes (JPG, PNG, WEBP) y facturas electrónicas o
              escaneadas en PDF.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2F5D50] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#264c41] transition-colors cursor-pointer"
              >
                <FileText className="h-4 w-4" />
                Elegir foto o PDF
              </button>

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-5 py-2.5 text-sm font-semibold text-[#1F2421] hover:bg-[#EFECE4] transition-colors cursor-pointer"
              >
                <Camera className="h-4 w-4 text-[#2F5D50]" />
                Tomar foto ahora
              </button>
            </div>
          </div>

          {/* Opciones secundarias */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleLoadSample}
              className="flex items-center justify-between rounded-2xl border border-[#E8E4DC] bg-white p-4 text-left hover:border-[#2F5D50]/50 transition-colors cursor-pointer"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-[#1F2421]">
                  <Sparkles className="h-4 w-4 text-[#D97736]" />
                  Probar con factura de ejemplo
                </div>
                <p className="text-xs text-[#6B726E] mt-1">
                  Mira cómo funciona la vista previa editable con un ticket de
                  supermercado.
                </p>
              </div>
              <span className="text-sm font-semibold text-[#2F5D50] pl-2">
                →
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="flex items-center justify-between rounded-2xl border border-[#E8E4DC] bg-white p-4 text-left hover:border-[#2F5D50]/50 transition-colors cursor-pointer"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-[#1F2421]">
                  <ClipboardPaste className="h-4 w-4 text-[#2F5D50]" />
                  Pegar texto de factura
                </div>
                <p className="text-xs text-[#6B726E] mt-1">
                  Ideal si tienes el detalle en un correo o factura digital.
                </p>
              </div>
              <span className="text-sm font-semibold text-[#2F5D50] pl-2">
                {showPasteBox ? "−" : "+"}
              </span>
            </button>
          </div>

          {showPasteBox && (
            <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4 space-y-3">
              <label className="block text-sm font-semibold text-[#1F2421]">
                Pega aquí las líneas de tu factura
              </label>
              <textarea
                rows={6}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={`Ejemplo:\nSUPERMERCADO CENTRAL\n2 x LECHE ENTERA 1L  2.90\n1 x CAFE MOLIDO 500G  7.15\nTOTAL  10.05`}
                className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] p-3 text-xs font-mono focus:border-[#2F5D50] focus:bg-white focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleParsePasted}
                  disabled={!pastedText.trim()}
                  className="rounded-xl bg-[#2F5D50] px-4 py-2 text-sm font-semibold text-white hover:bg-[#264c41] disabled:opacity-50 cursor-pointer"
                >
                  Generar vista previa
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {step === "processing" && (
        <div className="rounded-2xl border border-[#E8E4DC] bg-white p-8 sm:p-12 text-center max-w-xl mx-auto space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF5EE] text-[#2F5D50] animate-pulse">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1F2421]">
              Leyendo tu factura en el navegador...
            </h2>
            <p className="text-sm text-[#6B726E] mt-1">{progressStage}</p>
          </div>

          <div className="w-full h-3 rounded-full bg-[#FAF8F5] border border-[#E8E4DC] overflow-hidden">
            <div
              className="h-full bg-[#2F5D50] transition-all duration-300"
              style={{ width: `${Math.max(8, progressPct)}%` }}
            />
          </div>
          <div className="font-mono text-xs text-[#6B726E] tabular-nums">
            {progressPct}%
          </div>
        </div>
      )}

      {step === "preview" && draft && (
        <ReceiptPreviewEditor
          initialDraft={draft}
          previewUrls={previewUrls}
          onReset={handleReset}
        />
      )}
    </div>
  );
}
