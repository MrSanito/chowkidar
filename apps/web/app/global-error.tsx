"use client";

import * as React from "react";
import * as Sentry from "@sentry/nextjs";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-[#F6F5F1] px-4 text-center text-[#1B1B18]">
        <h1 className="text-[24px] font-semibold">Kuch gadbad ho gayi</h1>
        <p className="mt-2 text-[14px] text-[#5F5E58]">
          Error logged. Dobara try karo ya Today pe wapas jao.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={reset}
            className="min-h-[44px] rounded-[10px] border border-[#E4E1D8] bg-white px-4 text-[14px] font-medium"
          >
            Retry
          </button>
          <Link
            href="/dashboard"
            className="inline-flex min-h-[44px] items-center rounded-[10px] bg-[#1F5F4A] px-4 text-[14px] font-medium text-white"
          >
            Go to Today
          </Link>
        </div>
      </body>
    </html>
  );
}
