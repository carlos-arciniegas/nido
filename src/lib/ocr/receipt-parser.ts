import type { CategoryId } from "../types.ts";
import { todayIsoDate } from "../utils.ts";

export interface ParsedReceiptLine {
  rawName: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  category?: CategoryId;
}

export interface ParsedReceipt {
  storeName: string;
  purchasedAt: string; // YYYY-MM-DD
  detectedTotal: number | null;
  lines: ParsedReceiptLine[];
}

const NOISE_LINE_RE =
  /\b(subtotal|sub-total|sub total|total\b|total a pagar|importe total|neto a pagar|iva|igv|itbis|impuesto|impto|cambio|vuelto|efectivo|tarjeta|visa|mastercard|maestro|amex|debito|credito|transferencia|nit\b|ruc\b|rfc\b|cif\b|cuit\b|rut\b|telefono|tel\b|direccion|dir\b|cajero|cajera|caja\b|factura|boleta|ticket|comprobante|fecha|hora|gracias|vuelva pronto|descuento|ahorro|propina|recibido|pagado|autorizacion|sucursal|cliente)\b/i;

const HEADER_IGNORE_RE =
  /\b(nit|ruc|rfc|cif|cuit|rut|tel|fecha|hora|factura|ticket|boleta|comprobante|caja|cajero|regimen|resolucion|www\.|http|@)\b/i;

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

export function parseAmount(raw: string): number | null {
  let cleaned = raw
    .replace(/(?:USD|COP|MXN|EUR|PEN|CLP|ARS|DOP|RD\$|S\/|\$|€)/gi, "")
    .replace(/\s+/g, "")
    .trim();

  if (!cleaned) return null;

  // Permitir signo negativo solo para filtrar devoluciones/descuentos fuera
  if (cleaned.startsWith("-")) return null;

  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      // Formato europeo/latam: 1.250,50
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      // Formato US: 1,250.50
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = cleaned.split(",");
    const last = parts[parts.length - 1] ?? "";
    if (parts.length === 2 && (last.length === 1 || last.length === 2)) {
      cleaned = cleaned.replace(",", ".");
    } else if (parts.every((p, idx) => idx === 0 || p.length === 3)) {
      cleaned = cleaned.replace(/,/g, "");
    } else {
      cleaned = cleaned.replace(",", ".");
    }
  } else if (hasDot) {
    const parts = cleaned.split(".");
    const last = parts[parts.length - 1] ?? "";
    if (
      parts.length > 2 ||
      (parts.length === 2 && last.length === 3 && parts[0] !== "0")
    ) {
      // 12.500 o 1.250.000 -> separador de miles
      cleaned = cleaned.replace(/\./g, "");
    }
  }

  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

export function extractDate(text: string): string {
  // YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const month = Number(m);
    const day = Number(d);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(
        2,
        "0"
      )}`;
    }
  }

  // DD/MM/YYYY o DD-MM-YYYY o DD/MM/YY
  const dmyMatch = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/);
  if (dmyMatch) {
    const [, d, m, yRaw] = dmyMatch;
    const day = Number(d);
    const month = Number(m);
    const year = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(
        2,
        "0"
      )}`;
    }
  }

  return todayIsoDate();
}

function toTitleCase(text: string): string {
  const lower = text.toLowerCase().trim();
  if (!lower) return "";
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function normalizeUnit(raw?: string): string {
  if (!raw) return "u";
  const key = raw.toLowerCase().replace(/[^a-z]/g, "");
  return UNIT_ALIASES[key] ?? "u";
}

function detectStoreName(lines: string[]): string {
  for (const line of lines.slice(0, 6)) {
    const clean = line.trim();
    if (clean.length < 3 || clean.length > 50) continue;
    if (HEADER_IGNORE_RE.test(clean)) continue;
    if (/^[\d\s\-./:$€]+$/.test(clean)) continue;
    if (!/[a-zA-ZáéíóúñÁÉÍÓÚÑ]{3,}/.test(clean)) continue;
    return clean.replace(/\s+/g, " ");
  }
  return "Supermercado";
}

const PRICE_TOKEN_AT_END_RE =
  /^(.*?)\s+((?:USD|COP|MXN|EUR|PEN|CLP|ARS|DOP|RD\$|S\/|\$|€)\s*)?(\d+(?:[.,]\d{1,3})*)(?:\s*([*#])|\s+(IVA|EX|GR|[A-Za-z]))?\s*$/i;

const STANDALONE_CALC_LINE_RE =
  /^(\d+(?:[.,]\d+)?)\s*(?:(un|und|unid|unidades?|pz|pza|kg|kilos?|g|gr|grs|l|lt|lts|litros?|ml|paq|pack|caja|bot|bolsa)\b\s*)?[xX*]\s*((?:USD|COP|MXN|EUR|PEN|CLP|ARS|DOP|RD\$|S\/|\$|€)\s*)?(\d+(?:[.,]\d{1,3})*)(?:\s*=)?\s+((?:USD|COP|MXN|EUR|PEN|CLP|ARS|DOP|RD\$|S\/|\$|€)\s*)?(\d+(?:[.,]\d{1,3})*)(?:\s*([*#])|\s+(IVA|EX|GR|[A-Za-z]))?\s*$/i;

function isValidTrailingFlag(
  currencyPrefix: string | undefined,
  priceToken: string,
  symbolFlag: string | undefined,
  wordFlag: string | undefined
): boolean {
  if (symbolFlag) return true;
  if (!wordFlag) return true;
  const upper = wordFlag.toUpperCase();
  if (upper === "IVA" || upper === "EX" || upper === "GR") return true;
  // Sufijo de 1 letra (ej. "4.50 G", "2.90 E"): solo válido si es mayúscula de impuesto y el número tiene moneda o separador decimal/miles (evita "500 G" o "1 L")
  if (/^[ABCEGINTX]$/.test(wordFlag)) {
    return Boolean(currencyPrefix?.trim()) || /[.,]/.test(priceToken);
  }
  return false;
}

function inferUnitFromName(name: string, currentUnit: string): string {
  if (currentUnit !== "u") return currentUnit;
  if (/\b\d+(?:[.,]\d+)?\s*(?:l|lt|lts|litros?)\b/i.test(name)) {
    return "L";
  }
  if (/\b\d+(?:[.,]\d+)?\s*kg\b/i.test(name)) {
    return "kg";
  }
  if (/\b\d+(?:[.,]\d+)?\s*(?:g|gr)\b/i.test(name)) {
    return "paq";
  }
  return currentUnit;
}

function cleanProductBody(rawBody: string): string {
  return rawBody
    .replace(/^\d{6,}\s+/, "")
    .replace(/^[\-–•*]+\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseReceiptText(rawText: string): ParsedReceipt {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\t+/g, " ").replace(/\s{2,}/g, "  ").trim())
    .filter(Boolean);

  const storeName = detectStoreName(rawLines);
  const purchasedAt = extractDate(rawText);

  let detectedTotal: number | null = null;
  const parsedLines: ParsedReceiptLine[] = [];
  let pendingProductLine: string | null = null;

  for (const rawLine of rawLines) {
    const compact = rawLine.replace(/\s+/g, " ").trim();
    if (compact.length < 2) continue;
    if (compact === storeName) {
      pendingProductLine = null;
      continue;
    }

    // Detectar línea de TOTAL (sin SUBTOTAL)
    if (
      /\b(total\s*a\s*pagar|importe\s*total|total\s*factura|total)\b/i.test(
        compact
      ) &&
      !/subtotal|sub-total|sub total/i.test(compact)
    ) {
      pendingProductLine = null;
      const priceMatch = compact.match(
        /(?:USD|COP|MXN|EUR|PEN|CLP|ARS|DOP|RD\$|S\/|\$|€)?\s*(\d+(?:[.,]\d{1,3})*)(?:\s*(?:[*#]|IVA|EX|GR|USD|COP|MXN|EUR|PEN|CLP|ARS|DOP|[A-Z]))?\s*$/i
      );
      if (priceMatch) {
        const val = parseAmount(priceMatch[1]);
        if (val !== null && val > 0) {
          detectedTotal = val;
        }
      }
      continue;
    }

    const lineForNoiseCheck = compact.replace(/(\d)\s+(?:IVA|EX|GR)\s*$/i, "$1");
    if (NOISE_LINE_RE.test(lineForNoiseCheck)) {
      pendingProductLine = null;
      continue;
    }

    // Caso 0: Línea de cálculo independiente ("2 x 4.500  9.000", "0.485 KG x 3.20 = 1.55")
    // que acompaña al nombre del producto en la línea inmediatamente anterior
    const calcMatch = compact.match(STANDALONE_CALC_LINE_RE);
    if (
      calcMatch &&
      pendingProductLine &&
      isValidTrailingFlag(calcMatch[5], calcMatch[6], calcMatch[7], calcMatch[8])
    ) {
      const parsedQty = Number(calcMatch[1].replace(",", "."));
      const parsedUnit = calcMatch[2] ? normalizeUnit(calcMatch[2]) : "u";
      const parsedUnitPrice = parseAmount(calcMatch[4]);
      const parsedTotal = parseAmount(calcMatch[6]);

      if (
        Number.isFinite(parsedQty) &&
        parsedQty > 0 &&
        parsedTotal !== null &&
        parsedTotal > 0
      ) {
        const cleanBody = cleanProductBody(pendingProductLine);
        if (cleanBody.length >= 2) {
          const finalUnit = inferUnitFromName(cleanBody, parsedUnit);
          const unitPrice =
            parsedUnitPrice !== null && parsedUnitPrice > 0
              ? parsedUnitPrice
              : Math.round((parsedTotal / parsedQty) * 100) / 100;

          parsedLines.push({
            rawName: `${pendingProductLine} ${rawLine}`,
            productName: toTitleCase(cleanBody),
            quantity: Math.round(parsedQty * 100) / 100,
            unit: finalUnit,
            unitPrice,
            totalPrice: parsedTotal,
          });
          pendingProductLine = null;
          continue;
        }
      }
    }

    // Extraer precio al final de la línea
    const endMatch = compact.match(PRICE_TOKEN_AT_END_RE);
    const hasValidPriceEnd =
      endMatch !== null &&
      isValidTrailingFlag(endMatch[2], endMatch[3], endMatch[4], endMatch[5]);

    if (!hasValidPriceEnd || !endMatch) {
      if (
        compact !== storeName &&
        !HEADER_IGNORE_RE.test(compact) &&
        /[a-zA-ZáéíóúñÁÉÍÓÚÑ]{2,}/.test(compact)
      ) {
        pendingProductLine = compact;
      } else {
        pendingProductLine = null;
      }
      continue;
    }

    let body = endMatch[1].replace(/^\d{6,}\s+/, "").trim();
    const priceToken = endMatch[3];
    const totalPrice = parseAmount(priceToken);

    if (totalPrice === null || totalPrice <= 0) {
      pendingProductLine = null;
      continue;
    }
    if (!/[a-zA-ZáéíóúñÁÉÍÓÚÑ]{2,}/.test(body)) {
      pendingProductLine = null;
      continue;
    }

    pendingProductLine = null;

    let quantity = 1;
    let unit = "u";
    let explicitUnitPrice: number | null = null;

    // Caso 1: "LECHE ENTERA 1L  2 x 1.45" antes del total
    const trailingCalc = body.match(
      /^(.*?)\s+(\d+(?:[.,]\d+)?)\s*[xX*]\s*(?:[$€]\s*)?(\d+(?:[.,]\d{1,3})*)$/
    );
    if (trailingCalc) {
      body = trailingCalc[1].trim();
      const parsedQty = Number(trailingCalc[2].replace(",", "."));
      const parsedUnit = parseAmount(trailingCalc[3]);
      if (Number.isFinite(parsedQty) && parsedQty > 0) {
        quantity = parsedQty;
      }
      if (parsedUnit !== null && parsedUnit > 0) {
        explicitUnitPrice = parsedUnit;
      }
    } else {
      // Caso 2: "ARROZ 1KG   2" antes del total (cantidad suelta al final del cuerpo)
      const trailingQty = body.match(/^(.*?)\s{1,}(\d{1,3}(?:[.,]\d{1,2})?)$/);
      if (trailingQty && /[a-zA-ZáéíóúñÁÉÍÓÚÑ]{2,}/.test(trailingQty[1])) {
        const maybeQty = Number(trailingQty[2].replace(",", "."));
        if (Number.isFinite(maybeQty) && maybeQty > 0 && maybeQty <= 100) {
          body = trailingQty[1].trim();
          quantity = maybeQty;
        }
      }
    }

    // Caso 3: Cantidad al inicio: "2 x LECHE...", "2x PAN...", "1.5 KG MANZANA...", "3 UN HUEVOS..."
    const leadingQty = body.match(
      /^(\d+(?:[.,]\d+)?)\s*(?:([xX*])|(un|und|unid|unidades?|pz|pza|kg|kilos?|g|gr|grs|l|lt|lts|litros?|ml|paq|pack|caja|bot|bolsa))\b\s*(.*)$/i
    );
    if (leadingQty && leadingQty[4] && /[a-zA-Z]{2,}/.test(leadingQty[4])) {
      const parsedQty = Number(leadingQty[1].replace(",", "."));
      if (Number.isFinite(parsedQty) && parsedQty > 0) {
        quantity = parsedQty;
        if (leadingQty[3]) {
          unit = normalizeUnit(leadingQty[3]);
        }
        body = leadingQty[4].trim();
      }
    } else {
      const leadingX = body.match(/^(\d+(?:[.,]\d+)?)\s*[xX*]\s+(.+)$/);
      if (leadingX && /[a-zA-Z]{2,}/.test(leadingX[2])) {
        const parsedQty = Number(leadingX[1].replace(",", "."));
        if (Number.isFinite(parsedQty) && parsedQty > 0) {
          quantity = parsedQty;
          body = leadingX[2].trim();
        }
      }
    }

    unit = inferUnitFromName(body, unit);

    const cleanBody = cleanProductBody(body);
    if (cleanBody.length < 2) continue;

    const unitPrice =
      explicitUnitPrice !== null
        ? explicitUnitPrice
        : Math.round((totalPrice / quantity) * 100) / 100;

    parsedLines.push({
      rawName: rawLine,
      productName: toTitleCase(cleanBody),
      quantity: Math.round(quantity * 100) / 100,
      unit,
      unitPrice,
      totalPrice,
    });
  }

  return {
    storeName,
    purchasedAt,
    detectedTotal,
    lines: parsedLines,
  };
}
