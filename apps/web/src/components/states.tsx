"use client";

import * as React from "react";

import { StatusMark } from "@/components/status";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Props for {@link EmptyState}. */
export interface EmptyStateProps {
  /** What isn't here. */
  title: string;
  /** Why, and what makes something appear. */
  description?: React.ReactNode;
  /** Optional next step (e.g. a button). */
  action?: React.ReactNode;
  /** Extra classes for the container. */
  className?: string;
}

/** Stands in for a list with nothing in it, and says how to change that. */
export function EmptyState({
  title,
  description,
  action,
  className,
}: EmptyStateProps): React.JSX.Element {
  return (
    <div className={cn("border-y border-line py-8", className)}>
      <p className="text-md font-semibold">{title}</p>
      {description ? (
        <p className="mt-1 max-w-prose text-mid">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** Props for {@link ErrorState}. */
export interface ErrorStateProps {
  /** What failed, e.g. "Couldn't load previews". */
  title: string;
  /** Detail, typically `error.message`. */
  description?: string;
  /** Called when the user clicks "Try again" (omit to hide the button). */
  onRetry?: () => void;
  /** Extra classes for the container. */
  className?: string;
}

/** Stands in for content that failed to load, with a way to try again. */
export function ErrorState({
  title,
  description,
  onRetry,
  className,
}: ErrorStateProps): React.JSX.Element {
  return (
    <div role="alert" className={cn("border-y border-oxide py-8", className)}>
      <p className="flex items-center gap-2.5 text-md font-semibold text-oxide">
        <StatusMark mark="failed" className="size-4" />
        {title}
      </p>
      {description ? (
        <p className="mt-1 max-w-prose break-words">{description}</p>
      ) : null}
      {onRetry ? (
        <Button variant="outline" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

/**
 * The ruled lines a table or list is about to be written on, with a word about
 * what is coming. The word waits a moment, so a quick load doesn't flash it.
 */
export function LoadingRows({
  rows = 5,
  label = "Loading",
  className,
}: {
  rows?: number;
  label?: string;
  className?: string;
}): React.JSX.Element {
  return (
    <div role="status" className={cn("border-t border-ink", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-11 items-center border-b border-line">
          {i === 0 ? <span className="arrive text-mid">{label}</span> : null}
        </div>
      ))}
    </div>
  );
}
