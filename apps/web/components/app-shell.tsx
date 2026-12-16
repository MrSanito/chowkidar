"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  CalendarCheck2,
  Flag,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
} from "lucide-react";
import { getInitial } from "@/lib/dates";
import { useComposerStore } from "@/store/composer-store";
import { useScheduleSettingsStore } from "@/store/settings-store";

const NAV_ITEMS = [
  { href: "/dashboard", match: ["/dashboard", "/"], label: "Today", icon: CalendarCheck2 },
  { href: "/clients", match: ["/clients"], label: "Pages", icon: Flag },
  { href: "/activity", match: ["/activity", "/posts"], label: "Activity", icon: Activity },
  { href: "/settings", match: ["/settings"], label: "Settings", icon: Settings },
] as const;

interface MeResponse {
  user: {
    id: string;
    name: string;
    tokenStatus: "active" | "invalid";
    pages: Array<{ id: string; name: string; status: "active" | "needs_reconnect" }>;
  };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const openComposer = useComposerStore((s) => s.openComposer);
  const { defaultShareInstagram, defaultShareStory } = useScheduleSettingsStore();

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/me");
      if (!res.ok) throw new Error("Unauthorized");
      return (await res.json()) as MeResponse;
    },
    staleTime: 60_000,
  });

  const user = meQuery.data?.user ?? null;
  const needsReconnect =
    user?.tokenStatus === "invalid" ||
    (user?.pages ?? []).some((p) => p.status === "needs_reconnect");

  const handleOpenUpload = () => {
    openComposer({ defaultShareInstagram, defaultShareStory });
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] md:flex">
      {/* Sticky Desktop Sidebar */}
      <aside className="hidden w-[248px] shrink-0 flex-col border-r border-[var(--border)] bg-white md:sticky md:top-0 md:flex md:h-screen">
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-5 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent)] text-[14px] font-semibold text-white">
            C
          </div>
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold leading-tight text-[var(--ink)]">
              Chowkidar
            </div>
            <div className="truncate text-[12px] text-[var(--muted)]">
              {user ? `${user.pages.length} connected pages` : "Studio tracker"}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.match.some((m) =>
              m === "/" ? pathname === "/" : pathname === m || pathname.startsWith(`${m}/`)
            );
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[44px] items-center gap-3 rounded-[10px] px-3 text-[14px] font-medium transition ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--ink)]"
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Bottom Auth Card (no upload button in sidebar) */}
        <div className="border-t border-[var(--border)] p-3">
          {meQuery.isLoading ? (
            <div className="h-[88px] animate-pulse rounded-[12px] border border-[var(--border)] bg-[var(--bg)]/70" />
          ) : user ? (
            <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg)]/70 p-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[12px] font-semibold text-white">
                  {getInitial(user.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium text-[var(--ink)]">
                    {user.name}
                  </div>
                  <div
                    className={`truncate text-[11px] font-medium ${
                      needsReconnect ? "text-[var(--warning)]" : "text-[var(--accent)]"
                    }`}
                  >
                    {needsReconnect ? "Reconnect needed" : "Facebook connected"}
                  </div>
                </div>
              </div>
              <div className="mt-2.5 flex items-center gap-1.5">
                <a
                  href="/api/auth/facebook"
                  className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-[8px] border border-[var(--border)] bg-white px-2 text-[12px] font-medium text-[var(--ink)] transition hover:bg-[#FAF9F6]"
                >
                  <RefreshCw className="h-3 w-3 shrink-0" />
                  Reconnect
                </a>
                <form action="/api/auth/logout" method="POST">
                  <button
                    type="submit"
                    title="Log out"
                    aria-label="Log out"
                    className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-white text-[var(--muted)] transition hover:bg-[#FAF9F6] hover:text-[var(--ink)]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            </div>
          ) : null}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-10">
        {/* Sticky Mobile Top Auth Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--border)] bg-white/95 px-4 py-2.5 backdrop-blur-sm md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--accent)] text-[13px] font-semibold text-white">
              C
            </div>
            <span className="truncate text-[14px] font-semibold text-[var(--ink)]">
              {user ? user.name : "Chowkidar"}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <a
              href="/api/auth/facebook"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-white px-2.5 text-[12px] font-medium text-[var(--ink)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden min-[380px]:inline">Reconnect</span>
            </a>
            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                aria-label="Log out"
                className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-white text-[var(--muted)]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1040px] flex-1 px-4 py-5 sm:px-6 sm:py-7 lg:px-10 lg:py-9">
          {needsReconnect && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#FEC84B] bg-[var(--warning-soft)] px-4 py-3 text-[13px] text-[var(--warning)]">
              <div className="flex min-w-0 items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Facebook token expired ya reconnect chahiye.</span>
              </div>
              <a href="/api/auth/facebook" className="btn-secondary min-h-[36px] px-3 text-[12px]">
                Reconnect Facebook
              </a>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile Floating + Upload (above bottom bar with safe area) */}
      <button
        type="button"
        onClick={handleOpenUpload}
        aria-label="Upload photos"
        className="btn-primary fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 rounded-full px-5 shadow-[0_6px_20px_rgba(31,95,74,0.3)] md:hidden"
      >
        <Plus className="h-4 w-4" />
        Upload
      </button>

      {/* Mobile Bottom Tab Bar (with safe area) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[var(--border)] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.match.some((m) =>
            m === "/" ? pathname === "/" : pathname === m || pathname.startsWith(`${m}/`)
          );
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition ${
                active ? "text-[var(--accent)]" : "text-[var(--muted)]"
              }`}
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                  active ? "bg-[var(--accent-soft)]" : ""
                }`}
              >
                <Icon className="h-[19px] w-[19px]" />
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
