import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "User Data Deletion — Chowkidar",
  description: "How to revoke Facebook access and delete your data from Chowkidar.",
};

const VALID_CODE_RE = /^[a-zA-Z0-9-]{1,64}$/;

export default async function DataDeletionPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code } = await searchParams;
  const confirmationCode = code && VALID_CODE_RE.test(code) ? code : null;
  const contactEmail = process.env.CONTACT_EMAIL?.trim() || null;

  return (
    <main className="min-h-screen bg-[var(--bg)] px-4 py-10 sm:py-14">
      <article className="surface-card mx-auto w-full max-w-3xl p-6 sm:p-10">
        <header className="border-b border-[var(--border)] pb-6">
          <Link
            href="/login"
            className="inline-flex items-center gap-2.5 text-[var(--ink)] transition-opacity hover:opacity-80"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--accent)] text-[15px] font-semibold text-white">
              C
            </span>
            <span className="text-[16px] font-semibold tracking-tight">Chowkidar</span>
          </Link>

          <h1 className="mt-6 text-[28px] font-semibold tracking-tight text-[var(--ink)] sm:text-[32px]">
            User Data Deletion
          </h1>
          <p className="mt-2 text-[14px] text-[var(--muted)]">
            Instructions for removing your Facebook connection and deleting stored Chowkidar data.
          </p>
        </header>

        {confirmationCode && (
          <div
            role="status"
            className="mt-6 rounded-[12px] border border-[#b7d9cc] bg-[var(--accent-soft)] p-4 text-[14px] text-[var(--ink)]"
          >
            <p className="font-semibold text-[var(--accent)]">Data deletion request processed</p>
            <p className="mt-1 text-[var(--muted)]">
              Your Chowkidar account record, encrypted Meta tokens, connected Page records, post
              records, and activity logs have been deleted from our database.
            </p>
            <p className="mt-2 text-[13px] text-[var(--ink)]">
              Confirmation code:{" "}
              <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[12px]">
                {confirmationCode}
              </code>
            </p>
          </div>
        )}

        <div className="mt-7 space-y-7 text-[15px] leading-relaxed text-[var(--ink)]">
          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">
              Option 1: Remove Chowkidar via Facebook Settings
            </h2>
            <ol className="list-decimal space-y-2 pl-5 text-[var(--muted)]">
              <li>
                Open Facebook and go to{" "}
                <strong className="font-medium text-[var(--ink)]">
                  Settings &amp; Privacy → Settings → Business Integrations
                </strong>{" "}
                (or <strong className="font-medium text-[var(--ink)]">Apps and Websites</strong>).
              </li>
              <li>
                Find <strong className="font-medium text-[var(--ink)]">Chowkidar</strong> in the
                list of connected apps.
              </li>
              <li>
                Click <strong className="font-medium text-[var(--ink)]">Remove</strong> to revoke
                access permissions immediately.
              </li>
              <li>
                When Meta sends a signed data deletion callback to Chowkidar, we delete your user
                account record and cascading database entries automatically and provide a
                confirmation code.
              </li>
            </ol>
          </section>

          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">
              Option 2: Request Manual Deletion
            </h2>
            <p className="text-[var(--muted)]">
              To request deletion directly (including cleanup of any uploaded media files stored in
              configured external object storage), contact{" "}
              {contactEmail ? (
                <a
                  href={`mailto:${contactEmail}?subject=Chowkidar%20Data%20Deletion%20Request`}
                  className="font-medium text-[var(--accent)] underline underline-offset-4 hover:text-[var(--accent-hover)]"
                >
                  {contactEmail}
                </a>
              ) : (
                "the app administrator using the developer contact email listed in Meta for this app"
              )}{" "}
              and include the Facebook display name or Meta user ID associated with your account. We
              will process manual requests promptly and confirm once complete.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">What Gets Deleted</h2>
            <ul className="list-disc space-y-2 pl-5 text-[var(--muted)]">
              <li>Your Meta user profile record (ID and display name).</li>
              <li>Encrypted long-lived User token and Page access tokens.</li>
              <li>Connected Facebook Page and Instagram Business account records.</li>
              <li>Drafts, scheduled posts, publishing status records, and activity logs.</li>
            </ul>
            <p className="text-[var(--muted)]">
              Note: Content that has already been published to your Facebook Pages or Instagram
              accounts remains on Meta&apos;s platforms until you delete it directly on Facebook or
              Instagram.
            </p>
          </section>
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] pt-6 text-[13px] text-[var(--muted)]">
          <div className="flex flex-wrap gap-4">
            <Link
              href="/privacy"
              className="hover:text-[var(--ink)] hover:underline hover:underline-offset-4"
            >
              Privacy Policy
            </Link>
            <Link
              href="/login"
              className="hover:text-[var(--ink)] hover:underline hover:underline-offset-4"
            >
              Back to Login
            </Link>
          </div>
          <span>Chowkidar</span>
        </footer>
      </article>
    </main>
  );
}
