/**
 * Turns previews and deployments into the bars on the berth chart.
 *
 * The API reports a preview's status now and the deployments that led there. It
 * doesn't keep a history of when a preview was stopped or restarted, so the
 * chart only draws what those records support:
 *
 *  - a deployment's own start and finish are exact;
 *  - the current state runs from the last deployment to now;
 *  - between two successful deployments, a version was deployed but may have
 *    been auto-stopped for part of the time. That is `earlier`, and it is drawn
 *    and described differently from `live`.
 *
 * Everything here is pure, and times are epoch milliseconds.
 *
 * @module
 */

import { format, isSameDay, startOfDay } from "date-fns";

import { relativeTime } from "./time";

import type { Deployment, Preview } from "./api-types";
import type { DeploymentStatus, DeploymentTrigger } from "@shipyard/core";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Statuses, of a preview or a deployment, that are on their way to another. */
const IN_FLIGHT: ReadonlySet<string> = new Set([
  "QUEUED",
  "BUILDING",
  "DEPLOYING",
  "DESTROYING",
]);

/** Whether a preview or deployment status will change by itself shortly. */
export function isInFlight(status: string): boolean {
  return IN_FLIGHT.has(status);
}

/** One deployment, reduced to what the chart needs. */
export interface Run {
  id: string;
  status: DeploymentStatus;
  trigger: DeploymentTrigger;
  /** The deployed commit, when the deployment itself was loaded. */
  commitSha: string | null;
  /** Why it failed, when it did and the API says. */
  error: string | null;
  queued: number;
  /** When it reached a final status. Falls back to `queued` when unknown. */
  finished: number;
}

/** What a stretch of a preview's bar shows. */
export type SegmentKind =
  /** Nothing is running: not deployed yet, cancelled, or stopped. */
  | "idle"
  /** A finished, successful deployment. */
  | "build"
  /** A deployment in progress. */
  | "working"
  /** Running now, or known to have run until it stopped. */
  | "live"
  /** Deployed, then replaced. Whether it stopped in between isn't recorded. */
  | "earlier"
  /** A failed deployment, and the time since. */
  | "failed"
  /** Being torn down. */
  | "closing";

/** A stretch of time on a preview's row. */
export interface Segment {
  kind: SegmentKind;
  start: number;
  end: number;
  /** The deployment this stretch belongs to. */
  run?: Run;
}

/** What happens to a running preview next, if nothing else does. */
export interface Departure {
  kind: "stop" | "destroy";
  at: number;
}

/** A preview with everything the chart draws on its row. */
export interface Berth {
  preview: Preview;
  segments: Segment[];
  departure: Departure | null;
  /** The latest deployment, if there is one. */
  latest: Run | null;
  /** When a stopped preview stopped. */
  stoppedAt: number | null;
}

const ms = (iso: string): number => new Date(iso).getTime();

/** A preview's deployments, oldest first. */
function runsFor(preview: Preview, deployments: readonly Deployment[]): Run[] {
  const runs: Run[] = deployments
    .filter((d) => d.previewId === preview.id)
    .map((d) => ({
      id: d.id,
      status: d.status,
      trigger: d.trigger,
      commitSha: d.commitSha,
      error: d.errorSummary ?? d.build?.errorSummary ?? null,
      queued: ms(d.queuedAt),
      finished: ms(d.finishedAt ?? d.queuedAt),
    }));
  // The two lists load separately, and the deployments list is capped, so the
  // latest deployment can be missing from it. The preview names it either way.
  const ref = preview.latestDeployment;
  if (ref && !runs.some((r) => r.id === ref.id)) {
    runs.push({
      id: ref.id,
      status: ref.status,
      trigger: ref.trigger,
      commitSha: null,
      error: null,
      queued: ms(ref.createdAt),
      finished: ms(ref.createdAt),
    });
  }
  return runs.sort((a, b) => a.queued - b.queued);
}

/**
 * When a stopped preview stopped: its last update, but no later than its
 * auto-stop was due, because pinning a stopped preview also updates it.
 */
function stopTime(preview: Preview): number {
  const updated = ms(preview.updatedAt);
  if (preview.isPinned) return updated;
  return Math.min(
    updated,
    ms(preview.lastActivityAt) + preview.autoStopMinutes * MINUTE,
  );
}

/** The stretches after the latest deployment succeeded, by preview status. */
function afterSuccess(
  preview: Preview,
  run: Run,
  stoppedAt: number | null,
  end: number,
): Segment[] {
  const start = run.finished;
  const updated = Math.min(end, Math.max(start, ms(preview.updatedAt)));
  switch (preview.status) {
    case "RUNNING":
    case "DEGRADED":
      return [{ kind: "live", start, end, run }];
    case "STOPPED": {
      const stop = Math.min(end, Math.max(start, stoppedAt ?? start));
      return [
        { kind: "live", start, end: stop, run },
        { kind: "idle", start: stop, end },
      ];
    }
    case "FAILED":
      return [
        { kind: "earlier", start, end: updated, run },
        { kind: "failed", start: updated, end },
      ];
    case "DESTROYING":
      return [
        { kind: "earlier", start, end: updated, run },
        { kind: "closing", start: updated, end },
      ];
    default:
      return [{ kind: "earlier", start, end, run }];
  }
}

/**
 * Work out one preview's row.
 *
 * @param preview - The preview.
 * @param deployments - Any deployments; only this preview's are used.
 * @param now - The current time.
 */
export function berthFor(
  preview: Preview,
  deployments: readonly Deployment[],
  now: number,
): Berth {
  const runs = runsFor(preview, deployments);
  const end = preview.destroyedAt ? ms(preview.destroyedAt) : now;
  const created = ms(preview.createdAt);
  const stoppedAt = preview.status === "STOPPED" ? stopTime(preview) : null;
  const segments: Segment[] = [];

  const first = runs[0];
  if (!first) {
    segments.push({
      kind: isInFlight(preview.status) ? "working" : "idle",
      start: created,
      end,
    });
  } else {
    segments.push({ kind: "idle", start: created, end: first.queued });
  }

  runs.forEach((run, i) => {
    const next = runs[i + 1];
    const until = next?.queued ?? end;
    if (isInFlight(run.status)) {
      segments.push({ kind: "working", start: run.queued, end: until, run });
    } else if (run.status === "FAILED") {
      segments.push({ kind: "failed", start: run.queued, end: until, run });
    } else if (run.status === "CANCELLED") {
      segments.push({ kind: "idle", start: run.queued, end: until, run });
    } else {
      segments.push({
        kind: "build",
        start: run.queued,
        end: Math.min(run.finished, until),
        run,
      });
      if (next) {
        segments.push({
          kind: "earlier",
          start: run.finished,
          end: until,
          run,
        });
      } else {
        segments.push(...afterSuccess(preview, run, stoppedAt, until));
      }
    }
  });

  return {
    preview,
    segments: segments.filter((s) => s.end > s.start),
    departure: departureFor(preview),
    latest: runs[runs.length - 1] ?? null,
    stoppedAt,
  };
}

/**
 * What the cleanup scheduler will do to a running preview: stop it once it has
 * been idle for its auto-stop time (never while pinned), or destroy it at its
 * expiry when it has one, whichever comes first.
 */
export function departureFor(preview: Preview): Departure | null {
  if (preview.status !== "RUNNING" && preview.status !== "DEGRADED") {
    return null;
  }
  const options: Departure[] = [];
  if (!preview.isPinned) {
    options.push({
      kind: "stop",
      at: ms(preview.lastActivityAt) + preview.autoStopMinutes * MINUTE,
    });
  }
  if (preview.expiresAt) {
    options.push({ kind: "destroy", at: ms(preview.expiresAt) });
  }
  return options.sort((a, b) => a.at - b.at)[0] ?? null;
}

/** A project's rows, plus its previews that don't get a row of their own. */
export interface BerthGroup {
  projectId: string;
  projectName: string;
  berths: Berth[];
  /** Stopped before the visible range, so their rows would be blank. */
  asleep: Preview[];
  /** Previews destroyed before the visible range. */
  gone: number;
}

/**
 * Group previews by project, newest first. Order depends only on creation
 * time, so rows never jump when a status changes. Previews that stopped before
 * `from` are listed instead of drawn, and ones destroyed before it are counted.
 */
export function groupBerths(
  previews: readonly Preview[],
  deployments: readonly Deployment[],
  now: number,
  from: number,
): BerthGroup[] {
  const groups = new Map<string, BerthGroup>();
  const newestFirst = [...previews].sort(
    (a, b) => ms(b.createdAt) - ms(a.createdAt),
  );
  for (const preview of newestFirst) {
    const { id, name } = preview.project;
    const group = groups.get(id) ?? {
      projectId: id,
      projectName: name,
      berths: [],
      asleep: [],
      gone: 0,
    };
    groups.set(id, group);
    if (preview.destroyedAt && ms(preview.destroyedAt) < from) {
      group.gone += 1;
      continue;
    }
    const berth = berthFor(preview, deployments, now);
    if (berth.stoppedAt !== null && berth.stoppedAt < from) {
      group.asleep.push(preview);
    } else {
      group.berths.push(berth);
    }
  }
  return [...groups.values()];
}

// ─── The time axis ───────────────────────────────────────────────────────────

/** The chart's selectable ranges. */
export type RangeKey = "12h" | "2d" | "2w";

/** How much time a range shows either side of now, and how often it is ruled. */
export interface Range {
  key: RangeKey;
  label: string;
  past: number;
  future: number;
  stepHours: number;
}

/** Ranges, shortest first. */
export const RANGES: readonly Range[] = [
  { key: "12h", label: "12 hours", past: 12 * HOUR, future: 4 * HOUR, stepHours: 2 },
  { key: "2d", label: "2 days", past: 48 * HOUR, future: 12 * HOUR, stepHours: 6 },
  { key: "2w", label: "2 weeks", past: 336 * HOUR, future: 72 * HOUR, stepHours: 48 },
];

/** The range for a key. */
export function rangeFor(key: RangeKey): Range {
  return RANGES.find((r) => r.key === key) ?? RANGES[1]!;
}

/** The shortest range that shows everything since `start`, else the longest. */
export function rangeCovering(start: number, now: number): Range {
  return RANGES.find((r) => now - r.past <= start) ?? RANGES[RANGES.length - 1]!;
}

/** Where a time falls on the axis, as a percentage. Not clamped. */
export function position(t: number, range: Range, now: number): number {
  return ((t - (now - range.past)) / (range.past + range.future)) * 100;
}

/** A ruled line on the time axis. */
export interface Tick {
  at: number;
  label: string;
  /** Midnight, on a range that also shows hours. */
  major: boolean;
}

/** The axis lines for a range, on round local hours. */
export function ticksFor(range: Range, now: number): Tick[] {
  const from = now - range.past;
  const day = startOfDay(from);
  const ticks: Tick[] = [];
  for (let i = 0; ; i += 1) {
    // Built from calendar fields, so lines stay on the hour across a DST change.
    const date = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      i * range.stepHours,
    );
    const at = date.getTime();
    if (at >= now + range.future) return ticks;
    if (at <= from) continue;
    const midnight = date.getHours() === 0;
    const daily = range.stepHours >= 24;
    ticks.push({
      at,
      label: format(date, daily ? "MMM d" : midnight ? "EEE d" : "h a"),
      major: midnight && !daily,
    });
  }
}

// ─── Words ───────────────────────────────────────────────────────────────────

/** A clock time, with the weekday or date when it isn't today. */
export function clock(t: number, now: number): string {
  if (isSameDay(t, now)) return format(t, "h:mm a");
  return format(t, Math.abs(t - now) < 6 * 24 * HOUR ? "EEE h:mm a" : "MMM d");
}

/** A running count, e.g. `7s`, `1m 04s`, `2h 10m`. */
export function elapsed(duration: number): string {
  const s = Math.max(0, Math.floor(duration / 1000));
  if (s < 60) return `${s}s`;
  const pad = (n: number): string => String(n).padStart(2, "0");
  if (s < 3600) return `${Math.floor(s / 60)}m ${pad(s % 60)}s`;
  return `${Math.floor(s / 3600)}h ${pad(Math.floor((s % 3600) / 60))}m`;
}

/** A row's one-line summary. `short` drops what the status label already says. */
export interface Note {
  full: string;
  short: string;
}

/**
 * The one thing worth knowing about a preview right now: how long the current
 * deployment has taken, when it will stop, or how long ago it stopped or failed.
 */
export function noteFor(berth: Berth, now: number): Note {
  const { preview, latest, departure, stoppedAt } = berth;
  const same = (text: string): Note => ({ full: text, short: text });
  const since = (verb: string, at: number): Note => {
    const when = relativeTime(new Date(at).toISOString(), now);
    return { full: `${verb} ${when}`, short: when };
  };
  const updated = ms(preview.updatedAt);

  switch (preview.status) {
    case "QUEUED":
    case "BUILDING":
    case "DEPLOYING": {
      const start = latest ? latest.queued : ms(preview.createdAt);
      return {
        full: `${elapsed(now - start)} so far`,
        short: elapsed(now - start),
      };
    }
    case "RUNNING":
    case "DEGRADED": {
      if (!departure) {
        return { full: "Pinned, no auto-stop", short: "Pinned" };
      }
      const verb = departure.kind === "stop" ? "Stops" : "Teardown";
      // The cleanup job runs on an interval, so it can be a little late.
      return same(
        departure.at > now
          ? `${verb} ${clock(departure.at, now)}`
          : `${departure.kind === "stop" ? "Stop" : "Teardown"} due`,
      );
    }
    case "STOPPED":
      return since("Stopped", stoppedAt ?? updated);
    case "FAILED":
      return since(
        "Failed",
        latest?.status === "FAILED" ? latest.finished : updated,
      );
    case "DESTROYED":
      return since("Destroyed", ms(preview.destroyedAt ?? preview.updatedAt));
    case "DESTROYING":
      return same("Being torn down");
  }
}

/** Describe one stretch of a bar in a sentence or two, for its tooltip. */
export function describeSegment(
  segment: Segment,
  berth: Berth,
  now: number,
): { title: string; detail: string } {
  const { run, start, end } = segment;
  const what = run?.commitSha ? run.commitSha.slice(0, 7) : "Deployment";
  const span = `${clock(start, now)} to ${end >= now ? "now" : clock(end, now)}`;
  switch (segment.kind) {
    case "build":
      return {
        title: `${what} deployed`,
        detail: `Queued ${clock(start, now)}, took ${elapsed(end - start)}`,
      };
    case "working":
      return {
        title: `${what} deploying`,
        detail: `Queued ${clock(start, now)}`,
      };
    case "live":
      return {
        title: end >= now ? `${what} running` : `${what} ran`,
        detail: span,
      };
    case "earlier":
      return {
        title: `${what} was the deployed version`,
        detail: `${span}. It may have auto-stopped in between.`,
      };
    case "failed":
      return {
        title: `${what} failed`,
        detail: run?.error ? `${span}. ${run.error}` : span,
      };
    case "closing":
      return { title: "Being torn down", detail: span };
    case "idle":
      if (run?.status === "CANCELLED") {
        return { title: `${what} cancelled`, detail: span };
      }
      return {
        title: berth.segments[0] === segment ? "Not deployed yet" : "Stopped",
        detail: span,
      };
  }
}
