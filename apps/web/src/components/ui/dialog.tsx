"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

/** The root Dialog component (controls open state). */
export const Dialog = DialogPrimitive.Root;

/**
 * The centered dialog panel over a dimmed page, with a close button. Radix
 * traps focus, closes on Escape, and returns focus to the opener.
 */
export const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-pitch/60" />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "scroll-quiet fixed left-1/2 top-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-5 overflow-y-auto border border-ink bg-ground p-6 text-ink outline-none",
        className,
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close className="absolute right-3 top-3 grid size-9 place-items-center hover:bg-water coarse:size-11">
        <X className="size-4" aria-hidden />
        <span className="sr-only">Close</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

/** The dialog's title and what will happen, in that order. */
export function DialogHeader({
  title,
  description,
}: {
  title: React.ReactNode;
  description: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="grid gap-2 pr-8">
      <DialogPrimitive.Title className="text-lg font-bold">
        {title}
      </DialogPrimitive.Title>
      <DialogPrimitive.Description className="text-base text-mid">
        {description}
      </DialogPrimitive.Description>
    </div>
  );
}

/** The dialog's actions. The confirming action goes last. */
export function DialogFooter({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      {children}
    </div>
  );
}
