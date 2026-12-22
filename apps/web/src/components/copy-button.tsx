"use client";

import { Check, Copy } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { Button, type ButtonProps } from "@/components/ui/button";

/** Props for {@link CopyButton}. */
export interface CopyButtonProps
  extends Omit<ButtonProps, "value" | "onClick" | "children"> {
  /** The text to copy. */
  value: string;
  /** What is being copied, e.g. "team ID". Names the button. */
  what: string;
  /** Show "Copy" beside the icon (default: icon only). */
  showLabel?: boolean;
}

/** Copies text and confirms in place; reports it if the browser refuses. */
export function CopyButton({
  value,
  what,
  showLabel = false,
  variant = "quiet",
  size,
  ...props
}: CopyButtonProps): React.JSX.Element {
  const [done, setDone] = React.useState(false);
  React.useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setDone(false), 1500);
    return () => window.clearTimeout(t);
  }, [done]);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
    } catch {
      toast.error(`Couldn't copy the ${what}`, {
        description: "Your browser blocked it. Select the text and copy it.",
      });
    }
  };

  return (
    <Button
      variant={variant}
      size={size ?? (showLabel ? "sm" : "icon")}
      aria-label={showLabel ? undefined : `Copy ${what}`}
      onClick={() => void copy()}
      {...props}
    >
      {done ? <Check aria-hidden /> : <Copy aria-hidden />}
      {showLabel ? (done ? "Copied" : `Copy ${what}`) : null}
      <span role="status" className="sr-only">
        {done ? "Copied" : ""}
      </span>
    </Button>
  );
}
