"use client";

import * as React from "react";

import { PreviewName } from "@/components/preview-name";
import { RowLink } from "@/components/row-link";
import { Status } from "@/components/status";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { elapsed, isInFlight } from "@/lib/berth";
import { TRIGGER_LABEL } from "@/lib/labels";
import { absoluteTime, relativeTime } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { cn, formatDuration, shortSha } from "@/lib/utils";

import type { Deployment, Preview } from "@/lib/api-types";

/** Widest a duration bar is drawn. */
const BAR_PX = 88;

/** Props for {@link DeploymentsTable}. */
export interface DeploymentsTableProps {
  deployments: readonly Deployment[];
  /** Used to name deployments by pull request; omit on a preview's own page. */
  previews?: readonly Preview[];
}

/**
 * Deployments, newest first. Bars compare how long each one took, and a failed
 * deployment gives its reason in place so you rarely need to open it.
 */
export function DeploymentsTable({
  deployments,
  previews,
}: DeploymentsTableProps): React.JSX.Element {
  const now = useNow(deployments.some((d) => isInFlight(d.status)));
  const prs = new Map(previews?.map((p) => [p.id, p.pullRequest]));

  const took = (d: Deployment): number | null =>
    isInFlight(d.status)
      ? Math.max(0, now - new Date(d.queuedAt).getTime())
      : d.durationMs;
  const longest = Math.max(1, ...deployments.map((d) => took(d) ?? 0));

  return (
    <Table>
      <thead>
        <tr>
          <Th className="w-32 max-sm:hidden">Result</Th>
          <Th>{previews ? "Preview" : "Commit"}</Th>
          <Th className="max-md:hidden">Started by</Th>
          {previews ? <Th className="max-lg:hidden">Commit</Th> : null}
          <Th className="max-sm:hidden">Took</Th>
          <Th className="text-right">Queued</Th>
        </tr>
      </thead>
      <tbody>
        {deployments.map((d) => {
          const active = isInFlight(d.status);
          const failed = d.status === "FAILED";
          const ms = took(d);
          const pr = prs.get(d.previewId);
          const reason = d.errorSummary ?? d.build?.errorSummary;
          return (
            <Tr key={d.id} interactive>
              <Td className="align-top max-sm:hidden">
                <Status status={d.status} kind="deployment" />
              </Td>
              <Td className="align-top">
                <RowLink href={`/deployments/${d.id}`}>
                  {previews ? (
                    <PreviewName
                      number={pr?.number}
                      title={
                        pr?.title ?? d.preview?.name ?? d.preview?.slug ?? "Preview"
                      }
                    />
                  ) : (
                    <span className="font-mono text-sm">
                      {shortSha(d.commitSha)}
                    </span>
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
              {previews ? (
                <Td className="align-top font-mono text-sm max-lg:hidden">
                  {shortSha(d.commitSha)}
                </Td>
              ) : null}
              <Td className="whitespace-nowrap align-top max-sm:hidden">
                <span className="flex items-center gap-2.5">
                  <span
                    aria-hidden
                    className={cn(
                      "h-2 max-lg:hidden",
                      active
                        ? "border border-pitch bg-signal"
                        : failed
                          ? "bg-oxide"
                          : "bg-hull",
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
              <Td className="whitespace-nowrap text-right align-top text-mid">
                <time dateTime={d.queuedAt} title={absoluteTime(d.queuedAt)}>
                  {relativeTime(d.queuedAt, now)}
                </time>
              </Td>
            </Tr>
          );
        })}
      </tbody>
    </Table>
  );
}
