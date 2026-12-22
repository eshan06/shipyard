"use client";

import * as React from "react";

import { AnalyticsProvider } from "@/components/analytics-provider";
import { AuthGuard } from "@/components/auth-guard";
import { CommandPaletteProvider } from "@/components/command-palette";
import { Topbar } from "@/components/layout/topbar";
import { RoutePrewarm } from "@/components/route-prewarm";

/**
 * The authenticated dashboard shell: the top bar over one full-width column, so
 * the chart gets the whole page. Wraps every dashboard route, guards access,
 * and hosts the global command palette.
 *
 * @param props.children - The routed dashboard page.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <AuthGuard>
      <AnalyticsProvider>
        <CommandPaletteProvider>
          <RoutePrewarm />
          <a
            href="#content"
            className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-ink focus:px-4 focus:py-2 focus:text-surface"
          >
            Skip to content
          </a>
          <Topbar />
          <main
            id="content"
            tabIndex={-1}
            className="mx-auto max-w-page px-4 pb-20 pt-6 outline-none md:px-8"
          >
            {children}
          </main>
        </CommandPaletteProvider>
      </AnalyticsProvider>
    </AuthGuard>
  );
}
