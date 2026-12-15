import type {
  InventoryItem,
  NidoState,
  PriceHistoryEntry,
  Receipt,
  ReceiptImportDraft,
  ReceiptItem,
  SaveItemInput,
} from "../types";
import { createId, normalizeText, todayIsoDate } from "../utils";
import { createSeedData } from "./seed";

const STORAGE_KEY = "nido_local_state_v1";

function readState(): NidoState {
  if (typeof window === "undefined") {
    return createSeedData();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedData();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as NidoState;
    if (!parsed?.household || !Array.isArray(parsed.inventory)) {
      const seed = createSeedData();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return createSeedData();
  }
}

function writeState(state: NidoState): NidoState {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }
  return state;
}

export const localRepo = {
  loadAll(): NidoState {
    return readState();
  },

  resetDemoData(): NidoState {
    const seed = createSeedData();
    return writeState(seed);
  },

  updateHousehold(patch: { name: string; currency: string }): NidoState {
    const state = readState();
    const next: NidoState = {
      ...state,
      household: {
        ...state.household,
        name: patch.name.trim() || state.household.name,
        currency: patch.currency || state.household.currency,
      },
    };
    return writeState(next);
  },

  saveItem(input: SaveItemInput): { state: NidoState; item: InventoryItem } {
    const state = readState();
    const now = new Date().toISOString();
    const trimmedName = input.name.trim();
    const normalized = normalizeText(trimmedName);

    if (input.id) {
      const existing = state.inventory.find((i) => i.id === input.id);
      if (existing) {
        const updated: InventoryItem = {
          ...existing,
          name: trimmedName,
          normalized_name: normalized,
          category: input.category,
          unit: input.unit || "u",
          quantity: Math.max(0, Number(input.quantity) || 0),
          min_quantity: Math.max(0, Number(input.min_quantity) || 0),
          is_habitual: Boolean(input.is_habitual),
          needs_purchase: Boolean(input.needs_purchase),
          last_price:
            input.last_price !== undefined ? input.last_price : existing.last_price,
          last_store:
            input.last_store !== undefined ? input.last_store : existing.last_store,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          updated_at: now,
        };
        const next: NidoState = {
          ...state,
          inventory: state.inventory.map((i) =>
            i.id === existing.id ? updated : i
          ),
        };
        return { state: writeState(next), item: updated };
      }
    }

    const created: InventoryItem = {
      id: createId("item"),
      household_id: state.household.id,
      name: trimmedName,
      normalized_name: normalized,
      category: input.category,
      unit: input.unit || "u",
      quantity: Math.max(0, Number(input.quantity) || 0),
      min_quantity: Math.max(0, Number(input.min_quantity) || 0),
      is_habitual: Boolean(input.is_habitual),
      needs_purchase: Boolean(input.needs_purchase),
      last_price: input.last_price ?? null,
      last_store: input.last_store ?? null,
      last_purchased_at: null,
      notes: input.notes ?? null,
      created_at: now,
      updated_at: now,
    };

    const next: NidoState = {
      ...state,
      inventory: [created, ...state.inventory],
    };
    return { state: writeState(next), item: created };
  },

  adjustStock(id: string, delta: number): NidoState {
    const state = readState();
    const now = new Date().toISOString();
    const nextInventory = state.inventory.map((item) => {
      if (item.id !== id) return item;
      const newQty = Math.max(
        0,
        Math.round((item.quantity + delta) * 100) / 100
      );
      const clearPurchase =
        newQty > item.min_quantity ? false : item.needs_purchase;
      return {
        ...item,
        quantity: newQty,
        needs_purchase: clearPurchase,
        updated_at: now,
      };
    });
    return writeState({ ...state, inventory: nextInventory });
  },

  toggleNeedsPurchase(id: string, value: boolean): NidoState {
    const state = readState();
    const now = new Date().toISOString();
    return writeState({
      ...state,
      inventory: state.inventory.map((item) =>
        item.id === id
          ? { ...item, needs_purchase: value, updated_at: now }
          : item
      ),
    });
  },

  toggleHabitual(id: string, value: boolean): NidoState {
    const state = readState();
    const now = new Date().toISOString();
    return writeState({
      ...state,
      inventory: state.inventory.map((item) =>
        item.id === id
          ? { ...item, is_habitual: value, updated_at: now }
          : item
      ),
    });
  },

  markAsPurchased(
    id: string,
    qtyAdded: number,
    unitPrice?: number | null,
    storeName?: string | null
  ): NidoState {
    const state = readState();
    const now = new Date().toISOString();
    const today = todayIsoDate();
    const added = Math.max(0.01, Number(qtyAdded) || 1);
    const cleanPrice =
      unitPrice !== undefined && unitPrice !== null && Number.isFinite(unitPrice)
        ? Math.max(0, unitPrice)
        : null;
    const cleanStore = storeName?.trim() || null;

    let priceEntry: PriceHistoryEntry | null = null;

    const nextInventory = state.inventory.map((item) => {
      if (item.id !== id) return item;
      const newQty = Math.round((item.quantity + added) * 100) / 100;
      if (cleanPrice !== null) {
        priceEntry = {
          id: createId("ph"),
          household_id: state.household.id,
          inventory_item_id: item.id,
          receipt_id: null,
          store_name: cleanStore ?? item.last_store,
          unit_price: cleanPrice,
          quantity: added,
          recorded_at: today,
          created_at: now,
        };
      }
      return {
        ...item,
        quantity: newQty,
        needs_purchase: false,
        last_price: cleanPrice !== null ? cleanPrice : item.last_price,
        last_store: cleanStore ?? item.last_store,
        last_purchased_at: now,
        updated_at: now,
      };
    });

    return writeState({
      ...state,
      inventory: nextInventory,
      priceHistory: priceEntry
        ? [priceEntry, ...state.priceHistory]
        : state.priceHistory,
    });
  },

  deleteItem(id: string): NidoState {
    const state = readState();
    return writeState({
      ...state,
      inventory: state.inventory.filter((item) => item.id !== id),
      priceHistory: state.priceHistory.filter(
        (entry) => entry.inventory_item_id !== id
      ),
    });
  },

  commitReceipt(draft: ReceiptImportDraft): {
    state: NidoState;
    receipt: Receipt;
    updatedCount: number;
    createdCount: number;
  } {
    const state = readState();
    const now = new Date().toISOString();
    const receiptId = createId("rec");
    const storeName = draft.storeName.trim() || "Comercio sin nombre";
    const purchasedAt = draft.purchasedAt || todayIsoDate();
    const includedLines = draft.lines.filter((line) => line.include);

    let updatedCount = 0;
    let createdCount = 0;

    const nextInventoryMap = new Map<string, InventoryItem>(
      state.inventory.map((item) => [item.id, { ...item }])
    );
    const createdItems: InventoryItem[] = [];
    const receiptItems: ReceiptItem[] = [];
    const newPriceEntries: PriceHistoryEntry[] = [];

    for (const line of includedLines) {
      const qty = Math.max(0.01, Number(line.quantity) || 1);
      const unitPrice = Math.max(0, Number(line.unitPrice) || 0);
      const totalPrice = Math.max(
        0,
        Number(line.totalPrice) || Math.round(qty * unitPrice * 100) / 100
      );

      let targetItemId: string | null = null;

      if (line.action === "match" && line.matchedItemId) {
        const existing = nextInventoryMap.get(line.matchedItemId);
        if (existing) {
          const newQty = Math.round((existing.quantity + qty) * 100) / 100;
          nextInventoryMap.set(existing.id, {
            ...existing,
            quantity: newQty,
            needs_purchase:
              newQty > existing.min_quantity ? false : existing.needs_purchase,
            last_price: unitPrice > 0 ? unitPrice : existing.last_price,
            last_store: storeName,
            last_purchased_at: now,
            updated_at: now,
          });
          targetItemId = existing.id;
          updatedCount += 1;
        }
      }

      if (!targetItemId) {
        const newId = createId("item");
        const cleanName = line.productName.trim() || line.rawName.trim() || "Producto";
        const newItem: InventoryItem = {
          id: newId,
          household_id: state.household.id,
          name: cleanName,
          normalized_name: normalizeText(cleanName),
          category: line.category,
          unit: line.unit || "u",
          quantity: qty,
          min_quantity: 1,
          is_habitual: line.isHabitual,
          needs_purchase: false,
          last_price: unitPrice > 0 ? unitPrice : null,
          last_store: storeName,
          last_purchased_at: now,
          notes: null,
          created_at: now,
          updated_at: now,
        };
        nextInventoryMap.set(newId, newItem);
        createdItems.push(newItem);
        targetItemId = newId;
        createdCount += 1;
      }

      receiptItems.push({
        id: createId("ri"),
        receipt_id: receiptId,
        household_id: state.household.id,
        inventory_item_id: targetItemId,
        raw_name: line.rawName || line.productName,
        quantity: qty,
        unit: line.unit || "u",
        unit_price: unitPrice,
        total_price: totalPrice,
        created_at: now,
      });

      if (unitPrice > 0 && targetItemId) {
        newPriceEntries.push({
          id: createId("ph"),
          household_id: state.household.id,
          inventory_item_id: targetItemId,
          receipt_id: receiptId,
          store_name: storeName,
          unit_price: unitPrice,
          quantity: qty,
          recorded_at: purchasedAt,
          created_at: now,
        });
      }
    }

    const computedTotal =
      draft.totalAmount > 0
        ? draft.totalAmount
        : Math.round(
            receiptItems.reduce((sum, ri) => sum + ri.total_price, 0) * 100
          ) / 100;

    const receipt: Receipt = {
      id: receiptId,
      household_id: state.household.id,
      store_name: storeName,
      purchased_at: purchasedAt,
      total_amount: computedTotal,
      currency: draft.currency || state.household.currency,
      raw_ocr_text: draft.rawOcrText || null,
      source_type: draft.sourceType,
      created_by: state.household.created_by,
      created_at: now,
      items: receiptItems,
    };

    const existingItemsUpdated = state.inventory.map(
      (item) => nextInventoryMap.get(item.id) ?? item
    );

    const nextState = writeState({
      ...state,
      inventory: [...createdItems, ...existingItemsUpdated],
      receipts: [receipt, ...state.receipts],
      priceHistory: [...newPriceEntries, ...state.priceHistory],
    });

    return { state: nextState, receipt, updatedCount, createdCount };
  },

  deleteReceipt(receiptId: string): NidoState {
    const state = readState();
    return writeState({
      ...state,
      receipts: state.receipts.filter((r) => r.id !== receiptId),
      priceHistory: state.priceHistory.filter((p) => p.receipt_id !== receiptId),
    });
  },
};
