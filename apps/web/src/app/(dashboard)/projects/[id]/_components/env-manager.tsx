"use client";

import * as React from "react";
import { toast } from "sonner";
import useSWR from "swr";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { SectionHeader } from "@/components/page-header";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { ENV_TARGET_LABEL } from "@/lib/labels";

import type { EnvVar, ListResponse } from "@/lib/api-types";
import type { EnvTarget } from "@shipyard/core";

const TARGET_OPTIONS = (Object.keys(ENV_TARGET_LABEL) as EnvTarget[]).map(
  (value) => ({ value, label: ENV_TARGET_LABEL[value] }),
);

/** A valid POSIX-ish env key, mirroring the API's EnvKeySchema. */
const ENV_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Report a failed request, with the API's reason when it gave one. */
function reportError(title: string, err: unknown): void {
  toast.error(title, {
    description: err instanceof ApiError ? err.message : undefined,
  });
}

/**
 * The add/edit env-var dialog.
 *
 * On create, all fields are editable. On edit, the `key` is immutable (the API
 * fixes it for the row's lifetime) and the value field is left blank: a blank
 * value means "leave the stored value unchanged", which is the safe default for
 * secrets that can never be revealed.
 */
function EnvVarDialog({
  projectId,
  existing,
  open,
  onOpenChange,
  onSaved,
}: {
  projectId: string;
  existing: EnvVar | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}): React.JSX.Element {
  const [key, setKey] = React.useState("");
  const [value, setValue] = React.useState("");
  const [target, setTarget] = React.useState<EnvTarget>("BOTH");
  const [isSecret, setIsSecret] = React.useState(false);
  const [showValue, setShowValue] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // Seed the form whenever the dialog opens for a new target row.
  React.useEffect(() => {
    if (!open) return;
    setKey(existing?.key ?? "");
    // Never prefill a value: secrets are unrecoverable, and for non-secrets a
    // blank field still means "unchanged" on edit.
    setValue("");
    setTarget(existing?.target ?? "BOTH");
    setIsSecret(existing?.isSecret ?? false);
    setShowValue(false);
  }, [open, existing]);

  const keyError =
    key.length > 0 && !ENV_KEY_RE.test(key)
      ? "Use letters, digits, and underscores, and don't start with a digit."
      : null;

  // On create the value is required; on edit a blank value keeps the current one.
  const canSubmit =
    key.trim().length > 0 &&
    !keyError &&
    (existing !== null || value.length > 0) &&
    !busy;

  const onSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    try {
      if (existing) {
        // Only send fields that changed; omit value when left blank.
        const body: { value?: string; target?: EnvTarget; isSecret?: boolean } =
          {};
        if (value.length > 0) body.value = value;
        if (target !== existing.target) body.target = target;
        if (isSecret !== existing.isSecret) body.isSecret = isSecret;
        if (Object.keys(body).length === 0) {
          onOpenChange(false);
          return;
        }
        await api.patch<EnvVar>(`/env/${existing.id}`, body);
        toast.success(`Saved ${existing.key}`);
      } else {
        await api.post<EnvVar>(`/projects/${projectId}/env`, {
          key: key.trim(),
          value,
          target,
          isSecret,
        });
        toast.success(`Added ${key.trim()}`);
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      reportError("Couldn't save the variable", err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (busy ? null : onOpenChange(o))}>
      <DialogContent>
        <DialogHeader
          title={existing ? `Edit ${existing.key}` : "Add a variable"}
          description={
            existing
              ? "Previews use the new value from their next deployment."
              : "Every preview in this project gets it from its next deployment."
          }
        />
        <form className="grid gap-5" onSubmit={(e) => void onSubmit(e)}>
          <Field
            label="Name"
            htmlFor="env-key"
            error={keyError}
            hint={existing ? "The name can't be changed." : undefined}
          >
            <Input
              id="env-key"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="DATABASE_URL"
              disabled={existing !== null}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={keyError ? true : undefined}
              aria-describedby="env-key-note"
              className="font-mono"
            />
          </Field>
          <Field
            label="Value"
            htmlFor="env-value"
            hint={
              existing
                ? "Leave this empty to keep the stored value."
                : undefined
            }
          >
            <div className="flex">
              <Input
                id="env-value"
                type={isSecret && !showValue ? "password" : "text"}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-describedby={existing ? "env-value-note" : undefined}
                className="font-mono"
              />
              {isSecret ? (
                <Button
                  variant="outline"
                  className="border-l-0 border-mid"
                  aria-pressed={showValue}
                  onClick={() => setShowValue((s) => !s)}
                >
                  {showValue ? "Hide" : "Show"}
                </Button>
              ) : null}
            </div>
          </Field>
          <Field label="Available" htmlFor="env-target">
            <Select
              id="env-target"
              label="Available"
              value={target}
              options={TARGET_OPTIONS}
              onChange={(v) => setTarget(v as EnvTarget)}
            />
          </Field>
          <div className="flex items-start justify-between gap-6 border-t border-line pt-4">
            <div>
              <label htmlFor="env-secret" className="font-semibold">
                Secret
              </label>
              <p id="env-secret-note" className="text-sm text-mid">
                Encrypted, and never shown again once saved.
              </p>
            </div>
            <Switch
              id="env-secret"
              checked={isSecret}
              onCheckedChange={setIsSecret}
              aria-describedby="env-secret-note"
              className="mt-0.5"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {existing ? "Save changes" : "Add variable"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The project's environment variables: list, add, edit, and delete. Secret
 * values are never shown.
 */
export function EnvManager({
  projectId,
}: {
  projectId: string;
}): React.JSX.Element {
  const env = useSWR<ListResponse<EnvVar>, ApiError>(
    ["project-env", projectId],
    () => api.listProjectEnv(projectId, { limit: 100 }),
  );

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<EnvVar | null>(null);
  const [deleting, setDeleting] = React.useState<EnvVar | null>(null);
  const items = env.data?.data ?? [];

  const edit = (v: EnvVar | null): void => {
    setEditing(v);
    setDialogOpen(true);
  };

  const handleDelete = async (): Promise<void> => {
    if (!deleting) return;
    try {
      await api.del<void>(`/env/${deleting.id}`);
      toast.success(`Deleted ${deleting.key}`);
      void env.mutate();
    } catch (err) {
      reportError(`Couldn't delete ${deleting.key}`, err);
      throw err;
    }
  };

  return (
    <section>
      <SectionHeader
        title="Environment variables"
        description="Every preview in this project gets these."
        actions={<Button onClick={() => edit(null)}>Add variable</Button>}
      />

      {env.error && !env.data ? (
        <ErrorState
          title="Couldn't load environment variables"
          description={env.error.message}
          onRetry={() => void env.mutate()}
        />
      ) : env.isLoading ? (
        <LoadingRows label="Loading environment variables" />
      ) : items.length === 0 ? (
        <EmptyState
          title="No variables yet"
          description="Add the configuration and secrets your previews need to build and run."
        />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th className="max-sm:hidden">Value</Th>
              <Th className="max-md:hidden">Available</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {items.map((v) => (
              <Tr key={v.id}>
                <Td className="font-mono text-sm [overflow-wrap:anywhere]">
                  {v.key}
                </Td>
                <Td className="max-w-80 truncate font-mono text-sm max-sm:hidden">
                  {v.isSecret ? (
                    <span className="font-sans text-mid">Secret, hidden</span>
                  ) : v.value ? (
                    v.value
                  ) : (
                    <span className="font-sans text-mid">Empty</span>
                  )}
                </Td>
                <Td className="max-md:hidden">{ENV_TARGET_LABEL[v.target]}</Td>
                <Td className="w-px whitespace-nowrap text-right">
                  <Button
                    variant="quiet"
                    size="sm"
                    aria-label={`Edit ${v.key}`}
                    onClick={() => edit(v)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    className="text-oxide"
                    aria-label={`Delete ${v.key}`}
                    onClick={() => setDeleting(v)}
                  >
                    Delete
                  </Button>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}

      <EnvVarDialog
        projectId={projectId}
        existing={editing}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSaved={() => void env.mutate()}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => (o ? null : setDeleting(null))}
        title={`Delete ${deleting?.key ?? "this variable"}?`}
        description={`Previews that need it may fail to build or start. ${
          deleting?.isSecret
            ? "The secret can't be recovered."
            : "This can't be undone."
        }`}
        confirmLabel="Delete variable"
        destructive
        onConfirm={handleDelete}
      />
    </section>
  );
}
