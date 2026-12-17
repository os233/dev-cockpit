"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  Activity,
  ArrowUpRight,
  ChevronRight,
  Database,
  LayoutDashboard,
  Lock,
  Radar,
  ScrollText,
  ShieldCheck,
  Wallet,
} from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  sub: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "运行总览", sub: "Overview", icon: LayoutDashboard },
  { href: "/services", label: "服务探活", sub: "Services", icon: Radar },
  { href: "/logs", label: "任务日志", sub: "Cron & Logs", icon: ScrollText },
  { href: "/apis", label: "API 台账", sub: "Quotas", icon: Wallet },
];

const ENDPOINTS = [
  { href: "/api/health", label: "GET  /api/health" },
  { href: "/api/logs", label: "GET  /api/logs" },
  { href: "/api/overview", label: "GET  /api/overview" },
];

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="group flex min-w-0 items-center gap-3" aria-label="Dev Cockpit 首页">
      <span className="relative flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-gradient-to-br from-[#a3adff] via-[#7c8cff] to-[#5866dc] text-[#07080a] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_10px_26px_-12px_rgba(124,140,255,0.9)] transition-transform duration-200 group-hover:scale-[1.04]">
        <Activity className="size-[18px]" strokeWidth={2.6} />
        <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-[#0a0b0d] bg-ok" />
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] leading-[1.2] font-semibold tracking-[-0.022em] text-ink">
          Dev Cockpit
        </span>
        <span
          className={`mt-0.5 block font-mono text-[9.5px] tracking-[0.2em] text-faint uppercase ${compact ? "hidden sm:block" : ""}`}
        >
          Local Ops · v1.0
        </span>
      </span>
    </Link>
  );
}

function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[240px] flex-col border-r border-white/[0.07] bg-[#090a0c]/90 backdrop-blur-2xl lg:flex">
      <div className="flex h-[64px] shrink-0 items-center border-b border-white/[0.06] px-5">
        <Brand />
      </div>

      <div className="px-3 pt-4">
        <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.065] bg-white/[0.025] px-3 py-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-black/35 text-ok">
            <ShieldCheck className="size-4" strokeWidth={1.9} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="led led-ok led-xs" aria-hidden="true" />
              <span className="font-mono text-[10.5px] font-medium tracking-[0.1em] text-ink">
                LOCALHOST
              </span>
            </div>
            <div className="mt-0.5 truncate font-mono text-[10px] text-faint">
              127.0.0.1 · 仅本机可访问
            </div>
          </div>
          <Lock className="size-3.5 shrink-0 text-faint" aria-hidden="true" />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5">
        <p className="mb-2 px-2.5 font-mono text-[9.5px] tracking-[0.18em] text-faint uppercase">
          Workspace
        </p>
        <nav className="flex flex-col gap-1" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`group relative flex items-center gap-3 rounded-[10px] px-2.5 py-2.5 text-[13px] transition-colors duration-150 ${
                  active
                    ? "bg-white/[0.065] font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.045)]"
                    : "text-muted hover:bg-white/[0.035] hover:text-[#d6dae1]"
                }`}
              >
                {active ? (
                  <span
                    className="absolute top-1/2 left-0 h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent shadow-[0_0_12px_rgba(124,140,255,0.9)]"
                    aria-hidden="true"
                  />
                ) : null}
                <Icon
                  className={`size-[17px] shrink-0 transition-colors ${active ? "text-accent" : "text-faint group-hover:text-muted"}`}
                  strokeWidth={active ? 2.15 : 1.85}
                />
                <span className="flex-1 leading-none">{item.label}</span>
                <span className="font-mono text-[9.5px] tracking-[0.06em] text-faint/70 uppercase">
                  {item.sub}
                </span>
                {active ? (
                  <ChevronRight className="size-3.5 shrink-0 text-faint" aria-hidden="true" />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 border-t border-white/[0.055] px-1.5 pt-4">
          <p className="mb-1.5 px-1 font-mono text-[9.5px] tracking-[0.18em] text-faint uppercase">
            Local endpoints
          </p>
          {ENDPOINTS.map((endpoint) => (
            <a
              key={endpoint.href}
              href={endpoint.href}
              target="_blank"
              rel="noreferrer"
              className="group flex items-center justify-between rounded-lg px-1.5 py-1.5 font-mono text-[10.5px] text-faint transition-colors hover:bg-white/[0.035] hover:text-muted"
            >
              <span className="truncate">{endpoint.label}</span>
              <ArrowUpRight className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
            </a>
          ))}
        </div>
      </div>

      <div className="shrink-0 p-3">
        <div className="rounded-xl border border-white/[0.07] bg-gradient-to-b from-white/[0.04] to-transparent p-3.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[12px] font-medium text-ink">
              <span className="led led-ok led-xs" aria-hidden="true" />
              自动探活
            </span>
            <span className="font-mono text-[9px] tracking-[0.14em] text-ok uppercase">Active</span>
          </div>
          <p className="mt-1.5 text-[11px] leading-[1.6] text-muted">
            node-cron 每 60 秒检测全部服务，异常自动落库。
          </p>
          <div className="mt-3 flex items-center gap-2 border-t border-white/[0.06] pt-2.5 font-mono text-[10px] text-faint">
            <Database className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate">SQLite · data/dev-cockpit.db</span>
          </div>
        </div>
      </div>
    </aside>
  );
}

function MobileHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#08090b]/90 backdrop-blur-xl lg:hidden">
      <div className="flex h-14 items-center justify-between gap-3 px-4">
        <Brand compact />
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 font-mono text-[9.5px] tracking-[0.1em] text-muted uppercase">
          <Lock className="size-3 text-ok" aria-hidden="true" />
          Loopback
        </span>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-2.5" aria-label="移动端导航">
        {NAV_ITEMS.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs transition-colors ${
                active
                  ? "bg-white/[0.08] font-medium text-ink"
                  : "text-muted hover:bg-white/[0.04] hover:text-ink"
              }`}
            >
              <Icon className={`size-3.5 ${active ? "text-accent" : ""}`} strokeWidth={2} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen">
      <div className="bg-grid" aria-hidden="true" />
      <div
        className="bg-glow top-[-180px] left-[18%] h-[460px] w-[620px] bg-[#5868ff]/22"
        aria-hidden="true"
      />
      <div
        className="bg-glow top-[6%] right-[-140px] h-[380px] w-[460px] bg-[#1dd3b0]/10"
        aria-hidden="true"
      />

      <Sidebar />
      <MobileHeader />

      <div className="relative z-10 flex min-h-screen flex-col lg:pl-[240px]">
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 pt-6 pb-14 sm:px-6 lg:px-8 lg:pt-8 xl:px-10">
          {children}
        </main>
        <footer className="mx-auto flex w-full max-w-[1480px] flex-col items-center justify-between gap-2 px-4 pb-7 font-mono text-[10px] tracking-[0.1em] text-faint uppercase sm:flex-row sm:px-6 lg:px-8 xl:px-10">
          <span>Dev Cockpit · Local Ops Dashboard</span>
          <span className="flex items-center gap-1.5">
            <Lock className="size-3" aria-hidden="true" />
            Loopback only · data stays on this machine
          </span>
        </footer>
      </div>
    </div>
  );
}
