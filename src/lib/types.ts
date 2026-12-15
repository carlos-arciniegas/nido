export type CategoryId =
  | "despensa"
  | "lacteos"
  | "frutas_verduras"
  | "carnes"
  | "bebidas"
  | "limpieza"
  | "higiene"
  | "mascotas"
  | "hogar";

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  dotColor: string;
  badgeBg: string;
  badgeText: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: "despensa",
    label: "Despensa",
    dotColor: "#C87D32",
    badgeBg: "#FDF3E7",
    badgeText: "#8C5219",
  },
  {
    id: "lacteos",
    label: "Lácteos y huevos",
    dotColor: "#D4A017",
    badgeBg: "#FEF9E7",
    badgeText: "#8A6508",
  },
  {
    id: "frutas_verduras",
    label: "Frutas y verduras",
    dotColor: "#3D7A5A",
    badgeBg: "#EAF5EE",
    badgeText: "#25573D",
  },
  {
    id: "carnes",
    label: "Carnes y proteínas",
    dotColor: "#B84A4A",
    badgeBg: "#FBECEC",
    badgeText: "#8B2D2D",
  },
  {
    id: "bebidas",
    label: "Bebidas",
    dotColor: "#3B7A9E",
    badgeBg: "#EBF4F9",
    badgeText: "#235470",
  },
  {
    id: "limpieza",
    label: "Limpieza",
    dotColor: "#2F6F73",
    badgeBg: "#E9F4F5",
    badgeText: "#1E4D50",
  },
  {
    id: "higiene",
    label: "Higiene personal",
    dotColor: "#7D5BA6",
    badgeBg: "#F3EEF9",
    badgeText: "#553A78",
  },
  {
    id: "mascotas",
    label: "Mascotas",
    dotColor: "#9A6B4C",
    badgeBg: "#F6EFEA",
    badgeText: "#6B442A",
  },
  {
    id: "hogar",
    label: "Hogar y otros",
    dotColor: "#6B726E",
    badgeBg: "#F0EFEA",
    badgeText: "#4A504D",
  },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c])
) as Record<CategoryId, CategoryMeta>;

export const UNITS = [
  "u",
  "kg",
  "g",
  "L",
  "ml",
  "paq",
  "caja",
  "bot",
  "bolsa",
] as const;

export type UnitType = (typeof UNITS)[number] | string;

export const CURRENCIES = [
  { code: "USD", label: "USD ($)" },
  { code: "COP", label: "COP ($)" },
  { code: "MXN", label: "MXN ($)" },
  { code: "EUR", label: "EUR (€)" },
  { code: "PEN", label: "PEN (S/)" },
  { code: "CLP", label: "CLP ($)" },
  { code: "ARS", label: "ARS ($)" },
  { code: "DOP", label: "DOP (RD$)" },
] as const;

export type StockStatus = "out" | "low" | "ok";

export interface Household {
  id: string;
  name: string;
  currency: string;
  invite_code: string;
  created_by: string;
  created_at: string;
}

export interface InventoryItem {
  id: string;
  household_id: string;
  name: string;
  normalized_name: string;
  category: CategoryId;
  unit: string;
  quantity: number;
  min_quantity: number;
  is_habitual: boolean;
  needs_purchase: boolean;
  last_price: number | null;
  last_store: string | null;
  last_purchased_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReceiptItem {
  id: string;
  receipt_id: string;
  household_id: string;
  inventory_item_id: string | null;
  raw_name: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total_price: number;
  created_at: string;
}

export interface Receipt {
  id: string;
  household_id: string;
  store_name: string;
  purchased_at: string; // YYYY-MM-DD
  total_amount: number;
  currency: string;
  raw_ocr_text: string | null;
  source_type: "image" | "pdf" | "manual";
  created_by: string | null;
  created_at: string;
  items?: ReceiptItem[];
}

export interface PriceHistoryEntry {
  id: string;
  household_id: string;
  inventory_item_id: string;
  receipt_id: string | null;
  store_name: string | null;
  unit_price: number;
  quantity: number;
  recorded_at: string; // YYYY-MM-DD
  created_at: string;
}

export interface NidoState {
  household: Household;
  inventory: InventoryItem[];
  receipts: Receipt[];
  priceHistory: PriceHistoryEntry[];
}

export interface SaveItemInput {
  id?: string;
  name: string;
  category: CategoryId;
  unit: string;
  quantity: number;
  min_quantity: number;
  is_habitual: boolean;
  needs_purchase: boolean;
  last_price?: number | null;
  last_store?: string | null;
  notes?: string | null;
}

export interface ReceiptImportLine {
  tempId: string;
  include: boolean;
  rawName: string;
  productName: string;
  action: "match" | "create";
  matchedItemId: string | null;
  matchConfidence: "high" | "medium" | "none";
  category: CategoryId;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  isHabitual: boolean;
}

export interface ReceiptImportDraft {
  storeName: string;
  purchasedAt: string; // YYYY-MM-DD
  currency: string;
  totalAmount: number;
  sourceType: "image" | "pdf" | "manual";
  rawOcrText: string;
  lines: ReceiptImportLine[];
}

export function getStockStatus(
  item: Pick<InventoryItem, "quantity" | "min_quantity">
): StockStatus {
  if (item.quantity <= 0) return "out";
  if (item.quantity <= item.min_quantity) return "low";
  return "ok";
}

export function needsToBuy(
  item: Pick<InventoryItem, "quantity" | "min_quantity" | "needs_purchase">
): boolean {
  return item.needs_purchase || item.quantity <= item.min_quantity;
}
