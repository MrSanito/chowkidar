"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getKolkataDateKey } from "@/lib/dates";

export interface ScheduleSettingsState {
  // Stored in browser localStorage as requested
  uploadDays: number[]; // 0=Sun .. 6=Sat; default [1,3,5,6] = Mon, Wed, Fri, Sat
  reminderEnabled: boolean;
  reminderTime: string; // "19:00"
  allowOffDayUploads: boolean;
  defaultShareInstagram: boolean;
  defaultShareStory: boolean;
  captionTemplate: string;
  selectedPageId: string | null;
  skippedByDate: Record<string, string[]>; // { "2026-12-16": [clientId] }
  snoozedUntilByClient: Record<string, number>; // { clientId: unixMs }
  hydrated: boolean;

  setHydrated: () => void;
  toggleUploadDay: (dayIndex: number) => void;
  setReminderEnabled: (enabled: boolean) => void;
  setReminderTime: (time: string) => void;
  setAllowOffDayUploads: (allow: boolean) => void;
  setDefaultShareInstagram: (value: boolean) => void;
  setDefaultShareStory: (value: boolean) => void;
  setCaptionTemplate: (template: string) => void;
  setSelectedPageId: (pageId: string | null) => void;
  skipClientToday: (clientId: string, dateKey?: string) => void;
  unskipClientToday: (clientId: string, dateKey?: string) => void;
  snoozeClient: (clientId: string, minutes?: number) => void;
}

export const useScheduleSettingsStore = create<ScheduleSettingsState>()(
  persist(
    (set) => ({
      uploadDays: [1, 3, 5, 6], // Mon, Wed, Fri, Sat -> "4 din / week"
      reminderEnabled: true,
      reminderTime: "19:00",
      allowOffDayUploads: true,
      defaultShareInstagram: false,
      defaultShareStory: false,
      captionTemplate: "{client} ke liye photos, {date}",
      selectedPageId: null,
      skippedByDate: {},
      snoozedUntilByClient: {},
      hydrated: false,

      setHydrated: () => set({ hydrated: true }),

      toggleUploadDay: (dayIndex) =>
        set((state) => {
          const exists = state.uploadDays.includes(dayIndex);
          const next = exists
            ? state.uploadDays.filter((d) => d !== dayIndex)
            : [...state.uploadDays, dayIndex];
          return { uploadDays: next };
        }),

      setReminderEnabled: (reminderEnabled) => set({ reminderEnabled }),
      setReminderTime: (reminderTime) => set({ reminderTime }),
      setAllowOffDayUploads: (allowOffDayUploads) => set({ allowOffDayUploads }),
      setDefaultShareInstagram: (defaultShareInstagram) => set({ defaultShareInstagram }),
      setDefaultShareStory: (defaultShareStory) => set({ defaultShareStory }),
      setCaptionTemplate: (captionTemplate) => set({ captionTemplate }),
      setSelectedPageId: (selectedPageId) => set({ selectedPageId }),

      skipClientToday: (clientId, dateKey) =>
        set((state) => {
          const key = dateKey ?? getKolkataDateKey(new Date());
          const current = state.skippedByDate[key] ?? [];
          if (current.includes(clientId)) return state;
          return {
            skippedByDate: {
              ...state.skippedByDate,
              [key]: [...current, clientId],
            },
          };
        }),

      unskipClientToday: (clientId, dateKey) =>
        set((state) => {
          const key = dateKey ?? getKolkataDateKey(new Date());
          const current = state.skippedByDate[key] ?? [];
          return {
            skippedByDate: {
              ...state.skippedByDate,
              [key]: current.filter((id) => id !== clientId),
            },
          };
        }),

      snoozeClient: (clientId, minutes = 60) =>
        set((state) => ({
          snoozedUntilByClient: {
            ...state.snoozedUntilByClient,
            [clientId]: Date.now() + minutes * 60 * 1000,
          },
        })),
    }),
    {
      name: "chowkidar-schedule-settings-v1",
      partialize: (state) => ({
        uploadDays: state.uploadDays,
        reminderEnabled: state.reminderEnabled,
        reminderTime: state.reminderTime,
        allowOffDayUploads: state.allowOffDayUploads,
        defaultShareInstagram: state.defaultShareInstagram,
        defaultShareStory: state.defaultShareStory,
        captionTemplate: state.captionTemplate,
        selectedPageId: state.selectedPageId,
        skippedByDate: state.skippedByDate,
        snoozedUntilByClient: state.snoozedUntilByClient,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
      },
    }
  )
);
