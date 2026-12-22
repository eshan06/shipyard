"use client";

import Link from "next/link";
import * as React from "react";

import { StatusMark, statusMeta, useChangeCount } from "@/components/status";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  RANGES,
  berthFor,
  clock,
  describeSegment,
  groupBerths,
  isInFlight,
  noteFor,
  position,
  rangeCovering,
  ticksFor,
} from "@/lib/berth";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

import styles from "./berth-chart.module.css";

import type { Deployment, Preview } from "@/lib/api-types";
import type { Berth, Range, RangeKey, Segment, Tick } from "@/lib/berth";

/** Narrowest a bar is drawn, so a one-minute build still shows on two weeks. */
const MIN_BUILD = 7;
const MIN_WORKING = 18;
const MIN_LIVE = 6;
const MIN_AHEAD = 14;

/** Approximate text widths, used to decide what fits. */
const textWidth = (text: string, size = 13): number => text.length * size * 0.53;

/** Everything needed to place a time on a track of a measured width. */
interface Axis {
  now: number;
  range: Range;
  width: number;
  /** Where now falls, in pixels. */
  nowX: number;
  x: (t: number) => number;
  ticks: Tick[];
}

/** Measure an element's width, before first paint and on every resize. */
function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** Build the axis for a range at a measured width. */
function makeAxis(range: Range, now: number, width: number): Axis {
  const x = (t: number): number => (position(t, range, now) / 100) * width;
  return { now, range, width, nowX: x(now), x, ticks: ticksFor(range, now) };
}

/** The track background: past, future, and a rule at every tick. */
function gridStyle(axis: Axis): React.CSSProperties {
  const rules = axis.ticks.map(
    (t) =>
      `linear-gradient(rgb(var(--${t.major ? "mid" : "line"}) / ${t.major ? 0.7 : 1}) 0 0) ${axis.x(t.at)}px 0 / 1px 100% no-repeat`,
  );
  const field = `linear-gradient(90deg, rgb(var(--water)) ${axis.nowX}px, rgb(var(--surface)) ${axis.nowX}px)`;
  return { "--grid": [...rules, field].join(", ") } as React.CSSProperties;
}

/** The time labels above the tracks, with now called out. */
function AxisLabels({
  axis,
  trackRef,
}: {
  axis: Axis;
  trackRef: React.RefObject<HTMLDivElement | null>;
}): React.JSX.Element {
  const nowLabel = `Now, ${clock(axis.now, axis.now)}`;
  const half = textWidth(nowLabel) / 2 + 10;
  const crowded = axis.width / axis.ticks.length < 44;
  const hasDays = axis.ticks.some((t) => t.major);
  return (
    <div ref={trackRef} className="relative h-9" aria-hidden>
      {axis.width > 0 ? (
        <>
          {axis.ticks.map((t) => {
            const left = axis.x(t.at) + 5;
            const right = left + textWidth(t.label, 12);
            const underNow = right > axis.nowX - half && left < axis.nowX + half;
            const hidden =
              underNow ||
              right > axis.width ||
              (crowded && hasDays && !t.major);
            return hidden ? null : (
              <span
                key={t.at}
                className={cn(
                  "absolute bottom-1.5 whitespace-nowrap text-xs",
                  t.major ? "font-bold" : "text-mid",
                )}
                style={{ left }}
              >
                {t.label}
              </span>
            );
          })}
          <span
            className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap bg-ink px-2 py-1 text-sm font-semibold text-surface"
            style={{ left: axis.nowX }}
          >
            {nowLabel}
          </span>
        </>
      ) : null}
    </div>
  );
}

/** Which pattern a stretch is drawn with. */
function segmentClass(segment: Segment, preview: Preview): string | undefined {
  if (segment.kind === "working") {
    const status = segment.run?.status ?? preview.status;
    if (status === "QUEUED") return styles.queued;
    return status === "DEPLOYING" ? styles.deploying : styles.building;
  }
  if (segment.kind === "live" && preview.status === "DEGRADED") {
    return styles.degraded;
  }
  return styles[segment.kind];
}

/** One stretch of a bar. */
function Bar({
  segment,
  berth,
  axis,
  hoist,
}: {
  segment: Segment;
  berth: Berth;
  axis: Axis;
  /** Run the bar up, because the preview just changed status. */
  hoist: boolean;
}): React.JSX.Element | null {
  const { now, nowX, x } = axis;
  if (segment.end <= now - axis.range.past) return null;
  const from = Math.max(x(segment.start), -4);
  const to = Math.min(x(segment.end), nowX);

  let left = from;
  let right = to;
  if (segment.kind === "build") {
    // Leave room before now for the bar this deployment produced.
    left = Math.min(from, nowX - MIN_BUILD - MIN_LIVE);
    right = Math.max(to, left + MIN_BUILD);
  } else if (segment.kind === "live" || segment.kind === "closing") {
    left = Math.min(from, to - MIN_LIVE);
  } else if (segment.kind === "working") {
    left = Math.min(from, to - MIN_WORKING);
  }
  const width = right - left;
  if (width <= 0) return null;

  const sha = segment.run?.commitSha?.slice(0, 7);
  const named = segment.kind === "live" || segment.kind === "earlier";
  const about = describeSegment(segment, berth, now);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            styles.bar,
            segmentClass(segment, berth.preview),
            segment.kind === "live" ? "text-surface" : "text-ink",
            hoist && "hoist",
          )}
          style={{ left, width }}
        >
          {named && sha && width > 78 && berth.preview.status !== "DEGRADED" ? (
            <span className={styles.commit}>{sha}</span>
          ) : null}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        <p className="font-semibold">{about.title}</p>
        <p>{about.detail}</p>
      </TooltipContent>
    </Tooltip>
  );
}

/** A preview's bar, what happens to it next, and the note after it. */
function Track({
  berth,
  axis,
  className,
}: {
  berth: Berth;
  axis: Axis;
  className?: string;
}): React.JSX.Element {
  const { preview, departure, segments } = berth;
  const { now, nowX, width, x } = axis;
  const changes = useChangeCount(preview.status);
  const running = preview.status === "RUNNING" || preview.status === "DEGRADED";

  // A pinned preview has no end in sight, so its outline runs off the chart.
  const aheadTo = !running
    ? nowX
    : departure
      ? Math.max(x(departure.at), nowX + MIN_AHEAD)
      : width + 2;
  const note = noteFor(berth, now);
  const inside = running && aheadTo - nowX > textWidth(note.full) + 24;
  const noteLeft = (inside ? nowX : Math.max(aheadTo, nowX)) + 9;
  const text = noteLeft + textWidth(note.full) > width ? note.short : note.full;

  return (
    <span className={cn(styles.track, "block", className)}>
      {width > 0 ? (
        <>
          {segments.map((s, i) => {
            const last = i === segments.length - 1;
            return (
              <Bar
                key={last ? `last-${changes}` : `${s.kind}-${s.start}`}
                segment={s}
                berth={berth}
                axis={axis}
                hoist={last && changes > 0}
              />
            );
          })}
          {running ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className={cn(styles.bar, styles.ahead)}
                  style={{ left: nowX, width: aheadTo - nowX }}
                >
                  <span className={styles.aheadBody} />
                  {departure?.kind === "stop" ? (
                    <svg
                      className={styles.aheadTip}
                      viewBox="0 0 9 26"
                      preserveAspectRatio="none"
                      aria-hidden
                    >
                      <path
                        d="M0 .75h1L8.2 13 1 25.25H0"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                  ) : departure ? (
                    <span className={styles.aheadEnd} />
                  ) : null}
                </span>
              </TooltipTrigger>
              <TooltipContent>
                <p className="font-semibold">{note.full}</p>
                <p>
                  {!departure
                    ? "Runs until you unpin it, stop it, or its pull request closes."
                    : departure.kind === "stop"
                      ? `Auto-stop is ${preview.autoStopMinutes} minutes without activity. Any activity moves it later.`
                      : "The environment and its data are removed."}
                </p>
              </TooltipContent>
            </Tooltip>
          ) : null}
          <span className={styles.now} style={{ left: nowX, zIndex: 3 }} />
          <span
            className={cn(
              styles.note,
              "pointer-events-none z-[4] text-sm max-md:hidden",
              preview.status === "FAILED" && "text-oxide",
            )}
            style={{ left: noteLeft }}
          >
            {text}
          </span>
        </>
      ) : null}
    </span>
  );
}

const ROW_COLUMNS =
  "md:grid md:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]";
/** The heavy rule between names and time: the quay the bars lie along. */
const QUAY = "md:border-l-4 md:border-ink";

/** One preview: its name and status beside (or, on a phone, above) its bar. */
function Row({
  berth,
  axis,
}: {
  berth: Berth;
  axis: Axis;
}): React.JSX.Element {
  const { preview } = berth;
  const { mark, label } = statusMeta(preview.status, "preview");
  const changes = useChangeCount(mark);
  const pr = preview.pullRequest;
  const failed = preview.status === "FAILED";
  return (
    <li className="border-t border-line">
      <Link
        href={`/previews/${preview.id}`}
        className={cn(
          "group block -outline-offset-2",
          ROW_COLUMNS,
        )}
      >
        <span className="flex min-w-0 gap-3 px-4 py-2 group-hover:bg-water md:items-center md:px-0 md:pr-4">
          <span className="w-8 shrink-0 self-start text-[15px] font-bold leading-5">
            {pr?.number ?? ""}
          </span>
          <span className="grid min-w-0 flex-1 gap-0.5">
            <span className="truncate font-medium leading-5 decoration-1 underline-offset-2 group-hover:underline">
              {pr?.title ?? preview.name}
            </span>
            <span className="flex items-center gap-2 text-sm">
              <StatusMark
                key={changes}
                mark={mark}
                className={changes > 0 ? "hoist" : undefined}
              />
              <span className={cn(failed && "text-oxide")}>{label}</span>
              {pr ? (
                <span className="min-w-0 truncate pl-1 text-mid">
                  {pr.authorLogin}
                </span>
              ) : null}
              <span className="ml-auto shrink-0 text-mid md:hidden">
                {noteFor(berth, axis.now).short}
              </span>
            </span>
          </span>
        </span>
        <Track berth={berth} axis={axis} className={QUAY} />
      </Link>
    </li>
  );
}

/** Props for {@link BerthChart}. */
export interface BerthChartProps {
  previews: readonly Preview[];
  deployments: readonly Deployment[];
  range: Range;
  /** Head each group with its project (default true). */
  showProjects?: boolean;
}

/**
 * The berth chart: every preview is a berth, time runs left to right, and each
 * bar shows when an environment was built, how long it has been up, and when it
 * is due to stop. Selecting a row opens the preview.
 *
 * On a phone the names sit above their bars and the bars run edge to edge, so
 * the whole range stays visible without sideways scrolling.
 */
export function BerthChart({
  previews,
  deployments,
  range,
  showProjects = true,
}: BerthChartProps): React.JSX.Element {
  const now = useNow(previews.some((p) => isInFlight(p.status)));
  const [trackRef, width] = useWidth();
  const axis = makeAxis(range, now, width);
  const groups = groupBerths(previews, deployments, now, now - range.past);

  return (
    <div
      className={cn(styles.root, "-mx-4 border-b border-ink md:mx-0")}
      style={gridStyle(axis)}
    >
      <div
        className={cn(
          "sticky top-0 z-10 border-b border-ink bg-ground",
          ROW_COLUMNS,
        )}
      >
        <span className="max-md:hidden" />
        <div className="md:border-l-4 md:border-transparent">
          <AxisLabels axis={axis} trackRef={trackRef} />
        </div>
      </div>
      {groups.map((group, i) => (
        <section
          key={group.projectId}
          aria-labelledby={`berths-${group.projectId}`}
          className={cn(i > 0 && "border-t border-ink")}
        >
          <div className={cn(ROW_COLUMNS, !showProjects && "sr-only")}>
            <div className="flex items-baseline gap-2.5 px-4 pb-1.5 pt-3 md:px-0 md:pt-2">
              <h2
                id={`berths-${group.projectId}`}
                className="text-md font-bold [font-stretch:108%]"
              >
                <Link
                  href={`/projects/${group.projectId}`}
                  className="underline-offset-4 hover:underline"
                >
                  {group.projectName}
                </Link>
              </h2>
              {group.gone > 0 ? (
                <span className="text-sm text-mid">
                  {group.gone} destroyed earlier
                </span>
              ) : null}
            </div>
            <div
              aria-hidden
              className={cn(styles.ruled, QUAY, "relative max-md:hidden")}
            >
              {width > 0 ? (
                <span className={styles.now} style={{ left: axis.nowX }} />
              ) : null}
            </div>
          </div>
          <ul className={cn(!showProjects && "[&>li:first-child]:border-t-0")}>
            {group.berths.map((berth) => (
              <Row key={berth.preview.id} berth={berth} axis={axis} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/**
 * One preview's row on its own, for the top of its page. The range is the
 * shortest that reaches back to its first deployment.
 */
export function BerthStrip({
  preview,
  deployments,
}: {
  preview: Preview;
  deployments: readonly Deployment[];
}): React.JSX.Element {
  const now = useNow(isInFlight(preview.status));
  const [trackRef, width] = useWidth();
  const berth = berthFor(preview, deployments, now);
  const first = berth.segments.find((s) => s.run)?.start ?? now;
  const axis = makeAxis(rangeCovering(first, now), now, width);
  const note = noteFor(berth, now);
  return (
    <div
      role="group"
      aria-label={`Timeline: ${note.full}`}
      className={cn(styles.root, "-mx-4 md:mx-0")}
      style={gridStyle(axis)}
    >
      <AxisLabels axis={axis} trackRef={trackRef} />
      <Track berth={berth} axis={axis} className="border-y border-ink" />
      <p className="px-4 pt-2 text-sm text-mid md:hidden">{note.full}</p>
    </div>
  );
}

/** Chooses how much time the chart shows. */
export function RangeSwitch({
  value,
  onChange,
}: {
  value: RangeKey;
  onChange: (value: RangeKey) => void;
}): React.JSX.Element {
  return (
    <div role="group" aria-label="Time range" className="flex pl-px">
      {RANGES.map((r) => (
        <button
          key={r.key}
          type="button"
          aria-pressed={r.key === value}
          onClick={() => onChange(r.key)}
          className="relative -ml-px h-9 border border-ink px-3 text-sm font-medium hover:bg-water focus-visible:z-10 aria-pressed:bg-ink aria-pressed:text-surface coarse:h-11"
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

/** One entry in the key: a sample of a bar and what it means. */
function KeyBar({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <li className="flex items-center gap-2">
      <span
        aria-hidden
        className={cn("relative h-3.5 w-5 shrink-0", className)}
      />
      {children}
    </li>
  );
}

/** What each bar pattern means. */
export function BerthKey(): React.JSX.Element {
  return (
    <ul
      aria-label="Key"
      className="flex flex-wrap gap-x-6 gap-y-2 pt-3 text-sm text-mid md:pl-[284px] xl:pl-[344px]"
    >
      <KeyBar className={styles.building}>Building</KeyBar>
      <KeyBar className={styles.deploying}>Deploying</KeyBar>
      <KeyBar className={styles.build}>Finished build</KeyBar>
      <KeyBar className={styles.live}>Running</KeyBar>
      <KeyBar className={styles.earlier}>Earlier version</KeyBar>
      <KeyBar className={styles.failed}>Failed</KeyBar>
      <KeyBar className={styles.idle}>Stopped or not deployed</KeyBar>
      <KeyBar className="border border-hull bg-surface">
        Time left before auto-stop
      </KeyBar>
    </ul>
  );
}
