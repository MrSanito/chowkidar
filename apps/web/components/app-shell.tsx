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
      {/* Desktop Sidebar */}
      <aside className="hidden w-[240px] shrink-0 flex-col border-r border-[var(--border)] bg-white md:flex">
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--accent)] text-[14px] font-semibold text-white">
            C
          </div>
          <div>
            <div className="text-[15px] font-semibold leading-tight text-[var(--ink)]">
              Chowkidar
            </div>
            <div className="text-[12px] text-[var(--muted)]">
              {user ? `${user.pages.length} connected pages` : "Studio tracker"}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Main navigation">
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
                <Icon className="h-[18px] w-[18px]" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border)] p-3">
          {/* Auth Profile / Reconnect / Logout */}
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
                    className={`text-[11px] font-medium ${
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
                  className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded-[8px] border border-[var(--border)] bg-white px-2 text-[12px] font-medium text-[var(--ink)] hover:bg-[#FAF9F6]"
                >
                  <RefreshCw className="h-3 w-3" />
                  Reconnect
                </a>
                <form action="/api/auth/logout" method="POST">
                  <button
                    type="submit"
                    title="Log out"
                    aria-label="Log out"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border)] bg-white text-[var(--muted)] hover:bg-[#FAF9F6] hover:text-[var(--ink)]"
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
      <div className="flex min-h-screen flex-1 flex-col pb-24 md:pb-10">
        {/* Mobile Top Auth Bar */}
        <div className="flex items-center justify-between border-b border-[var(--border)] bg-white px-4 py-2.5 md:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[var(--accent)] text-[12px] font-semibold text-white">
              C
            </div>
            <span className="text-[14px] font-semibold text-[var(--ink)]">
              {user ? user.name : "Chowkidar"}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <a
              href="/api/auth/facebook"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-[8px] border border-[var(--border)] px-2.5 text-[12px] font-medium text-[var(--ink)]"
            >
              <RefreshCw className="h-3 w-3" />
              Reconnect
            </a>
            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                aria-label="Log out"
                className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] text-[var(--muted)]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[960px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {needsReconnect && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#FEC84B] bg-[var(--warning-soft)] px-4 py-3 text-[13px] text-[var(--warning)]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Facebook token expired ya reconnect chahiye.</span>
              </div>
              <a href="/api/auth/facebook" className="btn-secondary min-h-[34px] px-3 text-[12px]">
                Reconnect Facebook
              </a>
            </div>
          )}
          {children}
        </div>
      </div>

      {/* Mobile Floating + Upload */}
      <button
        type="button"
        onClick={handleOpenUpload}
        aria-label="Upload photos"
        className="btn-primary fixed bottom-20 right-4 z-40 rounded-full px-5 shadow-lg md:hidden"
      >
        <Plus className="h-4 w-4" />
        Upload
      </button>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[var(--border)] bg-white md:hidden"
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
              className={`flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                active ? "text-[var(--accent)]" : "text-[var(--muted)]"
              }`}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
