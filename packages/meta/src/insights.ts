import { metaGetJson } from "./http";
import { getGraphBaseUrl } from "./oauth";

export interface LivePageInfo {
  id: string;
  name: string;
  category: string | null;
  followersCount: number | null;
  fanCount: number | null;
  link: string | null;
  avatarUrl: string | null;
}

export interface LiveFbPost {
  id: string;
  message: string;
  createdTime: string;
  fullPicture: string | null;
  permalinkUrl: string | null;
  reactions: number;
  comments: number;
  shares: number;
}

export interface LiveFbScheduledPost {
  id: string;
  message: string;
  scheduledPublishTime: string | null;
  createdTime: string | null;
  fullPicture: string | null;
}

export interface LivePageInsightMetric {
  name: string;
  title: string;
  value: number;
}

export interface LivePageBundle {
  info: LivePageInfo | null;
  publishedPosts: LiveFbPost[];
  scheduledPosts: LiveFbScheduledPost[];
  insightMetrics: LivePageInsightMetric[];
  warnings: string[];
}

export async function fetchLivePageBundle(
  fbPageId: string,
  pageAccessToken: string
): Promise<LivePageBundle> {
  const base = getGraphBaseUrl();
  const warnings: string[] = [];

  const infoParams = new URLSearchParams({
    fields: "id,name,category,followers_count,fan_count,link,picture.type(large){url}",
    access_token: pageAccessToken,
  });

  const publishedParams = new URLSearchParams({
    fields:
      "id,message,created_time,full_picture,permalink_url,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)",
    limit: "25",
    access_token: pageAccessToken,
  });

  const scheduledParams = new URLSearchParams({
    fields: "id,message,scheduled_publish_time,created_time,full_picture",
    limit: "25",
    access_token: pageAccessToken,
  });

  const insightsParams = new URLSearchParams({
    metric: "page_post_engagements,page_views_total,page_daily_follows_unique",
    period: "days_28",
    access_token: pageAccessToken,
  });

  const [infoRes, pubRes, schedRes, insightsRes] = await Promise.allSettled([
    metaGetJson<{
      id: string;
      name: string;
      category?: string;
      followers_count?: number;
      fan_count?: number;
      link?: string;
      picture?: { data?: { url?: string } };
    }>(`${base}/${fbPageId}?${infoParams.toString()}`, "GET /{page-id}"),

    metaGetJson<{
      data?: Array<{
        id: string;
        message?: string;
        story?: string;
        created_time: string;
        full_picture?: string;
        permalink_url?: string;
        shares?: { count?: number };
        reactions?: { summary?: { total_count?: number } };
        comments?: { summary?: { total_count?: number } };
      }>;
    }>(`${base}/${fbPageId}/published_posts?${publishedParams.toString()}`, "GET /published_posts"),

    metaGetJson<{
      data?: Array<{
        id: string;
        message?: string;
        scheduled_publish_time?: number;
        created_time?: string;
        full_picture?: string;
      }>;
    }>(`${base}/${fbPageId}/scheduled_posts?${scheduledParams.toString()}`, "GET /scheduled_posts"),

    metaGetJson<{
      data?: Array<{
        name: string;
        title?: string;
        values?: Array<{ value?: number | Record<string, number> }>;
      }>;
    }>(`${base}/${fbPageId}/insights?${insightsParams.toString()}`, "GET /insights"),
  ]);

  let info: LivePageInfo | null = null;
  if (infoRes.status === "fulfilled") {
    const d = infoRes.value;
    info = {
      id: d.id,
      name: d.name,
      category: d.category ?? null,
      followersCount: typeof d.followers_count === "number" ? d.followers_count : null,
      fanCount: typeof d.fan_count === "number" ? d.fan_count : null,
      link: d.link ?? null,
      avatarUrl: d.picture?.data?.url ?? null,
    };
  } else {
    warnings.push(
      `Page info unavailable: ${infoRes.reason instanceof Error ? infoRes.reason.message : "error"}`
    );
  }

  let publishedPosts: LiveFbPost[] = [];
  if (pubRes.status === "fulfilled") {
    publishedPosts = (pubRes.value.data ?? []).map((p) => ({
      id: p.id,
      message: p.message ?? p.story ?? "",
      createdTime: p.created_time,
      fullPicture: p.full_picture ?? null,
      permalinkUrl: p.permalink_url ?? null,
      reactions: p.reactions?.summary?.total_count ?? 0,
      comments: p.comments?.summary?.total_count ?? 0,
      shares: p.shares?.count ?? 0,
    }));
  } else {
    warnings.push(
      `Published posts unavailable: ${pubRes.reason instanceof Error ? pubRes.reason.message : "error"}`
    );
  }

  let scheduledPosts: LiveFbScheduledPost[] = [];
  if (schedRes.status === "fulfilled") {
    scheduledPosts = (schedRes.value.data ?? []).map((p) => ({
      id: p.id,
      message: p.message ?? "",
      scheduledPublishTime: p.scheduled_publish_time
        ? new Date(p.scheduled_publish_time * 1000).toISOString()
        : null,
      createdTime: p.created_time ?? null,
      fullPicture: p.full_picture ?? null,
    }));
  } else {
    warnings.push(
      `Scheduled posts unavailable: ${schedRes.reason instanceof Error ? schedRes.reason.message : "error"}`
    );
  }

  const insightMetrics: LivePageInsightMetric[] = [];
  if (insightsRes.status === "fulfilled") {
    for (const metric of insightsRes.value.data ?? []) {
      const latest = metric.values?.[metric.values.length - 1]?.value;
      const numeric = typeof latest === "number" ? latest : 0;
      insightMetrics.push({
        name: metric.name,
        title: metric.title || metric.name,
        value: numeric,
      });
    }
  } else {
    warnings.push(
      "Extended 28-day Page Insights need Meta's read_insights permission; showing live post engagement metrics instead."
    );
  }

  return {
    info,
    publishedPosts,
    scheduledPosts,
    insightMetrics,
    warnings,
  };
}
