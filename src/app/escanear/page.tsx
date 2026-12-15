"use client";

import React, { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Camera,
  ClipboardPaste,
  Cpu,
  FileText,
  Settings,
  Sparkles,
  Upload,
} from "lucide-react";
import { ReceiptPreviewEditor } from "@/components/ReceiptPreviewEditor";
import { useNido } from "@/lib/data/provider";
import {
  extractTextFromFile,
  SAMPLE_RECEIPT_TEXT,
} from "@/lib/ocr/browser-ocr";
import {
  getGeminiConfig,
  getGeminiServerSnapshot,
  subscribeGeminiConfig,
} from "@/lib/ocr/gemini-config";
import { extractReceiptWithGemini } from "@/lib/ocr/gemini-ocr";
import { matchParsedLinesToInventory } from "@/lib/ocr/item-matcher";
import { parseReceiptText, type ParsedReceipt } from "@/lib/ocr/receipt-parser";
import { CURRENCIES, type ReceiptImportDraft } from "@/lib/types";

type Step = "upload" | "processing" | "preview";

const emptySubscribe = () => () => {};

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

  const geminiConfig = useSyncExternalStore(
    subscribeGeminiConfig,
    getGeminiConfig,
    getGeminiServerSnapshot
  );
  const geminiLoaded = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [engineOverride, setEngineOverride] = useState<"gemini" | "local" | null>(
    null
  );
  const engine: "gemini" | "local" =
    engineOverride ?? (geminiConfig.apiKey ? "gemini" : "local");

  const [activeProcessingEngine, setActiveProcessingEngine] = useState<
    "gemini" | "local"
  >("local");
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [lastFailedEngine, setLastFailedEngine] = useState<
    "gemini" | "local" | null
  >(null);

  function buildDraftFromParsed(
    parsed: ParsedReceipt,
    rawText: string,
    sourceType: "image" | "pdf" | "manual",
    detectedCurrency: string | null = null
  ): ReceiptImportDraft {
    const matchedLines = matchParsedLinesToInventory(
      parsed.lines,
      state.inventory
    );
    const fallbackTotal =
      Math.round(
        matchedLines.reduce((sum, l) => sum + l.totalPrice, 0) * 100
      ) / 100;
    const validCurrency =
      detectedCurrency && CURRENCIES.some((c) => c.code === detectedCurrency)
        ? detectedCurrency
        : state.household.currency;

    return {
      storeName: parsed.storeName,
      purchasedAt: parsed.purchasedAt,
      currency: validCurrency,
      totalAmount: parsed.detectedTotal ?? fallbackTotal,
      sourceType,
      rawOcrText: rawText,
      lines: matchedLines,
    };
  }

  function buildDraftFromText(
    rawText: string,
    sourceType: "image" | "pdf" | "manual"
  ): ReceiptImportDraft {
    return buildDraftFromParsed(parseReceiptText(rawText), rawText, sourceType);
  }

  async function processFile(
    file: File,
    forceEngine?: "gemini" | "local"
  ) {
    const selectedEngine =
      forceEngine ??
      (engine === "gemini" && geminiConfig.apiKey ? "gemini" : "local");

    setLastFile(file);
    setLastFailedEngine(null);
    setErrorMsg(null);
    setActiveProcessingEngine(selectedEngine);
    setStep("processing");
    setProgressPct(5);
    setProgressStage(`Analizando ${file.name}...`);

    try {
      if (selectedEngine === "gemini") {
        const result = await extractReceiptWithGemini(
          file,
          geminiConfig.apiKey,
          geminiConfig.model,
          (pct, stage) => {
            setProgressPct(pct);
            setProgressStage(stage);
          }
        );
        const nextDraft = buildDraftFromParsed(
          result.parsed,
          result.rawOcrText,
          result.sourceType,
          result.detectedCurrency
        );
        setPreviewUrls(result.previewUrls);
        setDraft(nextDraft);
        setStep("preview");
      } else {
        const result = await extractTextFromFile(file, (pct, stage) => {
          setProgressPct(pct);
          setProgressStage(stage);
        });
        const nextDraft = buildDraftFromText(result.text, result.sourceType);
        setPreviewUrls(result.previewUrls);
        setDraft(nextDraft);
        setStep("preview");
      }
    } catch (err) {
      setLastFailedEngine(selectedEngine);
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
    setLastFailedEngine(null);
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
          {geminiConfig.apiKey && engine === "gemini"
            ? "Sube una foto o PDF de tu ticket. Gemini IA extrae los productos automáticamente y siempre ves una vista previa editable antes de guardar."
            : "Sube una foto o PDF de tu ticket. El OCR corre en tu navegador (o usa Gemini IA para fotos complejas) y siempre ves una vista previa editable antes de guardar."}
        </p>
      </div>

      {geminiLoaded && step === "upload" && (
        geminiConfig.apiKey ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2F5D50]/25 bg-[#EAF5EE]/70 px-4 py-3">
            <div className="flex items-center gap-2.5 text-sm">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2F5D50] text-white shrink-0">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="font-semibold text-[#1F2421]">
                  {engine === "gemini"
                    ? "Escaneo con Gemini IA activo"
                    : "Usando OCR local del navegador"}
                </div>
                <div className="text-xs text-[#4A524D]">
                  {engine === "gemini"
                    ? "Lectura inteligente de fotos, columnas y abreviaturas."
                    : "Procesamiento 100% sin conexión dentro del navegador."}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl border border-[#D8D2C7] bg-white p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setEngineOverride("gemini")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer ${
                    engine === "gemini"
                      ? "bg-[#2F5D50] text-white"
                      : "text-[#4A524D] hover:text-[#1F2421]"
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  Gemini IA
                </button>
                <button
                  type="button"
                  onClick={() => setEngineOverride("local")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer ${
                    engine === "local"
                      ? "bg-[#2F5D50] text-white"
                      : "text-[#4A524D] hover:text-[#1F2421]"
                  }`}
                >
                  <Cpu className="h-3 w-3" />
                  OCR local
                </button>
              </div>

              <Link
                href="/configuracion"
                className="inline-flex items-center gap-1 rounded-xl border border-[#D8D2C7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4A524D] hover:bg-[#FAF8F5]"
              >
                <Settings className="h-3.5 w-3.5" />
                Cambiar clave
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E4DC] bg-white px-4 py-3">
            <div className="flex items-center gap-2.5 text-sm">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF3E7] text-[#C87D32] shrink-0">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="font-semibold text-[#1F2421]">
                  Activa Gemini IA gratis para leer fotos de tickets con mucha mayor precisión
                </div>
                <div className="text-xs text-[#6B726E]">
                  Solo necesitas una API key gratuita de Google AI Studio.
                </div>
              </div>
            </div>
            <Link
              href="/configuracion"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#264c41] transition-colors shrink-0"
            >
              Configurar API key gratis →
            </Link>
          </div>
        )
      )}

      {errorMsg && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#C94A4A]/30 bg-[#C94A4A]/10 px-4 py-3 text-sm text-[#992F2F]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          {lastFailedEngine === "gemini" && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {lastFile && (
                <button
                  type="button"
                  onClick={() => void processFile(lastFile, "local")}
                  className="rounded-lg border border-[#C94A4A]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2421] hover:bg-[#FAF8F5] cursor-pointer"
                >
                  Reintentar con OCR local
                </button>
              )}
              <Link
                href="/configuracion"
                className="rounded-lg bg-[#992F2F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7d2525]"
              >
                Revisar clave
              </Link>
            </div>
          )}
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
              {activeProcessingEngine === "gemini"
                ? "Analizando tu factura con Gemini IA..."
                : "Leyendo tu factura en el navegador..."}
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
