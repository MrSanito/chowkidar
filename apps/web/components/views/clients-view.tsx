"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  Download,
  Eye,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  SkipForward,
  Unplug,
  Upload,
  X,
} from "lucide-react";
import { ActionMenu } from "@/components/action-menu/action-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageAvatar } from "@/components/ui/page-avatar";
import { formatShortDate, getKolkataDateKey } from "@/lib/dates";
import { useComposerStore } from "@/store/composer-store";
import { usePageModalStore } from "@/store/page-modal-store";
import { useScheduleSettingsStore } from "@/store/settings-store";
import { useToastStore } from "@/store/toast-store";

interface PageRow {
  id: string;
  fbPageId: string;
  name: string;
  igUserId: string | null;
  igUsername: string | null;
  avatarUrl: string | null;
  note: string | null;
  archived: boolean;
  status: "active" | "needs_reconnect";
  totalPosts: number;
  totalPhotos: number;
  lastUploadDate: string | null;
}

export function ClientsView() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const openComposer = useComposerStore((s) => s.openComposer);
  const openPageModal = usePageModalStore((s) => s.openPageModal);
  const { defaultShareInstagram, defaultShareStory, skipClientToday, unskipClientToday } =
    useScheduleSettingsStore();

  const [q, setQ] = React.useState("");
  const [status, setStatus] = React.useState<"active" | "archived">("active");
  const [sort, setSort] = React.useState<"name" | "lastUpload">("name");
  const [syncing, setSyncing] = React.useState(false);
  const [editing, setEditing] = React.useState<PageRow | null>(null);
  const [noteDraft, setNoteDraft] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [disconnectTarget, setDisconnectTarget] = React.useState<PageRow | null>(null);

  const pagesQuery = useQuery({
    queryKey: ["pages", status, sort, q],
    queryFn: async () => {
      const params = new URLSearchParams({ status, sort });
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/pages?${params.toString()}`);
      if (!res.ok) throw new Error("Pages load nahi hue");
      return (await res.json()) as { pages: PageRow[] };
    },
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/pages/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pages"] }),
        queryClient.invalidateQueries({ queryKey: ["me"] }),
      ]);
      pushToast({ message: `Synced ${json.count} Facebook Pages` });
    } catch (err) {
      pushToast({
        message: err instanceof Error ? err.message : "Sync failed. Reconnect Facebook.",
        tone: "error",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/pages/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: noteDraft.trim() || null }),
      });
      if (!res.ok) throw new Error();
      await queryClient.invalidateQueries({ queryKey: ["pages"] });
      setEditing(null);
      pushToast({ message: "Page note updated" });
    } catch {
      pushToast({ message: "Save failed", tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async (page: PageRow) => {
    const res = await fetch(`/api/pages/${page.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived: !page.archived }),
    });
    if (!res.ok) {
      pushToast({ message: "Action failed", tone: "error" });
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["pages"] });
    pushToast({
      message: `${page.name} ${!page.archived ? "archived" : "restored to active"}`,
    });
  };

  const handleDisconnect = async () => {
    if (!disconnectTarget) return;
    const res = await fetch(`/api/pages/${disconnectTarget.id}`, { method: "DELETE" });
    if (!res.ok) {
      pushToast({ message: "Disconnect failed", tone: "error" });
      return;
    }
    setDisconnectTarget(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["pages"] }),
      queryClient.invalidateQueries({ queryKey: ["me"] }),
    ]);
    pushToast({ message: `Disconnected ${disconnectTarget.name}` });
  };

  const pages = pagesQuery.data?.pages ?? [];
  const todayKey = getKolkataDateKey(new Date());

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[var(--ink)] sm:text-[28px]">
            Pages
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--muted)] sm:text-[14px]">
            Connected Facebook Pages (click any page for live history &amp; insights)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSync()}
            className="btn-secondary flex-1 sm:flex-none"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Sync Pages"}
          </button>
          <a href="/api/auth/facebook" className="btn-primary flex-1 sm:flex-none">
            Reconnect
          </a>
        </div>
      </header>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search pages..."
            className="field-input pl-10"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:gap-3">
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => setStatus(e.target.value as "active" | "archived")}
            className="field-input w-full min-w-0 sm:w-auto sm:min-w-[130px]"
          >
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
          <select
            aria-label="Sort pages"
            value={sort}
            onChange={(e) => setSort(e.target.value as "name" | "lastUpload")}
            className="field-input w-full min-w-0 sm:w-auto sm:min-w-[155px]"
          >
            <option value="name">Sort: Name</option>
            <option value="lastUpload">Sort: Last upload</option>
          </select>
        </div>
      </div>

      {pagesQuery.isError ? (
        <div className="surface-card flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-[14px] text-[var(--muted)]">Pages load nahi ho paye.</p>
          <button type="button" onClick={() => void pagesQuery.refetch()} className="btn-secondary">
            Retry
          </button>
        </div>
      ) : pagesQuery.isLoading ? (
        <div className="surface-card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-3 text-[13px] text-[var(--muted)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
            <span>Loading pages...</span>
          </div>
          <ul className="divide-y divide-[var(--border)]">
            {[1, 2, 3].map((i) => (
              <li key={i} className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-[#E4E1D8]" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-4 w-40 animate-pulse rounded bg-[#E4E1D8]" />
                    <div className="h-3 w-56 max-w-full animate-pulse rounded bg-[#ECE9E1]" />
                  </div>
                </div>
                <div className="h-8 w-8 shrink-0 animate-pulse rounded-[8px] bg-[#ECE9E1]" />
              </li>
            ))}
          </ul>
        </div>
      ) : pages.length === 0 ? (
        <div className="surface-card flex flex-col items-center gap-3 p-10 text-center">
          <p className="text-[14px] text-[var(--muted)]">
            {q ? "Search se koi page nahi mila." : `Abhi koi ${status} page nahi hai.`}
          </p>
          {status === "active" && !q && (
            <a href="/api/auth/facebook" className="btn-primary">
              Connect Facebook Pages
            </a>
          )}
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          {(pagesQuery.isFetching || syncing) && (
            <div className="h-0.5 w-full overflow-hidden bg-[var(--accent-soft)]">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-[var(--accent)]" />
            </div>
          )}
          <ul className="divide-y divide-[var(--border)]">
            {pages.map((page) => (
              <li
                key={page.id}
                className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-[#FAF9F6]"
              >
                <button
                  type="button"
                  onClick={() => openPageModal(page.id)}
                  className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                >
                  <PageAvatar name={page.name} avatarUrl={page.avatarUrl} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[15px] font-semibold text-[var(--ink)]">
                        {page.name}
                      </span>
                      {page.igUsername && (
                        <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                          @{page.igUsername}
                        </span>
                      )}
                      {page.status === "needs_reconnect" && (
                        <span className="rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--warning)]">
                          Needs reconnect
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[13px] text-[var(--muted)]">
                      {page.totalPhotos} photos · {page.totalPosts} batches · Last:{" "}
                      {page.lastUploadDate ? formatShortDate(page.lastUploadDate) : "Never"}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1">
                  <ActionMenu
                    ariaLabel={`Actions for ${page.name}`}
                    items={[
                      {
                        label: "Upload for this page",
                        icon: <Upload className="h-4 w-4" />,
                        onSelect: () =>
                          openComposer({
                            pageId: page.id,
                            defaultShareInstagram,
                            defaultShareStory,
                          }),
                      },
                      {
                        label: "History & insights",
                        icon: <Eye className="h-4 w-4" />,
                        onSelect: () => openPageModal(page.id),
                      },
                      {
                        label: "Edit note",
                        icon: <Pencil className="h-4 w-4" />,
                        onSelect: () => {
                          setEditing(page);
                          setNoteDraft(page.note ?? "");
                        },
                      },
                      {
                        label: "Skip today",
                        icon: <SkipForward className="h-4 w-4" />,
                        disabled: page.archived,
                        disabledReason: "Archived page pe skip nahi lagta",
                        onSelect: () => {
                          skipClientToday(page.id, todayKey);
                          pushToast({
                            message: `${page.name} skipped today`,
                            onUndo: () => unskipClientToday(page.id, todayKey),
                          });
                        },
                      },
                      {
                        label: "Export history (CSV)",
                        icon: <Download className="h-4 w-4" />,
                        onSelect: () => {
                          window.location.href = `/api/pages/${page.id}/export`;
                        },
                      },
                      {
                        label: page.archived ? "Unarchive" : "Archive",
                        icon: <Archive className="h-4 w-4" />,
                        separatorBefore: true,
                        onSelect: () => void handleArchiveToggle(page),
                      },
                      {
                        label: "Disconnect Page",
                        icon: <Unplug className="h-4 w-4" />,
                        destructive: true,
                        onSelect: () => setDisconnectTarget(page),
                      },
                    ]}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Edit Note Dialog */}
      <Dialog.Root open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[14px] border border-[var(--border)] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-[18px] font-semibold">
                Note for {editing?.name}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button type="button" aria-label="Close" className="btn-ghost px-2">
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
            <form onSubmit={handleSaveNote} className="mt-4 space-y-4">
              <textarea
                rows={3}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                className="field-input py-2.5"
                placeholder="Caption preferences, posting frequency..."
              />
              <div className="flex justify-end gap-2">
                <Dialog.Close asChild>
                  <button type="button" className="btn-secondary">
                    Cancel
                  </button>
                </Dialog.Close>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Saving..." : "Save note"}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <ConfirmDialog
        open={Boolean(disconnectTarget)}
        title="Disconnect Facebook Page?"
        description={
          disconnectTarget
            ? `Remove "${disconnectTarget.name}" and its synced token? Reconnect anytime via Facebook Login.`
            : ""
        }
        confirmLabel="Disconnect"
        destructive
        onConfirm={handleDisconnect}
        onOpenChange={(open) => !open && setDisconnectTarget(null)}
      />
    </div>
  );
}
