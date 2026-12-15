"use client";

export interface OcrExtractionResult {
  text: string;
  previewUrls: string[];
  sourceType: "image" | "pdf";
}

export const SAMPLE_RECEIPT_TEXT = `SUPERMERCADO CENTRAL
NIT 900.123.456-7
Fecha: 14/12/2026  18:45
Factura: #0045-8921
--------------------------------
2 x LECHE ENTERA 1L        2.90
1 x HUEVOS CAMPEROS X12    3.60
1 x CAFE MOLIDO 500G       7.15
1 x PAPEL HIGIENICO X12    5.40
1 x DETERGENTE LIQUIDO 2L  8.10
2 x YOGUR GRIEGO NATURAL   4.50
1.5 KG TOMATE CHONTO       2.25
--------------------------------
SUBTOTAL                  33.90
IVA                        0.00
TOTAL A PAGAR             33.90
TARJETA DEBITO            33.90
GRACIAS POR SU COMPRA`;

async function runTesseractOnCanvas(
  canvas: HTMLCanvasElement,
  onProgress: (pct: number, stage: string) => void,
  baseOffset = 0,
  weight = 1
): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("spa", 1, {
    logger: (m) => {
      if (m.status === "recognizing text" && typeof m.progress === "number") {
        const pct = Math.min(
          99,
          Math.round(baseOffset + m.progress * 100 * weight)
        );
        onProgress(pct, `Reconociendo texto (OCR español)... ${pct}%`);
      }
    },
  });

  try {
    const {
      data: { text },
    } = await worker.recognize(canvas);
    return text;
  } finally {
    await worker.terminate();
  }
}

function drawResizedColorCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const maxWidth = 2200;
  const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.drawImage(img, 0, 0, width, height);
  }
  return canvas;
}

function applyOcrContrast(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  // Escala de grises + contraste suave (delta 25 -> factor ~1.23) para mejorar lectura sin quemar sombras
  const contrastDelta = 25;
  const factor = (259 * (contrastDelta + 255)) / (255 * (259 - contrastDelta));

  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const adjusted = Math.max(0, Math.min(255, factor * (gray - 128) + 128));
    data[i] = adjusted;
    data[i + 1] = adjusted;
    data[i + 2] = adjusted;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo cargar la imagen."));
    img.src = src;
  });
}

export async function renderPdfPreviewUrls(
  file: File,
  maxPages = 3
): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  pdfjs.GlobalWorkerOptions.workerSrc = `${basePath}/pdf.worker.min.mjs`;

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  const pageLimit = Math.min(pdf.numPages, maxPages);
  const previewUrls: string[] = [];

  for (let pageNum = 1; pageNum <= pageLimit; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.8 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;
    previewUrls.push(canvas.toDataURL("image/jpeg", 0.85));
  }

  return previewUrls;
}

async function extractFromPdf(
  file: File,
  onProgress: (pct: number, stage: string) => void
): Promise<OcrExtractionResult> {
  onProgress(10, "Cargando motor PDF...");
  const pdfjs = await import("pdfjs-dist");
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  pdfjs.GlobalWorkerOptions.workerSrc = `${basePath}/pdf.worker.min.mjs`;

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  const maxPages = Math.min(pdf.numPages, 3);

  const previewUrls: string[] = [];
  const textParts: string[] = [];
  const pageCanvases: HTMLCanvasElement[] = [];

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    onProgress(
      15 + Math.round((pageNum / maxPages) * 25),
      `Leyendo página ${pageNum} de ${maxPages}...`
    );
    const page = await pdf.getPage(pageNum);

    // Extraer capa de texto nativa si es un PDF digital
    const textContent = await page.getTextContent();
    let lastY: number | null = null;
    let line = "";
    const pageLines: string[] = [];

    for (const item of textContent.items) {
      if (!("str" in item)) continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (line.trim()) pageLines.push(line.trim());
        line = item.str;
      } else {
        line += (line && item.str ? " " : "") + item.str;
      }
      lastY = y;
    }
    if (line.trim()) pageLines.push(line.trim());
    textParts.push(pageLines.join("\n"));

    // Renderizar para vista previa (y respaldo OCR si es PDF escaneado)
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;
    pageCanvases.push(canvas);
    previewUrls.push(canvas.toDataURL("image/png"));
  }

  const embeddedText = textParts.join("\n").trim();
  const nonWhitespaceCount = embeddedText.replace(/\s+/g, "").length;

  if (nonWhitespaceCount >= 30) {
    onProgress(100, "Texto extraído directamente del PDF");
    return {
      text: embeddedText,
      previewUrls,
      sourceType: "pdf",
    };
  }

  // PDF escaneado: aplicar OCR por página
  const ocrTexts: string[] = [];
  for (let i = 0; i < pageCanvases.length; i++) {
    const base = 40 + (i / pageCanvases.length) * 55;
    const weight = 0.55 / pageCanvases.length;
    const text = await runTesseractOnCanvas(
      pageCanvases[i],
      onProgress,
      base,
      weight
    );
    ocrTexts.push(text);
  }

  onProgress(100, "Lectura completada");
  return {
    text: ocrTexts.join("\n"),
    previewUrls,
    sourceType: "pdf",
  };
}

async function extractFromImage(
  file: File,
  onProgress: (pct: number, stage: string) => void
): Promise<OcrExtractionResult> {
  onProgress(10, "Preparando imagen...");
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(objectUrl);
    onProgress(20, "Mejorando contraste de la factura...");
    const canvas = drawResizedColorCanvas(img);
    const previewUrl = canvas.toDataURL("image/jpeg", 0.9);
    applyOcrContrast(canvas);

    const text = await runTesseractOnCanvas(canvas, onProgress, 25, 0.75);
    onProgress(100, "Lectura completada");

    return {
      text,
      previewUrls: [previewUrl],
      sourceType: "image",
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractTextFromFile(
  file: File,
  onProgress: (pct: number, stage: string) => void
): Promise<OcrExtractionResult> {
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

  if (isPdf) {
    return extractFromPdf(file, onProgress);
  }
  return extractFromImage(file, onProgress);
}
