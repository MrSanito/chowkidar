"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Copy, RefreshCw, Send, Trash2 } from "lucide-react";
import { ActionMenu } from "@/components/action-menu/action-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatShortDate, formatTimeKolkata } from "@/lib/dates";
import type { MediaItem } from "@/lib/media";
import { useToastStore } from "@/store/toast-store";

interface PostDetail {
  id: string;
  pageId: string;
  page: { id: string; name: string };
  caption: string;
  album: string;
  takenOn: string;
  status: string;
  scheduledAt: string | null;
  createdAt: string;
  media: MediaItem[];
  channels: Array<{
    channel: "facebook" | "instagram" | "story";
    status: "off" | "pending" | "posted" | "failed";
    error: string | null;
    postedAt: string | null;
  }>;
  timeline: Array<{ id: string; type: string; message: string; createdAt: string }>;
}

const CHANNEL_LABEL = {
  facebook: "Facebook Page",
  instagram: "Instagram",
  story: "Story",
} as const;

export function PostDetailView({ postId }: { postId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [captionDraft, setCaptionDraft] = React.useState("");
  const [savingCaption, setSavingCaption] = React.useState(false);
  const [publishingChannel, setPublishingChannel] = React.useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const postQuery = useQuery({
    queryKey: ["post", postId],
    queryFn: async () => {
      const res = await fetch(`/api/posts/${postId}`);
      if (!res.ok) throw new Error("Post not found");
      return (await res.json()) as { post: PostDetail };
    },
  });

  React.useEffect(() => {
    if (postQuery.data?.post) {
      setCaptionDraft(postQuery.data.post.caption);
    }
  }, [postQuery.data?.post]);

  const handleSaveCaption = async () => {
    setSavingCaption(true);
    try {
      const res = await fetch(`/api/posts/${postId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caption: captionDraft }),
      });
      if (!res.ok) throw new Error();
      await queryClient.invalidateQueries({ queryKey: ["post", postId] });
      pushToast({ message: "Caption saved" });
    } catch {
      pushToast({ message: "Caption save nahi ho saka", tone: "error" });
    } finally {
      setSavingCaption(false);
    }
  };

  const handlePublish = async (channel: "facebook" | "instagram" | "story") => {
    setPublishingChannel(channel);
    try {
      const res = await fetch(`/api/posts/${postId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const json = await res.json();
      if (!res.ok || !json.result?.ok) {
        pushToast({ message: json.result?.error || "Publish failed", tone: "error" });
      } else {
        pushToast({ message: `Shared to ${CHANNEL_LABEL[channel]} (${json.mode} mode)` });
      }
      await queryClient.invalidateQueries({ queryKey: ["post", postId] });
    } finally {
      setPublishingChannel(null);
    }
  };

  const handleDelete = async () => {
    const res = await fetch(`/api/posts/${postId}`, { method: "DELETE" });
    if (!res.ok) return pushToast({ message: "Delete failed", tone: "error" });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["posts"] }),
      queryClient.invalidateQueries({ queryKey: ["activity"] }),
    ]);
    pushToast({
      message: "Batch deleted",
      onUndo: async () => {
        await fetch(`/api/posts/${postId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ restore: true }),
        });
        await queryClient.invalidateQueries({ queryKey: ["posts"] });
        await queryClient.invalidateQueries({ queryKey: ["activity"] });
      },
    });
    router.push("/activity");
  };

  if (postQuery.isLoading) {
    return <div className="surface-card h-[320px] animate-pulse bg-white/60" />;
  }
  if (postQuery.isError || !postQuery.data) {
    return (
      <div className="surface-card flex flex-col items-center gap-3 p-10 text-center">
        <p className="text-[14px] text-[var(--muted)]">Batch nahi mila.</p>
        <Link href="/activity" className="btn-secondary">
          Back to Activity
        </Link>
      </div>
    );
  }

  const post = postQuery.data.post;

  return (
    <div className="space-y-6">
      <Link
        href="/activity"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--ink)]"
      >
        <ArrowLeft className="h-4 w-4" />
        Activity
      </Link>

      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold text-[var(--ink)]">
            {post.media.length} photos for {post.page.name}
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            {formatShortDate(post.takenOn)} · {formatTimeKolkata(post.createdAt)} ·{" "}
            {post.album || "No album"}
          </p>
        </div>

        <ActionMenu
          ariaLabel="Batch actions"
          items={[
            {
              label: "Copy caption",
              icon: <Copy className="h-4 w-4" />,
              disabled: !post.caption,
              onSelect: () => {
                void navigator.clipboard.writeText(post.caption);
                pushToast({ message: "Caption copied" });
              },
            },
            {
              label: "Delete batch",
              icon: <Trash2 className="h-4 w-4" />,
              destructive: true,
              separatorBefore: true,
              onSelect: () => setConfirmDelete(true),
            },
          ]}
        />
      </header>

      <section className="surface-card p-5">
        <h2 className="mb-3 text-[15px] font-semibold text-[var(--ink)]">Channels</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {post.channels.map((ch) => (
            <div
              key={ch.channel}
              className="flex flex-col justify-between gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg)]/60 p-4"
            >
              <div>
                <div className="text-[14px] font-semibold text-[var(--ink)]">
                  {CHANNEL_LABEL[ch.channel]}
                </div>
                <div
                  className={`mt-1 text-[12px] font-medium ${
                    ch.status === "posted"
                      ? "text-[var(--accent)]"
                      : ch.status === "failed"
                        ? "text-[var(--danger)]"
                        : "text-[var(--muted)]"
                  }`}
                >
                  {ch.status}
                </div>
                {ch.error && <p className="mt-1 text-[12px] text-[var(--danger)]">{ch.error}</p>}
              </div>
              <button
                type="button"
                disabled={publishingChannel === ch.channel}
                onClick={() => void handlePublish(ch.channel)}
                className="btn-secondary min-h-[38px] text-[13px]"
              >
                {ch.status === "failed" ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" /> Retry
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />{" "}
                    {ch.status === "posted" ? "Post again" : "Share now"}
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="surface-card p-5">
        <label className="mb-2 block text-[15px] font-semibold text-[var(--ink)]">Caption</label>
        <textarea
          rows={3}
          maxLength={2200}
          value={captionDraft}
          onChange={(e) => setCaptionDraft(e.target.value)}
          className="field-input py-3"
        />
        <div className="mt-3 flex items-center justify-between">
          <span className="text-[12px] text-[var(--muted)]">{captionDraft.length} / 2,200</span>
          <button
            type="button"
            disabled={savingCaption || captionDraft === post.caption}
            onClick={handleSaveCaption}
            className="btn-primary min-h-[40px]"
          >
            {savingCaption ? "Saving..." : "Save caption"}
          </button>
        </div>
      </section>

      <section className="surface-card p-5">
        <h2 className="mb-3 text-[15px] font-semibold text-[var(--ink)]">
          Media ({post.media.length})
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {post.media.map((item) => (
            <div
              key={item.id}
              className="relative aspect-square overflow-hidden rounded-[10px] border border-[var(--border)] bg-[#F0EEE8]"
            >
              <img
                src={item.thumbUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
            </div>
          ))}
        </div>
      </section>

      {post.timeline.length > 0 && (
        <section className="surface-card p-5">
          <h2 className="mb-3 text-[15px] font-semibold text-[var(--ink)]">Timeline</h2>
          <ul className="space-y-2.5 text-[13px]">
            {post.timeline.map((log) => (
              <li key={log.id} className="flex items-baseline justify-between gap-4">
                <span className="text-[var(--ink)]">{log.message}</span>
                <span className="shrink-0 text-[var(--muted)]">
                  {formatShortDate(log.createdAt)}, {formatTimeKolkata(log.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete upload batch?"
        description="This batch will be soft-deleted. You can Undo within 10 seconds."
        confirmLabel="Delete batch"
        destructive
        onConfirm={handleDelete}
        onOpenChange={setConfirmDelete}
      />
    </div>
  );
}
