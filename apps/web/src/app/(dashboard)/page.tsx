"use client";

import Link from "next/link";
import * as React from "react";

import { PREVIEW_STATUS_DISPLAY } from "@shipyard/core/status";

import { BerthChart, EmptyBerths, RangeSwitch } from "@/components/berth-chart";
import { OnboardingChecklist } from "@/components/onboarding-checklist";
import { PageHeader } from "@/components/page-header";
import { StatusMark, statusMeta } from "@/components/status";
import { Button } from "@/components/ui/button";
import { rangeFor } from "@/lib/berth";
import { useCostSummary, useDeployments, usePreviews } from "@/lib/hooks";
import { periodName } from "@/lib/time";
import { formatUsd } from "@/lib/utils";

import type { CostSummary, Preview } from "@/lib/api-types";
import type { RangeKey } from "@/lib/berth";
import type { PreviewStatus } from "@shipyard/core";

/** The statuses worth counting, in the order they are read out. */
const COUNTED: readonly PreviewStatus[] = [
  "RUNNING",
  "DEGRADED",
  "QUEUED",
  "BUILDING",
  "DEPLOYING",
  "FAILED",
  "STOPPED",
  "DESTROYING",
];

/**
 * How many previews are in each state, each with its mark and a link to the
 * list of them. It is the first thing to read, so it is the page's title.
 */
function Counts({
  previews,
}: {
  previews: readonly Preview[];
}): React.JSX.Element {
  const counts = COUNTED.map((status) => ({
    status,
    n: previews.filter((p) => p.status === status).length,
  })).filter(({ n }) => n > 0);
  if (counts.length === 0) return <>Nothing is running</>;
  return (
    <span className="flex flex-wrap gap-x-7 gap-y-1">
      {counts.map(({ status, n }) => (
        <Link
          key={status}
          href={`/previews?status=${status}`}
          className="flex items-center gap-2.5 decoration-2 underline-offset-[6px] hover:underline"
        >
          <StatusMark
            mark={statusMeta(status, "preview").mark}
            className="size-5"
          />
          <span>
            {n} {PREVIEW_STATUS_DISPLAY[status].label.toLowerCase()}
          </span>
        </Link>
      ))}
    </span>
  );
}

/** The period's spend, against the budget when there is one team with one. */
function costLine(costs: CostSummary): string {
  const spent = formatUsd(costs.totalUsd);
  const period = periodName(costs);
  const [team, ...others] = costs.teams;
  return team?.budgetUsdMonthly != null && others.length === 0
    ? `${spent} of a ${formatUsd(team.budgetUsdMonthly, 0)} budget spent ${period}.`
    : `${spent} spent ${period}.`;
}

/** Previews loaded for the chart. */
const LIMIT = 100;

/**
 * The Overview page: how many previews are in each state, and the berth chart
 * of all of them. The chart's frame is there from the start, whether previews
 * are loading, missing, or can't be loaded.
 */
export default function OverviewPage(): React.JSX.Element {
  const [range, setRange] = React.useState<RangeKey>("2d");
  const previews = usePreviews({ limit: LIMIT });
  const deployments = useDeployments({ limit: LIMIT });
  const costs = useCostSummary();

  const all = previews.data?.data ?? [];
  // The chart can draw from previews alone, so it only waits for deployments,
  // and a failure to load them doesn't take it down.
  const ready =
    previews.data !== undefined &&
    (deployments.data !== undefined || deployments.error !== undefined);
  const failed = previews.error !== undefined && !previews.data;
  const none = previews.data !== undefined && all.length === 0;

  return (
    <>
      <PageHeader
        title={
          failed ? (
            "Couldn't load previews"
          ) : none ? (
            "No previews yet"
          ) : previews.data ? (
            <Counts previews={all} />
          ) : (
            "Loading previews"
          )
        }
        summary={
          <span className="block min-h-5">
            {costs.data && !none && !failed ? (
              <Link
                href="/costs"
                className="underline decoration-line underline-offset-4 hover:decoration-ink"
              >
                {costLine(costs.data)}
              </Link>
            ) : null}
          </span>
        }
        actions={
          // Without a chart, now or on its way, there is no range to set.
          failed || none ? null : (
            <RangeSwitch value={range} onChange={setRange} />
          )
        }
      />

      {failed ? (
        <EmptyBerths range={rangeFor(range)}>
          <div role="alert">
            <p className="[overflow-wrap:anywhere]">
              {previews.error?.message}
            </p>
            <Button className="mt-4" onClick={() => void previews.mutate()}>
              Try again
            </Button>
          </div>
        </EmptyBerths>
      ) : none ? (
        <>
          <EmptyBerths range={rangeFor(range)}>
            <p className="text-pretty">
              Open a pull request in a connected project. Its preview appears
              here, from its first build until it is destroyed.
            </p>
          </EmptyBerths>
          <OnboardingChecklist />
        </>
      ) : ready ? (
        <>
          <BerthChart
            previews={all}
            deployments={deployments.data?.data ?? []}
            range={rangeFor(range)}
          />
          {previews.data?.nextCursor ? (
            <p className="pt-2 text-sm text-mid">
              Showing the {all.length} most recent previews.
            </p>
          ) : null}
        </>
      ) : (
        <div role="status" aria-label="Loading previews">
          <EmptyBerths range={rangeFor(range)} rows={5} />
        </div>
      )}
    </>
  );
}
