import { createClient } from "../supabase/client";
import type {
  CategoryId,
  Household,
  InventoryItem,
  NidoState,
  PriceHistoryEntry,
  Receipt,
  ReceiptImportDraft,
  ReceiptItem,
  SaveItemInput,
} from "../types";
import { normalizeText, todayIsoDate } from "../utils";

function mapInventoryRow(row: Record<string, unknown>): InventoryItem {
  return {
    id: String(row.id),
    household_id: String(row.household_id),
    name: String(row.name),
    normalized_name: String(row.normalized_name),
    category: (String(row.category) as CategoryId) || "despensa",
    unit: String(row.unit ?? "u"),
    quantity: Number(row.quantity ?? 0),
    min_quantity: Number(row.min_quantity ?? 1),
    is_habitual: Boolean(row.is_habitual),
    needs_purchase: Boolean(row.needs_purchase),
    last_price: row.last_price !== null && row.last_price !== undefined ? Number(row.last_price) : null,
    last_store: row.last_store ? String(row.last_store) : null,
    last_purchased_at: row.last_purchased_at ? String(row.last_purchased_at) : null,
    notes: row.notes ? String(row.notes) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mapReceiptItemRow(row: Record<string, unknown>): ReceiptItem {
  return {
    id: String(row.id),
    receipt_id: String(row.receipt_id),
    household_id: String(row.household_id),
    inventory_item_id: row.inventory_item_id ? String(row.inventory_item_id) : null,
    raw_name: String(row.raw_name),
    quantity: Number(row.quantity ?? 1),
    unit: String(row.unit ?? "u"),
    unit_price: Number(row.unit_price ?? 0),
    total_price: Number(row.total_price ?? 0),
    created_at: String(row.created_at),
  };
}

function mapPriceRow(row: Record<string, unknown>): PriceHistoryEntry {
  return {
    id: String(row.id),
    household_id: String(row.household_id),
    inventory_item_id: String(row.inventory_item_id),
    receipt_id: row.receipt_id ? String(row.receipt_id) : null,
    store_name: row.store_name ? String(row.store_name) : null,
    unit_price: Number(row.unit_price ?? 0),
    quantity: Number(row.quantity ?? 1),
    recorded_at: String(row.recorded_at).slice(0, 10),
    created_at: String(row.created_at),
  };
}

async function ensureUserHousehold(): Promise<{
  userId: string;
  userEmail: string | null;
  household: Household;
}> {
  const supabase = createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    throw new Error("AUTH_REQUIRED");
  }
  const user = userData.user;

  const { data: memberships, error: memError } = await supabase
    .from("household_members")
    .select("household_id")
    .eq("user_id", user.id)
    .limit(1);

  if (memError) throw memError;

  let householdId = memberships?.[0]?.household_id as string | undefined;

  if (!householdId) {
    const { data: created, error: createError } = await supabase
      .from("households")
      .insert({
        name: "Mi Hogar",
        currency: "USD",
        created_by: user.id,
      })
      .select("*")
      .single();

    if (createError) throw createError;
    return {
      userId: user.id,
      userEmail: user.email ?? null,
      household: created as Household,
    };
  }

  const { data: household, error: hhError } = await supabase
    .from("households")
    .select("*")
    .eq("id", householdId)
    .single();

  if (hhError) throw hhError;

  return {
    userId: user.id,
    userEmail: user.email ?? null,
    household: household as Household,
  };
}

export const supabaseRepo = {
  async loadAll(): Promise<{
    state: NidoState;
    userEmail: string | null;
    userId: string;
  }> {
    const { household, userEmail, userId } = await ensureUserHousehold();
    const supabase = createClient();

    const [invRes, recRes, recItemsRes, priceRes] = await Promise.all([
      supabase
        .from("inventory_items")
        .select("*")
        .eq("household_id", household.id)
        .order("updated_at", { ascending: false }),
      supabase
        .from("receipts")
        .select("*")
        .eq("household_id", household.id)
        .order("purchased_at", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("receipt_items")
        .select("*")
        .eq("household_id", household.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("price_history")
        .select("*")
        .eq("household_id", household.id)
        .order("recorded_at", { ascending: false })
        .order("created_at", { ascending: false }),
    ]);

    if (invRes.error) throw invRes.error;
    if (recRes.error) throw recRes.error;
    if (recItemsRes.error) throw recItemsRes.error;
    if (priceRes.error) throw priceRes.error;

    const itemsByReceipt = new Map<string, ReceiptItem[]>();
    for (const raw of recItemsRes.data ?? []) {
      const mapped = mapReceiptItemRow(raw as Record<string, unknown>);
      const existing = itemsByReceipt.get(mapped.receipt_id) ?? [];
      existing.push(mapped);
      itemsByReceipt.set(mapped.receipt_id, existing);
    }

    const receipts: Receipt[] = (recRes.data ?? []).map((row) => {
      const r = row as Record<string, unknown>;
      const id = String(r.id);
      return {
        id,
        household_id: String(r.household_id),
        store_name: String(r.store_name),
        purchased_at: String(r.purchased_at).slice(0, 10),
        total_amount: Number(r.total_amount ?? 0),
        currency: String(r.currency ?? household.currency),
        raw_ocr_text: r.raw_ocr_text ? String(r.raw_ocr_text) : null,
        source_type: (String(r.source_type) as Receipt["source_type"]) || "image",
        created_by: r.created_by ? String(r.created_by) : null,
        created_at: String(r.created_at),
        items: itemsByReceipt.get(id) ?? [],
      };
    });

    return {
      userId,
      userEmail,
      state: {
        household,
        inventory: (invRes.data ?? []).map((r) =>
          mapInventoryRow(r as Record<string, unknown>)
        ),
        receipts,
        priceHistory: (priceRes.data ?? []).map((r) =>
          mapPriceRow(r as Record<string, unknown>)
        ),
      },
    };
  },

  async updateHousehold(
    householdId: string,
    patch: { name: string; currency: string }
  ): Promise<Household> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("households")
      .update({
        name: patch.name.trim(),
        currency: patch.currency,
      })
      .eq("id", householdId)
      .select("*")
      .single();

    if (error) throw error;
    return data as Household;
  },

  async joinHouseholdByCode(code: string): Promise<string> {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("join_household_by_code", {
      p_code: code.trim(),
    });
    if (error) throw error;
    return String(data);
  },

  async saveItem(
    householdId: string,
    input: SaveItemInput
  ): Promise<InventoryItem> {
    const supabase = createClient();
    const payload = {
      household_id: householdId,
      name: input.name.trim(),
      normalized_name: normalizeText(input.name),
      category: input.category,
      unit: input.unit || "u",
      quantity: Math.max(0, Number(input.quantity) || 0),
      min_quantity: Math.max(0, Number(input.min_quantity) || 0),
      is_habitual: Boolean(input.is_habitual),
      needs_purchase: Boolean(input.needs_purchase),
      last_price: input.last_price ?? null,
      last_store: input.last_store ?? null,
      notes: input.notes ?? null,
    };

    if (input.id) {
      const { data, error } = await supabase
        .from("inventory_items")
        .update(payload)
        .eq("id", input.id)
        .select("*")
        .single();
      if (error) throw error;
      return mapInventoryRow(data as Record<string, unknown>);
    }

    const { data, error } = await supabase
      .from("inventory_items")
      .insert(payload)
      .select("*")
      .single();
    if (error) throw error;
    return mapInventoryRow(data as Record<string, unknown>);
  },

  async updateItemFields(
    id: string,
    patch: Partial<InventoryItem>
  ): Promise<InventoryItem> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("inventory_items")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw error;
    return mapInventoryRow(data as Record<string, unknown>);
  },

  async addPriceEntry(entry: {
    household_id: string;
    inventory_item_id: string;
    store_name: string | null;
    unit_price: number;
    quantity: number;
    recorded_at: string;
  }): Promise<PriceHistoryEntry> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("price_history")
      .insert(entry)
      .select("*")
      .single();
    if (error) throw error;
    return mapPriceRow(data as Record<string, unknown>);
  },

  async deleteItem(id: string): Promise<void> {
    const supabase = createClient();
    const { error } = await supabase.from("inventory_items").delete().eq("id", id);
    if (error) throw error;
  },

  async commitReceipt(
    householdId: string,
    userId: string,
    currentInventory: InventoryItem[],
    draft: ReceiptImportDraft
  ): Promise<{ updatedCount: number; createdCount: number }> {
    const supabase = createClient();
    const now = new Date().toISOString();
    const storeName = draft.storeName.trim() || "Comercio sin nombre";
    const purchasedAt = draft.purchasedAt || todayIsoDate();
    const includedLines = draft.lines.filter((l) => l.include);

    const computedTotal =
      draft.totalAmount > 0
        ? draft.totalAmount
        : Math.round(
            includedLines.reduce(
              (sum, l) =>
                sum +
                (l.totalPrice > 0
                  ? l.totalPrice
                  : l.quantity * l.unitPrice),
              0
            ) * 100
          ) / 100;

    const { data: receiptRow, error: recError } = await supabase
      .from("receipts")
      .insert({
        household_id: householdId,
        store_name: storeName,
        purchased_at: purchasedAt,
        total_amount: computedTotal,
        currency: draft.currency,
        raw_ocr_text: draft.rawOcrText || null,
        source_type: draft.sourceType,
        created_by: userId,
      })
      .select("*")
      .single();

    if (recError) throw recError;
    const receiptId = String(receiptRow.id);

    const invMap = new Map(currentInventory.map((i) => [i.id, i]));
    let updatedCount = 0;
    let createdCount = 0;

    const receiptItemsPayload: Array<Record<string, unknown>> = [];
    const priceHistoryPayload: Array<Record<string, unknown>> = [];

    for (const line of includedLines) {
      const qty = Math.max(0.01, Number(line.quantity) || 1);
      const unitPrice = Math.max(0, Number(line.unitPrice) || 0);
      const totalPrice = Math.max(
        0,
        Number(line.totalPrice) || Math.round(qty * unitPrice * 100) / 100
      );

      let targetItemId: string | null = null;

      if (line.action === "match" && line.matchedItemId) {
        const existing = invMap.get(line.matchedItemId);
        if (existing) {
          const newQty = Math.round((existing.quantity + qty) * 100) / 100;
          const { error: updErr } = await supabase
            .from("inventory_items")
            .update({
              quantity: newQty,
              needs_purchase:
                newQty > existing.min_quantity ? false : existing.needs_purchase,
              last_price: unitPrice > 0 ? unitPrice : existing.last_price,
              last_store: storeName,
              last_purchased_at: now,
            })
            .eq("id", existing.id);

          if (updErr) throw updErr;
          invMap.set(existing.id, { ...existing, quantity: newQty });
          targetItemId = existing.id;
          updatedCount += 1;
        }
      }

      if (!targetItemId) {
        const cleanName = line.productName.trim() || line.rawName.trim() || "Producto";
        const { data: newInv, error: insErr } = await supabase
          .from("inventory_items")
          .insert({
            household_id: householdId,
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
          })
          .select("id")
          .single();

        if (insErr) throw insErr;
        targetItemId = String(newInv.id);
        createdCount += 1;
      }

      receiptItemsPayload.push({
        receipt_id: receiptId,
        household_id: householdId,
        inventory_item_id: targetItemId,
        raw_name: line.rawName || line.productName,
        quantity: qty,
        unit: line.unit || "u",
        unit_price: unitPrice,
        total_price: totalPrice,
      });

      if (unitPrice > 0 && targetItemId) {
        priceHistoryPayload.push({
          household_id: householdId,
          inventory_item_id: targetItemId,
          receipt_id: receiptId,
          store_name: storeName,
          unit_price: unitPrice,
          quantity: qty,
          recorded_at: purchasedAt,
        });
      }
    }

    if (receiptItemsPayload.length > 0) {
      const { error: riErr } = await supabase
        .from("receipt_items")
        .insert(receiptItemsPayload);
      if (riErr) throw riErr;
    }

    if (priceHistoryPayload.length > 0) {
      const { error: phErr } = await supabase
        .from("price_history")
        .insert(priceHistoryPayload);
      if (phErr) throw phErr;
    }

    return { updatedCount, createdCount };
  },

  async deleteReceipt(receiptId: string): Promise<void> {
    const supabase = createClient();
    const { error } = await supabase.from("receipts").delete().eq("id", receiptId);
    if (error) throw error;
  },
};
