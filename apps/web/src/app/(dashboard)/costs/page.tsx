"use client";

import * as React from "react";

import bars from "@/components/berth-chart.module.css";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { RowLink } from "@/components/row-link";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
import { StatusMark } from "@/components/status";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useCostSummary } from "@/lib/hooks";
import { periodName, utcDays } from "@/lib/time";
import { cn, formatUsd } from "@/lib/utils";

import type { CostSummary } from "@/lib/api-types";

/** Billing days are UTC, so they are always formatted in UTC. */
function utcDay(time: number | string): string {
  return new Date(time).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** How far through the billing period we are, or null once it is over. */
function periodProgress(summary: CostSummary): number | null {
  const start = new Date(summary.periodStart).getTime();
  const end = new Date(summary.periodEnd).getTime();
  const progress = (Date.now() - start) / (end - start);
  return progress >= 1 ? null : Math.max(0, progress);
}

/**
 * A team's spend against its budget. The bar is the whole budget, and a marker
 * shows how much of the month has passed, so being ahead or behind is visible.
 * A period that is already over has no marker.
 */
function Budget({
  team,
  progress,
  named,
}: {
  team: CostSummary["teams"][number];
  progress: number | null;
  /** Show the team's name (when there is more than one). */
  named: boolean;
}): React.JSX.Element {
  const budget = team.budgetUsdMonthly;
  const name = named ? <h3 className="font-semibold">{team.teamName}</h3> : null;
  if (budget == null || budget <= 0) {
    return (
      <div>
        {name}
        <p className="text-mid">
          {formatUsd(team.spendUsd)} spent. No monthly budget is set.
        </p>
      </div>
    );
  }
  const used = team.spendUsd / budget;
  // Past the budget, the bar grows to the spend and the excess is hatched.
  const scale = Math.max(1, used);
  const percent = (n: number): string => `${Math.round(n * 100)}%`;
  return (
    <div>
      {name}
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-xl font-bold tracking-tight">
          {formatUsd(team.spendUsd)}
        </span>
        <span>
          of a {formatUsd(budget, 0)} budget, {percent(used)} used
        </span>
        {team.overBudget ? (
          <span className="flex items-center gap-2 font-semibold text-oxide">
            <StatusMark mark="failed" />
            Over budget
          </span>
        ) : null}
      </p>
      <div className={cn("relative mt-3", progress !== null && "pb-6")}>
        <div className="flex h-7 border border-ink bg-surface">
          <span
            className="bg-hull"
            style={{ width: `${(Math.min(1, used) / scale) * 100}%` }}
          />
          {used > 1 ? (
            <span
              className={bars.failed}
              style={{ width: `${((used - 1) / scale) * 100}%` }}
            />
          ) : null}
        </div>
        {progress !== null ? (
          <>
            <span
              aria-hidden
              className="absolute -top-1 h-9 w-0.5 bg-ink outline outline-1 outline-surface"
              style={{ left: `${(progress / scale) * 100}%` }}
            />
            <span
              className={cn(
                "absolute bottom-0 whitespace-nowrap text-sm text-mid",
                progress / scale > 0.5 ? "-translate-x-full" : "",
              )}
              style={{ left: `${(progress / scale) * 100}%` }}
            >
              {percent(progress)} of the month gone
            </span>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** A round axis maximum just above the largest value, with its half. */
function niceMax(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(value, 0.01)));
  const step = [1, 2, 4, 5, 10].find((s) => s * magnitude >= value) ?? 10;
  return step * magnitude;
}

/** Spend per day over the billing period, with the days still to come left open. */
function DailySpend({ summary }: { summary: CostSummary }): React.JSX.Element {
  const start = new Date(summary.periodStart).getTime();
  const end = new Date(summary.periodEnd).getTime();
  const spend = new Map(summary.byDay.map((d) => [d.date, d.estimatedUsd]));
  const days = utcDays(start, end).map((at) => {
    const date = new Date(at).toISOString().slice(0, 10);
    return { at, date, usd: spend.get(date) };
  });
  const max = niceMax(Math.max(...summary.byDay.map((d) => d.estimatedUsd)));
  const top = summary.byDay.reduce((a, b) =>
    b.estimatedUsd > a.estimatedUsd ? b : a,
  );
  const digits = max < 10 ? 2 : 0;

  return (
    <figure>
      <figcaption className="mb-4 text-mid">
        The most in one day was {formatUsd(top.estimatedUsd)} on{" "}
        {utcDay(top.date)}.
      </figcaption>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div
          aria-hidden
          className="relative w-9 text-right text-xs text-mid"
        >
          <span className="absolute right-0 top-0 -translate-y-1/2">
            {formatUsd(max, digits)}
          </span>
          <span className="absolute right-0 top-1/2 -translate-y-1/2">
            {formatUsd(max / 2, max / 2 < 10 && max / 2 !== Math.round(max / 2) ? 2 : digits)}
          </span>
        </div>
        <div className="relative h-52 border-b border-ink">
          <span className="absolute inset-x-0 top-0 h-px bg-line" />
          <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
          <ul className="absolute inset-0 flex">
            {days.map((d) => (
              <Tooltip key={d.date}>
                <TooltipTrigger asChild>
                  <li className="flex h-full min-w-0 flex-1 items-end px-px hover:bg-water sm:px-0.5">
                    <span
                      className="block w-full bg-hull"
                      style={{ height: `${((d.usd ?? 0) / max) * 100}%` }}
                    />
                    <span className="sr-only">
                      {utcDay(d.at)}:{" "}
                      {d.usd == null ? "nothing recorded" : formatUsd(d.usd)}
                    </span>
                  </li>
                </TooltipTrigger>
                <TooltipContent>
                  <p className="font-semibold">
                    {d.usd == null ? "Nothing recorded" : formatUsd(d.usd)}
                  </p>
                  <p>{utcDay(d.at)}</p>
                </TooltipContent>
              </Tooltip>
            ))}
          </ul>
        </div>
        <span />
        <div aria-hidden className="flex pt-1.5 text-xs text-mid">
          {days.map((d, i) => (
            <span
              key={d.date}
              className="min-w-0 flex-1 whitespace-nowrap px-px sm:px-0.5"
            >
              {/* A label needs about four bars of room, so none sits at the end. */}
              {i % 7 === 0 && (i === 0 || i < days.length - 3)
                ? utcDay(d.at)
                : ""}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

/** Which projects the money went to, largest first. */
function ProjectSpend({ summary }: { summary: CostSummary }): React.JSX.Element {
  const rows = [...summary.byProject].sort(
    (a, b) => b.estimatedUsd - a.estimatedUsd,
  );
  const largest = Math.max(0.01, ...rows.map((p) => p.estimatedUsd));
  return (
    <Table>
      <thead>
        <tr>
          <Th>Project</Th>
          <Th className="w-2/5 max-sm:hidden">
            <span className="sr-only">Compared</span>
          </Th>
          <Th className="text-right">Share</Th>
          <Th className="text-right">Estimated</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <Tr key={p.projectId} interactive>
            <Td>
              <RowLink href={`/projects/${p.projectId}`} className="font-medium">
                {p.projectName}
              </RowLink>
            </Td>
            <Td aria-hidden className="max-sm:hidden">
              <span
                className="block h-2 bg-hull"
                style={{ width: `${(p.estimatedUsd / largest) * 100}%` }}
              />
            </Td>
            <Td className="text-right text-mid">
              {summary.totalUsd > 0
                ? `${Math.round((p.estimatedUsd / summary.totalUsd) * 100)}%`
                : ""}
            </Td>
            <Td className="text-right">{formatUsd(p.estimatedUsd)}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

/**
 * The Costs page: the period's estimated spend against the budget, day by day,
 * and by project.
 */
export default function CostsPage(): React.JSX.Element {
  const costs = useCostSummary();
  const summary = costs.data;

  return (
    <>
      <PageHeader
        title="Costs"
        summary={
          summary
            ? `Estimated from usage, ${utcDay(summary.periodStart)} to ${utcDay(new Date(summary.periodEnd).getTime() - 1)}.`
            : null
        }
      />
      {costs.error && !summary ? (
        <ErrorState
          title="Couldn't load costs"
          description={costs.error.message}
          onRetry={() => void costs.mutate()}
        />
      ) : !summary ? (
        <LoadingRows label="Loading costs" />
      ) : (
        <div className="grid gap-12">
          <section aria-label="Budget" className="grid gap-8">
            {summary.teams.map((team) => (
              <Budget
                key={team.teamId}
                team={team}
                progress={periodProgress(summary)}
                named={summary.teams.length > 1}
              />
            ))}
          </section>
          <section>
            <SectionHeader title="By day" />
            {summary.byDay.length > 0 ? (
              <DailySpend summary={summary} />
            ) : (
              <EmptyState
                title={`No spend ${periodName(summary)}`}
                description="Usage is priced while previews run."
              />
            )}
          </section>
          <section>
            <SectionHeader title="By project" />
            {summary.byProject.length > 0 ? (
              <ProjectSpend summary={summary} />
            ) : (
              <EmptyState
                title={`No project has spent anything ${periodName(summary)}`}
                description="Usage is priced while previews run."
              />
            )}
          </section>
        </div>
      )}
    </>
  );
}
