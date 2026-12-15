"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getSupabaseConfig } from "@/lib/supabase/config";
import type {
  InventoryItem,
  NidoState,
  ReceiptImportDraft,
  SaveItemInput,
} from "@/lib/types";
import { todayIsoDate } from "@/lib/utils";
import { localRepo } from "./local-repo";
import { createSeedData } from "./seed";
import { supabaseRepo } from "./supabase-repo";

export type DataMode = "local" | "supabase" | "auth_required";

interface NidoContextValue {
  mode: DataMode;
  isSupabaseConfigured: boolean;
  loading: boolean;
  error: string | null;
  userEmail: string | null;
  state: NidoState;
  refresh: () => Promise<void>;
  saveItem: (input: SaveItemInput) => Promise<void>;
  adjustStock: (id: string, delta: number) => Promise<void>;
  toggleNeedsPurchase: (id: string, value: boolean) => Promise<void>;
  toggleHabitual: (id: string, value: boolean) => Promise<void>;
  markAsPurchased: (
    id: string,
    qtyAdded: number,
    unitPrice?: number | null,
    storeName?: string | null
  ) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  commitReceipt: (
    draft: ReceiptImportDraft
  ) => Promise<{ updatedCount: number; createdCount: number }>;
  deleteReceipt: (receiptId: string) => Promise<void>;
  updateHousehold: (patch: { name: string; currency: string }) => Promise<void>;
  joinHouseholdByCode: (code: string) => Promise<void>;
  resetDemoData: () => void;
}

const NidoContext = createContext<NidoContextValue | null>(null);

export function NidoProvider({ children }: { children: React.ReactNode }) {
  const { isConfigured } = getSupabaseConfig();
  const [mode, setMode] = useState<DataMode>(
    isConfigured ? "supabase" : "local"
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [state, setState] = useState<NidoState>(() => createSeedData());

  const refresh = useCallback(async () => {
    setError(null);
    if (!isConfigured) {
      setMode("local");
      setState(localRepo.loadAll());
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const res = await supabaseRepo.loadAll();
      setMode("supabase");
      setUserId(res.userId);
      setUserEmail(res.userEmail);
      setState(res.state);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === "AUTH_REQUIRED") {
        setMode("auth_required");
        setState(localRepo.loadAll());
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [isConfigured]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveItem = useCallback(
    async (input: SaveItemInput) => {
      if (mode !== "supabase") {
        const res = localRepo.saveItem(input);
        setState(res.state);
        return;
      }
      await supabaseRepo.saveItem(state.household.id, input);
      await refresh();
    },
    [mode, state.household.id, refresh]
  );

  const adjustStock = useCallback(
    async (id: string, delta: number) => {
      if (mode !== "supabase") {
        setState(localRepo.adjustStock(id, delta));
        return;
      }
      const current = state.inventory.find((i) => i.id === id);
      if (!current) return;
      const newQty = Math.max(
        0,
        Math.round((current.quantity + delta) * 100) / 100
      );
      const clearPurchase =
        newQty > current.min_quantity ? false : current.needs_purchase;

      // Actualización optimista
      setState((prev) => ({
        ...prev,
        inventory: prev.inventory.map((item) =>
          item.id === id
            ? { ...item, quantity: newQty, needs_purchase: clearPurchase }
            : item
        ),
      }));

      await supabaseRepo.updateItemFields(id, {
        quantity: newQty,
        needs_purchase: clearPurchase,
      });
    },
    [mode, state.inventory]
  );

  const toggleNeedsPurchase = useCallback(
    async (id: string, value: boolean) => {
      if (mode !== "supabase") {
        setState(localRepo.toggleNeedsPurchase(id, value));
        return;
      }
      setState((prev) => ({
        ...prev,
        inventory: prev.inventory.map((item) =>
          item.id === id ? { ...item, needs_purchase: value } : item
        ),
      }));
      await supabaseRepo.updateItemFields(id, { needs_purchase: value });
    },
    [mode]
  );

  const toggleHabitual = useCallback(
    async (id: string, value: boolean) => {
      if (mode !== "supabase") {
        setState(localRepo.toggleHabitual(id, value));
        return;
      }
      setState((prev) => ({
        ...prev,
        inventory: prev.inventory.map((item) =>
          item.id === id ? { ...item, is_habitual: value } : item
        ),
      }));
      await supabaseRepo.updateItemFields(id, { is_habitual: value });
    },
    [mode]
  );

  const markAsPurchased = useCallback(
    async (
      id: string,
      qtyAdded: number,
      unitPrice?: number | null,
      storeName?: string | null
    ) => {
      if (mode !== "supabase") {
        setState(localRepo.markAsPurchased(id, qtyAdded, unitPrice, storeName));
        return;
      }
      const current = state.inventory.find((i) => i.id === id);
      if (!current) return;
      const added = Math.max(0.01, Number(qtyAdded) || 1);
      const newQty = Math.round((current.quantity + added) * 100) / 100;
      const now = new Date().toISOString();
      const cleanPrice =
        unitPrice !== undefined && unitPrice !== null && Number.isFinite(unitPrice)
          ? Math.max(0, unitPrice)
          : null;
      const cleanStore = storeName?.trim() || current.last_store;

      await supabaseRepo.updateItemFields(id, {
        quantity: newQty,
        needs_purchase: false,
        last_price: cleanPrice !== null ? cleanPrice : current.last_price,
        last_store: cleanStore,
        last_purchased_at: now,
      });

      if (cleanPrice !== null) {
        await supabaseRepo.addPriceEntry({
          household_id: state.household.id,
          inventory_item_id: id,
          store_name: cleanStore,
          unit_price: cleanPrice,
          quantity: added,
          recorded_at: todayIsoDate(),
        });
      }

      await refresh();
    },
    [mode, state.inventory, state.household.id, refresh]
  );

  const deleteItem = useCallback(
    async (id: string) => {
      if (mode !== "supabase") {
        setState(localRepo.deleteItem(id));
        return;
      }
      await supabaseRepo.deleteItem(id);
      setState((prev) => ({
        ...prev,
        inventory: prev.inventory.filter((i) => i.id !== id),
        priceHistory: prev.priceHistory.filter((p) => p.inventory_item_id !== id),
      }));
    },
    [mode]
  );

  const commitReceipt = useCallback(
    async (draft: ReceiptImportDraft) => {
      if (mode !== "supabase") {
        const res = localRepo.commitReceipt(draft);
        setState(res.state);
        return {
          updatedCount: res.updatedCount,
          createdCount: res.createdCount,
        };
      }
      if (!userId) throw new Error("Debes iniciar sesión para guardar facturas.");
      const res = await supabaseRepo.commitReceipt(
        state.household.id,
        userId,
        state.inventory,
        draft
      );
      await refresh();
      return res;
    },
    [mode, userId, state.household.id, state.inventory, refresh]
  );

  const deleteReceipt = useCallback(
    async (receiptId: string) => {
      if (mode !== "supabase") {
        setState(localRepo.deleteReceipt(receiptId));
        return;
      }
      await supabaseRepo.deleteReceipt(receiptId);
      await refresh();
    },
    [mode, refresh]
  );

  const updateHousehold = useCallback(
    async (patch: { name: string; currency: string }) => {
      if (mode !== "supabase") {
        setState(localRepo.updateHousehold(patch));
        return;
      }
      const updated = await supabaseRepo.updateHousehold(
        state.household.id,
        patch
      );
      setState((prev) => ({ ...prev, household: updated }));
    },
    [mode, state.household.id]
  );

  const joinHouseholdByCode = useCallback(
    async (code: string) => {
      if (mode !== "supabase") return;
      await supabaseRepo.joinHouseholdByCode(code);
      await refresh();
    },
    [mode, refresh]
  );

  const resetDemoData = useCallback(() => {
    setState(localRepo.resetDemoData());
  }, []);

  const value = useMemo<NidoContextValue>(
    () => ({
      mode,
      isSupabaseConfigured: isConfigured,
      loading,
      error,
      userEmail,
      state,
      refresh,
      saveItem,
      adjustStock,
      toggleNeedsPurchase,
      toggleHabitual,
      markAsPurchased,
      deleteItem,
      commitReceipt,
      deleteReceipt,
      updateHousehold,
      joinHouseholdByCode,
      resetDemoData,
    }),
    [
      mode,
      isConfigured,
      loading,
      error,
      userEmail,
      state,
      refresh,
      saveItem,
      adjustStock,
      toggleNeedsPurchase,
      toggleHabitual,
      markAsPurchased,
      deleteItem,
      commitReceipt,
      deleteReceipt,
      updateHousehold,
      joinHouseholdByCode,
      resetDemoData,
    ]
  );

  return <NidoContext.Provider value={value}>{children}</NidoContext.Provider>;
}

export function useNido(): NidoContextValue {
  const ctx = useContext(NidoContext);
  if (!ctx) {
    throw new Error("useNido debe usarse dentro de NidoProvider");
  }
  return ctx;
}
