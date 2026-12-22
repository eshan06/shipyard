"use client";

import * as React from "react";

import { DEPLOYMENT_STATUS_DISPLAY } from "@shipyard/core/status";

import { DeploymentsTable } from "@/components/deployments-table";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
import { Select } from "@/components/ui/select";
import { isInFlight } from "@/lib/berth";
import { useDeployments, usePreviews } from "@/lib/hooks";
import { formatDuration } from "@/lib/utils";

import type { Deployment } from "@/lib/api-types";
import type { DeploymentStatus } from "@shipyard/core";

/** Sentinel select value meaning "no filter". */
const ALL = "__all__";

const STATUS_OPTIONS = [
  { value: ALL, label: "All" },
  ...(Object.keys(DEPLOYMENT_STATUS_DISPLAY) as DeploymentStatus[]).map(
    (s) => ({ value: s, label: DEPLOYMENT_STATUS_DISPLAY[s].label }),
  ),
];

/** One line about the listed deployments: how many worked and how long they took. */
function summarize(items: readonly Deployment[]): string {
  const succeeded = items.filter((d) => d.status === "SUCCEEDED").length;
  const failed = items.filter((d) => d.status === "FAILED").length;
  const active = items.filter((d) => isInFlight(d.status)).length;
  const finished = succeeded + failed;
  const durations = items.flatMap((d) =>
    d.durationMs != null ? [d.durationMs] : [],
  );
  const sentences: string[] = [];
  if (finished > 0) {
    sentences.push(
      `${succeeded} of the last ${finished} finished deployments succeeded.`,
    );
  }
  if (durations.length > 0) {
    const mean = durations.reduce((a, b) => a + b, 0) / durations.length;
    sentences.push(`They took ${formatDuration(mean)} on average.`);
  }
  if (active > 0) sentences.push(`${active} in progress now.`);
  return sentences.join(" ");
}

/** The Deployments page: every build-and-deploy across all previews. */
export default function DeploymentsPage(): React.JSX.Element {
  const [status, setStatus] = React.useState<string>(ALL);
  const filtered = status !== ALL;
  const deployments = useDeployments({
    status: filtered ? (status as DeploymentStatus) : undefined,
    limit: 50,
  });
  const previews = usePreviews({ limit: 100 });
  const items = deployments.data?.data ?? [];

  return (
    <>
      <PageHeader
        title="Deployments"
        summary={filtered ? null : summarize(items)}
        actions={
          <Select
            label="Result"
            value={status}
            options={STATUS_OPTIONS}
            onChange={setStatus}
          />
        }
      />

      {deployments.error && !deployments.data ? (
        <ErrorState
          title="Couldn't load deployments"
          description={deployments.error.message}
          onRetry={() => void deployments.mutate()}
        />
      ) : deployments.isLoading ? (
        <LoadingRows rows={8} label="Loading deployments" />
      ) : items.length === 0 ? (
        <EmptyState
          title={filtered ? "No deployments with this result" : "No deployments yet"}
          description={
            filtered
              ? "Choose another result to see more."
              : "Each push to an open pull request starts one."
          }
        />
      ) : (
        <>
          <DeploymentsTable
            deployments={items}
            previews={previews.data?.data ?? []}
          />
          {deployments.data?.nextCursor ? (
            <p className="pt-3 text-sm text-mid">
              Showing the latest {items.length}.
            </p>
          ) : null}
        </>
      )}
    </>
  );
}
