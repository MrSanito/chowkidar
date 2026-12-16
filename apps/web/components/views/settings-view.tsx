"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, RefreshCw, Unplug } from "lucide-react";
import { ActionMenu } from "@/components/action-menu/action-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageAvatar } from "@/components/ui/page-avatar";
import { Switch } from "@/components/ui/switch";
import {
  WEEK_DAYS_MON_FIRST,
  getDayShortLabel,
  renderCaptionTemplate,
} from "@/lib/dates";
import { useScheduleSettingsStore } from "@/store/settings-store";
import { useToastStore } from "@/store/toast-store";

interface PageRow {
  id: string;
  fbPageId: string;
  name: string;
  igUserId: string | null;
  igUsername: string | null;
  avatarUrl: string | null;
  status: "active" | "needs_reconnect";
}

export function SettingsView() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const {
    uploadDays,
    reminderEnabled,
    reminderTime,
    allowOffDayUploads,
    defaultShareInstagram,
    defaultShareStory,
    captionTemplate,
    selectedPageId,
    toggleUploadDay,
    setReminderEnabled,
    setReminderTime,
    setAllowOffDayUploads,
    setDefaultShareInstagram,
    setDefaultShareStory,
    setCaptionTemplate,
    setSelectedPageId,
  } = useScheduleSettingsStore();

  const [disconnectPage, setDisconnectPage] = React.useState<PageRow | null>(null);
  const [syncing, setSyncing] = React.useState(false);

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/me");
      if (!res.ok) throw new Error("Profile load nahi hua");
      return (await res.json()) as {
        user: { name: string; pages: PageRow[] };
      };
    },
  });

  const pages = meQuery.data?.user.pages ?? [];
  const activePage = pages.find((p) => p.id === selectedPageId) ?? pages[0] ?? null;

  const offDayLabels = WEEK_DAYS_MON_FIRST.filter((d) => !uploadDays.includes(d.index))
    .map((d) => getDayShortLabel(d.index))
    .join(", ");

  const savedToast = (msg: string) => pushToast({ message: msg, durationMs: 2200 });

  const handleSyncPages = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/pages/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed");
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      pushToast({ message: `Synced ${json.count} connected pages` });
    } catch (err) {
      pushToast({
        message: err instanceof Error ? err.message : "Sync failed",
        tone: "error",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (!disconnectPage) return;
    const res = await fetch(`/api/pages/${disconnectPage.id}`, { method: "DELETE" });
    if (!res.ok) {
      pushToast({ message: "Disconnect nahi ho saka", tone: "error" });
      return;
    }
    if (selectedPageId === disconnectPage.id) {
      setSelectedPageId(null);
    }
    setDisconnectPage(null);
    await queryClient.invalidateQueries({ queryKey: ["me"] });
    pushToast({ message: "Facebook Page disconnected" });
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-[24px] font-semibold tracking-tight text-[var(--ink)] sm:text-[28px]">
          Settings
        </h1>
        <form action="/api/auth/logout" method="POST">
          <button type="submit" className="btn-ghost text-[var(--muted)]">
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </form>
      </header>

      {/* Upload Schedule (stored in browser localStorage as requested) */}
      <section className="surface-card p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">Upload schedule</h2>
            <p className="mt-1 text-[14px] text-[var(--muted)]">
              Kaunse din upload karte ho? Sirf in dino pe &quot;Baaki hai&quot; list aur reminder
              chalega.
            </p>
          </div>
          <span className="rounded-full bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)]">
            Saved in browser
          </span>
        </div>

        {/* 7 day toggle buttons (Mon..Sun) */}
        <div className="mt-5 grid grid-cols-4 gap-2 sm:grid-cols-7">
          {WEEK_DAYS_MON_FIRST.map((day) => {
            const active = uploadDays.includes(day.index);
            return (
              <button
                key={day.index}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  toggleUploadDay(day.index);
                  savedToast("Upload schedule updated");
                }}
                className={`min-h-[46px] rounded-[10px] border text-[14px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                    : "border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[#FAF9F6]"
                }`}
              >
                {day.label}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-[13px] text-[var(--muted)]">{uploadDays.length} din / week</p>

        {/* Reminder row */}
        <div className="mt-5 flex flex-col gap-3 border-t border-[var(--border)] pt-5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div>
            <div className="text-[15px] font-medium text-[var(--ink)]">Reminder</div>
            <div className="text-[13px] text-[var(--muted)]">
              Upload day pe, agar koi page baaki ho
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <input
              type="time"
              aria-label="Reminder time"
              value={reminderTime}
              onChange={(e) => {
                setReminderTime(e.target.value);
                savedToast("Reminder time saved");
              }}
              className="field-input w-[132px]"
            />
            <Switch
              label="Enable reminder"
              checked={reminderEnabled}
              onCheckedChange={(val) => {
                setReminderEnabled(val);
                savedToast(val ? "Reminder on" : "Reminder off");
              }}
            />
          </div>
        </div>

        {/* Off-day uploads row */}
        <div className="mt-5 flex items-center justify-between gap-4 border-t border-[var(--border)] pt-5">
          <div>
            <div className="text-[15px] font-medium text-[var(--ink)]">
              Off-day pe bhi upload allow karo
            </div>
            <div className="text-[13px] text-[var(--muted)]">
              {offDayLabels
                ? `${offDayLabels} pe bhi + Upload chalega`
                : "Saare din upload days hain"}
            </div>
          </div>
          <Switch
            label="Allow off-day uploads"
            checked={allowOffDayUploads}
            onCheckedChange={(val) => {
              setAllowOffDayUploads(val);
              savedToast(val ? "Off-day uploads allowed" : "Off-day uploads paused");
            }}
          />
        </div>
      </section>

      {/* Facebook Page and Instagram (matches screenshot 4) */}
      <section className="surface-card p-4 sm:p-6">
        <h2 className="text-[18px] font-semibold text-[var(--ink)]">
          Facebook Page and Instagram
        </h2>

        <div className="mt-5 flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <PageAvatar
              name={activePage?.name ?? "F"}
              avatarUrl={activePage?.avatarUrl}
              sizeClass="h-12 w-12"
              textClass="text-[17px]"
            />
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold text-[var(--ink)]">
                {activePage ? activePage.name : "No Facebook Page connected"}
              </div>
              <div className="text-[13px] text-[var(--muted)]">
                {activePage
                  ? activePage.status === "active"
                    ? "Facebook Page connected, post aur schedule kar sakte ho"
                    : "Reconnect required — token expired"
                  : "Reconnect karo to sync your Pages"}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2">
            <a href="/api/auth/facebook" className="btn-secondary">
              Reconnect
            </a>
            <ActionMenu
              ariaLabel="Facebook Page options"
              items={[
                {
                  label: syncing ? "Syncing pages..." : "Sync Pages from Meta",
                  icon: <RefreshCw className="h-4 w-4" />,
                  disabled: syncing,
                  onSelect: () => void handleSyncPages(),
                },
                ...pages
                  .filter((p) => p.id !== activePage?.id)
                  .map((p) => ({
                    label: `Switch to ${p.name}`,
                    onSelect: () => {
                      setSelectedPageId(p.id);
                      savedToast(`Switched active page to ${p.name}`);
                    },
                  })),
                {
                  label: "Disconnect Page",
                  icon: <Unplug className="h-4 w-4" />,
                  destructive: true,
                  disabled: !activePage,
                  disabledReason: "Koi page connected nahi hai",
                  separatorBefore: true,
                  onSelect: () => activePage && setDisconnectPage(activePage),
                },
              ]}
            />
          </div>
        </div>

        {/* Instagram default share */}
        <div className="mt-5 flex items-center justify-between gap-4 border-t border-[var(--border)] pt-5">
          <div>
            <div className="text-[15px] font-medium text-[var(--ink)]">
              Instagram by default share karo
            </div>
            <div className="text-[13px] text-[var(--muted)]">
              {activePage?.igUsername
                ? `Linked: @${activePage.igUsername}`
                : activePage?.igUserId
                  ? `Linked ID: ${activePage.igUserId}`
                  : "Not linked"}
            </div>
          </div>
          <Switch
            label="Share to Instagram by default"
            checked={defaultShareInstagram}
            onCheckedChange={(val) => {
              setDefaultShareInstagram(val);
              savedToast(val ? "Instagram default ON" : "Instagram default OFF");
            }}
          />
        </div>

        {/* Story default share */}
        <div className="mt-5 flex items-center justify-between gap-4 border-t border-[var(--border)] pt-5">
          <div>
            <div className="text-[15px] font-medium text-[var(--ink)]">
              Story pe by default share karo
            </div>
            <div className="text-[13px] text-[var(--muted)]">Photo story ke roop mein</div>
          </div>
          <Switch
            label="Share to story by default"
            checked={defaultShareStory}
            onCheckedChange={(val) => {
              setDefaultShareStory(val);
              savedToast(val ? "Story default ON" : "Story default OFF");
            }}
          />
        </div>

        {/* Caption template */}
        <div className="mt-5 border-t border-[var(--border)] pt-5">
          <label
            htmlFor="caption-template"
            className="mb-2 block text-[14px] font-medium text-[var(--ink)]"
          >
            Default caption template
          </label>
          <input
            id="caption-template"
            type="text"
            value={captionTemplate}
            onChange={(e) => setCaptionTemplate(e.target.value)}
            onBlur={() => savedToast("Caption template saved")}
            className="field-input"
            placeholder="{client} ke liye photos, {date}"
          />
          <p className="mt-2 text-[12px] text-[var(--muted)]">
            Live example:{" "}
            <span className="font-medium text-[var(--ink)]">
              {renderCaptionTemplate(captionTemplate, activePage?.name ?? "Your Page")}
            </span>
          </p>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(disconnectPage)}
        title="Disconnect Facebook Page?"
        description={
          disconnectPage
            ? `Remove "${disconnectPage.name}" from this app? You can reconnect anytime via Facebook Login.`
            : ""
        }
        confirmLabel="Disconnect"
        destructive
        onConfirm={handleDisconnect}
        onOpenChange={(open) => !open && setDisconnectPage(null)}
      />
    </div>
  );
}
