"use client";

import { isSameDay } from "date-fns";
import * as React from "react";

import { PreviewName } from "@/components/preview-name";
import { RowLink } from "@/components/row-link";
import { Status } from "@/components/status";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { clock, elapsed, isInFlight } from "@/lib/berth";
import { TRIGGER_LABEL } from "@/lib/labels";
import { absoluteTime, dayName, timeOfDay } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { cn, formatDuration, shortSha } from "@/lib/utils";

import bars from "./berth-chart.module.css";

import type { Deployment, Preview } from "@/lib/api-types";

/** Widest a duration bar is drawn. */
const BAR_PX = 120;

/** Props for {@link DeploymentsTable}. */
export interface DeploymentsTableProps {
  deployments: readonly Deployment[];
  /** Used to name deployments by pull request; omit on a preview's own page. */
  previews?: readonly Preview[];
}

/** One deployment: when, how it went, what it was for, and how long it took. */
function DeploymentRow({
  d,
  longest,
  now,
  named,
  pr,
}: {
  d: Deployment;
  /** The longest deployment listed, which the bars are measured against. */
  longest: number;
  now: number;
  /** Name the preview, and give the time without its day. */
  named: boolean;
  pr?: Preview["pullRequest"];
}): React.JSX.Element {
  const active = isInFlight(d.status);
  const failed = d.status === "FAILED";
  const ms = tookMs(d, now);
  const reason = d.errorSummary ?? d.build?.errorSummary;
  return (
    <Tr interactive>
      <Td className="w-px whitespace-nowrap align-top">
        <time dateTime={d.queuedAt} title={absoluteTime(d.queuedAt)}>
          {named
            ? timeOfDay(d.queuedAt)
            : clock(new Date(d.queuedAt).getTime(), now)}
        </time>
      </Td>
      <Td className="w-32 align-top max-sm:hidden">
        <Status status={d.status} kind="deployment" />
      </Td>
      <Td className="align-top">
        <RowLink href={`/deployments/${d.id}`}>
          {named ? (
            <PreviewName
              number={pr?.number}
              title={
                pr?.title ?? d.preview?.name ?? d.preview?.slug ?? "Preview"
              }
            />
          ) : (
            <span className="font-mono text-sm">{shortSha(d.commitSha)}</span>
          )}
        </RowLink>
        {/* No room for a column of its own on a phone. */}
        <Status
          status={d.status}
          kind="deployment"
          className={cn("flex pt-0.5 text-sm sm:hidden", pr && "pl-10")}
        />
        {failed && reason ? (
          <p
            className={cn(
              "line-clamp-2 max-w-prose text-sm text-mid [overflow-wrap:anywhere]",
              pr && "pl-10",
            )}
          >
            {reason}
          </p>
        ) : null}
      </Td>
      <Td className="whitespace-nowrap align-top text-mid max-md:hidden">
        {TRIGGER_LABEL[d.trigger]}
      </Td>
      {named ? (
        <Td className="align-top font-mono text-sm max-lg:hidden">
          {shortSha(d.commitSha)}
        </Td>
      ) : null}
      <Td className="w-56 whitespace-nowrap align-top max-sm:hidden">
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden
            className={cn(
              "h-3 min-w-1.5 max-lg:hidden",
              active ? bars.deploying : failed ? bars.failed : bars.build,
              d.status === "CANCELLED" && "invisible",
            )}
            style={{ width: ((ms ?? 0) / longest) * BAR_PX }}
          />
          {ms == null
            ? "Not recorded"
            : active
              ? `${elapsed(ms)} so far`
              : formatDuration(ms)}
        </span>
      </Td>
    </Tr>
  );
}

/** How long a deployment took, or has taken so far. */
function tookMs(d: Deployment, now: number): number | null {
  return isInFlight(d.status)
    ? Math.max(0, now - new Date(d.queuedAt).getTime())
    : d.durationMs;
}

/** Split a newest-first list where the day changes. */
function byDay(deployments: readonly Deployment[]): Deployment[][] {
  const days: Deployment[][] = [];
  for (const d of deployments) {
    const day = days[days.length - 1];
    if (day && isSameDay(day[0]!.queuedAt, d.queuedAt)) day.push(d);
    else days.push([d]);
  }
  return days;
}

/**
 * Deployments, newest first, written up like a logbook: by day when they come
 * from every preview, each starting with the time it was queued. Bars compare
 * how long they took, in the chart's own patterns, and a failed deployment
 * gives its reason in place so you rarely need to open it.
 */
export function DeploymentsTable({
  deployments,
  previews,
}: DeploymentsTableProps): React.JSX.Element {
  const now = useNow(deployments.some((d) => isInFlight(d.status)));
  const prs = new Map(previews?.map((p) => [p.id, p.pullRequest]));
  const longest = Math.max(1, ...deployments.map((d) => tookMs(d, now) ?? 0));
  const named = previews !== undefined;
  const days = named ? byDay(deployments) : [[...deployments]];

  return (
    <Table>
      <thead>
        <tr>
          <Th>Queued</Th>
          <Th className="max-sm:hidden">Result</Th>
          <Th>{named ? "Preview" : "Commit"}</Th>
          <Th className="max-md:hidden">Started by</Th>
          {named ? <Th className="max-lg:hidden">Commit</Th> : null}
          <Th className="max-sm:hidden">Took</Th>
        </tr>
      </thead>
      {days.map((day, i) => (
        <tbody key={day[0]?.id ?? i}>
          {named && day[0] ? (
            <tr className="border-b border-ink">
              <th
                scope="rowgroup"
                colSpan={6}
                className={cn(
                  "pb-1.5 text-left text-md font-bold [font-stretch:108%]",
                  i === 0 ? "pt-5" : "pt-9",
                )}
              >
                {dayName(day[0].queuedAt, now)}
              </th>
            </tr>
          ) : null}
          {day.map((d) => (
            <DeploymentRow
              key={d.id}
              d={d}
              longest={longest}
              now={now}
              named={named}
              pr={prs.get(d.previewId)}
            />
          ))}
        </tbody>
      ))}
    </Table>
  );
}
