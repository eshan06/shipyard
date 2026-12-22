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
import { Field, Input, Textarea } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { SEED_KIND_LABEL } from "@/lib/labels";

import type { ListResponse, SeedTemplate } from "@/lib/api-types";
import type { SeedKind } from "@shipyard/core";

/** What each kind's source holds, and an example of one. */
const KIND_SOURCE: Record<
  SeedKind,
  { label: string; hint: string; placeholder: string }
> = {
  SQL: {
    label: "SQL",
    hint: "Runs against each new preview's empty database.",
    placeholder: "INSERT INTO users (email) VALUES ('demo@example.com');",
  },
  SCRIPT: {
    label: "Script path",
    hint: "A script in the repository that fills the database.",
    placeholder: "scripts/seed.ts",
  },
  SNAPSHOT: {
    label: "Snapshot",
    hint: "A stored database snapshot to restore.",
    placeholder: "snapshots/2026-06-01-baseline",
  },
};

const KIND_OPTIONS = (Object.keys(SEED_KIND_LABEL) as SeedKind[]).map(
  (value) => ({ value, label: SEED_KIND_LABEL[value] }),
);

/** Report a failed request, with the API's reason when it gave one. */
function reportError(title: string, err: unknown): void {
  toast.error(title, {
    description: err instanceof ApiError ? err.message : undefined,
  });
}

/** The add/edit seed-template dialog. */
function SeedDialog({
  projectId,
  existing,
  open,
  onOpenChange,
  onSaved,
}: {
  projectId: string;
  existing: SeedTemplate | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}): React.JSX.Element {
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState<SeedKind>("SQL");
  const [source, setSource] = React.useState("");
  const [isDefault, setIsDefault] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setName(existing?.name ?? "");
    setKind(existing?.kind ?? "SQL");
    setSource(existing?.source ?? "");
    setIsDefault(existing?.isDefault ?? false);
  }, [open, existing]);

  const canSubmit =
    name.trim().length > 0 && source.trim().length > 0 && !busy;

  const onSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    try {
      if (existing) {
        const body: {
          name?: string;
          kind?: SeedKind;
          source?: string;
          isDefault?: boolean;
        } = {};
        if (name.trim() !== existing.name) body.name = name.trim();
        if (kind !== existing.kind) body.kind = kind;
        if (source !== existing.source) body.source = source;
        if (isDefault !== existing.isDefault) body.isDefault = isDefault;
        if (Object.keys(body).length === 0) {
          onOpenChange(false);
          return;
        }
        await api.patch<SeedTemplate>(`/seeds/${existing.id}`, body);
        toast.success(`Saved ${name.trim()}`);
      } else {
        await api.post<SeedTemplate>(`/projects/${projectId}/seeds`, {
          name: name.trim(),
          kind,
          source,
          isDefault,
        });
        toast.success(`Added ${name.trim()}`);
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      reportError("Couldn't save the template", err);
    } finally {
      setBusy(false);
    }
  };

  const meta = KIND_SOURCE[kind];
  return (
    <Dialog open={open} onOpenChange={(o) => (busy ? null : onOpenChange(o))}>
      <DialogContent>
        <DialogHeader
          title={existing ? `Edit ${existing.name}` : "Add a seed template"}
          description="A template fills a new preview's database, so it opens with data in it."
        />
        <form className="grid gap-5" onSubmit={(e) => void onSubmit(e)}>
          <Field label="Name" htmlFor="seed-name">
            <Input
              id="seed-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Demo data"
              autoComplete="off"
            />
          </Field>
          <Field label="Kind" htmlFor="seed-kind">
            <Select
              id="seed-kind"
              label="Kind"
              value={kind}
              options={KIND_OPTIONS}
              onChange={(v) => setKind(v as SeedKind)}
            />
          </Field>
          <Field label={meta.label} htmlFor="seed-source" hint={meta.hint}>
            <Textarea
              id="seed-source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder={meta.placeholder}
              spellCheck={false}
              rows={kind === "SQL" ? 6 : 2}
              aria-describedby="seed-source-note"
              className="font-mono"
            />
          </Field>
          <div className="flex items-start justify-between gap-6 border-t border-line pt-4">
            <div>
              <label htmlFor="seed-default" className="font-semibold">
                Use for new previews
              </label>
              <p id="seed-default-note" className="text-sm text-mid">
                This replaces the current default template.
              </p>
            </div>
            <Switch
              id="seed-default"
              checked={isDefault}
              onCheckedChange={setIsDefault}
              aria-describedby="seed-default-note"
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
              {existing ? "Save changes" : "Add template"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The project's seed templates: list, add, edit, delete, and choose the default
 * (a single template can be the default, enforced server-side).
 */
export function SeedManager({
  projectId,
}: {
  projectId: string;
}): React.JSX.Element {
  const seeds = useSWR<ListResponse<SeedTemplate>, ApiError>(
    ["project-seeds", projectId],
    () => api.listProjectSeeds(projectId, { limit: 100 }),
  );

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SeedTemplate | null>(null);
  const [deleting, setDeleting] = React.useState<SeedTemplate | null>(null);
  const [defaultingId, setDefaultingId] = React.useState<string | null>(null);
  const items = seeds.data?.data ?? [];

  const edit = (s: SeedTemplate | null): void => {
    setEditing(s);
    setDialogOpen(true);
  };

  const makeDefault = async (s: SeedTemplate): Promise<void> => {
    setDefaultingId(s.id);
    try {
      await api.patch<SeedTemplate>(`/seeds/${s.id}`, { isDefault: true });
      toast.success(`New previews will use ${s.name}`);
      void seeds.mutate();
    } catch (err) {
      reportError("Couldn't change the default template", err);
    } finally {
      setDefaultingId(null);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!deleting) return;
    try {
      await api.del<void>(`/seeds/${deleting.id}`);
      toast.success(`Deleted ${deleting.name}`);
      void seeds.mutate();
    } catch (err) {
      reportError(`Couldn't delete ${deleting.name}`, err);
      throw err;
    }
  };

  return (
    <section>
      <SectionHeader
        title="Seed templates"
        description="These fill a new preview's database, so it opens with data in it."
        actions={<Button onClick={() => edit(null)}>Add template</Button>}
      />

      {seeds.error && !seeds.data ? (
        <ErrorState
          title="Couldn't load seed templates"
          description={seeds.error.message}
          onRetry={() => void seeds.mutate()}
        />
      ) : seeds.isLoading ? (
        <LoadingRows rows={3} label="Loading seed templates" />
      ) : items.length === 0 ? (
        <EmptyState
          title="No templates yet"
          description="Without one, new previews start with an empty database."
        />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th className="max-sm:hidden">Kind</Th>
              <Th className="max-md:hidden">Source</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {items.map((s) => (
              <Tr key={s.id}>
                <Td>
                  <span className="font-medium">{s.name}</span>
                  {s.isDefault ? (
                    <span className="block text-sm text-mid">
                      Used for new previews
                    </span>
                  ) : null}
                </Td>
                <Td className="max-sm:hidden">{SEED_KIND_LABEL[s.kind]}</Td>
                <Td className="max-w-80 truncate font-mono text-sm max-md:hidden">
                  {s.source}
                </Td>
                <Td className="w-px whitespace-nowrap text-right">
                  {s.isDefault ? null : (
                    <Button
                      variant="quiet"
                      size="sm"
                      className="max-sm:hidden"
                      disabled={defaultingId === s.id}
                      aria-label={`Use ${s.name} for new previews`}
                      onClick={() => void makeDefault(s)}
                    >
                      Make default
                    </Button>
                  )}
                  <Button
                    variant="quiet"
                    size="sm"
                    aria-label={`Edit ${s.name}`}
                    onClick={() => edit(s)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    className="text-oxide"
                    aria-label={`Delete ${s.name}`}
                    onClick={() => setDeleting(s)}
                  >
                    Delete
                  </Button>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}

      <SeedDialog
        projectId={projectId}
        existing={editing}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSaved={() => void seeds.mutate()}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => (o ? null : setDeleting(null))}
        title={`Delete ${deleting?.name ?? "this template"}?`}
        description="New previews stop using it. This can't be undone."
        confirmLabel="Delete template"
        destructive
        onConfirm={handleDelete}
      />
    </section>
  );
}
