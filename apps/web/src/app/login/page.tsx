"use client";

import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";
import { StatusMark, type Mark } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { ANALYTICS_EVENTS, trackEvent } from "@/lib/analytics";
import { api, ApiError } from "@/lib/api";
import { useMe } from "@/lib/hooks";

/**
 * Whether the dev-login (password-less) path is available. Mirrors the API's
 * `DEV_AUTH` gate: in production `POST /auth/dev-login` is disabled, so the form
 * would be broken AND would leak internal seeded emails — render it only in dev.
 */
const DEV_AUTH_ENABLED =
  process.env.NEXT_PUBLIC_DEV_AUTH === "true" ||
  process.env.NODE_ENV === "development";

/** Seeded demo accounts shown as login hints (from `packages/db/prisma/seed.ts`). */
const DEMO_ACCOUNTS: ReadonlyArray<{ email: string; role: string }> = [
  { email: "alice@acme.dev", role: "Owner" },
  { email: "bob@acme.dev", role: "Admin" },
  { email: "carol@acme.dev", role: "Member" },
  { email: "erin@acme.dev", role: "Viewer" },
];

/** The marks a newcomer will see most, and what each one tells them. */
const MARKS: ReadonlyArray<{ mark: Mark; name: string; meaning: string }> = [
  {
    mark: "building",
    name: "Building",
    meaning: "Images are being built from the pull request.",
  },
  {
    mark: "deploying",
    name: "Deploying",
    meaning: "The build worked and its services are starting.",
  },
  {
    mark: "running",
    name: "Running",
    meaning: "The preview is up at its own address.",
  },
  {
    mark: "failed",
    name: "Failed",
    meaning: "The build or a service broke. The log says where.",
  },
  {
    mark: "stopped",
    name: "Stopped",
    meaning: "Shut down when idle, or by hand. Redeploy to bring it back.",
  },
];

/** Resolve a safe in-app redirect target from the `?next=` param. */
function safeNext(next: string | null): string {
  // Only allow same-origin, absolute in-app paths. Block both `//evil.com` and
  // the backslash form `/\evil.com` (browsers normalize `\` to `/`, so the
  // latter is also protocol-relative → an open redirect). Require a single
  // leading `/` NOT followed by another `/` or `\`.
  if (next && /^\/(?![/\\])/.test(next) && !next.includes("\\")) return next;
  return "/";
}

/**
 * The login page: "Sign in with GitHub" and, in dev only, a password-less
 * dev-login form, beside an introduction to the status marks. Honours a
 * `?next=` deep link and, if the visitor is already authenticated, bounces
 * straight into the app.
 */
function LoginInner(): React.JSX.Element {
  const router = useRouter();
  const search = useSearchParams();
  const next = safeNext(search.get("next"));
  const me = useMe();

  const [email, setEmail] = React.useState(
    DEV_AUTH_ENABLED ? "alice@acme.dev" : "",
  );
  const [submitting, setSubmitting] = React.useState(false);

  // Already authenticated → skip the login page and honour `next`.
  React.useEffect(() => {
    if (me.data) router.replace(next);
  }, [me.data, next, router]);

  const onSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await api.devLogin(email.trim());
      // Refresh the /me cache BEFORE navigating. This page's own useMe()
      // cached a 401 when it mounted; navigating first would let AuthGuard
      // read that stale error and bounce straight back here
      // (shouldRetryOnError is off, so it never self-heals in time).
      await me.mutate();
      // Buffered now; flushed once the authenticated app mounts after redirect.
      trackEvent(ANALYTICS_EVENTS.signedIn, { method: "dev" });
      toast.success(`Signed in as ${user.name ?? user.email}`);
      router.push(next);
    } catch (err) {
      toast.error("Couldn't sign in", {
        description:
          err instanceof ApiError
            ? err.message
            : "The Shipyard API didn't answer. Check that it's running.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(26rem,2fr)_3fr]">
      <div className="px-4 py-6 sm:px-10 lg:py-10">
        <Logo />
        <div className="mt-16 max-w-sm lg:mt-[16vh]">
          <h1 className="text-xl font-bold tracking-tight [font-stretch:108%]">
            Sign in
          </h1>
          <p className="mt-1.5 text-mid">
            Every pull request gets its own live environment, and it is torn
            down when you&apos;re done.
          </p>
          <Button asChild className="mt-6 w-full">
            <a href={api.githubAuthUrl()}>Sign in with GitHub</a>
          </Button>

          {DEV_AUTH_ENABLED ? (
            <form
              onSubmit={(e) => void onSubmit(e)}
              className="mt-10 grid gap-4 border-t border-line pt-5"
            >
              <Field
                label="Development sign-in"
                htmlFor="email"
                hint="No password. Only available in development."
              >
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-describedby="email-note"
                  required
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                {DEMO_ACCOUNTS.map((acct) => (
                  <Button
                    key={acct.email}
                    variant="outline"
                    size="sm"
                    aria-pressed={email === acct.email}
                    className="aria-pressed:bg-ink aria-pressed:text-surface"
                    title={acct.email}
                    onClick={() => setEmail(acct.email)}
                  >
                    {acct.role}
                  </Button>
                ))}
              </div>
              <Button type="submit" variant="outline" disabled={submitting}>
                {submitting ? "Signing in" : "Sign in with email"}
              </Button>
            </form>
          ) : null}
        </div>
      </div>

      <div className="border-ink bg-water px-4 py-10 max-lg:border-t sm:px-10 lg:flex lg:items-center lg:border-l-4 lg:px-16">
        <div className="w-full max-w-xl">
          <h2 className="mb-5 text-lg font-bold">What the marks mean</h2>
          <ul className="border-t border-ink/30">
            {MARKS.map(({ mark, name, meaning }) => (
              <li
                key={mark}
                className="grid grid-cols-[2rem_6rem_minmax(0,1fr)] items-center gap-x-4 border-b border-ink/30 py-4 max-sm:grid-cols-[2rem_minmax(0,1fr)]"
              >
                <StatusMark
                  mark={mark}
                  className="size-8 max-sm:row-span-2"
                />
                <span className="text-md font-bold">{name}</span>
                <span>{meaning}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}

/**
 * Login page wrapper. `useSearchParams` requires a Suspense boundary to keep the
 * route from opting the whole page into forced dynamic rendering at build.
 */
export default function LoginPage(): React.JSX.Element {
  return (
    <React.Suspense fallback={null}>
      <LoginInner />
    </React.Suspense>
  );
}
