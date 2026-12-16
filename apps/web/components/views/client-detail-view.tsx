"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Copy, Download, Eye, Plus, Star, Trash2, X } from "lucide-react";
import { ActionMenu } from "@/components/action-menu/action-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageAvatar } from "@/components/ui/page-avatar";
import { formatShortDate } from "@/lib/dates";
import type { MediaItem } from "@/lib/media";
import { useComposerStore } from "@/store/composer-store";
import { useScheduleSettingsStore } from "@/store/settings-store";
import { useToastStore } from "@/store/toast-store";

interface PostGroup {
  id: string;
  caption: string;
  album: string;
  takenOn: string;
  status: string;
  photoCount: number;
  media: MediaItem[];
}

interface PageDetail {
  id: string;
  fbPageId: string;
  name: string;
  igUsername: string | null;
  avatarUrl: string | null;
  note: string | null;
  status: "active" | "needs_reconnect";
  totalPhotos: number;
  totalPosts: number;
  posts: PostGroup[];
}

export function ClientDetailView({ clientId }: { clientId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const openComposer = useComposerStore((s) => s.openComposer);
  const { defaultShareInstagram, defaultShareStory } = useScheduleSettingsStore();

  const [lightbox, setLightbox] = React.useState<MediaItem | null>(null);
  const [removeTarget, setRemoveTarget] = React.useState<{
    postId: string;
    mediaId: string;
  } | null>(null);

  const pageQuery = useQuery({
    queryKey: ["page", clientId],
    queryFn: async () => {
      const res = await fetch(`/api/pages/${clientId}`);
      if (!res.ok) throw new Error("Page load nahi hua");
      return (await res.json()) as { page: PageDetail };
    },
  });

  const handleSetCover = async (postId: string, mediaId: string) => {
    const res = await fetch(`/api/posts/${postId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ coverMediaId: mediaId }),
    });
    if (!res.ok) return pushToast({ message: "Failed", tone: "error" });
    await queryClient.invalidateQueries({ queryKey: ["page", clientId] });
    pushToast({ message: "Cover photo updated" });
  };

  const handleRemoveMedia = async () => {
    if (!removeTarget) return;
    const res = await fetch(`/api/posts/${removeTarget.postId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ removeMediaId: removeTarget.mediaId }),
    });
    if (!res.ok) return pushToast({ message: "Remove failed", tone: "error" });
    setRemoveTarget(null);
    await queryClient.invalidateQueries({ queryKey: ["page", clientId] });
    pushToast({ message: "Photo removed from batch" });
  };

  if (pageQuery.isLoading) {
    return <div className="surface-card h-[320px] animate-pulse bg-white/60" />;
  }
  if (pageQuery.isError || !pageQuery.data) {
    return (
      <div className="surface-card flex flex-col items-center gap-3 p-10 text-center">
        <p className="text-[14px] text-[var(--muted)]">Page nahi mila.</p>
        <Link href="/clients" className="btn-secondary">
          Back to Pages
        </Link>
      </div>
    );
  }

  const page = pageQuery.data.page;

  return (
    <div className="space-y-6">
      <Link
        href="/clients"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--ink)]"
      >
        <ArrowLeft className="h-4 w-4" />
        Pages
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <PageAvatar
            name={page.name}
            avatarUrl={page.avatarUrl}
            sizeClass="h-12 w-12"
            textClass="text-[17px]"
          />
          <div>
            <h1 className="text-[28px] font-semibold tracking-tight text-[var(--ink)]">
              {page.name}
            </h1>
            <p className="mt-0.5 text-[14px] text-[var(--muted)]">
              {page.totalPhotos} photos · {page.totalPosts} batches
              {page.igUsername ? ` · IG @${page.igUsername}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              openComposer({
                pageId: page.id,
                defaultShareInstagram,
                defaultShareStory,
              })
            }
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Upload for {page.name}
          </button>
          <ActionMenu
            ariaLabel="Page options"
            items={[
              {
                label: "Export history (CSV)",
                icon: <Download className="h-4 w-4" />,
                onSelect: () => {
                  window.location.href = `/api/pages/${page.id}/export`;
                },
              },
            ]}
          />
        </div>
      </header>

      {page.posts.length === 0 ? (
        <div className="surface-card flex flex-col items-center gap-3 p-10 text-center">
          <p className="text-[14px] text-[var(--muted)]">Abhi is page ke koi posts nahi hain.</p>
          <button
            type="button"
            onClick={() =>
              openComposer({
                pageId: page.id,
                defaultShareInstagram,
                defaultShareStory,
              })
            }
            className="btn-primary"
          >
            + Upload photos
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {page.posts.map((post) => (
            <section key={post.id} className="space-y-3">
              <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-[var(--bg)]/95 py-2 backdrop-blur-sm">
                <div>
                  <Link
                    href={`/posts/${post.id}`}
                    className="text-[16px] font-semibold text-[var(--ink)] hover:underline"
                  >
                    {formatShortDate(post.takenOn)} · {post.album || "Upload batch"}
                  </Link>
                  <p className="text-[13px] text-[var(--muted)]">
                    {post.photoCount} photos · {post.status}
                  </p>
                </div>
                <ActionMenu
                  ariaLabel="Batch actions"
                  items={[
                    {
                      label: "View batch details",
                      icon: <Eye className="h-4 w-4" />,
                      onSelect: () => router.push(`/posts/${post.id}`),
                    },
                    {
                      label: "Copy caption",
                      icon: <Copy className="h-4 w-4" />,
                      disabled: !post.caption,
                      onSelect: () => {
                        void navigator.clipboard.writeText(post.caption);
                        pushToast({ message: "Caption copied" });
                      },
                    },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {post.media.map((item) => (
                  <div
                    key={item.id}
                    className="group relative overflow-hidden rounded-[12px] border border-[var(--border)] bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => setLightbox(item)}
                      className="relative block aspect-square w-full overflow-hidden bg-[#F0EEE8]"
                    >
                      <img
                        src={item.thumbUrl}
                        alt={item.altText ?? ""}
                        className="absolute inset-0 h-full w-full object-cover object-center"
                      />
                    </button>

                    {item.isCover && (
                      <span className="absolute bottom-2 left-2 rounded-full bg-[var(--ink)]/80 px-2 py-0.5 text-[11px] font-medium text-white">
                        Cover
                      </span>
                    )}

                    <div className="absolute right-1 top-1 rounded-[10px] bg-white/85 backdrop-blur-sm">
                      <ActionMenu
                        ariaLabel="Photo actions"
                        items={[
                          {
                            label: "Preview",
                            icon: <Eye className="h-4 w-4" />,
                            onSelect: () => setLightbox(item),
                          },
                          {
                            label: "Download",
                            icon: <Download className="h-4 w-4" />,
                            onSelect: () => {
                              const a = document.createElement("a");
                              a.href = item.url;
                              a.download = "";
                              a.click();
                            },
                          },
                          {
                            label: "Set as cover",
                            icon: <Star className="h-4 w-4" />,
                            disabled: Boolean(item.isCover),
                            disabledReason: "Already cover photo",
                            onSelect: () => void handleSetCover(post.id, item.id),
                          },
                          {
                            label: "Copy link",
                            icon: <Copy className="h-4 w-4" />,
                            onSelect: () => {
                              void navigator.clipboard.writeText(window.location.origin + item.url);
                              pushToast({ message: "Link copied" });
                            },
                          },
                          {
                            label: "Remove photo",
                            icon: <Trash2 className="h-4 w-4" />,
                            destructive: true,
                            separatorBefore: true,
                            onSelect: () => setRemoveTarget({ postId: post.id, mediaId: item.id }),
                          },
                        ]}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            aria-label="Close preview"
            onClick={() => setLightbox(null)}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightbox.url}
            alt={lightbox.altText ?? ""}
            className="max-h-[85vh] max-w-full rounded-[12px] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove photo?"
        description="This removes the photo from the post's media list."
        confirmLabel="Remove"
        destructive
        onConfirm={handleRemoveMedia}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
      />
    </div>
  );
}
