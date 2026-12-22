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
import { axisFor, spanOf } from "@/lib/lanes";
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

/** More previews than this get one line each instead of two. */
const MAX_ROOMY = 16;

/** Approximate text widths, used to decide what fits. */
const textWidth = (text: string, size = 13): number =>
  text.length * size * 0.53;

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

/** Space kept between two labels on the axis. */
const LABEL_GAP = 10;

/**
 * The lines that get a label: midnights first, then as many hours as fit. When
 * they don't all fit only noon is tried, so the labels keep an even rhythm.
 */
function labelled(axis: Axis, nowHalf: number): Array<Tick & { left: number }> {
  const { ticks, width, nowX, x } = axis;
  const crowded = width / ticks.length < 44 && ticks.some((t) => t.major);
  const taken: Array<[number, number]> = [[nowX - nowHalf, nowX + nowHalf]];
  const wanted = [
    ...ticks.filter((t) => t.major),
    ...ticks.filter(
      (t) => !t.major && (!crowded || new Date(t.at).getHours() === 12),
    ),
  ];
  return wanted.flatMap((t) => {
    const left = x(t.at) + 5;
    const right = left + textWidth(t.label, 12);
    const clear = taken.every(
      ([from, to]) => right + LABEL_GAP < from || left > to + LABEL_GAP,
    );
    if (!clear || right > width) return [];
    taken.push([left, right]);
    return [{ ...t, left }];
  });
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
  const half = textWidth(nowLabel) / 2 + 8;
  return (
    <div ref={trackRef} className="relative h-9" aria-hidden>
      {axis.width > 0 ? (
        <>
          {labelled(axis, half).map((t) => (
            <span
              key={t.at}
              className={cn(
                "absolute bottom-1.5 whitespace-nowrap text-xs",
                t.major ? "font-bold" : "text-mid",
              )}
              style={{ left: t.left }}
            >
              {t.label}
            </span>
          ))}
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

/** The patterns a bar can have, in the order the key lists them. */
const PATTERNS = [
  ["queued", "Queued"],
  ["building", "Building"],
  ["deploying", "Deploying"],
  ["build", "Finished deploy"],
  ["live", "Running"],
  ["degraded", "Running, a service down"],
  ["earlier", "Earlier version"],
  ["failed", "Failed"],
  ["closing", "Being removed"],
  ["idle", "Not running"],
  ["ahead", "Until it stops by itself"],
] as const;

type Pattern = (typeof PATTERNS)[number][0];

/** Which pattern a stretch is drawn with. */
function patternOf(segment: Segment, preview: Preview): Pattern {
  if (segment.kind === "working") {
    const status = segment.run?.status ?? preview.status;
    if (status === "QUEUED") return "queued";
    return status === "DEPLOYING" ? "deploying" : "building";
  }
  if (segment.kind === "live" && preview.status === "DEGRADED") {
    return "degraded";
  }
  return segment.kind;
}

/** Where a stretch is drawn, in pixels, or null when it is out of sight. */
function barSpan(
  segment: Segment,
  axis: Axis,
): { left: number; width: number } | null {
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
  return width > 0 ? { left, width } : null;
}

/** Narrowest a failed bar can be and still have its reason written on it. */
const MIN_REASON = 150;

/** One stretch of a bar. */
function Bar({
  segment,
  berth,
  axis,
  noted,
  hoist,
}: {
  segment: Segment;
  berth: Berth;
  axis: Axis;
  /** Write the reason on a failed bar when it fits. */
  noted: boolean;
  /** Run the bar up, because the preview just changed status. */
  hoist: boolean;
}): React.JSX.Element | null {
  const place = barSpan(segment, axis);
  if (!place) return null;

  const sha = segment.run?.commitSha?.slice(0, 7);
  const named = segment.kind === "live" || segment.kind === "earlier";
  const reason = segment.kind === "failed" ? segment.run?.error : null;
  const about = describeSegment(segment, berth, axis.now);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            styles.bar,
            styles[patternOf(segment, berth.preview)],
            segment.kind === "live" ? "text-surface" : "text-ink",
            hoist && "hoist",
          )}
          style={place}
        >
          {named &&
          sha &&
          place.width > 78 &&
          berth.preview.status !== "DEGRADED" ? (
            <span className={styles.commit}>{sha}</span>
          ) : null}
          {noted && reason && place.width > MIN_REASON ? (
            <span className={cn(styles.reason, "max-md:hidden")}>
              <span>{reason}</span>
            </span>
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
  noted = true,
  className,
}: {
  berth: Berth;
  axis: Axis;
  /** Write what happens next after the bar (default true). */
  noted?: boolean;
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
                noted={noted}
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
          {noted ? (
            <span
              className={cn(
                styles.note,
                "pointer-events-none z-[4] text-sm max-md:hidden",
                preview.status === "FAILED" && "text-oxide",
              )}
              style={{ left: noteLeft }}
            >
              <span>{text}</span>
            </span>
          ) : null}
        </>
      ) : null}
    </span>
  );
}

/** Names on the left, time on the right, on every page that draws time. */
export const ROW_COLUMNS =
  "md:grid md:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]";
/** The heavy rule between names and time: the quay the bars lie along. */
export const QUAY = "md:border-l-4 md:border-ink";

/** One preview: its name and status beside (or, on a phone, above) its bar. */
function Row({
  berth,
  axis,
  dense,
}: {
  berth: Berth;
  axis: Axis;
  /** One line per preview, for a chart with a lot of them. */
  dense: boolean;
}): React.JSX.Element {
  const { preview } = berth;
  const { mark, label } = statusMeta(preview.status, "preview");
  const changes = useChangeCount(mark);
  const pr = preview.pullRequest;
  const failed = preview.status === "FAILED";
  const when = noteFor(berth, axis.now).short;
  return (
    <li className="border-t border-line">
      <Link
        href={`/previews/${preview.id}`}
        className={cn("group block -outline-offset-2", ROW_COLUMNS)}
      >
        <span
          className={cn(
            "flex min-w-0 gap-3 px-4 py-2 group-hover:bg-water md:items-center md:px-0 md:pr-4",
            dense && "items-center max-md:py-1.5 md:py-0",
          )}
        >
          <span
            className={cn(
              "min-w-8 shrink-0 text-[15px] font-bold leading-5",
              !dense && "self-start",
            )}
          >
            {pr?.number ?? ""}
          </span>
          <span
            className={cn(
              "grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-0.5",
              dense && "flex flex-row-reverse items-center justify-end gap-2.5",
            )}
          >
            <span className="truncate font-medium leading-5 decoration-1 underline-offset-2 group-hover:underline">
              {pr?.title ?? preview.name}
            </span>
            <span className="flex min-w-0 shrink-0 items-center gap-2 text-sm">
              <StatusMark
                key={changes}
                mark={mark}
                className={changes > 0 ? "hoist" : undefined}
              />
              <span className={cn(failed && "text-oxide", dense && "sr-only")}>
                {label}
              </span>
              {pr ? (
                <span
                  className={cn(
                    "min-w-0 truncate pl-1 text-mid",
                    dense && "hidden",
                  )}
                >
                  {pr.authorLogin}
                </span>
              ) : null}
              {dense ? null : (
                <span className="ml-auto shrink-0 text-mid md:hidden">
                  {when}
                </span>
              )}
            </span>
          </span>
          {dense ? (
            <span className="shrink-0 text-sm text-mid md:hidden">{when}</span>
          ) : null}
        </span>
        <Track berth={berth} axis={axis} className={QUAY} />
      </Link>
    </li>
  );
}

/** Most stopped previews listed by number before the rest are only counted. */
const MAX_ASLEEP = 24;

/**
 * Previews that stopped before the chart begins. Drawn out they would be rows
 * of nothing, so they share one line and are listed by pull request.
 */
function AsleepRow({
  previews,
  projectId,
  axis,
}: {
  previews: readonly Preview[];
  projectId: string;
  axis: Axis;
}): React.JSX.Element {
  const listed = previews.slice(0, MAX_ASLEEP);
  const rest = previews.length - listed.length;
  return (
    <div
      className={cn(
        "border-t border-line max-md:flex max-md:flex-wrap max-md:items-center max-md:px-4 max-md:py-2",
        ROW_COLUMNS,
      )}
    >
      <span className="flex items-center gap-2 text-sm max-md:mr-3 md:py-2 md:pl-11">
        <StatusMark mark="stopped" />
        {previews.length} stopped earlier
      </span>
      <ul
        className={cn(
          QUAY,
          "relative flex flex-wrap items-center gap-x-2 gap-y-1 text-sm md:px-2 md:py-2",
        )}
      >
        <li
          aria-hidden
          className={cn(styles.ruled, "absolute inset-0 max-md:hidden")}
        >
          {axis.width > 0 ? (
            <span className={styles.now} style={{ left: axis.nowX }} />
          ) : null}
        </li>
        {listed.map((p) => (
          <li key={p.id}>
            <Link
              href={`/previews/${p.id}`}
              title={p.pullRequest?.title ?? p.name}
              className="relative inline-flex items-center px-1 underline decoration-mid underline-offset-4 hover:decoration-2 md:bg-water coarse:min-h-8 coarse:min-w-8"
            >
              {p.pullRequest?.number ?? p.name}
              <span className="sr-only">, {p.pullRequest?.title}</span>
            </Link>
          </li>
        ))}
        {rest > 0 ? (
          <li>
            <Link
              href={`/previews?status=STOPPED&projectId=${projectId}`}
              className="relative inline-flex items-center px-1 underline decoration-mid underline-offset-4 hover:decoration-2 md:bg-water coarse:min-h-8"
            >
              and {rest} more
            </Link>
          </li>
        ) : null}
      </ul>
    </div>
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
  const from = now - range.past;
  const groups = groupBerths(previews, deployments, now, from);
  const berths = groups.flatMap((g) => g.berths);
  const dense = berths.length > MAX_ROOMY;

  return (
    <>
      <div
        className={cn(
          styles.root,
          dense && styles.dense,
          "-mx-4 border-b border-ink md:mx-0",
        )}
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
              <div className="flex min-w-0 items-baseline gap-2.5 px-4 pb-1.5 pt-3 md:px-0 md:pr-4 md:pt-2">
                <h2
                  id={`berths-${group.projectId}`}
                  className="min-w-0 truncate text-md font-bold [font-stretch:108%]"
                >
                  <Link
                    href={`/projects/${group.projectId}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {group.projectName}
                  </Link>
                </h2>
                {group.gone > 0 ? (
                  <span className="shrink-0 text-sm text-mid">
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
            <ul
              className={cn(!showProjects && "[&>li:first-child]:border-t-0")}
            >
              {group.berths.map((berth) => (
                <Row
                  key={berth.preview.id}
                  berth={berth}
                  axis={axis}
                  dense={dense}
                />
              ))}
            </ul>
            {group.asleep.length > 0 ? (
              <AsleepRow
                previews={group.asleep}
                projectId={group.projectId}
                axis={axis}
              />
            ) : null}
          </section>
        ))}
      </div>
      <BerthKey berths={berths} from={from} />
    </>
  );
}

/** What each pattern on the chart means. Patterns that aren't on it are left out. */
function BerthKey({
  berths,
  from,
}: {
  berths: readonly Berth[];
  from: number;
}): React.JSX.Element | null {
  const seen = new Set<Pattern>();
  for (const { preview, segments, departure } of berths) {
    for (const s of segments) if (s.end > from) seen.add(patternOf(s, preview));
    if (departure?.kind === "stop") seen.add("ahead");
  }
  if (seen.size === 0) return null;
  return (
    <ul
      aria-label="Key"
      className="flex flex-wrap gap-x-6 gap-y-2 pt-3 text-sm text-mid md:pl-[284px] xl:pl-[344px]"
    >
      {PATTERNS.filter(([pattern]) => seen.has(pattern)).map(
        ([pattern, meaning]) => (
          <li key={pattern} className="flex items-center gap-2">
            <span
              aria-hidden
              className={cn(
                "relative h-3.5 w-5 shrink-0",
                pattern === "ahead"
                  ? "border border-hull bg-surface"
                  : styles[pattern],
              )}
            />
            {meaning}
          </li>
        ),
      )}
    </ul>
  );
}

/**
 * The chart with nothing on it: a real axis, the quay, and open water. Stands
 * in while previews load, when there are none, and when they can't be loaded,
 * with what to say about it where the names would be.
 */
export function EmptyBerths({
  range,
  rows,
  children,
}: {
  range: Range;
  /** Rule this many rows, for previews that are on their way. */
  rows?: number;
  children?: React.ReactNode;
}): React.JSX.Element {
  const now = useNow(false);
  const [trackRef, width] = useWidth();
  const axis = makeAxis(range, now, width);
  return (
    <div
      className={cn(styles.root, "-mx-4 border-b border-ink md:mx-0")}
      style={gridStyle(axis)}
    >
      <div className={cn("border-b border-ink", ROW_COLUMNS)}>
        <span className="max-md:hidden" />
        <div className="md:border-l-4 md:border-transparent">
          <AxisLabels axis={axis} trackRef={trackRef} />
        </div>
      </div>
      <div className={cn("relative", ROW_COLUMNS)}>
        <div className="px-4 py-3 md:min-h-72 md:px-0 md:pr-6">{children}</div>
        <div
          aria-hidden
          className={cn(styles.ruled, QUAY, "relative max-md:h-40")}
        >
          {width > 0 ? (
            <span className={styles.now} style={{ left: axis.nowX }} />
          ) : null}
        </div>
        {rows ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 max-md:hidden"
          >
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="h-[57px] border-b border-line" />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** The deployment a wedge opens, and how much of the axis below it fills. */
function Wedge({
  berth,
  deployment,
  axis,
}: {
  berth: Berth;
  deployment: Deployment;
  axis: Axis;
}): React.JSX.Element | null {
  const { width, x, now } = axis;
  const run = berth.latest;
  if (width === 0 || run?.id !== deployment.id) return null;
  const span = spanOf(deployment, now);
  const own = berth.segments.find(
    (s) => s.run?.id === run.id && (s.kind === "build" || s.kind === "working"),
  );
  const place = own && barSpan(own, axis);
  const left = place ? place.left : x(span.start);
  const right = place
    ? place.left + place.width
    : Math.max(x(span.end), left + 2);
  if (right <= 0) return null;
  const duration = span.end - span.start;
  const foot = (duration / axisFor(duration, span.active).length) * width;
  return (
    <svg
      aria-hidden
      className="absolute inset-0 size-full"
      viewBox={`0 0 ${width} 10`}
      preserveAspectRatio="none"
    >
      <path className="fill-water" d={`M${left} 0L0 10H${foot}L${right} 0z`} />
      <path
        className="fill-none stroke-ink"
        vectorEffect="non-scaling-stroke"
        d={`M${left} 0L0 10M${right} 0L${foot} 10`}
      />
    </svg>
  );
}

/**
 * One preview's row on its own, for the top of its page. The range is the
 * shortest that reaches back to its first deployment. Given its latest
 * deployment, it opens that deployment out towards the chart drawn below it.
 */
export function BerthStrip({
  preview,
  deployments,
  aside,
  opened,
  heading,
}: {
  preview: Preview;
  deployments: readonly Deployment[];
  /** What to say about the preview, beside its bar. */
  aside: React.ReactNode;
  /** The deployment to open out below the bar. */
  opened?: Deployment;
  /** What to say about that deployment. */
  heading?: React.ReactNode;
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
      className={cn(styles.root, styles.tall, "-mx-4 md:mx-0")}
      style={gridStyle(axis)}
    >
      <div className={ROW_COLUMNS}>
        <span className="max-md:hidden" />
        <div className="md:border-l-4 md:border-transparent">
          <AxisLabels axis={axis} trackRef={trackRef} />
        </div>
      </div>
      <div className={cn("max-md:flex max-md:flex-col", ROW_COLUMNS)}>
        <div className="flex flex-col justify-center px-4 max-md:order-2 max-md:pt-3 md:border-t md:border-line md:pl-0 md:pr-6">
          {aside}
        </div>
        <Track
          berth={berth}
          axis={axis}
          noted={false}
          className={cn("border-y border-ink", QUAY)}
        />
      </div>
      {opened ? (
        <div className={ROW_COLUMNS}>
          <div className="px-4 pb-3 pt-8 md:border-t md:border-line md:pl-0 md:pr-6 md:pt-3">
            {heading}
          </div>
          <div className={cn("relative min-h-14 max-md:hidden", QUAY)}>
            <Wedge berth={berth} deployment={opened} axis={axis} />
          </div>
        </div>
      ) : null}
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
