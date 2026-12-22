import Link from "next/link";
import * as React from "react";

import { cn } from "@/lib/utils";

/** Props for {@link PageHeader}. */
export interface PageHeaderProps {
  /** The page title. */
  title: React.ReactNode;
  /** One quiet line: the totals or facts that matter on this page. */
  summary?: React.ReactNode;
  /** The list this page belongs to, shown as a link above the title. */
  parent?: { href: string; label: string };
  /** Controls aligned to the right (buttons, filters). */
  actions?: React.ReactNode;
  /** Set a very long title smaller, so it doesn't push the page away. */
  long?: boolean;
}

/**
 * The top of every page: a title, one line of facts, and the page's controls.
 * Controls drop under the title when there isn't room beside it.
 */
export function PageHeader({
  title,
  summary,
  parent,
  actions,
  long = false,
}: PageHeaderProps): React.JSX.Element {
  return (
    <div className="mb-6">
      {parent ? (
        <Link
          href={parent.href}
          className="mb-2 inline-flex min-h-6 items-center underline decoration-mid underline-offset-4 hover:decoration-2 coarse:min-h-11"
        >
          {parent.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-full flex-1 basis-80">
          <h1
            className={cn(
              "text-balance break-words font-bold tracking-tight [font-stretch:108%]",
              long ? "text-lg" : "text-xl",
            )}
          >
            {title}
          </h1>
          {summary ? <div className="mt-1.5 text-mid">{summary}</div> : null}
        </div>
        {actions ? (
          <div className="flex max-w-full flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** A section heading with optional guidance and controls. */
export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h2 className="text-lg font-bold">{title}</h2>
        {description ? (
          <p className="mt-1 max-w-prose text-mid">{description}</p>
        ) : null}
      </div>
      {actions}
    </div>
  );
}
