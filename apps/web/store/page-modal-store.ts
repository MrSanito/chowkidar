"use client";

import { create } from "zustand";

interface PageModalState {
  pageId: string | null;
  openPageModal: (pageId: string) => void;
  closePageModal: () => void;
}

export const usePageModalStore = create<PageModalState>((set) => ({
  pageId: null,
  openPageModal: (pageId) => set({ pageId }),
  closePageModal: () => set({ pageId: null }),
}));
