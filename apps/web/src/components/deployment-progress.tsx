"use client";

import * as React from "react";

import { StatusMark } from "@/components/status";
import { elapsed, isInFlight } from "@/lib/berth";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

import bars from "./berth-chart.module.css";

import type { Mark } from "@/components/status";
import type { Deployment } from "@/lib/api-types";

/** One stage of a deployment, sized by how long it took. */
interface Stage {
  name: string;
  /** Its time, or what it is waiting for. */
  note?: string;
  /** Relative width. */
  weight: number;
  className?: string;
  mark?: Mark;
}

const ms = (iso: string): number => new Date(iso).getTime();

/** A build and deploy split closer than this to the whole isn't a real split. */
const SPLIT_TOLERANCE_MS = 500;

/**
 * Break a deployment into the stages its records support. The API times the
 * build separately from the deployment; when both report the same span there is
 * nothing to split, so they are shown as one stage.
 */
function stagesFor(d: Deployment, now: number): Stage[] {
  const start = ms(d.startedAt ?? d.queuedAt);
  const next = (name: string): Stage => ({
    name,
    note: "next",
    weight: 0.3,
    className: "border border-line",
  });

  if (d.status === "QUEUED") {
    return [
      {
        name: "Queued",
        note: elapsed(now - ms(d.queuedAt)),
        weight: 0.4,
        className: bars.queued,
      },
      next("Build"),
      next("Deploy"),
    ];
  }

  const built = d.build?.finishedAt ? ms(d.build.finishedAt) : null;
  const end = d.finishedAt ? ms(d.finishedAt) : now;
  const total = Math.max(1, end - start);
  const split =
    built !== null &&
    built - start > SPLIT_TOLERANCE_MS &&
    end - built > SPLIT_TOLERANCE_MS;
  const buildStage: Stage = {
    name: "Build",
    note: elapsed((built ?? now) - start),
    weight: built !== null ? (0.7 * (built - start)) / total : 0.7,
    className: bars.building,
  };

  if (d.status === "BUILDING") {
    return [
      { ...buildStage, note: elapsed(now - start), weight: 0.45 },
      next("Deploy"),
      next("Running"),
    ];
  }
  if (d.status === "DEPLOYING") {
    const from = built ?? now;
    return [
      buildStage,
      {
        name: "Deploy",
        note: elapsed(now - from),
        weight: Math.max(0.08, (0.7 * (now - from)) / total),
        className: bars.deploying,
      },
      next("Running"),
    ];
  }

  // Finished one way or another.
  const failed = d.status === "FAILED";
  const stopped: Stage = {
    name: failed
      ? d.build?.status === "FAILED"
        ? "Build failed"
        : "Deploy failed"
      : "Cancelled",
    note: d.finishedAt ? `after ${elapsed(total)}` : undefined,
    weight: 1,
    className: failed ? bars.failed : "border border-mid",
    mark: failed ? "failed" : "cancelled",
  };
  if (d.status !== "SUCCEEDED") return [stopped];
  if (!split) {
    return [
      {
        name: "Built and deployed",
        note: d.finishedAt ? `in ${elapsed(total)}` : undefined,
        weight: 1,
        className: bars.live,
        mark: "running",
      },
    ];
  }
  return [
    { ...buildStage, className: bars.live },
    {
      name: "Deploy",
      note: elapsed(end - built),
      weight: (0.7 * (end - built)) / total,
      className: bars.live,
    },
  ];
}

/**
 * Where a deployment is: queued, build, deploy, running. While it is in flight
 * the current stage counts up and the stages still to come are outlined.
 */
export function DeploymentProgress({
  deployment,
}: {
  deployment: Deployment;
}): React.JSX.Element {
  const now = useNow(isInFlight(deployment.status));
  const stages = stagesFor(deployment, now);
  return (
    <ol className="flex gap-0.5">
      {stages.map((s) => (
        <li
          key={s.name}
          className="min-w-0"
          style={{ flex: `${s.weight} 1 5.5rem` }}
        >
          <span aria-hidden className={cn("relative block h-3", s.className)} />
          <span
            className={cn(
              "mt-1.5 flex flex-wrap items-center gap-x-1.5 text-sm",
              s.note === "next" && "text-mid",
            )}
          >
            {s.mark ? <StatusMark mark={s.mark} className="mr-0.5" /> : null}
            <span
              className={cn(
                s.note !== "next" && "font-semibold",
                s.mark === "failed" && "text-oxide",
              )}
            >
              {s.name}
            </span>
            {s.note ? <span>{s.note}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}
