import type { CategoryId } from "./types";

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatCurrency(amount: number, currency = "USD"): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  try {
    const noDecimals = currency === "COP" || currency === "CLP";
    return new Intl.NumberFormat("es-419", {
      style: "currency",
      currency,
      minimumFractionDigits: noDecimals ? 0 : 2,
      maximumFractionDigits: noDecimals ? 0 : 2,
    }).format(safeAmount);
  } catch {
    return `${currency} ${safeAmount.toFixed(2)}`;
  }
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  const isoPart = dateStr.slice(0, 10);
  const [y, m, d] = isoPart.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("es-419", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return "";
  const isoPart = dateStr.slice(0, 10);
  const [y, m, d] = isoPart.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("es-419", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

export function formatQty(qty: number): string {
  if (!Number.isFinite(qty)) return "0";
  return Number.isInteger(qty) ? String(qty) : qty.toFixed(2).replace(/\.?0+$/, "");
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const CATEGORY_KEYWORDS: Array<{ category: CategoryId; words: string[] }> = [
  {
    category: "lacteos",
    words: [
      "leche",
      "queso",
      "yogur",
      "yogurt",
      "mantequilla",
      "crema",
      "huevo",
      "huevos",
      "nata",
      "requeson",
      "cuajada",
      "kumis",
    ],
  },
  {
    category: "frutas_verduras",
    words: [
      "manzana",
      "banano",
      "platano",
      "tomate",
      "cebolla",
      "papa",
      "patata",
      "zanahoria",
      "limon",
      "naranja",
      "aguacate",
      "palta",
      "lechuga",
      "espinaca",
      "fresa",
      "uva",
      "mango",
      "ajo",
      "cilantro",
      "pepino",
      "pimenton",
      "brocoli",
      "fruta",
      "verdura",
    ],
  },
  {
    category: "carnes",
    words: [
      "pollo",
      "pechuga",
      "carne",
      "res",
      "cerdo",
      "lomo",
      "molida",
      "pescado",
      "salmon",
      "atun",
      "jamon",
      "salchicha",
      "chorizo",
      "tocino",
      "camaron",
      "pavo",
    ],
  },
  {
    category: "bebidas",
    words: [
      "agua",
      "jugo",
      "zumo",
      "refresco",
      "gaseosa",
      "soda",
      "cola",
      "cerveza",
      "vino",
      "te",
      "infusion",
      "bebida",
      "energizante",
    ],
  },
  {
    category: "limpieza",
    words: [
      "detergente",
      "cloro",
      "lejia",
      "lavavajillas",
      "suavizante",
      "desinfectante",
      "limpiador",
      "esponja",
      "escoba",
      "trapeador",
      "bolsa basura",
      "bolsas basura",
      "servilleta",
      "toalla cocina",
      "papel cocina",
      "jabon ropa",
      "fab",
      "ariel",
      "ace",
    ],
  },
  {
    category: "higiene",
    words: [
      "papel higienico",
      "champu",
      "shampoo",
      "acondicionador",
      "jabon bano",
      "jabon tocador",
      "pasta dental",
      "crema dental",
      "cepillo",
      "desodorante",
      "rastrillo",
      "toalla sanitaria",
      "panal",
      "panales",
      "algodon",
      "gel ducha",
    ],
  },
  {
    category: "mascotas",
    words: [
      "perro",
      "gato",
      "croqueta",
      "concentrado",
      "arena gato",
      "mascota",
      "dog",
      "cat",
      "pedigree",
      "whiskas",
    ],
  },
  {
    category: "despensa",
    words: [
      "arroz",
      "pasta",
      "espagueti",
      "fideo",
      "aceite",
      "azucar",
      "sal",
      "harina",
      "cafe",
      "cereal",
      "avena",
      "pan",
      "galleta",
      "frijol",
      "lenteja",
      "garbanzo",
      "salsa",
      "mayonesa",
      "ketchup",
      "vinagre",
      "miel",
      "mermelada",
      "chocolate",
      "cacao",
      "tortilla",
      "arepa",
    ],
  },
];

export function guessCategory(productName: string): CategoryId {
  const norm = normalizeText(productName);
  if (!norm) return "hogar";
  const padded = ` ${norm} `;
  for (const entry of CATEGORY_KEYWORDS) {
    for (const word of entry.words) {
      if (word.length <= 3) {
        if (padded.includes(` ${word} `)) return entry.category;
      } else if (padded.includes(` ${word}`)) {
        return entry.category;
      }
    }
  }
  return "hogar";
}
