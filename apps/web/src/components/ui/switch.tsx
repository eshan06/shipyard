"use client";

import * as SwitchPrimitives from "@radix-ui/react-switch";
import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * An on/off control built on Radix `Switch`. Off is an open square on an empty
 * track; on fills the track, so the state reads without color. Give it an
 * `id` and a `<label htmlFor>`, or an `aria-label`.
 */
export const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    ref={ref}
    className={cn(
      "group relative inline-flex h-5 w-10 shrink-0 items-center border border-ink bg-surface transition-colors before:absolute before:-inset-3 before:content-[''] disabled:opacity-45 data-[state=checked]:bg-ink",
      className,
    )}
    {...props}
  >
    <SwitchPrimitives.Thumb className="block size-3 translate-x-[3px] border border-ink bg-surface transition-transform data-[state=checked]:translate-x-[23px]" />
  </SwitchPrimitives.Root>
));
Switch.displayName = SwitchPrimitives.Root.displayName;
