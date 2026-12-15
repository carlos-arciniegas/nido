"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Cloud,
  Copy,
  HardDrive,
  LogOut,
  RefreshCw,
  Users,
} from "lucide-react";
import { useNido } from "@/lib/data/provider";
import { createClient } from "@/lib/supabase/client";
import { CURRENCIES } from "@/lib/types";

export default function ConfiguracionPage() {
  const router = useRouter();
  const {
    mode,
    isSupabaseConfigured,
    userEmail,
    state,
    refresh,
    updateHousehold,
    joinHouseholdByCode,
    resetDemoData,
  } = useNido();

  const [name, setName] = useState(state.household.name);
  const [currency, setCurrency] = useState(state.household.currency);
  const [savingHousehold, setSavingHousehold] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinMessage, setJoinMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setName(state.household.name);
    setCurrency(state.household.currency);
  }, [state.household.name, state.household.currency]);

  async function handleSaveHousehold(e: React.FormEvent) {
    e.preventDefault();
    setSavingHousehold(true);
    setSavedNotice(false);
    try {
      await updateHousehold({ name, currency });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSavingHousehold(false);
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteCodeInput.trim()) return;
    setJoining(true);
    setJoinMessage(null);
    try {
      await joinHouseholdByCode(inviteCodeInput);
      setInviteCodeInput("");
      setJoinMessage("¡Te uniste al hogar correctamente!");
    } catch (err) {
      setJoinMessage(
        err instanceof Error
          ? err.message
          : "No se encontró un hogar con ese código."
      );
    } finally {
      setJoining(false);
    }
  }

  function copyInviteCode() {
    navigator.clipboard?.writeText(state.household.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleSignOut() {
    if (!isSupabaseConfigured) return;
    const supabase = createClient();
    await supabase.auth.signOut();
    await refresh();
    router.push("/login");
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#1F2421]">
          Hogar y Cuenta
        </h1>
        <p className="text-sm text-[#6B726E]">
          Personaliza tu hogar, moneda y conexión con Supabase.
        </p>
      </div>

      {/* Datos del hogar */}
      <form
        onSubmit={handleSaveHousehold}
        className="rounded-2xl border border-[#E8E4DC] bg-white p-5 space-y-4"
      >
        <h2 className="text-base font-bold text-[#1F2421]">Datos del hogar</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">
              Nombre del hogar
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3.5 py-2.5 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">
              Moneda principal
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3 py-2.5 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F5D50]">
              <Check className="h-4 w-4" />
              Cambios guardados
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={savingHousehold}
            className="rounded-xl bg-[#2F5D50] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#264c41] disabled:opacity-50 cursor-pointer"
          >
            {savingHousehold ? "Guardando..." : "Guardar cambios"}
          </button>
        </div>
      </form>

      {/* Estado de sincronización / Supabase */}
      {mode === "supabase" ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#2F5D50]/30 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF5EE] text-[#2F5D50]">
                  <Cloud className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#1F2421]">
                    Sincronización en la nube activa
                  </h2>
                  <p className="text-xs text-[#6B726E]">
                    Sesión iniciada como{" "}
                    <strong className="text-[#1F2421]">
                      {userEmail ?? "usuario"}
                    </strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E4DC] px-3.5 py-2 text-xs font-semibold text-[#4A524D] hover:bg-[#FAF8F5] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Cerrar sesión
              </button>
            </div>

            <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2F5D50]">
                  <Users className="h-4 w-4" />
                  Código para compartir tu hogar
                </div>
                <p className="text-xs text-[#6B726E] mt-0.5">
                  Comparte este código con tu familia para ver el mismo
                  inventario y lista de compras.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <code className="rounded-lg bg-white border border-[#E8E4DC] px-3 py-1.5 font-mono text-sm font-bold text-[#1F2421]">
                  {state.household.invite_code}
                </code>
                <button
                  type="button"
                  onClick={copyInviteCode}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E8E4DC] bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-[#FAF8F5] cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-[#2F5D50]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copiado" : "Copiar"}
                </button>
              </div>
            </div>

            <form onSubmit={handleJoin} className="space-y-2">
              <label className="block text-xs font-semibold text-[#1F2421]">
                ¿Te invitaron a otro hogar? Únete con su código
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inviteCodeInput}
                  onChange={(e) => setInviteCodeInput(e.target.value)}
                  placeholder="Ej. a1b2c3d4e5f6"
                  className="flex-1 rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3.5 py-2 text-sm font-mono focus:border-[#2F5D50] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={joining || !inviteCodeInput.trim()}
                  className="rounded-xl bg-[#2F5D50] px-4 py-2 text-sm font-semibold text-white hover:bg-[#264c41] disabled:opacity-50 cursor-pointer"
                >
                  {joining ? "Uniendo..." : "Unirme"}
                </button>
              </div>
              {joinMessage && (
                <p className="text-xs text-[#2F5D50] font-medium">
                  {joinMessage}
                </p>
              )}
            </form>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E8E4DC] bg-white p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FAF8F5] border border-[#E8E4DC] text-[#2F5D50]">
                <HardDrive className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#1F2421]">
                  {isSupabaseConfigured
                    ? "Inicia sesión para sincronizar con Supabase"
                    : "Modo Local activo (sin cuenta requerida)"}
                </h2>
                <p className="text-xs text-[#6B726E]">
                  {isSupabaseConfigured
                    ? "Tus credenciales de Supabase ya están configuradas. Inicia sesión para guardar en la nube."
                    : "Tus datos se guardan localmente en este navegador con un set de ejemplo listo para probar."}
                </p>
              </div>
            </div>
          </div>

          {isSupabaseConfigured ? (
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-xl bg-[#2F5D50] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#264c41] transition-colors"
            >
              Iniciar sesión o registrarme
            </Link>
          ) : (
            <div className="space-y-3 rounded-xl bg-[#FAF8F5] border border-[#E8E4DC] p-4 text-xs text-[#4A524D]">
              <div className="font-semibold text-[#1F2421]">
                Cómo activar sincronización con Supabase:
              </div>
              <ol className="list-decimal pl-4 space-y-1.5">
                <li>
                  Crea un proyecto en Supabase y ejecuta el archivo{" "}
                  <code className="rounded bg-[#E8E4DC]/80 px-1.5 py-0.5 font-mono">
                    supabase/migrations/0001_nido_schema.sql
                  </code>{" "}
                  en el SQL Editor.
                </li>
                <li>
                  Crea{" "}
                  <code className="rounded bg-[#E8E4DC]/80 px-1.5 py-0.5 font-mono">
                    .env.local
                  </code>{" "}
                  en la raíz de Nido con:
                  <pre className="mt-1.5 rounded-lg bg-white border border-[#E8E4DC] p-2.5 font-mono text-[11px] overflow-x-auto">
                    {`NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxx`}
                  </pre>
                </li>
                <li>Reinicia el servidor e inicia sesión desde /login.</li>
              </ol>
            </div>
          )}

          <div className="pt-2 border-t border-[#E8E4DC] flex items-center justify-between">
            <span className="text-xs text-[#6B726E]">
              ¿Quieres volver al inventario inicial de prueba?
            </span>
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E4DC] px-3 py-2 text-xs font-medium text-[#4A524D] hover:bg-[#FAF8F5] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Restaurar datos de ejemplo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
