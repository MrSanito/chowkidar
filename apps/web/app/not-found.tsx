import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 text-center">
      <h1 className="text-[28px] font-semibold text-[var(--ink)]">Page nahi mila</h1>
      <p className="mt-2 text-[14px] text-[var(--muted)]">
        Ye page exist nahi karta ya move ho gaya hai.
      </p>
      <Link href="/dashboard" className="btn-primary mt-6">
        Go to Today
      </Link>
    </main>
  );
}
