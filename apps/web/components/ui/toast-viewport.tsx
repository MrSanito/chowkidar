"use client";

import { X } from "lucide-react";
import { useToastStore } from "@/store/toast-store";

export function ToastViewport() {
  const { toasts, dismiss } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-[calc(8.75rem+env(safe-area-inset-bottom))] left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 flex-col gap-2 md:bottom-6 md:left-auto md:right-6 md:translate-x-0"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center gap-3 rounded-[12px] border px-4 py-3 text-[14px] shadow-lg ${
            toast.tone === "error"
              ? "border-[#FECDCA] bg-[var(--danger-soft)] text-[var(--danger)]"
              : "border-[var(--border)] bg-[var(--ink)] text-white"
          }`}
        >
          <span className="min-w-0 flex-1 break-words">{toast.message}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={async () => {
                await toast.onUndo?.();
                dismiss(toast.id);
              }}
              className="shrink-0 rounded-[8px] bg-white/15 px-2.5 py-1 text-[13px] font-medium text-white hover:bg-white/25"
            >
              {toast.undoLabel ?? "Undo"}
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => dismiss(toast.id)}
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
