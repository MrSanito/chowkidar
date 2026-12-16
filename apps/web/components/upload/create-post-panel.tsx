"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  Check,
  ChevronRight,
  CloudUpload,
  ImagePlus,
  Loader2,
  MapPin,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Send,
  Smile,
  Users,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageAvatar } from "@/components/ui/page-avatar";
import { renderCaptionTemplate } from "@/lib/dates";
import { useComposerStore, type UploadItem } from "@/store/composer-store";
import { useScheduleSettingsStore } from "@/store/settings-store";
import { useToastStore } from "@/store/toast-store";

interface PageSummary {
  id: string;
  name: string;
  igUserId: string | null;
  igUsername: string | null;
  avatarUrl: string | null;
}

const EMOJI_QUICK_LIST = ["😊", "📸", "✨", "❤️", "🙏", "🎉", "💍", "🌸", "🔥", "👏"];
const ALLOWED_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_CAPTION = 2200;

async function computeFileHash(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth || 1200, height: img.naturalHeight || 900 });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 1200, height: 900 });
    };
    img.src = url;
  });
}

export function CreatePostPanel() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const {
    isOpen,
    pageId,
    caption,
    album,
    location,
    peopleTags,
    shareInstagram,
    shareStory,
    scheduledAt,
    saveOnly,
    items,
    isSubmitting,
    closeComposer,
    openComposer,
    setField,
    addItems,
    updateItem,
    removeItem,
    resetComposer,
  } = useComposerStore();

  const { captionTemplate, selectedPageId } = useScheduleSettingsStore();

  const [mobileTab, setMobileTab] = React.useState<"edit" | "preview">("edit");
  const [showEmojiPicker, setShowEmojiPicker] = React.useState(false);
  const [showSchedulePicker, setShowSchedulePicker] = React.useState(false);
  const [showLocationInput, setShowLocationInput] = React.useState(false);
  const [showPeopleInput, setShowPeopleInput] = React.useState(false);
  const [peopleDraft, setPeopleDraft] = React.useState("");
  const [isDragging, setIsDragging] = React.useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = React.useState(false);
  const defaultCaptionRef = React.useRef<string>("");
  const startedOnBackdropRef = React.useRef(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/me");
      if (!res.ok) throw new Error("Failed loading profile");
      return (await res.json()) as { user: { name: string; pages: PageSummary[] } };
    },
    staleTime: 60_000,
  });

  const pages = meQuery.data?.user.pages ?? [];
  const activePage =
    pages.find((p) => p.id === pageId) ??
    pages.find((p) => p.id === selectedPageId) ??
    pages[0] ??
    null;

  // Pre-select default connected Page when composer opens
  React.useEffect(() => {
    if (isOpen && !pageId && activePage) {
      setField("pageId", activePage.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activePage?.id]);

  // Apply caption template when selecting a Page and caption is empty
  React.useEffect(() => {
    if (isOpen && activePage && !caption.trim()) {
      const rendered = renderCaptionTemplate(captionTemplate, activePage.name);
      defaultCaptionRef.current = rendered;
      setField("caption", rendered);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, pageId]);

  const hasUnsavedChanges =
    items.length > 0 ||
    album.trim().length > 0 ||
    location.trim().length > 0 ||
    peopleTags.length > 0 ||
    scheduledAt.length > 0 ||
    (caption.trim().length > 0 && caption !== defaultCaptionRef.current);

  const requestClose = React.useCallback(() => {
    if (isSubmitting) return;
    if (hasUnsavedChanges) {
      setShowDiscardConfirm(true);
    } else {
      closeComposer();
    }
  }, [isSubmitting, hasUnsavedChanges, closeComposer]);

  const handleConfirmDiscard = React.useCallback(() => {
    setShowDiscardConfirm(false);
    setShowEmojiPicker(false);
    setShowSchedulePicker(false);
    setShowLocationInput(false);
    setShowPeopleInput(false);
    defaultCaptionRef.current = "";
    resetComposer();
  }, [resetComposer]);

  // Escape key closes/minimizes while uploading or saving, otherwise confirms discard for edits
  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !showDiscardConfirm) {
        e.preventDefault();
        if (isSubmitting || items.some((i) => i.status === "uploading" || i.status === "pending")) {
          closeComposer();
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, showDiscardConfirm, isSubmitting, items, closeComposer, requestClose]);

  const uploadSingle = React.useCallback(
    async (item: UploadItem) => {
      if (!item.file) return;
      updateItem(item.id, { status: "uploading", progress: 8, error: undefined });
      try {
        const formData = new FormData();
        formData.append("file", item.file);

        const xhrResult = await new Promise<{
          url: string;
          thumbUrl: string;
          sizeBytes: number;
          hash: string;
        }>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", "/api/upload");
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable) {
              const pct = Math.max(8, Math.min(92, Math.round((ev.loaded / ev.total) * 100)));
              updateItem(item.id, { progress: pct });
            }
          };
          xhr.onload = () => {
            try {
              const body = JSON.parse(xhr.responseText || "{}");
              if (xhr.status >= 200 && xhr.status < 300) {
                resolve(body);
              } else {
                reject(new Error(body.error || "Upload failed"));
              }
            } catch {
              reject(new Error("Upload failed"));
            }
          };
          xhr.onerror = () => reject(new Error("Network error during upload"));
          xhr.send(formData);
        });

        updateItem(item.id, {
          status: "done",
          progress: 100,
          uploadedUrl: xhrResult.url,
          thumbUrl: xhrResult.thumbUrl,
          sizeBytes: xhrResult.sizeBytes,
          hash: xhrResult.hash,
        });
      } catch (err) {
        updateItem(item.id, {
          status: "error",
          error: err instanceof Error ? err.message : "Upload failed",
        });
      }
    },
    [updateItem]
  );

  const handleFiles = React.useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const existingHashes = new Set(useComposerStore.getState().items.map((i) => i.hash));
      const newItems: UploadItem[] = [];
      let duplicates = 0;
      let rejected = 0;

      for (const file of files) {
        if (!ALLOWED_MIME.has(file.type) || file.size > 15 * 1024 * 1024) {
          rejected += 1;
          continue;
        }
        const hash = await computeFileHash(file);
        if (existingHashes.has(hash)) {
          duplicates += 1;
          continue;
        }
        existingHashes.add(hash);
        const dims = await readImageDimensions(file);
        newItems.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          width: dims.width,
          height: dims.height,
          sizeBytes: file.size,
          hash,
          progress: 0,
          status: "pending",
        });
      }

      if (rejected > 0) {
        pushToast({
          message: `${rejected} file skipped (sirf JPEG/PNG/WebP under 15MB allowed)`,
          tone: "error",
        });
      }
      if (duplicates > 0) {
        pushToast({ message: `${duplicates} duplicate photo skipped` });
      }
      if (newItems.length > 0) {
        addItems(newItems);
        await Promise.all(newItems.map((it) => uploadSingle(it)));
      }
    },
    [addItems, pushToast, uploadSingle]
  );

  React.useEffect(() => {
    if (!isOpen) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith("image/")
      );
      if (files.length > 0) {
        void handleFiles(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [isOpen, handleFiles]);

  const handleSubmit = async () => {
    const targetPageId = pageId || activePage?.id;
    if (!targetPageId) {
      pushToast({ message: "Pehle Facebook Page connect karo", tone: "error" });
      return;
    }
    const stillUploading = items.some((i) => i.status === "uploading" || i.status === "pending");
    if (stillUploading) {
      pushToast({ message: "Photos upload ho rahe hain, thoda ruko..." });
      return;
    }
    const readyMedia = items
      .filter((i) => i.status === "done" && i.uploadedUrl)
      .map((i) => ({
        id: i.id,
        type: "image" as const,
        url: i.uploadedUrl!,
        thumbUrl: i.thumbUrl ?? i.uploadedUrl!,
        width: i.width,
        height: i.height,
        sizeBytes: i.sizeBytes,
        hash: i.hash,
      }));

    if (readyMedia.length === 0 && !caption.trim()) {
      pushToast({ message: "Caption ya photo add karo", tone: "error" });
      return;
    }

    setField("isSubmitting", true);
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageId: targetPageId,
          caption: caption.slice(0, MAX_CAPTION),
          album: album.trim() || `${activePage?.name ?? "Page"} Shoot`,
          location: location.trim() || null,
          peopleTags,
          shareFacebook: !saveOnly,
          shareInstagram: !saveOnly && shareInstagram,
          shareStory: !saveOnly && shareStory,
          saveOnly,
          scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
          media: readyMedia,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        pushToast({ message: json.error || "Save nahi ho saka", tone: "error" });
        setField("isSubmitting", false);
        return;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["posts"] }),
        queryClient.invalidateQueries({ queryKey: ["activity"] }),
        queryClient.invalidateQueries({ queryKey: ["pages"] }),
      ]);

      pushToast({
        message: saveOnly
          ? "Batch saved (track only)"
          : scheduledAt
            ? "Post scheduled!"
            : json.mode === "mock"
              ? "Post saved & simulated publish done (mock mode)"
              : "Post published!",
      });
      resetComposer();
    } catch {
      pushToast({ message: "Network error while saving post", tone: "error" });
      setField("isSubmitting", false);
    }
  };

  const uploadingCount = items.filter((i) => i.status === "uploading" || i.status === "pending").length;
  const doneCount = items.filter((i) => i.status === "done").length;
  const overallProgress =
    items.length === 0
      ? 0
      : Math.round(
          items.reduce((sum, it) => {
            if (it.status === "done") return sum + 100;
            if (it.status === "uploading") return sum + it.progress;
            return sum;
          }, 0) / items.length
        );
  const allProcessingServer =
    uploadingCount > 0 &&
    items
      .filter((i) => i.status === "uploading" || i.status === "pending")
      .every((i) => i.status === "uploading" && i.progress >= 92);

  if (!isOpen) {
    if (items.length === 0 && !isSubmitting) return null;
    return (
      <button
        type="button"
        onClick={() => openComposer()}
        className="fixed bottom-20 right-4 z-50 flex items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--ink)] px-4 py-2.5 text-[13px] font-medium text-white shadow-xl transition hover:scale-[1.02] md:bottom-6 md:right-6"
      >
        {isSubmitting || uploadingCount > 0 ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4ADE80]" />
        ) : (
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#4ADE80]" />
        )}
        {isSubmitting
          ? saveOnly
            ? "Saving batch..."
            : scheduledAt
              ? "Scheduling post..."
              : "Publishing post..."
          : uploadingCount > 0
            ? `Uploading ${doneCount}/${items.length} · ${overallProgress}%`
            : `${items.length} draft photos ready`}
      </button>
    );
  }

  const pageName = activePage?.name ?? meQuery.data?.user.name ?? "Your Page";
  const pageAvatarUrl = activePage?.avatarUrl ?? null;
  const previewPhotos = items.slice(0, 4);
  const extraPreviewCount = Math.max(0, items.length - 3);
  const hasContent = caption.trim().length > 0 || items.length > 0;
  const visibleThumbs = items.slice(0, 4);
  const extraThumbCount = Math.max(0, items.length - 4);
  const ringCircumference = 2 * Math.PI * 15;

  const submitLabel = saveOnly
    ? "Saving batch..."
    : scheduledAt
      ? "Scheduling post..."
      : "Publishing post...";
  const submitHint = saveOnly
    ? "Storing your photos and caption safely"
    : scheduledAt
      ? "Setting up your scheduled publish time"
      : "Uploading and sending to your connected page";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-0 backdrop-blur-[1px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create post"
      onPointerDown={(e) => {
        startedOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (startedOnBackdropRef.current && e.target === e.currentTarget) {
          closeComposer();
        }
        startedOnBackdropRef.current = false;
      }}
    >
      <div
        className="animate-modal-in relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg)] shadow-2xl sm:h-[min(820px,calc(100vh-2rem))] sm:max-w-[1060px] sm:rounded-[20px] sm:border sm:border-[var(--border)] md:grid md:grid-cols-[440px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            void handleFiles(e.dataTransfer.files);
          }
        }}
      >
        {/* Top live progress bar spanning modal width */}
        {(uploadingCount > 0 || isSubmitting) && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-40 h-1 overflow-hidden bg-[var(--accent-soft)]">
            {isSubmitting || allProcessingServer ? (
              <div className="animate-progress-indeterminate h-full rounded-full bg-[var(--accent)]" />
            ) : (
              <div
                className="relative h-full overflow-hidden rounded-r-full bg-[var(--accent)] transition-[width] duration-300 ease-out"
                style={{ width: `${Math.max(6, overallProgress)}%` }}
              >
                <div className="animate-upload-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent" />
              </div>
            )}
          </div>
        )}

        {/* Full-modal saving / publishing overlay (backdrop outside remains clickable to minimize) */}
        {isSubmitting && (
          <div
            role="status"
            aria-live="polite"
            className="animate-overlay-in absolute inset-0 z-30 flex items-center justify-center bg-bg/85 px-6 backdrop-blur-[3px]"
          >
            <div className="surface-card flex w-full max-w-sm flex-col items-center p-7 text-center shadow-xl">
              <div className="relative flex h-16 w-16 items-center justify-center">
                <span className="absolute inset-0 rounded-full border-[3px] border-[var(--accent-soft)]" />
                <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-transparent border-t-[var(--accent)] border-r-[var(--accent)]/40" />
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                  {saveOnly ? (
                    <CloudUpload className="h-5 w-5 animate-pulse" />
                  ) : scheduledAt ? (
                    <CalendarClock className="h-5 w-5 animate-pulse" />
                  ) : (
                    <Send className="h-5 w-5 animate-pulse" />
                  )}
                </span>
              </div>

              <h3 className="mt-4 text-[17px] font-semibold text-[var(--ink)]">{submitLabel}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">{submitHint}</p>

              <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--accent-soft)]">
                <div className="animate-progress-indeterminate h-full rounded-full bg-[var(--accent)]" />
              </div>

              <p className="mt-3.5 text-[11px] text-[var(--muted)]">
                Click outside to keep working in the background
              </p>
            </div>
          </div>
        )}
        {/* Mobile Tabs */}
        <div className="flex shrink-0 border-b border-[var(--border)] bg-white md:hidden">
          <button
            type="button"
            onClick={() => setMobileTab("edit")}
            className={`min-h-[44px] flex-1 text-[14px] font-medium ${
              mobileTab === "edit"
                ? "border-b-2 border-[var(--accent)] text-[var(--accent)]"
                : "text-[var(--muted)]"
            }`}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("preview")}
            className={`min-h-[44px] flex-1 text-[14px] font-medium ${
              mobileTab === "preview"
                ? "border-b-2 border-[var(--accent)] text-[var(--accent)]"
                : "text-[var(--muted)]"
            }`}
          >
            Preview
          </button>
        </div>

        {/* Left Pane */}
        <div
          className={`min-h-0 min-w-0 flex-col overflow-hidden bg-white md:border-r md:border-[var(--border)] ${
            mobileTab === "preview" ? "hidden md:flex" : "flex flex-1"
          }`}
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
            <div className="flex items-center gap-3">
              <PageAvatar name={pageName} avatarUrl={pageAvatarUrl} />
              <h2 className="text-[18px] font-semibold text-[var(--ink)]">Create post</h2>
            </div>
            <button
              type="button"
              onClick={uploadingCount > 0 ? closeComposer : requestClose}
              aria-label="Close create post"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--ink)] hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {/* Facebook Page selector (Page = Client) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="composer-page"
                  className="text-[13px] font-medium text-[var(--muted)]"
                >
                  Facebook Page
                </label>
                <a
                  href="/api/auth/facebook"
                  className="text-[12px] font-medium text-[var(--accent)] hover:underline"
                >
                  Reconnect Pages
                </a>
              </div>
              <select
                id="composer-page"
                value={pageId || activePage?.id || ""}
                onChange={(e) => setField("pageId", e.target.value)}
                className="field-input"
              >
                {pages.length === 0 ? (
                  <option value="">No pages connected</option>
                ) : (
                  pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* People & Location chips */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowPeopleInput((v) => !v)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 text-[13px] font-medium transition ${
                  peopleTags.length > 0 || showPeopleInput
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-white text-[var(--ink)] hover:bg-black/5"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                People {peopleTags.length > 0 ? `(${peopleTags.length})` : ""}
              </button>
              <button
                type="button"
                onClick={() => setShowLocationInput((v) => !v)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 text-[13px] font-medium transition ${
                  location || showLocationInput
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-white text-[var(--ink)] hover:bg-black/5"
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                {location ? location : "Location"}
              </button>
            </div>

            {showPeopleInput && (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={peopleDraft}
                  onChange={(e) => setPeopleDraft(e.target.value)}
                  placeholder="IG handle or name..."
                  className="field-input"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && peopleDraft.trim()) {
                      e.preventDefault();
                      setField("peopleTags", [...peopleTags, peopleDraft.trim()]);
                      setPeopleDraft("");
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!peopleDraft.trim()) return;
                    setField("peopleTags", [...peopleTags, peopleDraft.trim()]);
                    setPeopleDraft("");
                  }}
                  className="btn-secondary shrink-0"
                >
                  Add
                </button>
              </div>
            )}
            {peopleTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {peopleTags.map((tag, i) => (
                  <span
                    key={`${tag}-${i}`}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--bg)] px-2.5 py-1 text-[12px] text-[var(--ink)]"
                  >
                    @{tag}
                    <button
                      type="button"
                      aria-label={`Remove ${tag}`}
                      onClick={() =>
                        setField(
                          "peopleTags",
                          peopleTags.filter((_, idx) => idx !== i)
                        )
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {showLocationInput && (
              <input
                type="text"
                value={location}
                onChange={(e) => setField("location", e.target.value)}
                placeholder="Add location (e.g. Ahmedabad, Gujarat)"
                className="field-input"
              />
            )}

            {/* Caption Box */}
            <div className="relative rounded-[12px] border border-[var(--border)] bg-white p-3.5 focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/15">
              <textarea
                rows={4}
                maxLength={MAX_CAPTION}
                value={caption}
                onChange={(e) => setField("caption", e.target.value)}
                placeholder="Write a caption..."
                className="w-full resize-none bg-transparent text-[14px] leading-relaxed text-[var(--ink)] placeholder:text-[var(--muted)]/60 outline-none"
              />
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[12px] text-[var(--muted)]">
                  {caption.length} / {MAX_CAPTION.toLocaleString("en-IN")}
                </span>
                <button
                  type="button"
                  aria-label="Insert emoji"
                  onClick={() => setShowEmojiPicker((v) => !v)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] hover:bg-black/5 hover:text-[var(--ink)]"
                >
                  <Smile className="h-4 w-4" />
                </button>
              </div>
              {showEmojiPicker && (
                <div className="mt-2 flex flex-wrap gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-2">
                  {EMOJI_QUICK_LIST.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        setField("caption", (caption + em).slice(0, MAX_CAPTION));
                        setShowEmojiPicker(false);
                      }}
                      className="rounded-md p-1.5 text-[18px] hover:bg-white"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="composer-album"
                className="mb-1 block text-[12px] font-medium text-[var(--muted)]"
              >
                Album name (optional)
              </label>
              <input
                id="composer-album"
                type="text"
                value={album}
                onChange={(e) => setField("album", e.target.value)}
                placeholder={`${pageName} Shoot`}
                className="field-input"
              />
            </div>

            {/* Uploaded Media */}
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-[var(--ink)]">Uploaded media</h3>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[13px] font-medium text-[var(--accent)] hover:underline"
                >
                  Add more
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFiles(e.target.files);
                    e.target.value = "";
                  }
                }}
              />

              {uploadingCount > 0 && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-3 rounded-[12px] border border-[#b7d9cc] bg-accent-soft/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="flex items-center gap-2 font-medium text-[var(--accent)]">
                      <CloudUpload className="h-4 w-4 shrink-0 animate-pulse" />
                      {allProcessingServer
                        ? "Processing on server..."
                        : `Uploading ${doneCount} of ${items.length} photos...`}
                    </span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">
                      {overallProgress}%
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/80">
                    {allProcessingServer ? (
                      <div className="animate-progress-indeterminate h-full rounded-full bg-[var(--accent)]" />
                    ) : (
                      <div
                        className="relative h-full overflow-hidden rounded-full bg-[var(--accent)] transition-[width] duration-300 ease-out"
                        style={{ width: `${Math.max(6, overallProgress)}%` }}
                      >
                        <div className="animate-upload-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {items.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex min-h-[100px] w-full flex-col items-center justify-center gap-2 rounded-[12px] border border-dashed px-4 py-5 text-center transition ${
                    isDragging
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border-strong)] bg-[var(--bg)]/60 hover:bg-[var(--bg)]"
                  }`}
                >
                  <ImagePlus className="h-5 w-5 text-[var(--muted)]" />
                  <span className="text-[13px] font-medium text-[var(--ink)]">
                    Drop photos, click to select, or paste
                  </span>
                  <span className="text-[12px] text-[var(--muted)]">
                    JPEG recommended for Instagram · Max 15 MB each
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {visibleThumbs.map((item) => {
                    const isUploading = item.status === "uploading" || item.status === "pending";
                    const pct = item.status === "pending" ? 0 : item.progress;
                    const strokeOffset = ringCircumference * (1 - pct / 100);
                    return (
                      <div
                        key={item.id}
                        className="relative h-[74px] w-[74px] shrink-0 overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--bg)]"
                      >
                        <img
                          src={item.previewUrl}
                          alt=""
                          className={`h-full w-full object-cover transition duration-300 ${
                            isUploading ? "scale-[1.03] brightness-75" : ""
                          }`}
                        />

                        {isUploading && (
                          <div className="absolute inset-0 flex items-center justify-center overflow-hidden bg-black/35 backdrop-blur-[1px]">
                            <div className="animate-upload-shimmer pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                            <div className="relative flex h-10 w-10 items-center justify-center">
                              {item.status === "pending" || pct >= 92 ? (
                                <Loader2 className="h-6 w-6 animate-spin text-white drop-shadow" />
                              ) : (
                                <>
                                  <svg
                                    viewBox="0 0 36 36"
                                    className="h-10 w-10 -rotate-90 drop-shadow"
                                    aria-hidden="true"
                                  >
                                    <circle
                                      cx="18"
                                      cy="18"
                                      r="15"
                                      fill="none"
                                      stroke="rgba(255,255,255,0.28)"
                                      strokeWidth="3"
                                    />
                                    <circle
                                      cx="18"
                                      cy="18"
                                      r="15"
                                      fill="none"
                                      stroke="#4ADE80"
                                      strokeWidth="3"
                                      strokeLinecap="round"
                                      strokeDasharray={ringCircumference}
                                      strokeDashoffset={strokeOffset}
                                      className="transition-[stroke-dashoffset] duration-200 ease-out"
                                    />
                                  </svg>
                                  <span className="absolute text-[10px] font-semibold tabular-nums text-white">
                                    {pct}%
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        )}

                        {item.status === "done" && (
                          <span
                            aria-label="Uploaded"
                            className="animate-check-pop absolute bottom-1 left-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow"
                          >
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}

                        <button
                          type="button"
                          aria-label="Remove photo"
                          onClick={() => removeItem(item.id)}
                          className="absolute right-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ink)]/85 text-white hover:bg-[var(--ink)]"
                        >
                          <X className="h-3 w-3" />
                        </button>

                        {item.status === "error" && (
                          <button
                            type="button"
                            onClick={() => void uploadSingle(item)}
                            title={item.error || "Retry upload"}
                            className="absolute inset-0 flex items-center justify-center bg-black/55 text-white"
                          >
                            <RefreshCw className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {extraThumbCount > 0 && (
                    <div className="flex h-[74px] w-[74px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--bg)] text-[14px] font-medium text-[var(--ink)]">
                      +{extraThumbCount}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Add more photos"
                    className="flex h-[74px] w-[54px] shrink-0 items-center justify-center rounded-[10px] border border-dashed border-[var(--border-strong)] text-[var(--muted)] hover:bg-[var(--bg)]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Share section */}
            <div className="pt-1">
              <h3 className="mb-2 text-[15px] font-semibold text-[var(--ink)]">Share</h3>
              <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                <div className="flex min-h-[54px] items-center justify-between py-2">
                  <div>
                    <div className="text-[14px] font-medium text-[var(--ink)]">Post audience</div>
                    <div className="text-[12px] text-[var(--muted)]">Public</div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--muted)]" />
                </div>
                <button
                  type="button"
                  onClick={() => setField("shareInstagram", !shareInstagram)}
                  className="flex min-h-[54px] w-full items-center justify-between py-2 text-left hover:bg-black/[0.02]"
                >
                  <div>
                    <div className="text-[14px] font-medium text-[var(--ink)]">
                      Share to Instagram
                    </div>
                    <div className="text-[12px] text-[var(--muted)]">
                      {shareInstagram ? "On" : "Off"}
                      {activePage?.igUsername ? ` · @${activePage.igUsername}` : ""}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--muted)]" />
                </button>
                <button
                  type="button"
                  onClick={() => setField("shareStory", !shareStory)}
                  className="flex min-h-[54px] w-full items-center justify-between py-2 text-left hover:bg-black/[0.02]"
                >
                  <div>
                    <div className="text-[14px] font-medium text-[var(--ink)]">Share to story</div>
                    <div className="text-[12px] text-[var(--muted)]">
                      {shareStory ? "On" : "Off"}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--muted)]" />
                </button>
              </div>

              <label className="mt-2 flex cursor-pointer items-center gap-2 text-[13px] text-[var(--muted)]">
                <input
                  type="checkbox"
                  checked={saveOnly}
                  onChange={(e) => setField("saveOnly", e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                Save only (don&apos;t post to Facebook yet)
              </label>

              {showSchedulePicker && (
                <div className="mt-3 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-3">
                  <label className="mb-1 flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink)]">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Schedule date &amp; time
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(e) => setField("scheduledAt", e.target.value)}
                      className="field-input"
                    />
                    {scheduledAt && (
                      <button
                        type="button"
                        onClick={() => setField("scheduledAt", "")}
                        className="btn-secondary shrink-0"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 border-t border-[var(--border)] bg-white px-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] pt-3 sm:px-5 sm:pb-3.5 sm:pt-3.5">
            <button
              type="button"
              onClick={() => setShowSchedulePicker((v) => !v)}
              className="btn-secondary min-w-[120px]"
            >
              {scheduledAt ? "Edit time" : "Schedule"}
            </button>
            <button
              type="button"
              disabled={isSubmitting || uploadingCount > 0}
              onClick={handleSubmit}
              className="btn-primary flex-1"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : uploadingCount > 0 ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Uploading {doneCount}/{items.length}...
                </>
              ) : saveOnly ? (
                "Save batch"
              ) : scheduledAt ? (
                "Schedule post"
              ) : (
                "Post"
              )}
            </button>
          </div>
        </div>

        {/* Right Pane: Live Preview */}
        <div
          className={`min-h-0 min-w-0 flex-col overflow-y-auto bg-[var(--bg)] p-6 md:p-8 ${
            mobileTab === "edit" ? "hidden md:flex" : "flex flex-1"
          }`}
        >
          <div className="mb-4 flex shrink-0 items-center justify-between gap-2">
            <h3 className="text-[18px] font-semibold text-[var(--ink)]">Preview</h3>
            {uploadingCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[12px] font-medium text-[var(--accent)]">
                <Loader2 className="h-3 w-3 animate-spin" />
                {allProcessingServer ? "Processing..." : `Uploading ${overallProgress}%`}
              </span>
            )}
          </div>
          <div className="shrink-0 overflow-hidden rounded-[14px] border border-[var(--border)] bg-white">
            <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
              <div className="flex min-w-0 items-center gap-3">
                <PageAvatar name={pageName} avatarUrl={pageAvatarUrl} />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold text-[var(--ink)]">
                    {pageName}
                  </div>
                  <div className="truncate text-[12px] text-[var(--muted)]">
                    {scheduledAt ? "Scheduled" : "Just now"} · Public
                    {location ? ` · ${location}` : ""}
                  </div>
                </div>
              </div>
              <MoreHorizontal className="h-5 w-5 shrink-0 text-[var(--muted)]" />
            </div>

            {caption.trim() ? (
              <p className="whitespace-pre-wrap break-words px-4 pb-3 text-[14px] leading-relaxed text-[var(--ink)]">
                {caption}
              </p>
            ) : !hasContent ? (
              <p className="px-4 pb-5 pt-1 text-[14px] text-[var(--muted)]/70">
                Start typing or add photos to preview your post.
              </p>
            ) : null}

            {/* Media collage: absolute-positioned imgs inside min-h-0 overflow-hidden cells prevent tall photos from overflowing */}
            {items.length === 1 && (
              <div className="relative flex w-full shrink-0 items-center justify-center overflow-hidden bg-[#F0EEE8]">
                <img
                  src={previewPhotos[0]!.previewUrl}
                  alt=""
                  className="block max-h-[420px] w-full object-contain"
                />
              </div>
            )}

            {items.length === 2 && (
              <div className="relative grid h-[300px] w-full shrink-0 grid-cols-2 grid-rows-[minmax(0,1fr)] gap-0.5 overflow-hidden bg-white">
                {previewPhotos.slice(0, 2).map((it) => (
                  <div key={it.id} className="relative min-h-0 min-w-0 overflow-hidden bg-[#F0EEE8]">
                    <img
                      src={it.previewUrl}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover object-center"
                    />
                  </div>
                ))}
              </div>
            )}

            {items.length === 3 && (
              <div className="relative grid h-[320px] w-full shrink-0 grid-cols-[1.15fr_1fr] grid-rows-[minmax(0,1fr)] gap-0.5 overflow-hidden bg-white">
                <div className="relative min-h-0 min-w-0 overflow-hidden bg-[#F0EEE8]">
                  <img
                    src={previewPhotos[0]!.previewUrl}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover object-center"
                  />
                </div>
                <div className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-0.5 overflow-hidden">
                  <div className="relative min-h-0 min-w-0 overflow-hidden bg-[#F0EEE8]">
                    <img
                      src={previewPhotos[1]!.previewUrl}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover object-center"
                    />
                  </div>
                  <div className="relative min-h-0 min-w-0 overflow-hidden bg-[#F0EEE8]">
                    <img
                      src={previewPhotos[2]!.previewUrl}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover object-center"
                    />
                  </div>
                </div>
              </div>
            )}

            {items.length === 4 && (
              <div className="relative grid h-[340px] w-full shrink-0 grid-cols-2 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-0.5 overflow-hidden bg-white">
                {previewPhotos.map((it) => (
                  <div key={it.id} className="relative min-h-0 min-w-0 overflow-hidden bg-[#F0EEE8]">
                    <img
                      src={it.previewUrl}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover object-center"
                    />
                  </div>
                ))}
              </div>
            )}

            {items.length >= 5 && (
              <div className="relative grid h-[320px] w-full shrink-0 grid-cols-[1.15fr_1fr] grid-rows-[minmax(0,1fr)] gap-0.5 overflow-hidden bg-white">
                <div className="relative min-h-0 min-w-0 overflow-hidden bg-[#F0EEE8]">
                  <img
                    src={previewPhotos[0]!.previewUrl}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover object-center"
                  />
                </div>
                <div className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-0.5 overflow-hidden">
                  <div className="relative min-h-0 min-w-0 overflow-hidden bg-[#F0EEE8]">
                    <img
                      src={previewPhotos[1]!.previewUrl}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover object-center"
                    />
                  </div>
                  <div className="relative min-h-0 min-w-0 overflow-hidden bg-[#F0EEE8]">
                    <img
                      src={previewPhotos[2]!.previewUrl}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover object-center"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-[24px] font-semibold text-white">
                      +{extraPreviewCount}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="relative z-10 grid shrink-0 grid-cols-3 border-t border-[var(--border)] bg-white py-2.5 text-center text-[13px] font-medium text-[var(--muted)]">
              <span>Like</span>
              <span>Comment</span>
              <span>Share</span>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={showDiscardConfirm}
        title="Discard post?"
        description="Are you sure you want to discard this draft? Your selected photos and edits will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={handleConfirmDiscard}
        onOpenChange={setShowDiscardConfirm}
      />
    </div>
  );
}
