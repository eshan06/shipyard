"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/dialog";

/** Props for {@link ConfirmDialog}. */
export interface ConfirmDialogProps {
  /** Controlled open state. */
  open: boolean;
  /** Open-state change handler. */
  onOpenChange: (open: boolean) => void;
  /** Dialog title, as a question naming the thing. */
  title: string;
  /** What will happen, and whether it can be undone. */
  description: React.ReactNode;
  /** The action, in the same words as the button that opened this. */
  confirmLabel: string;
  /** Whether the action destroys something. */
  destructive?: boolean;
  /** Async confirm handler; the dialog stays open and locked while it runs. */
  onConfirm: () => void | Promise<void>;
}

/**
 * Asks before an important or irreversible action. Closes itself when the
 * handler succeeds and stays open when it throws, so the user can try again.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  onConfirm,
}: ConfirmDialogProps): React.JSX.Element {
  const [busy, setBusy] = React.useState(false);

  const handleConfirm = async (): Promise<void> => {
    setBusy(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      // The handler has already told the user what went wrong.
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (busy ? null : onOpenChange(o))}>
      <DialogContent>
        <DialogHeader title={title} description={description} />
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Keep as is
          </Button>
          <Button
            variant={destructive ? "dangerSolid" : "primary"}
            onClick={() => void handleConfirm()}
            disabled={busy}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
