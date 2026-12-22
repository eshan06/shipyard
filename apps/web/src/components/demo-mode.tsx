"use client";

/**
 * Demo-mode bootstrap + notice.
 *
 * The backend is installed at **module scope** (not in an effect) so the
 * `fetch`/`EventSource` patches are in place before React renders and any SWR
 * hook fires its first request. In a normal build `IS_DEMO` is a compile-time
 * `false`, so this whole file's runtime work is skipped and the demo dataset
 * is tree-shaken out of the bundle.
 *
 * @module
 */

import * as React from "react";

import { IS_DEMO } from "@/demo";
// Aliased to `@/demo/backend.stub` (a no-op) unless NEXT_PUBLIC_DEMO=true, so
// the demo dataset never reaches a production bundle. See next.config.mjs.
import { installDemoBackend } from "@/demo/backend";

if (IS_DEMO) installDemoBackend();

/** Public repo linked from the demo notice. */
const REPO_URL = "https://github.com/eshan06/shipyard";

/**
 * One line at the very top of the page saying this is a demo, with a link to
 * the source. It is part of the page rather than floating over it, so it never
 * covers the chart or a toast. Renders nothing outside demo builds.
 */
export function DemoNotice(): React.JSX.Element | null {
  if (!IS_DEMO) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 bg-ink px-4 py-1.5 text-sm text-surface dark:bg-surface dark:text-ink md:px-8 print:hidden">
      <span>Interactive demo with simulated data</span>
      <a
        href={REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-4 outline-surface hover:decoration-2"
      >
        Source on GitHub
      </a>
    </div>
  );
}
