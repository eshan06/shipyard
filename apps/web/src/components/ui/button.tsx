"use client";

import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Button style variants. `primary` is the one filled button on a view; `danger`
 * is outlined where an action starts and `dangerSolid` where it is confirmed;
 * `quiet` is a text button, and `quietDanger` one that starts something
 * destructive.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap border text-base font-semibold disabled:pointer-events-none disabled:opacity-45 coarse:min-h-11 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "border-ink bg-ink text-surface hover:border-hull hover:bg-hull",
        outline: "border-ink text-ink hover:bg-ink hover:text-surface",
        danger: "border-oxide text-oxide hover:bg-oxide hover:text-surface",
        dangerSolid:
          "border-oxide bg-oxide text-surface hover:bg-transparent hover:text-oxide",
        quiet: "border-transparent text-ink hover:bg-water",
        quietDanger:
          "border-transparent text-oxide hover:bg-oxide hover:text-surface",
      },
      size: {
        default: "h-9 px-3.5",
        sm: "h-8 px-2.5 text-sm",
        icon: "size-9 coarse:min-w-11",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

/** Props for {@link Button}. */
export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Render as the child element (Radix `Slot`) instead of a `<button>`. */
  asChild?: boolean;
}

/**
 * A button. Use `asChild` to render a link with button styling (e.g.
 * `<Button asChild><Link .../></Button>`).
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size }), className)}
        ref={ref}
        type={asChild ? undefined : (type ?? "button")}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
