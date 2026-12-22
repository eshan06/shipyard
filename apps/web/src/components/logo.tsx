import { cn } from "@/lib/utils";

/**
 * The Shipyard name with its mark: the flag a ship flies when it is about to
 * sail, a square inside a square, in the page's own ink.
 */
export function Logo({ className }: { className?: string }): React.JSX.Element {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight [font-stretch:112%]",
        className,
      )}
    >
      <svg viewBox="0 0 22 22" aria-hidden className="size-[1.2em] shrink-0">
        <path
          className="fill-surface stroke-ink"
          strokeWidth="2"
          d="M1 1h20v20H1z"
        />
        <path className="fill-ink" d="M6.5 6.5h9v9h-9z" />
      </svg>
      Shipyard
    </span>
  );
}
