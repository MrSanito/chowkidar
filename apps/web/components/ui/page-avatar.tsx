"use client";

import * as React from "react";
import { getInitial } from "@/lib/dates";

interface PageAvatarProps {
  name: string;
  avatarUrl?: string | null;
  sizeClass?: string;
  textClass?: string;
}

export function PageAvatar({
  name,
  avatarUrl,
  sizeClass = "h-10 w-10",
  textClass = "text-[14px]",
}: PageAvatarProps) {
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full border border-[var(--border)] bg-[var(--bg)] object-cover`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} ${textClass} flex shrink-0 items-center justify-center rounded-full bg-[var(--accent)] font-semibold text-white`}
    >
      {getInitial(name)}
    </div>
  );
}
