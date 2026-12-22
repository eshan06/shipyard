"use client";

import * as React from "react";

import { StatusMark, statusMeta, useChangeCount } from "@/components/status";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { elapsed } from "@/lib/berth";
import { axisFor, lanesFor, spanOf } from "@/lib/lanes";
import { cn } from "@/lib/utils";

import { QUAY, ROW_COLUMNS } from "./berth-chart";
import styles from "./berth-chart.module.css";

import type { Mark } from "@/components/status";
import type { Deployment, LogEvent, Service } from "@/lib/api-types";
import type { Lane, Span, Stretch, StretchKind } from "@/lib/lanes";

/** A stretch as drawn. `all` is a whole deployment whose log names no services. */
type Drawn = Omit<Stretch, "kind"> & { kind: StretchKind | "all" };

/** Which pattern a stretch is drawn with: the preview chart's own. */
const PATTERN: Record<Drawn["kind"], string | undefined> = {
  all: styles.build,
  waiting: styles.idle,
  pulling: styles.building,
  building: styles.building,
  starting: styles.deploying,
  up: styles.live,
  failed: styles.failed,
};

/** A stretch in words, for its tooltip. */
const WORDS: Record<Drawn["kind"], string> = {
  all: "The whole deployment",
  waiting: "Waiting its turn",
  pulling: "Pulling its image",
  building: "Building its image",
  starting: "Starting, until its health check passes",
  up: "Healthy",
  failed: "Failed here",
};

/**
 * How a service is doing while its deployment runs. The log says so a moment
 * after it happens; the service's own status is only fetched now and then.
 */
const LIVE_STATUS: Record<StretchKind, { mark: Mark; label: string }> = {
  waiting: { mark: "queued", label: "Waiting" },
  pulling: { mark: "building", label: "Pulling" },
  building: { mark: "building", label: "Building" },
  starting: { mark: "deploying", label: "Starting" },
  up: { mark: "running", label: "Healthy" },
  failed: { mark: "failed", label: "Failed" },
};

/** A service whose turn hadn't come when the deployment ended. */
const NEVER_STARTED: { mark: Mark; label: string } = {
  mark: "destroyed",
  label: "Never started",
};

/** What the marker at the end of the bars says. */
function endLabel(deployment: Deployment, span: Span): string {
  const time = elapsed(span.end - span.start);
  switch (deployment.status) {
    case "SUCCEEDED":
      return `Live after ${time}`;
    case "FAILED":
      return `Failed after ${time}`;
    case "CANCELLED":
      return `Cancelled after ${time}`;
    case "QUEUED":
      return `Queued ${time}`;
    default:
      return `${time} so far`;
  }
}

/** Rows to hold open while the services are still unknown. */
const HELD_ROWS = 4;

/** Props for {@link RunChart}. */
export interface RunChartProps {
  deployment: Deployment;
  /** The deployment's log, which is where the lanes come from. */
  logs: readonly LogEvent[];
  /** The preview's services, in the order they start. */
  services: readonly Service[];
  /** Show how each service is doing now, on the page of its preview. */
  current?: boolean;
  /** Whether the log is still being fetched. */
  reading?: boolean;
  now: number;
  /** Show a service's first line in the log. */
  onFind?: (seq: number) => void;
}

/**
 * One deployment, enlarged: a lane for each service, in the order they start,
 * on an axis of seconds. It is the same picture as the berth chart with the
 * same patterns, a few hundred times closer in.
 */
export function RunChart({
  deployment,
  logs,
  services,
  current = false,
  reading = false,
  now,
  onFind,
}: RunChartProps): React.JSX.Element {
  const span = spanOf(deployment, now);
  const duration = span.end - span.start;
  const axis = axisFor(duration, span.active);
  const failed = deployment.status === "FAILED";
  const lanes = lanesFor(logs, span, failed);

  // Known services come first and in order, so rows are there before the log
  // is and don't move when it arrives.
  const found = new Map(lanes.map((l) => [l.service, l]));
  const rows: Array<{
    name: string;
    service?: Service;
    lane?: Lane;
    stretches?: Drawn[];
  }> = [
    ...services.map((s) => ({
      name: s.name,
      service: s,
      lane: found.get(s.name),
    })),
    ...lanes
      .filter((l) => !services.some((s) => s.name === l.service))
      .map((l) => ({ name: l.service, lane: l })),
  ];
  // A destroyed preview has no services left to list, only its log. Hold a few
  // rows open for them, so the page doesn't jump when the log arrives.
  const holding = reading && rows.length === 0 ? HELD_ROWS : 0;
  // A log can be missing, or name no services. Then all there is to draw is
  // when the deployment started and ended.
  if (
    (rows.length === 0 && !holding) ||
    (lanes.length === 0 && logs.length > 0 && !span.active)
  ) {
    rows.unshift({
      name: "All services",
      stretches: [
        { kind: failed ? "failed" : "all", start: span.start, end: span.end },
      ],
    });
  }

  const percent = (t: number): number => ((t - span.start) / axis.length) * 100;
  const end = percent(span.end);
  const ticks: number[] = [];
  for (let t = 0; t < axis.length; t += axis.step) ticks.push(t);

  return (
    <div
      className={cn(styles.root, styles.run, "-mx-4 md:mx-0")}
      style={
        {
          "--end": `${end}%`,
          "--step": `${(axis.step / axis.length) * 100}%`,
        } as React.CSSProperties
      }
    >
      <ul
        className="border-y border-ink"
        aria-label={`Services, ${endLabel(deployment, span).toLowerCase()}`}
      >
        {Array.from({ length: holding }, (_, i) => (
          <ServiceRow
            key={i}
            name={i === 0 ? "Reading the log" : "\u00a0"}
            stretches={[]}
            stays={false}
            percent={percent}
            span={span}
          />
        ))}
        {rows.map(({ name, service, lane, stretches }) => (
          <ServiceRow
            key={name}
            name={name}
            service={current ? service : undefined}
            lane={lane}
            stretches={stretches ?? lane?.stretches ?? []}
            stays={deployment.status === "SUCCEEDED"}
            percent={percent}
            span={span}
            onFind={onFind}
          />
        ))}
      </ul>
      <div className={ROW_COLUMNS} aria-hidden>
        <span className="max-md:hidden" />
        <div className="relative h-8 md:ml-1">
          {ticks.map((t) => {
            const at = (t / axis.length) * 100;
            // The end marker hangs to the left of its line, and takes up more
            // of a narrow axis.
            const under = (room: number): boolean =>
              at > end - room && at < end + room / 2 && t > 0;
            return under(15) ? null : (
              <span
                key={t}
                className={cn(
                  "absolute top-1.5 whitespace-nowrap pl-1.5 text-xs text-mid",
                  under(42) && "max-md:hidden",
                )}
                style={{ left: `${at}%` }}
              >
                {t === 0 ? "0s" : elapsed(t).replace(" 00s", "")}
              </span>
            );
          })}
          <span
            className={cn(
              "absolute top-0 whitespace-nowrap px-2 py-1 text-sm font-semibold text-surface",
              failed
                ? "bg-oxide"
                : deployment.status === "SUCCEEDED"
                  ? "bg-hull"
                  : "bg-ink",
            )}
            style={end > 34 ? { right: `${100 - end}%` } : { left: `${end}%` }}
          >
            {endLabel(deployment, span)}
          </span>
        </div>
      </div>
    </div>
  );
}

/** One service: what it is beside its lane, or above it on a phone. */
function ServiceRow({
  name,
  service,
  lane,
  stretches,
  stays,
  percent,
  span,
  onFind,
}: {
  name: string;
  /** Given when the row should also say how the service is doing now. */
  service?: Service;
  lane?: Lane;
  stretches: readonly Drawn[];
  /** Whether services that came up are still up after the deployment. */
  stays: boolean;
  percent: (t: number) => number;
  span: Span;
  onFind?: (seq: number) => void;
}): React.JSX.Element {
  const doing = lane?.stretches[lane.stretches.length - 1]?.kind;
  let meta: { mark: Mark; label: string } | null = null;
  if (service && span.active) {
    meta = LIVE_STATUS[doing ?? "waiting"];
  } else if (service?.status === "PENDING") {
    // Just after a deployment succeeds, the status is a moment behind the log.
    meta = stays ? LIVE_STATUS[doing ?? "waiting"] : NEVER_STARTED;
  } else if (service) {
    meta = statusMeta(service.status, "service");
  }
  const changes = useChangeCount(meta?.mark ?? "");
  const detail = service
    ? [
        service.image ?? "Built from source",
        service.ports.length > 0
          ? `port${service.ports.length > 1 ? "s" : ""} ${service.ports.join(", ")}`
          : "",
        service.restartCount > 0
          ? `restarted ${service.restartCount} ${service.restartCount === 1 ? "time" : "times"}`
          : "",
      ]
        .filter(Boolean)
        .join(", ")
    : "";
  return (
    <li className={cn(ROW_COLUMNS, "border-t border-line first:border-t-0")}>
      <div className="grid min-w-0 content-center px-4 py-1.5 md:pl-0">
        <span className="flex min-w-0 items-baseline justify-between gap-3">
          {lane && onFind ? (
            <button
              type="button"
              onClick={() => onFind(lane.seq)}
              className="truncate font-semibold decoration-mid decoration-1 underline-offset-4 hover:underline coarse:-my-2 coarse:py-2"
            >
              {name}
              <span className="sr-only">, find in the log</span>
            </button>
          ) : (
            <span className="truncate font-semibold">{name}</span>
          )}
          {meta ? (
            <span
              className={cn(
                "flex shrink-0 items-center gap-1.5 self-center text-sm",
                meta.mark === "failed" && "text-oxide",
              )}
            >
              <StatusMark
                key={changes}
                mark={meta.mark}
                className={changes > 0 ? "hoist" : undefined}
              />
              {meta.label}
            </span>
          ) : null}
        </span>
        {detail ? (
          <span className="truncate text-sm text-mid" title={detail}>
            {detail}
          </span>
        ) : null}
      </div>
      <div className={cn(styles.track, styles.lane, QUAY)}>
        {stretches.map((s, i) => {
          const last = i === stretches.length - 1;
          const to = last && stays && s.kind === "up" ? 100 : percent(s.end);
          return (
            <Tooltip key={`${s.kind}-${s.start}`}>
              <TooltipTrigger asChild>
                <span
                  className={cn(styles.bar, PATTERN[s.kind])}
                  style={{
                    left: `${percent(s.start)}%`,
                    width: `${to - percent(s.start)}%`,
                  }}
                />
              </TooltipTrigger>
              <TooltipContent>
                <p className="font-semibold">{WORDS[s.kind]}</p>
                <p>
                  {s.kind === "up"
                    ? `From ${elapsed(s.start - span.start)} in`
                    : `${elapsed(s.end - s.start)}, from ${elapsed(s.start - span.start)} in`}
                </p>
              </TooltipContent>
            </Tooltip>
          );
        })}
        <span
          className={styles.now}
          style={{ left: `${percent(span.end)}%`, zIndex: 3 }}
        />
      </div>
    </li>
  );
}
