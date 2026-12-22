"use client";

import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import * as React from "react";

import { cn } from "@/lib/utils";

/** Wraps a subtree to provide shared tooltip timing/config. */
export const TooltipProvider = TooltipPrimitive.Provider;

/** The root Tooltip component (controls open state for one tooltip). */
export const Tooltip = TooltipPrimitive.Root;

/** The element that shows the tooltip on hover/focus. */
export const TooltipTrigger = TooltipPrimitive.Trigger;

/** The tooltip panel, set in reversed ink so it never reads as page content. */
export const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      collisionPadding={8}
      className={cn(
        "z-50 max-w-72 bg-ink px-2.5 py-1.5 text-sm text-surface",
        className,
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
));
TooltipContent.displayName = TooltipPrimitive.Content.displayName;
