"use client";

import * as React from "react";

import { ErrorState } from "@/components/states";

/**
 * Route-level error boundary for the dashboard segment. A render/runtime
 * exception in any dashboard route is caught here and shown with a "Try again"
 * reset, instead of blanking the whole route with Next's default error screen.
 *
 * @param props.error - The thrown error (with an optional `digest`).
 * @param props.reset - Re-renders the segment to attempt recovery.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): React.JSX.Element {
  React.useEffect(() => {
    // Surface for local debugging / server log correlation via `digest`.
    console.error("[dashboard] render error:", error);
  }, [error]);

  return (
    <div className="max-w-2xl pt-6">
      <ErrorState
        title="This page couldn't be shown"
        description="Something in it broke. You are still signed in, and the other pages still work."
        onRetry={reset}
      />
      {error.message ? (
        <p className="mt-4 font-mono text-sm [overflow-wrap:anywhere]">
          {error.message}
          {error.digest ? (
            <span className="block text-mid">Reference {error.digest}</span>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
