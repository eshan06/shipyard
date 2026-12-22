"use client";

import * as React from "react";
import { Toaster as SonnerToaster } from "sonner";

import { StatusMark } from "@/components/status";

/**
 * The global toast host. Toasts report the result of something the user just
 * did, so success is plain text and only a failure carries a mark.
 */
export function Toaster(): React.JSX.Element {
  return (
    <SonnerToaster
      position="bottom-right"
      closeButton
      icons={{
        // Empty rather than null, which would bring back Sonner's own icons.
        success: <></>,
        info: <></>,
        error: <StatusMark mark="failed" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group flex w-[var(--width)] max-w-full items-center gap-3 border border-ink bg-surface py-3 pl-4 pr-11 font-sans text-base text-ink",
          icon: "shrink-0 empty:hidden",
          title: "font-semibold",
          description: "text-sm text-mid",
          error: "border-oxide",
          closeButton:
            // Sonner styles this button even when unstyled, hence the overrides.
            "!left-auto !right-1.5 !top-1/2 !size-8 !-translate-y-1/2 !rounded-none !border-0 !bg-transparent !text-ink hover:!bg-water [&_svg]:size-3.5",
        },
      }}
    />
  );
}
