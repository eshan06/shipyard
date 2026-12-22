import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * A ruled table. Rows are separated by hairlines and aligned to the page edge;
 * there is no box around it. Wide tables scroll inside their own container.
 */
export function Table({
  className,
  ...props
}: React.TableHTMLAttributes<HTMLTableElement>): React.JSX.Element {
  return (
    <div className="scroll-quiet w-full overflow-x-auto">
      <table
        className={cn("w-full border-collapse text-left text-base", className)}
        {...props}
      />
    </div>
  );
}

/** A column heading. */
export function Th({
  className,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>): React.JSX.Element {
  return (
    <th
      scope="col"
      className={cn(
        "whitespace-nowrap border-b border-ink pb-2 pr-5 align-bottom text-sm font-normal text-mid last:pr-0",
        className,
      )}
      {...props}
    />
  );
}

/** A body row. `interactive` rows contain a {@link RowLink} that fills them. */
export function Tr({
  interactive = false,
  className,
  ...props
}: React.HTMLAttributes<HTMLTableRowElement> & {
  interactive?: boolean;
}): React.JSX.Element {
  return (
    <tr
      className={cn(
        "border-b border-line",
        interactive && "relative hover:bg-water",
        className,
      )}
      {...props}
    />
  );
}

/** A body cell. */
export function Td({
  className,
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement>): React.JSX.Element {
  return (
    <td className={cn("h-11 py-2 pr-5 last:pr-0", className)} {...props} />
  );
}
