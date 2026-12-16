"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatShortDate } from "@/lib/dates";

export interface InsightPostItem {
  id: string;
  message: string;
  createdTime: string;
  reactions: number;
  comments: number;
  shares: number;
}

interface InsightsChartsProps {
  posts: InsightPostItem[];
  totalReactions: number;
  totalComments: number;
  totalShares: number;
}

const COLORS = {
  reactions: "#1F5F4A",
  comments: "#5B9A84",
  shares: "#C97A3D",
} as const;

function truncateLabel(text: string, max = 22): string {
  const clean = text.replace(/\s+/g, " ").trim() || "(Media post)";
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #E4E1D8",
  borderRadius: "10px",
  fontSize: "12px",
  color: "#1B1B18",
  boxShadow: "0 8px 24px rgba(27,27,24,0.08)",
};

export function InsightsCharts({
  posts,
  totalReactions,
  totalComments,
  totalShares,
}: InsightsChartsProps) {
  const totalEngagement = totalReactions + totalComments + totalShares;
  const [isNarrow, setIsNarrow] = React.useState(false);

  React.useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Chronological trend (oldest -> newest)
  const trendData = React.useMemo(() => {
    return [...posts]
      .sort((a, b) => new Date(a.createdTime).getTime() - new Date(b.createdTime).getTime())
      .map((p, idx) => ({
        index: idx + 1,
        label: formatShortDate(p.createdTime),
        caption: truncateLabel(p.message, 40),
        reactions: p.reactions,
        comments: p.comments,
        shares: p.shares,
        total: p.reactions + p.comments + p.shares,
      }));
  }, [posts]);

  // Engagement breakdown donut
  const pieData = React.useMemo(
    () =>
      [
        { name: "Reactions", value: totalReactions, color: COLORS.reactions },
        { name: "Comments", value: totalComments, color: COLORS.comments },
        { name: "Shares", value: totalShares, color: COLORS.shares },
      ].filter((d) => d.value > 0),
    [totalReactions, totalComments, totalShares]
  );

  // Top 5 posts stacked horizontal bar
  const topData = React.useMemo(() => {
    return [...posts]
      .sort((a, b) => b.reactions + b.comments + b.shares - (a.reactions + a.comments + a.shares))
      .slice(0, 5)
      .map((p) => ({
        name: truncateLabel(p.message, 20),
        fullMessage: truncateLabel(p.message, 60),
        reactions: p.reactions,
        comments: p.comments,
        shares: p.shares,
      }));
  }, [posts]);

  if (posts.length === 0) {
    return (
      <div className="surface-card p-8 text-center text-[13px] text-[var(--muted)]">
        No published posts returned by Meta API yet to plot charts.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Row 1: Engagement Trend (AreaChart) */}
      <section className="surface-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--ink)]">Engagement Trend</h3>
            <p className="text-[12px] text-[var(--muted)]">
              Total reactions, comments &amp; shares across last {posts.length} posts
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS.reactions }} />
              Total Engagement
            </span>
          </div>
        </div>
        <div className="h-[240px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="mppEngGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={COLORS.reactions} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={COLORS.reactions} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E1" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#5F5E58" }}
                axisLine={false}
                tickLine={false}
                minTickGap={18}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#5F5E58" }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelFormatter={(_label, payload) => {
                  const row = payload?.[0]?.payload as { label?: string; caption?: string } | undefined;
                  return row ? `${row.label} — ${row.caption}` : "";
                }}
              />
              <Area
                type="monotone"
                dataKey="total"
                name="Total"
                stroke={COLORS.reactions}
                strokeWidth={2.2}
                fillOpacity={1}
                fill="url(#mppEngGrad)"
                activeDot={{ r: 5, fill: COLORS.reactions }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Row 2: Donut Breakdown + Top Performing Posts Stacked Bar */}
      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Breakdown Donut */}
        <section className="surface-card flex flex-col p-5">
          <h3 className="text-[14px] font-semibold text-[var(--ink)]">Breakdown</h3>
          <p className="text-[12px] text-[var(--muted)]">Reactions vs comments vs shares</p>

          {totalEngagement === 0 ? (
            <div className="flex flex-1 items-center justify-center py-10 text-[13px] text-[var(--muted)]">
              No engagement yet
            </div>
          ) : (
            <>
              <div className="relative mt-2 h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={76}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[20px] font-semibold text-[var(--ink)]">
                    {totalEngagement.toLocaleString("en-IN")}
                  </span>
                  <span className="text-[11px] text-[var(--muted)]">total</span>
                </div>
              </div>

              <div className="mt-2 space-y-1.5 text-[12px]">
                {[
                  { name: "Reactions", value: totalReactions, color: COLORS.reactions },
                  { name: "Comments", value: totalComments, color: COLORS.comments },
                  { name: "Shares", value: totalShares, color: COLORS.shares },
                ].map((row) => (
                  <div key={row.name} className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[var(--muted)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: row.color }}
                      />
                      {row.name}
                    </span>
                    <span className="font-medium text-[var(--ink)]">
                      {row.value.toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        {/* Top Performing Posts Stacked Bar */}
        <section className="surface-card flex flex-col p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-semibold text-[var(--ink)]">
                Top Performing Posts
              </h3>
              <p className="text-[12px] text-[var(--muted)]">Stacked engagement breakdown</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[var(--muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLORS.reactions }} />
                Reactions
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLORS.comments }} />
                Comments
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLORS.shares }} />
                Shares
              </span>
            </div>
          </div>

          <div className="h-[240px] w-full min-w-0 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E1" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: "#5F5E58" }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={isNarrow ? 88 : 132}
                  tick={{ fontSize: isNarrow ? 10 : 11, fill: "#1B1B18" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelFormatter={(_label, payload) => {
                    const row = payload?.[0]?.payload as { fullMessage?: string } | undefined;
                    return row?.fullMessage ?? "";
                  }}
                />
                <Bar dataKey="reactions" name="Reactions" stackId="a" fill={COLORS.reactions} />
                <Bar dataKey="comments" name="Comments" stackId="a" fill={COLORS.comments} />
                <Bar
                  dataKey="shares"
                  name="Shares"
                  stackId="a"
                  fill={COLORS.shares}
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
