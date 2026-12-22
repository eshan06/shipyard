import Link from "next/link";
import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * The link that names a row and, through its overlay, makes the whole row
 * clickable. The row must be `position: relative`. Controls that need their own
 * clicks inside the row go above the overlay with `relative z-10`.
 */
export function RowLink({
  className,
  ...props
}: React.ComponentProps<typeof Link>): React.JSX.Element {
  return (
    <Link
      className={cn(
        "outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink",
        className,
      )}
      {...props}
    />
  );
}
