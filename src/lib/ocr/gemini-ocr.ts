import {
  CATEGORY_MAP,
  CURRENCIES,
  UNITS,
  type CategoryId,
} from "../types.ts";
import { todayIsoDate } from "../utils.ts";
import type { ParsedReceipt, ParsedReceiptLine } from "./receipt-parser.ts";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const FALLBACK_MODEL_CHAIN = [
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemini-2.5-flash",
];
const MAX_INLINE_BYTES = 15 * 1024 * 1024;

const VALID_CURRENCIES = new Set<string>(CURRENCIES.map((c) => c.code));
const VALID_UNITS = new Set<string>(UNITS);

const UNIT_ALIASES: Record<string, string> = {
  u: "u",
  un: "u",
  und: "u",
  unid: "u",
  unidad: "u",
  unidades: "u",
  pz: "u",
  pza: "u",
  kg: "kg",
  kilo: "kg",
  kilos: "kg",
  g: "g",
  gr: "g",
  grs: "g",
  gramo: "g",
  gramos: "g",
  l: "L",
  lt: "L",
  lts: "L",
  litro: "L",
  litros: "L",
  ml: "ml",
  cc: "ml",
  paq: "paq",
  pk: "paq",
  pack: "paq",
  paquete: "paq",
  caja: "caja",
  caj: "caja",
  bot: "bot",
  botella: "bot",
  bolsa: "bolsa",
  bol: "bolsa",
};

export interface GeminiReceiptResult {
  parsed: ParsedReceipt;
  detectedCurrency: string | null;
  rawOcrText: string;
  previewUrls: string[];
  sourceType: "image" | "pdf";
  modelUsed: string;
}

export interface GeminiConnectionTestResult {
  ok: boolean;
  error?: string;
  availableModels?: string[];
}

interface InlinePart {
  inline_data: {
    mime_type: string;
    data: string;
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeGeminiUnit(raw: unknown): string {
  if (typeof raw !== "string") return "u";
  const trimmed = raw.trim();
  if (VALID_UNITS.has(trimmed)) return trimmed;
  const key = trimmed.toLowerCase().replace(/[^a-z]/g, "");
  return UNIT_ALIASES[key] ?? "u";
}

function normalizeGeminiCategory(raw: unknown): CategoryId | undefined {
  if (typeof raw !== "string") return undefined;
  const key = raw.trim().toLowerCase() as CategoryId;
  return key in CATEGORY_MAP ? key : undefined;
}

function normalizeIsoDate(raw: unknown): string {
  if (typeof raw !== "string") return todayIsoDate();
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return todayIsoDate();
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return todayIsoDate();
  }
  return raw.trim();
}

function normalizePositiveNumber(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? round2(raw) : null;
  }
  if (typeof raw === "string") {
    const cleaned = raw.replace(/[^0-9.,-]/g, "").replace(",", ".");
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? round2(num) : null;
  }
  return null;
}

function stripJsonCodeFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function normalizeGeminiReceiptResponse(rawJsonText: string): {
  parsed: ParsedReceipt;
  detectedCurrency: string | null;
  rawOcrText: string;
} {
  let payload: unknown;
  try {
    payload = JSON.parse(stripJsonCodeFences(rawJsonText));
  } catch {
    throw new Error(
      "La respuesta de Gemini no tuvo el formato esperado. Intenta nuevamente."
    );
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error(
      "La respuesta de Gemini no tuvo el formato esperado. Intenta nuevamente."
    );
  }

  const record = payload as Record<string, unknown>;
  const storeName =
    typeof record.storeName === "string" && record.storeName.trim()
      ? record.storeName.trim()
      : "Supermercado";
  const purchasedAt = normalizeIsoDate(record.purchasedAt);

  const currencyRaw =
    typeof record.currency === "string"
      ? record.currency.trim().toUpperCase()
      : "";
  const detectedCurrency = VALID_CURRENCIES.has(currencyRaw)
    ? currencyRaw
    : null;

  const detectedTotal = normalizePositiveNumber(record.detectedTotal);

  const rawLines = Array.isArray(record.lines) ? record.lines : [];
  const lines: ParsedReceiptLine[] = [];

  for (const entry of rawLines) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const item = entry as Record<string, unknown>;

    const productName =
      typeof item.productName === "string" && item.productName.trim()
        ? item.productName.trim()
        : typeof item.rawName === "string" && item.rawName.trim()
          ? item.rawName.trim()
          : "";
    if (!productName) continue;

    const rawName =
      typeof item.rawName === "string" && item.rawName.trim()
        ? item.rawName.trim()
        : productName;

    const quantity = normalizePositiveNumber(item.quantity) ?? 1;
    const rawUnitPrice = normalizePositiveNumber(item.unitPrice);
    const rawTotalPrice = normalizePositiveNumber(item.totalPrice);

    const totalPrice =
      rawTotalPrice ??
      (rawUnitPrice !== null ? round2(quantity * rawUnitPrice) : null);

    if (totalPrice === null || totalPrice <= 0) continue;

    const unitPrice = rawUnitPrice ?? round2(totalPrice / quantity);
    const unit = normalizeGeminiUnit(item.unit);
    const category = normalizeGeminiCategory(item.category);

    const parsedLine: ParsedReceiptLine = {
      rawName,
      productName,
      quantity,
      unit,
      unitPrice,
      totalPrice,
    };
    if (category) {
      parsedLine.category = category;
    }

    lines.push(parsedLine);
  }

  const summaryLines: string[] = [storeName, `Fecha: ${purchasedAt}`];
  for (const line of lines) {
    summaryLines.push(
      `${line.quantity} ${line.unit} ${line.productName} — ${line.totalPrice.toFixed(2)}`
    );
  }
  if (detectedTotal !== null) {
    summaryLines.push(
      `TOTAL${detectedCurrency ? ` (${detectedCurrency})` : ""}: ${detectedTotal.toFixed(2)}`
    );
  }

  return {
    parsed: {
      storeName,
      purchasedAt,
      detectedTotal,
      lines,
    },
    detectedCurrency,
    rawOcrText: summaryLines.join("\n"),
  };
}

const RECEIPT_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    storeName: { type: "STRING" },
    purchasedAt: { type: "STRING" },
    currency: { type: "STRING", nullable: true },
    detectedTotal: { type: "NUMBER", nullable: true },
    lines: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          rawName: { type: "STRING" },
          productName: { type: "STRING" },
          quantity: { type: "NUMBER" },
          unit: { type: "STRING" },
          unitPrice: { type: "NUMBER" },
          totalPrice: { type: "NUMBER" },
          category: { type: "STRING" },
        },
        required: [
          "rawName",
          "productName",
          "quantity",
          "unit",
          "unitPrice",
          "totalPrice",
          "category",
        ],
      },
    },
  },
  required: ["storeName", "purchasedAt", "lines"],
};

const RECEIPT_EXTRACTION_PROMPT = `Eres un asistente especializado en leer facturas y tickets de compra (supermercado, farmacia, tienda del hogar).
Analiza la imagen o PDF adjunto y devuelve ÚNICAMENTE un JSON válido que siga el esquema solicitado.

Reglas estrictas:
1. "storeName": nombre comercial de la tienda o supermercado (sin NIT/RUC ni dirección). Si no es legible, usa "Supermercado".
2. "purchasedAt": fecha de la compra en formato YYYY-MM-DD. Si no aparece o no es legible, usa la fecha de hoy (${todayIsoDate()}).
3. "currency": código ISO de 3 letras si es identificable (solo entre: USD, COP, MXN, EUR, PEN, CLP, ARS, DOP), o null si no estás seguro.
4. "detectedTotal": total final pagado en la factura (número positivo), o null si no aparece.
5. "lines": extrae SOLO los productos o artículos comprados.
   - EXCLUYE subtotales, totales, IVA/impuestos globales, propinas, pagos con tarjeta/efectivo, cambio/vuelto y líneas de descuento sueltas sin producto.
   - "rawName": texto original aproximado tal como aparece en la línea del ticket.
   - "productName": nombre limpio y legible en español, expandiendo abreviaturas típicas de supermercado (ej. "LCH ENT 1L" -> "Leche entera 1L") pero conservando la presentación o tamaño útil.
   - "quantity": cantidad comprada (ej. 2, 1.5 para peso). Si no se indica, usa 1.
   - "unit": elige EXCLUSIVAMENTE una de estas opciones: u, kg, g, L, ml, paq, caja, bot, bolsa.
   - "unitPrice": precio unitario del producto.
   - "totalPrice": precio total de esa línea (debe ser > 0).
   - "category": elige EXCLUSIVAMENTE una de estas opciones: despensa, lacteos, frutas_verduras, carnes, bebidas, limpieza, higiene, mascotas, hogar.
6. Ignora códigos de barras, PLU o letras de impuesto al lado del precio (como G, E, A, *, IVA).`;

function dataUrlToBase64(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(",");
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("No se pudo leer el archivo seleccionado."));
      }
    };
    reader.onerror = () =>
      reject(new Error("No se pudo leer el archivo seleccionado."));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo decodificar la imagen."));
    img.src = src;
  });
}

async function prepareImageForGemini(file: File): Promise<{
  parts: InlinePart[];
  previewUrls: string[];
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const maxWidth = 1800;
    const scale =
      img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("No se pudo preparar la imagen en el navegador.");
    }
    ctx.drawImage(img, 0, 0, width, height);

    const previewUrl = canvas.toDataURL("image/jpeg", 0.85);
    return {
      parts: [
        {
          inline_data: {
            mime_type: "image/jpeg",
            data: dataUrlToBase64(previewUrl),
          },
        },
      ],
      previewUrls: [previewUrl],
    };
  } catch {
    if (file.size > MAX_INLINE_BYTES) {
      throw new Error(
        "La imagen es demasiado pesada (máx. 15 MB) y no se pudo redimensionar en el navegador."
      );
    }
    const rawDataUrl = await readFileAsDataUrl(file);
    return {
      parts: [
        {
          inline_data: {
            mime_type: file.type || "image/jpeg",
            data: dataUrlToBase64(rawDataUrl),
          },
        },
      ],
      previewUrls: [rawDataUrl],
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function preparePdfForGemini(
  file: File,
  onProgress: (pct: number, stage: string) => void
): Promise<{
  parts: InlinePart[];
  previewUrls: string[];
}> {
  onProgress(20, "Generando vista previa del PDF...");
  let previewUrls: string[] = [];
  try {
    const { renderPdfPreviewUrls } = await import("./browser-ocr.ts");
    previewUrls = await renderPdfPreviewUrls(file, 3);
  } catch {
    previewUrls = [];
  }

  if (file.size <= MAX_INLINE_BYTES) {
    const pdfDataUrl = await readFileAsDataUrl(file);
    return {
      parts: [
        {
          inline_data: {
            mime_type: "application/pdf",
            data: dataUrlToBase64(pdfDataUrl),
          },
        },
      ],
      previewUrls,
    };
  }

  if (previewUrls.length > 0) {
    return {
      parts: previewUrls.map((url) => ({
        inline_data: {
          mime_type: "image/jpeg",
          data: dataUrlToBase64(url),
        },
      })),
      previewUrls,
    };
  }

  throw new Error(
    "El PDF supera los 15 MB y no pudo convertirse a imágenes en el navegador."
  );
}

async function parseGeminiErrorMessage(res: Response): Promise<string> {
  let detail = "";
  let apiStatus = "";
  try {
    const json = (await res.json()) as {
      error?: { message?: string; status?: string };
    };
    detail = json.error?.message ?? "";
    apiStatus = json.error?.status ?? "";
  } catch {
    detail = "";
  }

  if (
    res.status === 400 &&
    (/api.?key/i.test(detail) || apiStatus === "INVALID_ARGUMENT")
  ) {
    return "Tu API key de Gemini no es válida. Revísala en Configuración.";
  }
  if (res.status === 401 || res.status === 403) {
    return "Gemini rechazó la API key o no tiene permisos para este modelo. Revísala en Configuración.";
  }
  if (res.status === 429) {
    return "Se alcanzó el límite temporal gratuito de Gemini. Espera unos segundos o reintenta con OCR local.";
  }
  if (res.status === 404) {
    return "El modelo de Gemini seleccionado no está disponible en este momento.";
  }
  return detail
    ? `Error de Gemini (${res.status}): ${detail}`
    : `Error al comunicarse con Gemini (HTTP ${res.status}).`;
}

function extractTextFromGeminiPayload(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const candidates = (data as { candidates?: unknown[] }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return "";
  const first = candidates[0] as {
    content?: { parts?: Array<{ text?: string }> };
  };
  const parts = first?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("")
    .trim();
}

export async function extractReceiptWithGemini(
  file: File,
  apiKey: string,
  model: string,
  onProgress: (pct: number, stage: string) => void
): Promise<GeminiReceiptResult> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error(
      "No hay una API key de Gemini configurada. Agrégala en Configuración."
    );
  }

  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  const sourceType: "image" | "pdf" = isPdf ? "pdf" : "image";

  onProgress(15, isPdf ? "Preparando PDF..." : "Preparando imagen...");
  const prepared = isPdf
    ? await preparePdfForGemini(file, onProgress)
    : await prepareImageForGemini(file);

  const modelsToTry = [
    model.trim() || FALLBACK_MODEL_CHAIN[0],
    ...FALLBACK_MODEL_CHAIN,
  ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

  onProgress(55, "Analizando tu factura con Gemini IA...");

  const requestBody = JSON.stringify({
    contents: [
      {
        parts: [{ text: RECEIPT_EXTRACTION_PROMPT }, ...prepared.parts],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
      responseSchema: RECEIPT_RESPONSE_SCHEMA,
    },
  });

  let lastError: Error | null = null;

  for (let i = 0; i < modelsToTry.length; i++) {
    const candidateModel = modelsToTry[i];
    let res: Response;
    try {
      res = await fetch(
        `${GEMINI_API_BASE}/models/${encodeURIComponent(candidateModel)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": cleanKey,
          },
          body: requestBody,
        }
      );
    } catch {
      throw new Error(
        "No se pudo conectar con Gemini. Verifica tu conexión a internet e intenta nuevamente."
      );
    }

    if (res.status === 404 && i < modelsToTry.length - 1) {
      continue;
    }

    if (!res.ok) {
      const msg = await parseGeminiErrorMessage(res);
      lastError = new Error(msg);
      break;
    }

    onProgress(88, "Estructurando productos detectados...");
    const data = (await res.json()) as unknown;
    const rawJsonText = extractTextFromGeminiPayload(data);
    if (!rawJsonText) {
      throw new Error(
        "Gemini no devolvió texto legible para esta factura. Intenta con una foto más clara."
      );
    }

    const normalized = normalizeGeminiReceiptResponse(rawJsonText);
    onProgress(100, "Lectura con Gemini completada");

    return {
      parsed: normalized.parsed,
      detectedCurrency: normalized.detectedCurrency,
      rawOcrText: normalized.rawOcrText,
      previewUrls: prepared.previewUrls,
      sourceType,
      modelUsed: candidateModel,
    };
  }

  throw lastError ?? new Error("No se pudo analizar la factura con Gemini.");
}

export async function testGeminiConnection(
  apiKey: string
): Promise<GeminiConnectionTestResult> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return {
      ok: false,
      error: "Ingresa una API key primero.",
    };
  }

  let res: Response;
  try {
    res = await fetch(`${GEMINI_API_BASE}/models`, {
      method: "GET",
      headers: {
        "x-goog-api-key": cleanKey,
      },
    });
  } catch {
    return {
      ok: false,
      error: "No se pudo conectar con Google AI Studio. Verifica tu red.",
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      error: await parseGeminiErrorMessage(res),
    };
  }

  try {
    const json = (await res.json()) as {
      models?: Array<{
        name?: string;
        supportedGenerationMethods?: string[];
      }>;
    };
    const availableModels = (json.models ?? [])
      .filter(
        (m) =>
          typeof m.name === "string" &&
          m.name.includes("gemini") &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent")
      )
      .map((m) => (m.name ?? "").replace(/^models\//, ""))
      .slice(0, 8);

    return { ok: true, availableModels };
  } catch {
    return { ok: true };
  }
}
