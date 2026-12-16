"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  BarChart3,
  CalendarClock,
  ExternalLink,
  Heart,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Share2,
  X,
} from "lucide-react";
import { InsightsCharts } from "@/components/insights-charts";
import { PageAvatar } from "@/components/ui/page-avatar";
import { formatShortDate, formatTimeKolkata } from "@/lib/dates";
import { useComposerStore } from "@/store/composer-store";
import { usePageModalStore } from "@/store/page-modal-store";
import { useScheduleSettingsStore } from "@/store/settings-store";

interface LiveResponse {
  page: {
    id: string;
    fbPageId: string;
    name: string;
    category: string | null;
    link: string | null;
    avatarUrl: string | null;
    igUsername: string | null;
    status: "active" | "needs_reconnect";
  };
  metrics: {
    followersCount: number | null;
    fanCount: number | null;
    fetchedPostsCount: number;
    scheduledFbCount: number;
    totalReactions: number;
    totalComments: number;
    totalShares: number;
    totalEngagement: number;
    avgEngagementPerPost: number;
    localBatches: number;
    localPhotos: number;
    localScheduledCount: number;
  };
  insightMetrics: Array<{ name: string; title: string; value: number }>;
  publishedPosts: Array<{
    id: string;
    message: string;
    createdTime: string;
    fullPicture: string | null;
    permalinkUrl: string | null;
    reactions: number;
    comments: number;
    shares: number;
  }>;
  scheduledPosts: Array<{
    id: string;
    message: string;
    scheduledPublishTime: string | null;
    createdTime: string | null;
    fullPicture: string | null;
  }>;
  localHistory: Array<{
    id: string;
    caption: string;
    album: string;
    takenOn: string;
    status: string;
    scheduledAt: string | null;
    createdAt: string;
    photoCount: number;
    thumbs: string[];
    channels: Array<{ channel: string; status: string; error: string | null }>;
  }>;
  warnings: string[];
  fetchedAt: string;
}

type TabKey = "history" | "facebook" | "insights";

export function PageInsightsModal() {
  const { pageId, closePageModal } = usePageModalStore();
  const openComposer = useComposerStore((s) => s.openComposer);
  const { defaultShareInstagram, defaultShareStory } = useScheduleSettingsStore();
  const [tab, setTab] = React.useState<TabKey>("history");
  const startedOnBackdropRef = React.useRef(false);

  // Reset to first tab whenever opening a different page
  React.useEffect(() => {
    if (pageId) setTab("history");
  }, [pageId]);

  // Escape closes modal
  React.useEffect(() => {
    if (!pageId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closePageModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pageId, closePageModal]);

  const liveQuery = useQuery({
    queryKey: ["page-live", pageId],
    queryFn: async () => {
      const res = await fetch(`/api/pages/${pageId}/live`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed loading live Meta data");
      return json as LiveResponse;
    },
    enabled: Boolean(pageId),
    staleTime: 0,
    gcTime: 0, // Do not persist live API responses long-term
  });

  if (!pageId) return null;

  const data = liveQuery.data;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Page history and insights"
      onMouseDown={(e) => {
        startedOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (startedOnBackdropRef.current && e.target === e.currentTarget) {
          closePageModal();
        }
        startedOnBackdropRef.current = false;
      }}
    >
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg)] shadow-2xl sm:h-[min(840px,calc(100vh-2rem))] sm:max-w-[960px] sm:rounded-[20px] sm:border sm:border-[var(--border)]">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-white px-4 py-3 sm:gap-3 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <PageAvatar
              name={data?.page.name ?? "P"}
              avatarUrl={data?.page.avatarUrl}
              sizeClass="h-10 w-10 sm:h-11 sm:w-11"
              textClass="text-[15px] sm:text-[16px]"
            />
            <div className="min-w-0">
              <h2 className="truncate text-[16px] font-semibold text-[var(--ink)] sm:text-[18px]">
                {data?.page.name ?? "Loading Page..."}
              </h2>
              <p className="truncate text-[11px] text-[var(--muted)] sm:text-[12px]">
                {data?.page.category ? `${data.page.category} · ` : ""}
                {data?.page.igUsername ? `IG @${data.page.igUsername} · ` : ""}
                Live from Meta API (not stored)
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {data?.page.link && (
              <a
                href={data.page.link}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary min-h-[38px] px-3 text-[13px]"
                title="Open on Facebook"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Facebook</span>
              </a>
            )}
            <button
              type="button"
              disabled={liveQuery.isFetching}
              onClick={() => void liveQuery.refetch()}
              className="btn-secondary min-h-[38px] px-3 text-[13px]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${liveQuery.isFetching ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">
                {liveQuery.isFetching ? "Loading..." : "Refresh"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                const targetId = pageId;
                closePageModal();
                openComposer({
                  pageId: targetId,
                  defaultShareInstagram,
                  defaultShareStory,
                });
              }}
              className="btn-primary min-h-[38px] px-3.5 text-[13px]"
            >
              <Plus className="h-3.5 w-3.5" />
              Upload
            </button>
            <button
              type="button"
              onClick={closePageModal}
              aria-label="Close modal"
              className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--ink)] hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Subtle top loading bar during refetch */}
        {liveQuery.isFetching && !liveQuery.isLoading && (
          <div className="h-0.5 w-full shrink-0 overflow-hidden bg-[var(--accent-soft)]">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-[var(--accent)]" />
          </div>
        )}

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-6">
          {liveQuery.isLoading ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 text-[13px] text-[var(--muted)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                <span>Fetching live posts &amp; insights from Meta API...</span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="surface-card h-[80px] animate-pulse bg-white/75" />
                ))}
              </div>
              <div className="flex gap-4 border-b border-[var(--border)] pb-3">
                <div className="h-4 w-36 animate-pulse rounded bg-[#E4E1D8]" />
                <div className="h-4 w-28 animate-pulse rounded bg-[#E4E1D8]" />
                <div className="h-4 w-20 animate-pulse rounded bg-[#E4E1D8]" />
              </div>
              <div className="surface-card h-[240px] animate-pulse bg-white/75" />
            </div>
          ) : liveQuery.isError || !data ? (
            <div className="surface-card flex flex-col items-center gap-3 p-10 text-center">
              <AlertCircle className="h-6 w-6 text-[var(--danger)]" />
              <p className="text-[14px] text-[var(--ink)]">
                {liveQuery.error instanceof Error
                  ? liveQuery.error.message
                  : "Live Page data fetch nahi ho paya."}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void liveQuery.refetch()}
                  className="btn-secondary"
                >
                  Retry
                </button>
                <a href="/api/auth/facebook" className="btn-primary">
                  Reconnect Facebook
                </a>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Live KPI Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <KpiCard
                  label="Followers"
                  value={data.metrics.followersCount?.toLocaleString("en-IN") ?? "—"}
                />
                <KpiCard
                  label="Page Likes"
                  value={data.metrics.fanCount?.toLocaleString("en-IN") ?? "—"}
                />
                <KpiCard
                  label="Reactions"
                  value={data.metrics.totalReactions.toLocaleString("en-IN")}
                  sub={`last ${data.metrics.fetchedPostsCount}`}
                />
                <KpiCard
                  label="Comments"
                  value={data.metrics.totalComments.toLocaleString("en-IN")}
                  sub={`last ${data.metrics.fetchedPostsCount}`}
                />
                <KpiCard
                  label="Shares"
                  value={data.metrics.totalShares.toLocaleString("en-IN")}
                  sub={`last ${data.metrics.fetchedPostsCount}`}
                />
                <KpiCard
                  label="Scheduled"
                  value={String(data.metrics.scheduledFbCount + data.metrics.localScheduledCount)}
                  sub={`${data.metrics.scheduledFbCount} FB · ${data.metrics.localScheduledCount} app`}
                />
              </div>

              {/* Warnings banner (non-fatal Meta sub-call notices) */}
              {data.warnings.length > 0 && (
                <div className="rounded-[12px] border border-[#FEC84B] bg-[var(--warning-soft)] px-4 py-3 text-[12px] text-[var(--warning)]">
                  {data.warnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                </div>
              )}

              {/* Tabs (scrollable on narrow mobile) */}
              <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto border-b border-[var(--border)] px-4 sm:mx-0 sm:px-0">
                {(
                  [
                    {
                      key: "history",
                      label: `Upload & Schedule (${data.localHistory.length + data.scheduledPosts.length})`,
                    },
                    {
                      key: "facebook",
                      label: `Facebook Posts (${data.publishedPosts.length})`,
                    },
                    {
                      key: "insights",
                      label: "Insights",
                    },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key)}
                    className={`min-h-[42px] whitespace-nowrap border-b-2 px-3.5 text-[13px] font-medium transition ${
                      tab === t.key
                        ? "border-[var(--accent)] text-[var(--accent)]"
                        : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* TAB 1: Upload & Schedule History */}
              {tab === "history" && (
                <div className="space-y-5">
                  {/* Live FB Scheduled Posts */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-[var(--ink)]">
                        <CalendarClock className="h-4 w-4 text-[var(--accent)]" />
                        Facebook Scheduled (Live API)
                      </h3>
                      <span className="text-[12px] text-[var(--muted)]">
                        {data.scheduledPosts.length} queued
                      </span>
                    </div>
                    {data.scheduledPosts.length === 0 ? (
                      <div className="rounded-[12px] border border-dashed border-[var(--border-strong)] bg-white/60 px-4 py-4 text-[13px] text-[var(--muted)]">
                        Koi scheduled post nahi hai Facebook pe.
                      </div>
                    ) : (
                      <ul className="space-y-2">
                        {data.scheduledPosts.map((sp) => (
                          <li
                            key={sp.id}
                            className="surface-card flex items-center justify-between gap-3 px-4 py-3"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              {sp.fullPicture && (
                                <img
                                  src={sp.fullPicture}
                                  alt=""
                                  className="h-11 w-11 shrink-0 rounded-[8px] border border-[var(--border)] object-cover"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="truncate text-[14px] text-[var(--ink)]">
                                  {sp.message || "Scheduled media post"}
                                </p>
                                <p className="text-[12px] text-[var(--accent)]">
                                  {sp.scheduledPublishTime
                                    ? `Scheduled: ${formatShortDate(sp.scheduledPublishTime)}, ${formatTimeKolkata(sp.scheduledPublishTime)}`
                                    : "Scheduled time unavailable"}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                              FB Scheduled
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* App Upload & Schedule History */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[14px] font-semibold text-[var(--ink)]">
                        App Upload &amp; Schedule History
                      </h3>
                      <span className="text-[12px] text-[var(--muted)]">
                        {data.metrics.localPhotos} photos · {data.metrics.localBatches} batches
                      </span>
                    </div>
                    {data.localHistory.length === 0 ? (
                      <div className="rounded-[12px] border border-dashed border-[var(--border-strong)] bg-white/60 px-4 py-6 text-center text-[13px] text-[var(--muted)]">
                        Is app se abhi tak koi upload ya schedule nahi hua hai.
                      </div>
                    ) : (
                      <ul className="space-y-2">
                        {data.localHistory.map((h) => (
                          <li key={h.id}>
                            <Link
                              href={`/posts/${h.id}`}
                              onClick={closePageModal}
                              className="surface-card flex items-center justify-between gap-3 px-4 py-3 transition hover:border-[var(--border-strong)]"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                {h.thumbs[0] && (
                                  <img
                                    src={h.thumbs[0]}
                                    alt=""
                                    className="h-11 w-11 shrink-0 rounded-[8px] border border-[var(--border)] object-cover"
                                  />
                                )}
                                <div className="min-w-0">
                                  <p className="truncate text-[14px] font-medium text-[var(--ink)]">
                                    {h.photoCount} photos · {h.album || "Upload batch"}
                                  </p>
                                  <p className="truncate text-[12px] text-[var(--muted)]">
                                    {formatShortDate(h.takenOn)} · {formatTimeKolkata(h.createdAt)}
                                    {h.scheduledAt
                                      ? ` · Sched: ${formatShortDate(h.scheduledAt)} ${formatTimeKolkata(h.scheduledAt)}`
                                      : ""}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                  h.status === "posted"
                                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                                    : h.status === "failed"
                                      ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                                      : "bg-[var(--bg)] text-[var(--muted)]"
                                }`}
                              >
                                {h.status}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 2: Live Facebook Published Posts */}
              {tab === "facebook" && (
                <div>
                  {data.publishedPosts.length === 0 ? (
                    <div className="surface-card p-8 text-center text-[13px] text-[var(--muted)]">
                      No published posts returned by Meta Graph API.
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {data.publishedPosts.map((post) => (
                        <li
                          key={post.id}
                          className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            {post.fullPicture && (
                              <img
                                src={post.fullPicture}
                                alt=""
                                className="h-16 w-16 shrink-0 rounded-[10px] border border-[var(--border)] object-cover"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="line-clamp-2 break-words text-[14px] text-[var(--ink)]">
                                {post.message || "(No caption / media post)"}
                              </p>
                              <p className="mt-1 text-[12px] text-[var(--muted)]">
                                {formatShortDate(post.createdTime)} ·{" "}
                                {formatTimeKolkata(post.createdTime)}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-4 text-[12px] text-[var(--muted)]">
                                <span className="inline-flex items-center gap-1">
                                  <Heart className="h-3.5 w-3.5" /> {post.reactions}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <MessageCircle className="h-3.5 w-3.5" /> {post.comments}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Share2 className="h-3.5 w-3.5" /> {post.shares}
                                </span>
                              </div>
                            </div>
                          </div>

                          {post.permalinkUrl && (
                            <a
                              href={post.permalinkUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-secondary min-h-[36px] shrink-0 px-3 text-[12px]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              View
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* TAB 3: Insights */}
              {tab === "insights" && (
                <div className="space-y-5">
                  {/* Avg engagement highlight */}
                  <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-5">
                    <div>
                      <p className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--muted)]">
                        <BarChart3 className="h-4 w-4 text-[var(--accent)]" />
                        Avg Engagement per Post (last {data.metrics.fetchedPostsCount})
                      </p>
                      <p className="mt-1 text-[28px] font-semibold text-[var(--ink)]">
                        {data.metrics.avgEngagementPerPost}
                      </p>
                    </div>
                    <div className="text-right text-[13px] text-[var(--muted)]">
                      <div>
                        Total engagement:{" "}
                        <span className="font-semibold text-[var(--ink)]">
                          {data.metrics.totalEngagement.toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="mt-0.5">
                        Fetched live: {formatTimeKolkata(data.fetchedAt)}
                      </div>
                    </div>
                  </div>

                  {/* Meta 28-day Page Insights (when read_insights permission exists) */}
                  {data.insightMetrics.length > 0 && (
                    <div className="grid gap-3 sm:grid-cols-3">
                      {data.insightMetrics.map((m) => (
                        <KpiCard
                          key={m.name}
                          label={m.title}
                          value={m.value.toLocaleString("en-IN")}
                          sub="last 28 days"
                        />
                      ))}
                    </div>
                  )}

                  {/* Recharts interactive graphs */}
                  <InsightsCharts
                    posts={data.publishedPosts}
                    totalReactions={data.metrics.totalReactions}
                    totalComments={data.metrics.totalComments}
                    totalShares={data.metrics.totalShares}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KpiCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="surface-card px-4 py-3.5">
      <div className="truncate text-[12px] text-[var(--muted)]">{label}</div>
      <div className="mt-1 text-[20px] font-semibold tracking-tight text-[var(--ink)]">{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-[var(--muted)]">{sub}</div>}
    </div>
  );
}
