"use client";

import { create } from "zustand";

export interface UploadItem {
  id: string;
  file?: File;
  previewUrl: string;
  uploadedUrl?: string;
  thumbUrl?: string;
  width: number;
  height: number;
  sizeBytes: number;
  hash: string;
  progress: number; // 0-100
  status: "pending" | "uploading" | "done" | "error";
  error?: string;
}

interface ComposerState {
  isOpen: boolean;
  pageId: string;
  caption: string;
  album: string;
  location: string;
  peopleTags: string[];
  shareInstagram: boolean;
  shareStory: boolean;
  scheduledAt: string;
  saveOnly: boolean;
  items: UploadItem[];
  isSubmitting: boolean;

  openComposer: (opts?: {
    pageId?: string;
    defaultShareInstagram?: boolean;
    defaultShareStory?: boolean;
  }) => void;
  closeComposer: () => void;
  setField: <
    K extends keyof Pick<
      ComposerState,
      | "pageId"
      | "caption"
      | "album"
      | "location"
      | "peopleTags"
      | "shareInstagram"
      | "shareStory"
      | "scheduledAt"
      | "saveOnly"
      | "isSubmitting"
    >,
  >(
    key: K,
    value: ComposerState[K]
  ) => void;
  addItems: (items: UploadItem[]) => void;
  updateItem: (id: string, patch: Partial<UploadItem>) => void;
  removeItem: (id: string) => void;
  resetComposer: () => void;
}

export const useComposerStore = create<ComposerState>((set) => ({
  isOpen: false,
  pageId: "",
  caption: "",
  album: "",
  location: "",
  peopleTags: [],
  shareInstagram: false,
  shareStory: false,
  scheduledAt: "",
  saveOnly: false,
  items: [],
  isSubmitting: false,

  openComposer: (opts) =>
    set((state) => ({
      isOpen: true,
      pageId: opts?.pageId ?? state.pageId,
      shareInstagram: opts?.defaultShareInstagram ?? state.shareInstagram,
      shareStory: opts?.defaultShareStory ?? state.shareStory,
    })),

  closeComposer: () => set({ isOpen: false }),

  setField: (key, value) => set({ [key]: value } as Partial<ComposerState>),

  addItems: (newItems) =>
    set((state) => {
      const existingHashes = new Set(state.items.map((i) => i.hash));
      const unique = newItems.filter((item) => !existingHashes.has(item.hash));
      return { items: [...state.items, ...unique] };
    }),

  updateItem: (id, patch) =>
    set((state) => ({
      items: state.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    })),

  removeItem: (id) =>
    set((state) => {
      const target = state.items.find((i) => i.id === id);
      if (target && target.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return { items: state.items.filter((i) => i.id !== id) };
    }),

  resetComposer: () =>
    set((state) => {
      for (const item of state.items) {
        if (item.previewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(item.previewUrl);
        }
      }
      return {
        isOpen: false,
        pageId: "",
        caption: "",
        album: "",
        location: "",
        peopleTags: [],
        scheduledAt: "",
        saveOnly: false,
        items: [],
        isSubmitting: false,
      };
    }),
}));
