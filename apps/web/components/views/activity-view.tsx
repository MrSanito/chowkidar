"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Eye, Plus, Send, Trash2 } from "lucide-react";
import { ActionMenu } from "@/components/action-menu/action-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  formatRelativeDayHeading,
  formatTimeKolkata,
  getDayIndexFromKey,
  getDayShortLabel,
} from "@/lib/dates";
import { useComposerStore } from "@/store/composer-store";
import { usePageModalStore } from "@/store/page-modal-store";
import { useScheduleSettingsStore } from "@/store/settings-store";
import { useToastStore } from "@/store/toast-store";

interface ActivityEntry {
  id: string;
  pageId: string;
  pageName: string;
  caption: string;
  album: string;
  takenOn: string;
  status: string;
  createdAt: string;
  photoCount: number;
  thumbs: string[];
  channels: Array<{ channel: string; status: string }>;
}

interface ActivityGroup {
  dateKey: string;
  totalPhotos: number;
  pageCount: number;
  entries: ActivityEntry[];
}

export function ActivityView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const openComposer = useComposerStore((s) => s.openComposer);
  const openPageModal = usePageModalStore((s) => s.openPageModal);
  const { uploadDays, defaultShareInstagram, defaultShareStory } = useScheduleSettingsStore();

  const [pageFilter, setPageFilter] = React.useState("");
  const [days, setDays] = React.useState("7");
  const [deleteTarget, setDeleteTarget] = React.useState<ActivityEntry | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const pagesQuery = useQuery({
    queryKey: ["pages", "all"],
    queryFn: async () => {
      const res = await fetch("/api/pages?status=all");
      if (!res.ok) throw new Error("Pages load nahi hue");
      return (await res.json()) as { pages: Array<{ id: string; name: string }> };
    },
  });

  const activityQuery = useQuery({
    queryKey: ["activity", pageFilter, days],
    queryFn: async () => {
      const params = new URLSearchParams({ days });
      if (pageFilter) params.set("pageId", pageFilter);
      const res = await fetch(`/api/activity?${params.toString()}`);
      if (!res.ok) throw new Error("Activity load nahi hui");
      return (await res.json()) as { groups: ActivityGroup[] };
    },
  });

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/posts/${deleteTarget.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      const deletedId = deleteTarget.id;
      const pageName = deleteTarget.pageName;
      setDeleteTarget(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["activity"] }),
        queryClient.invalidateQueries({ queryKey: ["posts"] }),
        queryClient.invalidateQueries({ queryKey: ["pages"] }),
      ]);
      pushToast({
        message: `Deleted batch for ${pageName}`,
        onUndo: async () => {
          await fetch(`/api/posts/${deletedId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ restore: true }),
          });
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["activity"] }),
            queryClient.invalidateQueries({ queryKey: ["posts"] }),
          ]);
        },
      });
    } catch {
      pushToast({ message: "Delete nahi ho saka", tone: "error" });
    } finally {
      setDeleting(false);
    }
  };

  const handleShareChannel = async (
    entry: ActivityEntry,
    channel: "facebook" | "instagram" | "story"
  ) => {
    const res = await fetch(`/api/posts/${entry.id}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel }),
    });
    const json = await res.json();
    if (!res.ok || !json.result?.ok) {
      pushToast({ message: json.result?.error || "Publish failed", tone: "error" });
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["activity"] });
    pushToast({ message: `Shared to ${channel} (${json.mode} mode)` });
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-[24px] font-semibold tracking-tight text-[var(--ink)] sm:text-[28px]">
          Activity
        </h1>
        <button
          type="button"
          onClick={() => openComposer({ defaultShareInstagram, defaultShareStory })}
          className="btn-primary hidden shrink-0 md:inline-flex"
        >
          <Plus className="h-4 w-4" />
          Upload
        </button>
      </header>

      <div className="grid grid-cols-2 gap-2.5 sm:flex sm:gap-3">
        <select
          aria-label="Filter by page"
          value={pageFilter}
          onChange={(e) => setPageFilter(e.target.value)}
          className="field-input w-full min-w-0 sm:w-auto sm:min-w-[180px]"
        >
          <option value="">Sab pages</option>
          {(pagesQuery.data?.pages ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by date range"
          value={days}
          onChange={(e) => setDays(e.target.value)}
          className="field-input w-full min-w-0 sm:w-auto sm:min-w-[160px]"
        >
          <option value="1">Today</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>
      </div>

      {activityQuery.isError ? (
        <div className="surface-card flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-[14px] text-[var(--muted)]">Activity load nahi ho payi.</p>
          <button
            type="button"
            onClick={() => void activityQuery.refetch()}
            className="btn-secondary"
          >
            Retry
          </button>
        </div>
      ) : activityQuery.isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card h-[92px] animate-pulse bg-white/60" />
          ))}
        </div>
      ) : (
        <div className="space-y-7">
          {(activityQuery.data?.groups ?? []).map((group) => {
            const dayIdx = getDayIndexFromKey(group.dateKey);
            const isUploadDay = uploadDays.includes(dayIdx);
            const dayLabel = getDayShortLabel(dayIdx);

            if (group.entries.length === 0 && isUploadDay && Number(days) > 7) {
              return null;
            }

            return (
              <section key={group.dateKey} className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-[15px] font-semibold text-[var(--ink)]">
                    {formatRelativeDayHeading(group.dateKey)}
                  </h2>
                  <span className="text-[13px] text-[var(--muted)]">
                    {!isUploadDay && group.entries.length === 0
                      ? "Off day"
                      : `${group.totalPhotos} photos, ${group.pageCount} ${
                          group.pageCount === 1 ? "page" : "pages"
                        }`}
                  </span>
                </div>

                {group.entries.length === 0 ? (
                  <div className="rounded-[12px] border border-dashed border-[var(--border-strong)] bg-white/50 px-5 py-4 text-[14px] text-[var(--muted)]">
                    {!isUploadDay
                      ? `Koi upload nahi. Upload days mein ${dayLabel} nahi hai.`
                      : "Koi upload nahi."}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {group.entries.map((entry) => {
                      const extra = Math.max(0, entry.photoCount - 3);
                      const fbPosted = entry.channels.some(
                        (c) => c.channel === "facebook" && c.status === "posted"
                      );
                      return (
                        <article
                          key={entry.id}
                          className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4"
                        >
                          <div className="w-[74px] shrink-0 text-[13px] text-[var(--muted)] sm:text-right">
                            {formatTimeKolkata(entry.createdAt)}
                          </div>

                          <div className="surface-card flex flex-1 flex-col gap-3 px-4 py-3.5 transition hover:border-[var(--border-strong)] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-4">
                            <div className="flex min-w-0 flex-1 items-start justify-between gap-2 sm:items-center">
                              <div className="min-w-0 flex-1">
                                <p className="text-[14px] text-[var(--ink)] sm:text-[15px]">
                                  <Link href={`/posts/${entry.id}`} className="font-semibold hover:underline">
                                    {entry.photoCount} photos
                                  </Link>{" "}
                                  uploaded for{" "}
                                  <button
                                    type="button"
                                    onClick={() => openPageModal(entry.pageId)}
                                    className="font-semibold hover:text-[var(--accent)] hover:underline"
                                  >
                                    {entry.pageName}
                                  </button>
                                </p>
                                <Link href={`/posts/${entry.id}`} className="block">
                                  {entry.caption && (
                                    <p className="mt-1 truncate text-[13px] text-[var(--muted)]">
                                      {entry.caption}
                                    </p>
                                  )}
                                  {entry.album && (
                                    <p className="mt-0.5 truncate text-[12px] text-[var(--muted)]">
                                      Album: {entry.album}
                                    </p>
                                  )}
                                </Link>
                              </div>

                              <div className="sm:hidden">
                                <ActionMenu
                                  ariaLabel={`Actions for ${entry.pageName} batch`}
                                  items={[
                                    {
                                      label: "View details",
                                      icon: <Eye className="h-4 w-4" />,
                                      onSelect: () => router.push(`/posts/${entry.id}`),
                                    },
                                    {
                                      label: "Copy caption",
                                      icon: <Copy className="h-4 w-4" />,
                                      disabled: !entry.caption,
                                      disabledReason: "Caption empty hai",
                                      onSelect: () => {
                                        void navigator.clipboard.writeText(entry.caption);
                                        pushToast({ message: "Caption copied" });
                                      },
                                    },
                                    {
                                      label: fbPosted ? "Re-post to Facebook" : "Post to Facebook",
                                      icon: <Send className="h-4 w-4" />,
                                      onSelect: () => void handleShareChannel(entry, "facebook"),
                                    },
                                    {
                                      label: "Share to Instagram",
                                      icon: <Send className="h-4 w-4" />,
                                      onSelect: () => void handleShareChannel(entry, "instagram"),
                                    },
                                    {
                                      label: "Share to story",
                                      icon: <Send className="h-4 w-4" />,
                                      onSelect: () => void handleShareChannel(entry, "story"),
                                    },
                                    {
                                      label: "Delete batch",
                                      icon: <Trash2 className="h-4 w-4" />,
                                      destructive: true,
                                      separatorBefore: true,
                                      onSelect: () => setDeleteTarget(entry),
                                    },
                                  ]}
                                />
                              </div>
                            </div>

                            {entry.thumbs.length > 0 && (
                              <div className="flex shrink-0 items-center gap-1.5">
                                {entry.thumbs.map((url, idx) => (
                                  <img
                                    key={`${entry.id}-t-${idx}`}
                                    src={url}
                                    alt=""
                                    className="h-[44px] w-[44px] shrink-0 rounded-[8px] border border-[var(--border)] object-cover sm:h-[46px] sm:w-[46px]"
                                  />
                                ))}
                                {extra > 0 && (
                                  <div className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[8px] bg-[#EFECE4] text-[13px] font-medium text-[var(--ink)] sm:h-[46px] sm:w-[46px]">
                                    +{extra}
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="hidden sm:block">
                              <ActionMenu
                                ariaLabel={`Actions for ${entry.pageName} batch`}
                                items={[
                                  {
                                    label: "View details",
                                    icon: <Eye className="h-4 w-4" />,
                                    onSelect: () => router.push(`/posts/${entry.id}`),
                                  },
                                  {
                                    label: "Copy caption",
                                    icon: <Copy className="h-4 w-4" />,
                                    disabled: !entry.caption,
                                    disabledReason: "Caption empty hai",
                                    onSelect: () => {
                                      void navigator.clipboard.writeText(entry.caption);
                                      pushToast({ message: "Caption copied" });
                                    },
                                  },
                                  {
                                    label: fbPosted ? "Re-post to Facebook" : "Post to Facebook",
                                    icon: <Send className="h-4 w-4" />,
                                    onSelect: () => void handleShareChannel(entry, "facebook"),
                                  },
                                  {
                                    label: "Share to Instagram",
                                    icon: <Send className="h-4 w-4" />,
                                    onSelect: () => void handleShareChannel(entry, "instagram"),
                                  },
                                  {
                                    label: "Share to story",
                                    icon: <Send className="h-4 w-4" />,
                                    onSelect: () => void handleShareChannel(entry, "story"),
                                  },
                                  {
                                    label: "Delete batch",
                                    icon: <Trash2 className="h-4 w-4" />,
                                    destructive: true,
                                    separatorBefore: true,
                                    onSelect: () => setDeleteTarget(entry),
                                  },
                                ]}
                              />
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete upload batch?"
        description={
          deleteTarget
            ? `Delete ${deleteTarget.photoCount} photos uploaded for ${deleteTarget.pageName}? You can undo within 10 seconds.`
            : ""
        }
        confirmLabel="Delete batch"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      />
    </div>
  );
}
