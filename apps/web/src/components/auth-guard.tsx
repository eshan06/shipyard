"use client";

import { usePathname, useRouter } from "next/navigation";
import * as React from "react";

import { Logo } from "@/components/logo";
import { ErrorState } from "@/components/states";
import { ApiError } from "@/lib/api";
import { useMe } from "@/lib/hooks";

/** A bare page with the name on it, shown while the session is checked. */
function Splash(): React.JSX.Element {
  return (
    <div className="px-4 py-3.5 md:px-8" role="status" aria-label="Loading">
      <Logo />
    </div>
  );
}

/**
 * A retryable page for transient `/me` failures (network blip, 500, API
 * restart). Unlike a 401 this does NOT log the user out, because their session
 * may still be valid, so we offer a retry instead of bouncing them to `/login`
 * and discarding their deep link.
 */
function ApiUnreachable({
  onRetry,
}: {
  onRetry: () => void;
}): React.JSX.Element {
  return (
    <main className="px-4 py-3.5 md:px-8">
      <Logo />
      <ErrorState
        className="mt-16 max-w-xl"
        title="Couldn't reach the Shipyard API"
        description="Your session didn't load. This is usually temporary, and you haven't been signed out."
        onRetry={onRetry}
      />
    </main>
  );
}

/**
 * Client-side auth guard for the dashboard.
 *
 * Calls {@link useMe}; while loading it renders a bare page. On a **401** it
 * redirects to `/login`, carrying a `?next=<pathname>` param so the deep link
 * is honoured after sign-in. On any **other** error (network/5xx) it renders a
 * retryable panel instead of logging the user out. Once authenticated it
 * renders `children`.
 *
 * @param props.children - The protected subtree.
 */
export function AuthGuard({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const router = useRouter();
  const pathname = usePathname();
  const { data, error, isLoading, mutate } = useMe();

  const isUnauthorized = error instanceof ApiError && error.isUnauthorized;

  React.useEffect(() => {
    if (!isUnauthorized) return;
    const next =
      pathname && pathname !== "/"
        ? `?next=${encodeURIComponent(pathname)}`
        : "";
    router.replace(`/login${next}`);
  }, [isUnauthorized, pathname, router]);

  if (isLoading) return <Splash />;
  // 401 → redirecting to /login (show splash meanwhile).
  if (isUnauthorized) return <Splash />;
  // Transient failure → offer retry instead of a logout bounce.
  if (error) return <ApiUnreachable onRetry={() => void mutate()} />;
  if (!data) return <Splash />;

  return <>{children}</>;
}
