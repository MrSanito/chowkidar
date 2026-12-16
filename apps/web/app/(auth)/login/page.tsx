import Link from "next/link";

const ERROR_MESSAGES: Record<string, string> = {
  oauth_cancelled: "Facebook login cancel ho gaya.",
  invalid_state: "Invalid ya expired login state. Dobara try karo.",
  unauthorized: "Yeh account allowed nahi hai.",
  auth_failed: "Facebook se connect karte waqt error aaya. Dobara try karo.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const errorMessage = error ? ERROR_MESSAGES[error] ?? "Login failed. Dobara try karo." : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
      <div className="surface-card w-full max-w-md p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[var(--accent)] text-[17px] font-semibold text-white">
            C
          </div>
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-[var(--ink)]">
              Chowkidar
            </h1>
            <p className="text-[13px] text-[var(--muted)]">Studio upload &amp; publishing tracker</p>
          </div>
        </div>

        <p className="mt-5 text-[14px] leading-relaxed text-[var(--muted)]">
          Sign in with Facebook to track daily client uploads and connect your Facebook Pages &amp;
          Instagram Business accounts.
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="mt-5 rounded-[10px] border border-[#FECDCA] bg-[var(--danger-soft)] px-4 py-3 text-[13px] text-[var(--danger)]"
          >
            {errorMessage}
          </div>
        )}

        <a href="/api/auth/facebook" className="btn-primary mt-6 w-full">
          Continue with Facebook
        </a>

        <p className="mt-4 text-center text-[12px] text-[var(--muted)]">
          Tokens stay encrypted at rest (AES-256-GCM).
        </p>

        <div className="mt-5 flex items-center justify-center gap-3 border-t border-[var(--border)] pt-4 text-[12px] text-[var(--muted)]">
          <Link
            href="/privacy"
            className="hover:text-[var(--ink)] hover:underline hover:underline-offset-4"
          >
            Privacy Policy
          </Link>
          <span aria-hidden="true">·</span>
          <Link
            href="/data-deletion"
            className="hover:text-[var(--ink)] hover:underline hover:underline-offset-4"
          >
            Data Deletion
          </Link>
        </div>
      </div>
    </main>
  );
}
