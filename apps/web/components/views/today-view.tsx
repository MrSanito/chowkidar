"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Clock,
  Copy,
  Eye,
  Flag,
  Plus,
  SkipForward,
  Trash2,
  Upload,
} from "lucide-react";
import { ActionMenu } from "@/components/action-menu/action-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageAvatar } from "@/components/ui/page-avatar";
import {
  formatLongDate,
  formatShortDate,
  formatTimeKolkata,
  getDayIndexFromKey,
  getKolkataDateKey,
} from "@/lib/dates";
import { useComposerStore } from "@/store/composer-store";
import { usePageModalStore } from "@/store/page-modal-store";
import { useScheduleSettingsStore } from "@/store/settings-store";
import { useToastStore } from "@/store/toast-store";

interface PageRow {
  id: string;
  name: string;
  avatarUrl: string | null;
  status: "active" | "needs_reconnect";
  archived: boolean;
  totalPhotos: number;
  lastUploadDate: string | null;
}

interface PostRow {
  id: string;
  pageId: string;
  pageName: string;
  caption: string;
  album: string;
  takenOn: string;
  status: string;
  createdAt: string;
  photoCount: number;
}

export function TodayView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const openComposer = useComposerStore((s) => s.openComposer);
  const openPageModal = usePageModalStore((s) => s.openPageModal);
  const {
    uploadDays,
    allowOffDayUploads,
    defaultShareInstagram,
    defaultShareStory,
    skippedByDate,
    snoozedUntilByClient,
    skipClientToday,
    unskipClientToday,
    snoozeClient,
    hydrated,
  } = useScheduleSettingsStore();

  const [deletePostTarget, setDeletePostTarget] = React.useState<PostRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const todayKey = getKolkataDateKey(new Date());
  const todayDayIndex = getDayIndexFromKey(todayKey);
  const isUploadDay = uploadDays.includes(todayDayIndex);
  const skippedIds = hydrated ? (skippedByDate[todayKey] ?? []) : [];

  const pagesQuery = useQuery({
    queryKey: ["pages", "active"],
    queryFn: async () => {
      const res = await fetch("/api/pages?status=active");
      if (!res.ok) throw new Error("Pages load nahi hue");
      return (await res.json()) as { pages: PageRow[] };
    },
  });

  const postsQuery = useQuery({
    queryKey: ["posts", "today", todayKey],
    queryFn: async () => {
      const res = await fetch(`/api/posts?date=${todayKey}`);
      if (!res.ok) throw new Error("Today's uploads load nahi hue");
      return (await res.json()) as { posts: PostRow[] };
    },
  });

  const activePages = pagesQuery.data?.pages ?? [];
  const todayPosts = postsQuery.data?.posts ?? [];
  const donePageIds = new Set(todayPosts.map((p) => p.pageId));
  const totalPhotosToday = todayPosts.reduce((sum, p) => sum + p.photoCount, 0);

  const expectedPages =
    isUploadDay || allowOffDayUploads
      ? activePages.filter((p) => !skippedIds.includes(p.id))
      : [];

  const doneCount = expectedPages.filter((p) => donePageIds.has(p.id)).length;
  const pendingPages = expectedPages.filter((p) => {
    if (donePageIds.has(p.id)) return false;
    const snoozedUntil = hydrated ? (snoozedUntilByClient[p.id] ?? 0) : 0;
    return snoozedUntil <= Date.now();
  });

  const progressPct =
    expectedPages.length > 0 ? Math.min(100, Math.round((doneCount / expectedPages.length) * 100)) : 0;

  const isLoading = pagesQuery.isLoading || postsQuery.isLoading;
  const isError = pagesQuery.isError || postsQuery.isError;

  const handleConfirmDeletePost = async () => {
    if (!deletePostTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/posts/${deletePostTarget.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      const deletedId = deletePostTarget.id;
      const pageName = deletePostTarget.pageName;
      setDeletePostTarget(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["posts"] }),
        queryClient.invalidateQueries({ queryKey: ["activity"] }),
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
            queryClient.invalidateQueries({ queryKey: ["posts"] }),
            queryClient.invalidateQueries({ queryKey: ["activity"] }),
            queryClient.invalidateQueries({ queryKey: ["pages"] }),
          ]);
        },
      });
    } catch {
      pushToast({ message: "Delete nahi ho saka", tone: "error" });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] text-[var(--muted)] sm:text-[14px]">{formatLongDate()}</p>
          <h1 className="mt-0.5 text-[24px] font-semibold tracking-tight text-[var(--ink)] sm:text-[28px]">
            Aaj ka kaam
          </h1>
        </div>
        <button
          type="button"
          onClick={() => openComposer({ defaultShareInstagram, defaultShareStory })}
          className="btn-primary hidden shrink-0 md:inline-flex"
        >
          <Plus className="h-4 w-4" />
          Upload
        </button>
      </header>

      {hydrated && !isUploadDay && (
        <div className="rounded-[14px] border border-dashed border-[var(--border-strong)] bg-white/70 px-5 py-4 text-[14px] text-[var(--muted)]">
          Aaj off day hai.{" "}
          {allowOffDayUploads
            ? "Phir bhi + Upload se photos add kar sakte ho."
            : "Uploads aaj ke liye Settings mein off hain."}
        </div>
      )}

      {isError ? (
        <div className="surface-card flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-[14px] text-[var(--muted)]">Data load nahi ho paya.</p>
          <button
            type="button"
            onClick={() => {
              void pagesQuery.refetch();
              void postsQuery.refetch();
            }}
            className="btn-secondary"
          >
            Retry
          </button>
        </div>
      ) : isLoading ? (
        <div className="space-y-5">
          <div className="surface-card h-[96px] animate-pulse bg-white/60" />
          <div className="grid gap-5 md:grid-cols-2">
            <div className="surface-card h-[240px] animate-pulse bg-white/60" />
            <div className="surface-card h-[240px] animate-pulse bg-white/60" />
          </div>
        </div>
      ) : (
        <>
          <section className="surface-card px-6 py-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[20px] font-semibold text-[var(--ink)]">
                {doneCount} of {expectedPages.length} pages done
              </p>
              <p className="text-[14px] text-[var(--muted)]">{totalPhotosToday} photos aaj</p>
            </div>
            <div
              className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#E9E6DD]"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </section>

          <div className="grid gap-5 md:grid-cols-2">
            <section className="surface-card overflow-hidden">
              <div className="border-b border-[var(--border)] px-5 py-4">
                <h2 className="text-[16px] font-semibold text-[var(--ink)]">Aaj upload hua</h2>
              </div>

              {todayPosts.length === 0 ? (
                <div className="flex flex-col items-center gap-3 px-5 py-10 text-center">
                  <p className="text-[14px] text-[var(--muted)]">Aaj abhi koi upload nahi hua.</p>
                  <button
                    type="button"
                    onClick={() => openComposer({ defaultShareInstagram, defaultShareStory })}
                    className="btn-secondary"
                  >
                    + Upload
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {todayPosts.map((post) => (
                    <li
                      key={post.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-[#FAF9F6]"
                    >
                      <Link href={`/posts/${post.id}`} className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-medium text-[var(--ink)]">
                          {post.pageName}
                        </div>
                        <div className="mt-0.5 text-[13px] text-[var(--muted)]">
                          {formatTimeKolkata(post.createdAt)}
                        </div>
                      </Link>
                      <div className="flex items-center gap-1">
                        <span className="text-[15px] font-medium text-[var(--ink)]">
                          {post.photoCount} photos
                        </span>
                        <ActionMenu
                          ariaLabel={`Actions for ${post.pageName}`}
                          items={[
                            {
                              label: "View details",
                              icon: <Eye className="h-4 w-4" />,
                              onSelect: () => router.push(`/posts/${post.id}`),
                            },
                            {
                              label: "Copy caption",
                              icon: <Copy className="h-4 w-4" />,
                              disabled: !post.caption,
                              disabledReason: "Is post mein caption nahi hai",
                              onSelect: () => {
                                void navigator.clipboard.writeText(post.caption);
                                pushToast({ message: "Caption copied" });
                              },
                            },
                            {
                              label: "History & insights",
                              icon: <Flag className="h-4 w-4" />,
                              onSelect: () => openPageModal(post.pageId),
                            },
                            {
                              label: "Delete batch",
                              icon: <Trash2 className="h-4 w-4" />,
                              destructive: true,
                              separatorBefore: true,
                              onSelect: () => setDeletePostTarget(post),
                            },
                          ]}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {isUploadDay && (
              <section className="surface-card overflow-hidden">
                <div className="border-b border-[var(--border)] px-5 py-4">
                  <h2 className="text-[16px] font-semibold text-[var(--ink)]">Baaki hai</h2>
                </div>

                {activePages.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 px-5 py-10 text-center">
                    <p className="text-[14px] text-[var(--muted)]">
                      Koi Facebook Page connected nahi hai.
                    </p>
                    <a href="/api/auth/facebook" className="btn-secondary">
                      Connect Facebook
                    </a>
                  </div>
                ) : pendingPages.length === 0 ? (
                  <div className="px-5 py-10 text-center text-[14px] text-[var(--muted)]">
                    Sab expected pages ho gaye. Shabash!
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--border)]">
                    {pendingPages.map((page) => (
                      <li
                        key={page.id}
                        className="flex items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <button
                          type="button"
                          onClick={() => openPageModal(page.id)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <PageAvatar name={page.name} avatarUrl={page.avatarUrl} sizeClass="h-9 w-9" textClass="text-[13px]" />
                          <div className="min-w-0">
                            <div className="truncate text-[15px] font-medium text-[var(--ink)]">
                              {page.name}
                            </div>
                            <div className="mt-0.5 text-[13px] text-[var(--muted)]">
                              Last:{" "}
                              {page.lastUploadDate
                                ? formatShortDate(page.lastUploadDate)
                                : "Never"}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              openComposer({
                                pageId: page.id,
                                defaultShareInstagram,
                                defaultShareStory,
                              })
                            }
                            className="btn-secondary min-h-[42px] px-4"
                          >
                            Upload
                          </button>
                          <ActionMenu
                            ariaLabel={`Actions for ${page.name}`}
                            items={[
                              {
                                label: "Upload now",
                                icon: <Upload className="h-4 w-4" />,
                                onSelect: () =>
                                  openComposer({
                                    pageId: page.id,
                                    defaultShareInstagram,
                                    defaultShareStory,
                                  }),
                              },
                              {
                                label: "Skip today",
                                icon: <SkipForward className="h-4 w-4" />,
                                onSelect: () => {
                                  skipClientToday(page.id, todayKey);
                                  pushToast({
                                    message: `${page.name} skipped for today`,
                                    onUndo: () => unskipClientToday(page.id, todayKey),
                                  });
                                },
                              },
                              {
                                label: "Remind me later (1 hr)",
                                icon: <Clock className="h-4 w-4" />,
                                onSelect: () => {
                                  snoozeClient(page.id, 60);
                                  pushToast({ message: `Snoozed ${page.name} for 1 hour` });
                                },
                              },
                              {
                                label: "History & insights",
                                icon: <Flag className="h-4 w-4" />,
                                separatorBefore: true,
                                onSelect: () => openPageModal(page.id),
                              },
                            ]}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deletePostTarget)}
        title="Delete upload batch?"
        description={
          deletePostTarget
            ? `"${deletePostTarget.pageName}" ka ye batch soft-delete hoga (10 seconds mein Undo kar sakte ho).`
            : ""
        }
        confirmLabel="Delete batch"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDeletePost}
        onOpenChange={(open) => !open && setDeletePostTarget(null)}
      />
    </div>
  );
}
