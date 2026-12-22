"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as React from "react";

import { cn } from "@/lib/utils";

/** The root Tabs container (controls the active tab). */
export const Tabs = TabsPrimitive.Root;

/**
 * The row of tabs, ruled off from the panel below. It scrolls sideways instead
 * of wrapping when a phone can't fit it.
 */
export const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "flex gap-6 overflow-x-auto max-sm:gap-4 overflow-y-hidden border-b border-ink [scrollbar-width:none]",
      className,
    )}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

/** One tab. The active one is bold with a heavy rule under it. */
export const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "h-10 shrink-0 whitespace-nowrap border-b-[3px] border-transparent pt-[3px] text-base text-mid -outline-offset-2 hover:text-ink data-[state=active]:border-ink data-[state=active]:font-bold data-[state=active]:text-ink coarse:h-11",
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

/** The panel for one tab. */
export const TabsContent = TabsPrimitive.Content;
