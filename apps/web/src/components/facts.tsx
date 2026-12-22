import * as React from "react";

import { cn } from "@/lib/utils";

/** A ruled list of labelled facts. Compose with {@link Fact}. */
export function Facts({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}): React.JSX.Element {
  return <dl className={cn("border-t border-line", className)}>{children}</dl>;
}

/** One labelled fact. Set `mono` for a commit hash. */
export function Fact({
  label,
  mono = false,
  children,
}: {
  label: string;
  mono?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 border-b border-line py-2">
      <dt className="text-mid">{label}</dt>
      <dd className={cn("min-w-0 break-words", mono && "font-mono text-sm")}>
        {children}
      </dd>
    </div>
  );
}
