import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * How a preview is named everywhere: its pull request number, in a column of
 * its own so numbers line up, then the title.
 */
export function PreviewName({
  number,
  title,
  className,
}: {
  number?: number | null;
  title: string;
  className?: string;
}): React.JSX.Element {
  return (
    <span className={cn("inline-flex min-w-0 max-w-full gap-2 align-top", className)}>
      {number != null ? (
        <span className="min-w-8 shrink-0 font-bold">{number}</span>
      ) : null}
      <span className="min-w-0 break-words">{title}</span>
    </span>
  );
}

/** The same name as a page title, where there is no column to line up with. */
export function PreviewTitle({
  number,
  title,
}: {
  number: number;
  title: string;
}): React.JSX.Element {
  return (
    <>
      <span className="mr-2.5">{number}</span>
      {title}
    </>
  );
}
