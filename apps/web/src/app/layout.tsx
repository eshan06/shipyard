import { Archivo, Chivo_Mono } from "next/font/google";

import { DemoNotice } from "@/components/demo-mode";
import { Providers } from "@/components/providers";

import type { Metadata, Viewport } from "next";

import "./globals.css";

/**
 * Self-hosted fonts via `next/font` (bundled at build, no runtime Google CDN
 * dependency / IP leak / CSP conflict). Archivo carries the whole interface;
 * its width axis lets headings run slightly wide, like signage. Chivo Mono is
 * only for logs, commit hashes, commands, and other literal strings.
 */
const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});
const chivoMono = Chivo_Mono({
  subsets: ["latin"],
  variable: "--font-chivo-mono",
  display: "swap",
});

/** Static document metadata for the dashboard. */
export const metadata: Metadata = {
  title: {
    default: "Shipyard",
    template: "%s | Shipyard",
  },
  description:
    "A temporary live environment for every pull request, torn down when it is no longer needed.",
};

/** Viewport + theme color configuration (the page ground in each theme). */
export const viewport: Viewport = {
  themeColor: "#e4eae7",
};

/**
 * The root layout: sets up the HTML shell, wires the global client providers
 * (theme, tooltips, toasts, SWR), and applies the base font stack. Uses
 * `suppressHydrationWarning` because `next-themes` mutates the `class` on
 * `<html>` before React hydrates.
 *
 * @param props.children - The routed page subtree.
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${chivoMono.variable} font-sans`}
      suppressHydrationWarning
    >
      <body>
        {/* Demo builds only: installs the in-memory backend and says so. */}
        <DemoNotice />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
