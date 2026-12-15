"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Home, KeyRound, Mail, Sparkles } from "lucide-react";
import { useNido } from "@/lib/data/provider";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseConfig } from "@/lib/supabase/config";

export default function LoginPage() {
  const router = useRouter();
  const { refresh } = useNido();
  const { isConfigured } = getSupabaseConfig();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!isConfigured) return;

    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      await refresh();
      router.push("/");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "No se pudo iniciar sesión."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup() {
    if (!isConfigured) return;
    if (!email.trim() || password.length < 6) {
      setErrorMsg(
        "Usa un correo válido y contraseña de al menos 6 caracteres."
      );
      return;
    }

    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      if (!data.session) {
        setInfoMsg(
          "Revisa tu correo para confirmar tu cuenta y luego inicia sesión."
        );
        return;
      }
      await refresh();
      router.push("/");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "No se pudo crear la cuenta."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F2421] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#E8E4DC] bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2F5D50] text-white">
              <Home className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Nido</h1>
              <p className="text-xs text-[#6B726E]">Tu hogar organizado</p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2F5D50] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver
          </Link>
        </div>

        {!isConfigured ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#2F5D50] mb-1.5">
                <Sparkles className="h-4 w-4" />
                Modo Local activo
              </div>
              <p className="text-sm text-[#4A524D] leading-relaxed">
                Aún no has conectado un proyecto de Supabase. Puedes usar todas
                las funciones de Nido directamente en tu dispositivo o conectar
                Supabase cuando quieras sincronizar entre dispositivos.
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                href="/"
                className="flex-1 inline-flex items-center justify-center rounded-xl bg-[#2F5D50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#264c41] transition-colors"
              >
                Ir a mi inventario
              </Link>
              <Link
                href="/configuracion"
                className="inline-flex items-center justify-center rounded-xl border border-[#E8E4DC] bg-white px-4 py-2.5 text-sm font-medium text-[#1F2421] hover:bg-[#FAF8F5] transition-colors"
              >
                Ver guía
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-semibold">
                Inicia sesión o crea tu cuenta
              </h2>
              <p className="text-sm text-[#6B726E] mt-1">
                Sincroniza tu inventario, lista de compras y facturas en la nube
                para compartir con tu hogar.
              </p>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-[#C94A4A]/30 bg-[#C94A4A]/10 px-3.5 py-2.5 text-sm text-[#992F2F]">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="rounded-xl border border-[#2F5D50]/30 bg-[#2F5D50]/10 px-3.5 py-2.5 text-sm text-[#2F5D50]">
                {infoMsg}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-[#1F2421] mb-1.5"
                >
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B726E]" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] pl-10 pr-3 py-2.5 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-[#1F2421] mb-1.5"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B726E]" />
                  <input
                    id="password"
                    name="password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] pl-10 pr-3 py-2.5 text-sm focus:border-[#2F5D50] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 rounded-xl bg-[#2F5D50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#264c41] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {loading ? "Entrando..." : "Entrar"}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSignup}
                  className="flex-1 rounded-xl border border-[#E8E4DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#1F2421] hover:bg-[#FAF8F5] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Crear cuenta
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
