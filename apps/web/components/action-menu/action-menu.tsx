"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { MoreHorizontal } from "lucide-react";

export interface ActionMenuItem {
  label: string;
  icon?: React.ReactNode;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  separatorBefore?: boolean;
}

interface ActionMenuProps {
  items: ActionMenuItem[];
  ariaLabel?: string;
  align?: "start" | "center" | "end";
}

export function ActionMenu({
  items,
  ariaLabel = "More actions",
  align = "end",
}: ActionMenuProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={6}
          className="z-50 min-w-[200px] rounded-[12px] border border-[var(--border)] bg-white p-1.5 shadow-[0_10px_30px_rgba(27,27,24,0.12)]"
        >
          {items.map((item, idx) => (
            <React.Fragment key={`${item.label}-${idx}`}>
              {item.separatorBefore && (
                <DropdownMenu.Separator className="my-1 h-px bg-[var(--border)]" />
              )}
              <DropdownMenu.Item
                disabled={item.disabled}
                title={item.disabled ? item.disabledReason : undefined}
                onSelect={(e) => {
                  if (item.disabled) {
                    e.preventDefault();
                    return;
                  }
                  item.onSelect();
                }}
                className={`flex min-h-[40px] cursor-pointer select-none items-center gap-2.5 rounded-[8px] px-3 text-[14px] outline-none transition ${
                  item.disabled
                    ? "cursor-not-allowed text-[var(--muted)]/60"
                    : item.destructive
                      ? "text-[var(--danger)] data-[highlighted]:bg-[var(--danger-soft)]"
                      : "text-[var(--ink)] data-[highlighted]:bg-[#F6F5F1]"
                }`}
              >
                {item.icon && <span className="h-4 w-4 shrink-0">{item.icon}</span>}
                <span className="flex-1 truncate">{item.label}</span>
              </DropdownMenu.Item>
            </React.Fragment>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
