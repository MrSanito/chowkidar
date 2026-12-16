import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — Chowkidar",
  description:
    "How Chowkidar collects, uses, secures, and deletes data from Facebook Login, Facebook Pages, and Instagram Business accounts.",
};

const LAST_UPDATED = "December 16, 2026";

export default function PrivacyPolicyPage() {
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
            Privacy Policy
          </h1>
          <p className="mt-2 text-[13px] text-[var(--muted)]">Last updated: {LAST_UPDATED}</p>
        </header>

        <div className="mt-7 space-y-7 text-[15px] leading-relaxed text-[var(--ink)]">
          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">1. Overview</h2>
            <p className="text-[var(--muted)]">
              Chowkidar (&ldquo;the App&rdquo;) helps studios and page managers sign in with
              Facebook, connect managed Facebook Pages and linked Instagram Business accounts, track
              daily media uploads, and publish or schedule posts using the official Meta Graph API.
              This policy explains what information we collect, how we use it, how we protect it,
              and how you can delete it.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">
              2. Information We Collect
            </h2>
            <ul className="list-disc space-y-2 pl-5 text-[var(--muted)]">
              <li>
                <strong className="font-medium text-[var(--ink)]">Meta Account Profile:</strong>{" "}
                Your app-scoped Meta user ID and display name via <code>public_profile</code>.
              </li>
              <li>
                <strong className="font-medium text-[var(--ink)]">
                  Connected Pages &amp; Instagram Accounts:
                </strong>{" "}
                Facebook Page IDs, names, avatar URLs, linked Instagram Business account IDs and
                usernames, and Page/User access tokens requested via{" "}
                <code>pages_show_list</code>, <code>pages_read_engagement</code>,{" "}
                <code>pages_manage_posts</code>, <code>instagram_basic</code>,{" "}
                <code>instagram_content_publish</code>, and <code>business_management</code>.
              </li>
              <li>
                <strong className="font-medium text-[var(--ink)]">
                  Studio Content &amp; Publishing Metadata:
                </strong>{" "}
                Captions, album names, optional location and people tags, upload dates, uploaded
                images and metadata (dimensions, file size, SHA-256 hash prefix, public storage URL),
                post scheduling timestamps, channel publishing status, and external post IDs or
                error messages returned by Meta.
              </li>
              <li>
                <strong className="font-medium text-[var(--ink)]">Activity &amp; Session Data:</strong>{" "}
                In-app activity logs (uploads, edits, scheduling, publishing actions, and page
                syncs) and an essential <code>httpOnly</code> session cookie used solely to keep you
                signed in.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">
              3. How We Use Your Information
            </h2>
            <ul className="list-disc space-y-2 pl-5 text-[var(--muted)]">
              <li>Authenticate you with Facebook Login and maintain your active session.</li>
              <li>
                Sync the Facebook Pages and linked Instagram Business accounts that you authorize.
              </li>
              <li>
                Track uploaded media, schedule posts, and publish content strictly to the pages and
                channels you select.
              </li>
              <li>Show publishing status, error diagnostics, and activity history inside the App.</li>
              <li>Maintain security, prevent abuse, and troubleshoot technical errors.</li>
            </ul>
            <p className="text-[var(--muted)]">
              We do <strong className="font-medium text-[var(--ink)]">not</strong> sell your
              personal information, use it for third-party advertising, or share it for data
              brokering.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">
              4. Storage, Encryption &amp; Security
            </h2>
            <ul className="list-disc space-y-2 pl-5 text-[var(--muted)]">
              <li>
                Meta User and Page access tokens are encrypted at rest using{" "}
                <strong className="font-medium text-[var(--ink)]">AES-256-GCM</strong> before being
                stored in PostgreSQL.
              </li>
              <li>
                Browser authentication uses a signed, <code>httpOnly</code>, <code>SameSite=Lax</code>{" "}
                session cookie (with the <code>Secure</code> flag enabled in production).
              </li>
              <li>
                OAuth login requests use a short-lived CSRF <code>state</code> cookie validated on
                callback.
              </li>
              <li>
                Access to pages, posts, uploads, and activity logs is scoped to the authenticated
                user account.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">
              5. Third-Party Service Providers
            </h2>
            <p className="text-[var(--muted)]">
              To operate the App, limited data is processed only by the services required to run
              it:
            </p>
            <ul className="list-disc space-y-2 pl-5 text-[var(--muted)]">
              <li>
                <strong className="font-medium text-[var(--ink)]">Meta Platforms (Graph API):</strong>{" "}
                Authentication, Page syncing, and publishing posts to your selected Facebook Pages
                and Instagram Business accounts.
              </li>
              <li>
                <strong className="font-medium text-[var(--ink)]">Database Hosting (PostgreSQL):</strong>{" "}
                Storing user accounts, encrypted tokens, post metadata, and activity logs.
              </li>
              <li>
                <strong className="font-medium text-[var(--ink)]">
                  Media Storage (e.g., Cloudinary or configured object storage):
                </strong>{" "}
                Hosting uploaded images at HTTPS URLs so they can be previewed and published via
                Meta APIs.
              </li>
              <li>
                <strong className="font-medium text-[var(--ink)]">
                  Background Scheduling (Upstash QStash):
                </strong>{" "}
                Triggering signed background publishing and scheduled job callbacks when enabled.
              </li>
              <li>
                <strong className="font-medium text-[var(--ink)]">
                  Error Monitoring (Sentry / Better Stack):
                </strong>{" "}
                Capturing application errors and diagnostics when enabled.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">
              6. Data Retention &amp; Deletion
            </h2>
            <p className="text-[var(--muted)]">
              We retain your account profile, encrypted tokens, connected Page records, posts, and
              activity logs only for as long as needed to provide the App or until you request
              deletion. You can revoke access at any time from your Facebook Business Integrations
              settings or request permanent deletion of your App data.
            </p>
            <p className="text-[var(--muted)]">
              See our{" "}
              <Link
                href="/data-deletion"
                className="font-medium text-[var(--accent)] underline underline-offset-4 hover:text-[var(--accent-hover)]"
              >
                User Data Deletion Instructions
              </Link>{" "}
              for step-by-step details.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">
              7. Changes to This Policy
            </h2>
            <p className="text-[var(--muted)]">
              We may update this Privacy Policy as the App evolves or to remain compliant with Meta
              Platform Policies and applicable laws. The &ldquo;Last updated&rdquo; date at the top
              reflects the latest revision.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold text-[var(--ink)]">8. Contact</h2>
            <p className="text-[var(--muted)]">
              If you have questions about this Privacy Policy or your data, please contact{" "}
              {contactEmail ? (
                <a
                  href={`mailto:${contactEmail}`}
                  className="font-medium text-[var(--accent)] underline underline-offset-4 hover:text-[var(--accent-hover)]"
                >
                  {contactEmail}
                </a>
              ) : (
                "the app administrator using the developer contact email listed in Meta for this app"
              )}
              .
            </p>
          </section>
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] pt-6 text-[13px] text-[var(--muted)]">
          <div className="flex flex-wrap gap-4">
            <Link
              href="/data-deletion"
              className="hover:text-[var(--ink)] hover:underline hover:underline-offset-4"
            >
              Data Deletion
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
