"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Camera,
  Cloud,
  HardDrive,
  Home,
  Package,
  ReceiptText,
  Settings,
  ShoppingBasket,
} from "lucide-react";
import { useNido } from "@/lib/data/provider";
import { needsToBuy } from "@/lib/types";

function NidoLogo() {
  return (
    <svg
      viewBox="0 0 40 40"
      className="h-9 w-9 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="12" fill="#2F5D50" />
      <path
        d="M10 21.5C10 27 14.477 31.5 20 31.5C25.523 31.5 30 27 30 21.5"
        stroke="#FAF8F5"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M12.5 24C15.5 26 24.5 26 27.5 24"
        stroke="#E8B87D"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M20 8.5C16 11 14 15 15 19C17.8 18.4 20 16.2 20 13C20 16.2 22.2 18.4 25 19C26 15 24 11 20 8.5Z"
        fill="#FAF8F5"
      />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state, mode } = useNido();

  const toBuyCount = useMemo(
    () => state.inventory.filter((item) => needsToBuy(item)).length,
    [state.inventory]
  );

  if (pathname === "/login" || pathname === "/login/") {
    return <>{children}</>;
  }

  const navItems = [
    { href: "/", label: "Inicio", icon: Home },
    { href: "/inventario", label: "Inventario", icon: Package },
    {
      href: "/compras",
      label: "Por comprar",
      icon: ShoppingBasket,
      badge: toBuyCount,
    },
    {
      href: "/escanear",
      label: "Escanear factura",
      icon: Camera,
      highlight: true,
    },
    { href: "/facturas", label: "Facturas y Precios", icon: ReceiptText },
    { href: "/configuracion", label: "Hogar y Cuenta", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F2421] flex flex-col md:flex-row">
      {/* Sidebar escritorio */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-[#E8E4DC] bg-white z-30">
        <div className="p-5 border-b border-[#E8E4DC]">
          <Link href="/" className="flex items-center gap-3">
            <NidoLogo />
            <div className="min-w-0">
              <div className="text-lg font-bold tracking-tight text-[#1F2421]">
                Nido
              </div>
              <div className="text-xs text-[#6B726E] truncate">
                {state.household.name}
              </div>
            </div>
          </Link>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;

            if (item.highlight) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`mt-2 mb-2 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                    active
                      ? "bg-[#244A3F] text-white shadow-sm"
                      : "bg-[#2F5D50] text-white hover:bg-[#264c41] shadow-xs"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#2F5D50]/10 text-[#2F5D50] font-semibold"
                    : "text-[#4A524D] hover:bg-[#FAF8F5] hover:text-[#1F2421]"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#D97736] px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E8E4DC]">
          {mode === "supabase" ? (
            <Link
              href="/configuracion"
              className="flex items-center gap-2.5 rounded-xl bg-[#EAF5EE] px-3 py-2 text-xs font-medium text-[#25573D] hover:bg-[#dff0e5] transition-colors"
            >
              <Cloud className="h-4 w-4 shrink-0" />
              <span className="truncate">Sincronizado con Supabase</span>
            </Link>
          ) : mode === "auth_required" ? (
            <Link
              href="/login"
              className="flex items-center justify-between rounded-xl bg-[#FEF3E7] px-3 py-2 text-xs font-semibold text-[#9C4E1B] hover:bg-[#fde8d2] transition-colors"
            >
              <span>Inicia sesión para sincronizar</span>
              <span>→</span>
            </Link>
          ) : (
            <Link
              href="/configuracion"
              className="flex items-center gap-2.5 rounded-xl bg-[#FAF8F5] border border-[#E8E4DC] px-3 py-2 text-xs font-medium text-[#5A625D] hover:bg-[#F2EFE9] transition-colors"
            >
              <HardDrive className="h-4 w-4 shrink-0 text-[#2F5D50]" />
              <div className="min-w-0">
                <div className="font-semibold text-[#1F2421]">Modo Local</div>
                <div className="truncate text-[11px] text-[#6B726E]">
                  Conectar Supabase →
                </div>
              </div>
            </Link>
          )}
        </div>
      </aside>

      {/* Cabecera móvil */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-[#E8E4DC] bg-white/95 backdrop-blur px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <NidoLogo />
          <div>
            <div className="text-base font-bold leading-none">Nido</div>
            <div className="text-[11px] text-[#6B726E] mt-0.5">
              {state.household.name}
            </div>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          {mode === "supabase" ? (
            <Link
              href="/configuracion"
              className="inline-flex items-center gap-1 rounded-full bg-[#EAF5EE] px-2.5 py-1 text-[11px] font-medium text-[#25573D]"
            >
              <Cloud className="h-3 w-3" />
              Nube
            </Link>
          ) : mode === "auth_required" ? (
            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-full bg-[#FEF3E7] px-2.5 py-1 text-[11px] font-semibold text-[#9C4E1B]"
            >
              Entrar
            </Link>
          ) : (
            <Link
              href="/configuracion"
              className="inline-flex items-center gap-1 rounded-full border border-[#E8E4DC] bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-medium text-[#5A625D]"
            >
              <HardDrive className="h-3 w-3 text-[#2F5D50]" />
              Local
            </Link>
          )}
          <Link
            href="/configuracion"
            className="p-2 rounded-xl text-[#4A524D] hover:bg-[#FAF8F5]"
            aria-label="Configuración"
          >
            <Settings className="h-5 w-5" />
          </Link>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="flex-1 md:pl-64 pb-24 md:pb-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </div>
      </main>

      {/* Navegación inferior móvil */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#E8E4DC] bg-white/95 backdrop-blur px-2 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 items-center h-16">
          <Link
            href="/"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              pathname === "/" ? "text-[#2F5D50]" : "text-[#6B726E]"
            }`}
          >
            <Home className="h-5 w-5" />
            <span>Inicio</span>
          </Link>

          <Link
            href="/inventario"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              pathname.startsWith("/inventario")
                ? "text-[#2F5D50]"
                : "text-[#6B726E]"
            }`}
          >
            <Package className="h-5 w-5" />
            <span>Inventario</span>
          </Link>

          <Link
            href="/escanear"
            className="flex flex-col items-center justify-center -mt-4"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2F5D50] text-white shadow-md">
              <Camera className="h-5 w-5" />
            </span>
            <span className="mt-1 text-[11px] font-semibold text-[#2F5D50]">
              Escanear
            </span>
          </Link>

          <Link
            href="/compras"
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              pathname.startsWith("/compras")
                ? "text-[#2F5D50]"
                : "text-[#6B726E]"
            }`}
          >
            <div className="relative">
              <ShoppingBasket className="h-5 w-5" />
              {toBuyCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-4 h-4 items-center justify-center rounded-full bg-[#D97736] px-1 text-[10px] font-bold text-white tabular-nums">
                  {toBuyCount}
                </span>
              )}
            </div>
            <span>Comprar</span>
          </Link>

          <Link
            href="/facturas"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              pathname.startsWith("/facturas")
                ? "text-[#2F5D50]"
                : "text-[#6B726E]"
            }`}
          >
            <ReceiptText className="h-5 w-5" />
            <span>Facturas</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
