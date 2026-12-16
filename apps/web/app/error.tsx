"use client";

import Link from "next/link";

export default function GlobalErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 text-center">
      <h1 className="text-[24px] font-semibold text-[var(--ink)]">Kuch gadbad ho gayi</h1>
      <p className="mt-2 text-[14px] text-[var(--muted)]">Dobara try karo ya Today pe wapas jao.</p>
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={reset} className="btn-secondary">
          Retry
        </button>
        <Link href="/dashboard" className="btn-primary">
          Go to Today
        </Link>
      </div>
    </main>
  );
}
