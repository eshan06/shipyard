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
        success: null,
        info: null,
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
            "absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center text-ink hover:bg-water [&_svg]:size-3.5",
        },
      }}
    />
  );
}
