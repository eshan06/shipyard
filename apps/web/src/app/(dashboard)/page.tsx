"use client";

import Link from "next/link";
import * as React from "react";

import { PREVIEW_STATUS_DISPLAY } from "@shipyard/core/status";

import { BerthChart, BerthKey, RangeSwitch } from "@/components/berth-chart";
import { DeploymentsTable } from "@/components/deployments-table";
import { OnboardingChecklist } from "@/components/onboarding-checklist";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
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

/** e.g. "3 running, 1 building, 1 failed, 3 stopped." */
function countLine(previews: readonly Preview[]): string {
  const parts = COUNTED.flatMap((status) => {
    const n = previews.filter((p) => p.status === status).length;
    return n > 0
      ? [`${n} ${PREVIEW_STATUS_DISPLAY[status].label.toLowerCase()}`]
      : [];
  });
  return parts.length > 0 ? `${parts.join(", ")}.` : "Nothing is running.";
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

/**
 * The Overview page: the berth chart of every preview, one line of totals, and
 * the latest deployments.
 */
export default function OverviewPage(): React.JSX.Element {
  const [range, setRange] = React.useState<RangeKey>("2d");
  const previews = usePreviews({ limit: 100 });
  const deployments = useDeployments({ limit: 100 });
  const costs = useCostSummary();

  const all = previews.data?.data ?? [];
  const recent = (deployments.data?.data ?? []).slice(0, 5);
  // The chart can draw from previews alone, so it only waits for deployments,
  // and a failure to load them doesn't take it down.
  const ready =
    previews.data !== undefined &&
    (deployments.data !== undefined || deployments.error !== undefined);
  // Without a chart, now or on its way, there is no range to set.
  const noChart = previews.data
    ? all.length === 0
    : previews.error !== undefined;

  return (
    <>
      <PageHeader
        title="Overview"
        summary={
          previews.data ? (
            <>
              {countLine(all)}{" "}
              {costs.data ? (
                <Link
                  href="/costs"
                  className="underline decoration-line underline-offset-4 hover:decoration-ink"
                >
                  {costLine(costs.data)}
                </Link>
              ) : null}
            </>
          ) : null
        }
        actions={
          noChart ? null : <RangeSwitch value={range} onChange={setRange} />
        }
      />

      {previews.error && !previews.data ? (
        <ErrorState
          title="Couldn't load previews"
          description={previews.error.message}
          onRetry={() => void previews.mutate()}
        />
      ) : !ready ? (
        <LoadingRows rows={8} label="Loading previews" className="mt-9" />
      ) : all.length === 0 ? (
        <>
          <EmptyState
            title="No previews yet"
            description="Open a pull request in a connected project and its preview appears here, from first build to teardown."
          />
          <OnboardingChecklist />
        </>
      ) : (
        <>
          <BerthChart
            previews={all}
            deployments={deployments.data?.data ?? []}
            range={rangeFor(range)}
          />
          <BerthKey />
          {previews.data?.nextCursor ? (
            <p className="pt-2 text-sm text-mid">
              Showing the {all.length} most recent previews.
            </p>
          ) : null}
        </>
      )}

      {recent.length > 0 ? (
        <section className="mt-12">
          <SectionHeader
            title="Latest deployments"
            actions={
              <Link
                href="/deployments"
                className="inline-flex items-center underline decoration-mid underline-offset-4 hover:decoration-2 coarse:min-h-11"
              >
                All deployments
              </Link>
            }
          />
          <DeploymentsTable deployments={recent} previews={all} />
        </section>
      ) : null}
    </>
  );
}
