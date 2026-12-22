"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Shared control styling. Text is 16px on touch screens, below which iOS zooms
 * the page when a field is focused.
 */
const controlClass =
  "w-full border border-mid bg-surface px-2.5 text-ink placeholder:text-mid disabled:opacity-60 aria-[invalid=true]:border-oxide coarse:min-h-11 coarse:text-md";

/** A single-line text input. */
export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(controlClass, "h-9", className)} {...props} />
));
Input.displayName = "Input";

/** A multi-line text input. */
export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(controlClass, "resize-y py-2", className)}
    {...props}
  />
));
Textarea.displayName = "Textarea";

/** Props for {@link Field}. */
export interface FieldProps {
  /** The control's label. */
  label: React.ReactNode;
  /** The control's id (also derives `<id>-note` for the hint/error). */
  htmlFor: string;
  /** Quiet guidance under the control, replaced by `error` when set. */
  hint?: React.ReactNode;
  /** What is wrong and how to fix it. */
  error?: string | null;
  children: React.ReactNode;
}

/**
 * A label, its control, and one line of guidance. Point the control's
 * `aria-describedby` at `<htmlFor>-note` to have the line announced.
 */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: FieldProps): React.JSX.Element {
  return (
    <div className="grid gap-1.5">
      <label
        id={`${htmlFor}-label`}
        htmlFor={htmlFor}
        className="text-base font-semibold"
      >
        {label}
      </label>
      {children}
      {error || hint ? (
        <p
          id={`${htmlFor}-note`}
          className={cn("text-sm", error ? "text-oxide" : "text-mid")}
        >
          {error ?? hint}
        </p>
      ) : null}
    </div>
  );
}
