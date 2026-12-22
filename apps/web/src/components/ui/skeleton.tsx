import { cn } from "@/lib/utils";

/**
 * A still placeholder block shown while content loads. It doesn't pulse: motion
 * in this app always means a status changed.
 */
export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return <div className={cn("bg-water", className)} {...props} />;
}
