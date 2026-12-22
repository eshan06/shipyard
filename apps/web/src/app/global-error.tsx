"use client";

import * as React from "react";

/**
 * Global error boundary. This replaces the **root layout** when an error is
 * thrown above the segment boundaries (e.g. in the root layout/providers), so
 * it must render its own `<html>`/`<body>` and cannot depend on the app's
 * stylesheets being loaded. The colors are the light theme's, written out.
 *
 * @param props.error - The thrown error (with an optional `digest`).
 * @param props.reset - Attempts to re-render the app.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): React.JSX.Element {
  React.useEffect(() => {
    console.error("[global] fatal error:", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          background: "#e4eae7",
          color: "#0b2b33",
          fontFamily: "Archivo, 'Helvetica Neue', Arial, sans-serif",
        }}
      >
        <main style={{ maxWidth: 560, padding: "16vh 24px 24px" }}>
          <h1 style={{ margin: 0, fontSize: 26, lineHeight: 1.25 }}>
            Shipyard couldn&apos;t load
          </h1>
          <p style={{ margin: "8px 0 20px", fontSize: 16, lineHeight: 1.5 }}>
            Your previews are not affected. Loading the page again usually fixes
            this.
            {error.digest ? (
              <span style={{ display: "block", color: "#40595f" }}>
                Reference {error.digest}
              </span>
            ) : null}
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              minHeight: 44,
              padding: "0 16px",
              border: "1px solid #0b2b33",
              borderRadius: 0,
              background: "#0b2b33",
              color: "#eef2f0",
              font: "inherit",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
