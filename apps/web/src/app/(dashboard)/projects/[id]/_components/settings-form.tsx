"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { SectionHeader } from "@/components/page-header";
import { SettingRow } from "@/components/setting-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { api, ApiError } from "@/lib/api";

import type { Project } from "@/lib/api-types";

/** Report a failed request, with the API's reason when it gave one. */
function reportError(title: string, err: unknown): void {
  toast.error(title, {
    description: err instanceof ApiError ? err.message : undefined,
  });
}

/** A whole, non-negative number of minutes, or `null` if it isn't one. */
function parseMinutes(text: string): number | null {
  const n = Number(text);
  return text.trim() !== "" && Number.isInteger(n) && n >= 0 ? n : null;
}

/** A number of minutes, with its unit, and what's wrong when it isn't one. */
function MinutesInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}): React.JSX.Element {
  const invalid = parseMinutes(value) === null;
  return (
    <div>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="number"
          min={0}
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-error` : `${id}-note`}
          className="w-24 text-right"
        />
        minutes
      </div>
      {invalid ? (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-oxide">
          Enter a whole number.
        </p>
      ) : null}
    </div>
  );
}

/** Editable deployment behaviour, persisted via PATCH /projects/:id. */
export function DeploySettings({
  project,
  onSaved,
}: {
  project: Project;
  onSaved: () => void;
}): React.JSX.Element {
  const [autoDeployPrs, setAutoDeployPrs] = React.useState(
    project.autoDeployPrs,
  );
  const [autoStop, setAutoStop] = React.useState(
    String(project.autoStopMinutes),
  );
  const [destroyTtl, setDestroyTtl] = React.useState(
    String(project.destroyTtlMinutes),
  );
  const [busy, setBusy] = React.useState(false);

  const reset = React.useCallback((): void => {
    setAutoDeployPrs(project.autoDeployPrs);
    setAutoStop(String(project.autoStopMinutes));
    setDestroyTtl(String(project.destroyTtlMinutes));
  }, [project]);

  // Re-sync when the upstream project changes (e.g. after a successful save).
  React.useEffect(reset, [reset]);

  const autoStopMinutes = parseMinutes(autoStop);
  const destroyTtlMinutes = parseMinutes(destroyTtl);
  const dirty =
    autoDeployPrs !== project.autoDeployPrs ||
    autoStopMinutes !== project.autoStopMinutes ||
    destroyTtlMinutes !== project.destroyTtlMinutes;
  const valid = autoStopMinutes !== null && destroyTtlMinutes !== null;

  const onSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    e.preventDefault();
    if (!dirty || !valid || busy) return;
    setBusy(true);
    try {
      await api.patch<Project>(`/projects/${project.id}`, {
        autoDeployPrs,
        autoStopMinutes,
        destroyTtlMinutes,
      });
      toast.success("Changes saved");
      onSaved();
    } catch (err) {
      reportError("Couldn't save the changes", err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="max-w-3xl" onSubmit={(e) => void onSubmit(e)}>
      <SectionHeader title="How previews behave" />
      <div className="border-t border-ink">
        <SettingRow
          htmlFor="auto-deploy"
          title="Deploy pull requests automatically"
          description="Create a preview when a pull request opens, and update it on every push."
        >
          <Switch
            id="auto-deploy"
            checked={autoDeployPrs}
            onCheckedChange={setAutoDeployPrs}
            aria-describedby="auto-deploy-note"
          />
        </SettingRow>
        <SettingRow
          htmlFor="auto-stop"
          title="Stop when idle"
          description="How long a preview can go without activity before it stops. Pinned previews keep running."
        >
          <MinutesInput id="auto-stop" value={autoStop} onChange={setAutoStop} />
        </SettingRow>
        <SettingRow
          htmlFor="destroy-ttl"
          title="Clean up after a closed pull request"
          description="Closing or merging destroys the preview right away. After this long, the cleanup job destroys any that were missed, pinned or not."
        >
          <MinutesInput
            id="destroy-ttl"
            value={destroyTtl}
            onChange={setDestroyTtl}
          />
        </SettingRow>
      </div>
      <div className="mt-4 flex gap-2">
        <Button type="submit" disabled={!dirty || !valid || busy}>
          Save changes
        </Button>
        <Button variant="quiet" onClick={reset} disabled={!dirty || busy}>
          Discard changes
        </Button>
      </div>
    </form>
  );
}

/** Archive/unarchive + delete actions for a project. */
export function ProjectRemoval({
  project,
  onChanged,
}: {
  project: Project;
  onChanged: () => void;
}): React.JSX.Element {
  const router = useRouter();
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const { isArchived } = project;

  const toggleArchive = async (): Promise<void> => {
    try {
      await api.patch<Project>(`/projects/${project.id}`, {
        isArchived: !isArchived,
      });
      toast.success(isArchived ? "Project unarchived" : "Project archived");
      onChanged();
    } catch (err) {
      reportError(
        `Couldn't ${isArchived ? "unarchive" : "archive"} the project`,
        err,
      );
      throw err;
    }
  };

  const deleteProject = async (): Promise<void> => {
    try {
      await api.del<void>(`/projects/${project.id}`);
      toast.success("Project deleted");
      router.push("/projects");
    } catch (err) {
      reportError("Couldn't delete the project", err);
      throw err;
    }
  };

  return (
    <section className="max-w-3xl">
      <SectionHeader title="Archive or delete" />
      <div className="border-t border-ink">
        <SettingRow
          title={isArchived ? "Unarchive this project" : "Archive this project"}
          description={
            isArchived
              ? "Pull requests will get previews again."
              : "Pull requests stop getting previews. Everything here is kept."
          }
        >
          <Button variant="outline" onClick={() => setArchiveOpen(true)}>
            {isArchived ? "Unarchive project" : "Archive project"}
          </Button>
        </SettingRow>
        <SettingRow
          title="Delete this project"
          description="Removes its previews, environment variables, and seed templates for good."
        >
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            Delete project
          </Button>
        </SettingRow>
      </div>

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={`${isArchived ? "Unarchive" : "Archive"} ${project.name}?`}
        description={
          isArchived
            ? "New previews can be created again."
            : "No new previews are created until you unarchive it."
        }
        confirmLabel={isArchived ? "Unarchive project" : "Archive project"}
        onConfirm={toggleArchive}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${project.name}?`}
        description="This deletes the project with its previews, environment variables, and seed templates. It can't be undone."
        confirmLabel="Delete project"
        destructive
        onConfirm={deleteProject}
      />
    </section>
  );
}
