"use client";

import { ExternalLink } from "lucide-react";
import { useSearchParams } from "next/navigation";
import * as React from "react";

import { PREVIEW_STATUS_DISPLAY } from "@shipyard/core/status";

import { PageHeader } from "@/components/page-header";
import { PreviewName } from "@/components/preview-name";
import { RowLink } from "@/components/row-link";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { clock, departureFor } from "@/lib/berth";
import { usePreviews, useProjects } from "@/lib/hooks";
import { previewOpenTarget } from "@/lib/preview-link";
import { absoluteTime, relativeTime } from "@/lib/time";
import { useNow } from "@/lib/use-now";

import type { Preview } from "@/lib/api-types";
import type { PreviewStatus } from "@shipyard/core";

/** Sentinel select value meaning "no filter". */
const ALL = "__all__";

const STATUS_OPTIONS = [
  { value: ALL, label: "All" },
  ...(Object.keys(PREVIEW_STATUS_DISPLAY) as PreviewStatus[]).map((s) => ({
    value: s,
    label: PREVIEW_STATUS_DISPLAY[s].label,
  })),
];

/** When a preview will stop by itself, or nothing if it isn't running. */
function stopsLabel(p: Preview, now: number): string {
  if (p.status !== "RUNNING" && p.status !== "DEGRADED") return "";
  const departure = departureFor(p);
  if (!departure) return "Pinned";
  return departure.at > now ? clock(departure.at, now) : "Due now";
}

/** One preview in the list. */
function PreviewRow({
  p,
  now,
}: {
  p: Preview;
  now: number;
}): React.JSX.Element {
  const openHref = p.url ? (previewOpenTarget(p).href ?? p.url) : null;
  const title = p.pullRequest?.title ?? p.name;
  return (
    <Tr interactive>
      <Td className="w-32 max-sm:hidden">
        <Status status={p.status} kind="preview" />
      </Td>
      <Td>
        <RowLink href={`/previews/${p.id}`} className="font-medium">
          <PreviewName number={p.pullRequest?.number} title={title} />
        </RowLink>
        <span className="block pl-10 text-sm text-mid xl:hidden">
          {p.project.name}
          {p.branch ? `, ${p.branch}` : ""}
        </span>
        {/* No room for a column of its own on a phone. */}
        <Status
          status={p.status}
          kind="preview"
          className="flex pl-10 pt-0.5 text-sm sm:hidden"
        />
      </Td>
      <Td className="whitespace-nowrap max-xl:hidden">{p.project.name}</Td>
      <Td className="max-w-64 truncate text-mid max-xl:hidden">{p.branch}</Td>
      <Td className="whitespace-nowrap max-md:hidden">{stopsLabel(p, now)}</Td>
      <Td className="whitespace-nowrap text-mid max-sm:hidden">
        <time
          dateTime={p.lastActivityAt}
          title={absoluteTime(p.lastActivityAt)}
        >
          {relativeTime(p.lastActivityAt, now)}
        </time>
      </Td>
      <Td className="w-px text-right">
        {openHref ? (
          <Button
            asChild
            variant="quiet"
            size="sm"
            className="relative z-10 -my-1.5 underline decoration-mid underline-offset-4"
          >
            <a href={openHref} target="_blank" rel="noopener noreferrer">
              Open
              <ExternalLink aria-hidden />
              <span className="sr-only">{title} in a new tab</span>
            </a>
          </Button>
        ) : null}
      </Td>
    </Tr>
  );
}

/**
 * The Previews page: every preview in one table, filtered by project and
 * status. A row opens the preview's page; "Open" goes to the environment.
 */
export default function PreviewsPage(): React.JSX.Element {
  // Seed the filters from the query, so links from a project or from the counts
  // on the Overview land pre-filtered.
  const searchParams = useSearchParams();
  const [status, setStatus] = React.useState<string>(() => {
    const wanted = searchParams.get("status") ?? "";
    return wanted in PREVIEW_STATUS_DISPLAY ? wanted : ALL;
  });
  const [projectId, setProjectId] = React.useState<string>(
    () => searchParams.get("projectId") ?? ALL,
  );
  const now = useNow(false);

  const previews = usePreviews({
    status: status === ALL ? undefined : (status as PreviewStatus),
    projectId: projectId === ALL ? undefined : projectId,
    limit: 100,
  });
  const projects = useProjects();

  const items = previews.data?.data ?? [];
  const filtered = status !== ALL || projectId !== ALL;
  const projectOptions = [
    { value: ALL, label: "All" },
    ...(projects.data?.data ?? []).map((p) => ({ value: p.id, label: p.name })),
  ];

  return (
    <>
      <PageHeader
        title="Previews"
        summary={
          previews.data?.nextCursor
            ? `Showing the ${items.length} most recent.`
            : null
        }
        actions={
          <>
            <Select
              label="Project"
              value={projectId}
              options={projectOptions}
              onChange={setProjectId}
            />
            <Select
              label="Status"
              value={status}
              options={STATUS_OPTIONS}
              onChange={setStatus}
            />
          </>
        }
      />

      {previews.error && !previews.data ? (
        <ErrorState
          title="Couldn't load previews"
          description={previews.error.message}
          onRetry={() => void previews.mutate()}
        />
      ) : previews.isLoading ? (
        <LoadingRows rows={8} label="Loading previews" />
      ) : items.length === 0 ? (
        <EmptyState
          title={filtered ? "No previews match" : "No previews yet"}
          description={
            filtered
              ? "Nothing has this project and status together."
              : "Open a pull request in a connected project and its preview appears here."
          }
          action={
            filtered ? (
              <Button
                variant="outline"
                onClick={() => {
                  setStatus(ALL);
                  setProjectId(ALL);
                }}
              >
                Show all previews
              </Button>
            ) : null
          }
        />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th className="max-sm:hidden">Status</Th>
              <Th>Preview</Th>
              <Th className="max-xl:hidden">Project</Th>
              <Th className="max-xl:hidden">Branch</Th>
              <Th className="max-md:hidden">Stops</Th>
              <Th className="max-sm:hidden">Last activity</Th>
              <Th>
                <span className="sr-only">Open</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <PreviewRow key={p.id} p={p} now={now} />
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
