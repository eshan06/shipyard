"use client";

import * as React from "react";

import { PageHeader } from "@/components/page-header";
import { RowLink } from "@/components/row-link";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
import { Status } from "@/components/status";
import { Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { usePreviews, useProjects } from "@/lib/hooks";
import { frameworkLabel } from "@/lib/labels";
import { relativeTime } from "@/lib/time";

import type { Preview, PreviewLatestDeploymentRef } from "@/lib/api-types";

/** What the previews list says about one project. */
interface Activity {
  active: number;
  total: number;
  latest: PreviewLatestDeploymentRef | null;
}

const NO_ACTIVITY: Activity = { active: 0, total: 0, latest: null };

const SORT_OPTIONS = [
  { value: "active", label: "Most active" },
  { value: "name", label: "Name" },
  { value: "updated", label: "Last updated" },
];

const ms = (iso: string): number => new Date(iso).getTime();

/** Count previews and find the most recent deployment, by project id. */
function activityByProject(previews: readonly Preview[]): Map<string, Activity> {
  const map = new Map<string, Activity>();
  for (const p of previews) {
    const seen = map.get(p.projectId) ?? NO_ACTIVITY;
    const theirs = p.latestDeployment;
    const newer =
      theirs &&
      (!seen.latest || ms(theirs.createdAt) > ms(seen.latest.createdAt));
    map.set(p.projectId, {
      active: seen.active + (p.statusDisplay.isActive ? 1 : 0),
      total: seen.total + 1,
      latest: newer ? theirs : seen.latest,
    });
  }
  return map;
}

/** The Projects page: connected repositories, searchable and sortable. */
export default function ProjectsPage(): React.JSX.Element {
  const projects = useProjects();
  const previews = usePreviews({ limit: 100 });
  const [query, setQuery] = React.useState("");
  const [sort, setSort] = React.useState("active");

  const all = projects.data?.data ?? [];
  const activity = activityByProject(previews.data?.data ?? []);
  const activityFor = (id: string): Activity => activity.get(id) ?? NO_ACTIVITY;

  const needle = query.trim().toLowerCase();
  const items = all
    .filter((p) =>
      `${p.name} ${p.repoFullName} ${p.framework ?? ""}`
        .toLowerCase()
        .includes(needle),
    )
    .sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "updated") return ms(b.updatedAt) - ms(a.updatedAt);
      return activityFor(b.id).active - activityFor(a.id).active;
    });

  return (
    <>
      <PageHeader
        title="Projects"
        actions={
          <>
            <Input
              type="search"
              aria-label="Search projects"
              placeholder="Name, repository, or framework"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-64"
            />
            <Select
              label="Sort"
              value={sort}
              options={SORT_OPTIONS}
              onChange={setSort}
            />
          </>
        }
      />

      {projects.error && !projects.data ? (
        <ErrorState
          title="Couldn't load projects"
          description={projects.error.message}
          onRetry={() => void projects.mutate()}
        />
      ) : projects.isLoading ? (
        <LoadingRows label="Loading projects" />
      ) : items.length === 0 ? (
        needle ? (
          <EmptyState
            title={`No projects match “${query.trim()}”`}
            description="Try part of the repository name."
          />
        ) : (
          <EmptyState
            title="No projects yet"
            description="Install the Shipyard GitHub App on a repository and it appears here."
          />
        )
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Project</Th>
              <Th className="max-md:hidden">Framework</Th>
              <Th className="max-md:hidden">Default branch</Th>
              <Th className="text-right">Active previews</Th>
              <Th className="max-sm:hidden sm:pl-6">Latest deployment</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((p) => {
              const { active, total, latest } = activityFor(p.id);
              return (
                <Tr key={p.id} interactive>
                  <Td className="py-3">
                    <RowLink
                      href={`/projects/${p.id}`}
                      className="text-md font-semibold"
                    >
                      {p.name}
                    </RowLink>
                    {p.isArchived ? (
                      <span className="pl-2 text-mid">Archived</span>
                    ) : null}
                    <span className="block text-mid [overflow-wrap:anywhere]">
                      {p.repoFullName}
                    </span>
                  </Td>
                  <Td className="max-md:hidden">
                    {frameworkLabel(p.framework)}
                  </Td>
                  <Td className="max-md:hidden">{p.defaultBranch}</Td>
                  <Td className="text-right">
                    {previews.data ? `${active} of ${total}` : ""}
                  </Td>
                  <Td className="max-sm:hidden sm:pl-6">
                    {latest ? (
                      <span className="flex flex-wrap items-center gap-x-3">
                        <Status status={latest.status} kind="deployment" />
                        <span className="text-mid">
                          {relativeTime(latest.createdAt)}
                        </span>
                      </span>
                    ) : previews.data ? (
                      <span className="text-mid">None yet</span>
                    ) : null}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </>
  );
}
