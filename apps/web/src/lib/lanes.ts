/**
 * Turns a deployment's log into one lane per service: when its image was
 * fetched, when it started, and when its health check passed.
 *
 * The API reports a deployment's start and finish and nothing in between, but
 * the worker writes a line at every step (`makeHooks` in
 * `apps/worker/src/workers/deploy.ts`), and those lines carry times:
 *
 *     web: Building shipyard/web:latest     the image stretch starts
 *     web: Creating web                     the container is starting
 *     service web is healthy                it is up
 *
 * If that wording ever changes, a service simply has no stretches and the chart
 * falls back to one bar for the whole deployment.
 *
 * Everything here is pure, and times are epoch milliseconds.
 *
 * @module
 */

import { isInFlight } from "./berth";

import type { Deployment, LogEvent } from "./api-types";

/** What a service was doing for a stretch of a deployment. */
export type StretchKind =
  /** Its turn hasn't come: services start one after another. */
  | "waiting"
  /** Its image is being pulled. */
  | "pulling"
  /** Its image is being built. */
  | "building"
  /** Its container is up and its health check hasn't passed yet. */
  | "starting"
  /** Its health check passed. */
  | "up"
  /** This is the step the deployment failed on. */
  | "failed";

/** A stretch of time on a service's lane. */
export interface Stretch {
  kind: StretchKind;
  start: number;
  end: number;
}

/** One service's part in a deployment. */
export interface Lane {
  service: string;
  stretches: Stretch[];
  /** The log line where its turn began, to find it in the log. */
  seq: number;
}

/** When a deployment began, and when it ended or how far it has got. */
export interface Span {
  start: number;
  end: number;
  active: boolean;
}

/** A deployment's own span, from being queued to now or its finish. */
export function spanOf(deployment: Deployment, now: number): Span {
  const start = new Date(deployment.queuedAt).getTime();
  const active = isInFlight(deployment.status);
  const end = deployment.finishedAt
    ? new Date(deployment.finishedAt).getTime()
    : active
      ? now
      : start + (deployment.durationMs ?? 0);
  return { start, end: Math.max(end, start + 1), active };
}

/** Service names come from Compose, so they never contain a space or a colon. */
const STEP = /^([\w.-]+): (Pulling|Building|Creating) /;
const STATE = /^service ([\w.-]+) is (healthy|unhealthy|crashed)$/;
/** The worker's line when an attempt fails, whether or not it will retry. */
const GAVE_UP = /^(Deploy failed|Preview \S+ failed)/;

const STEP_KIND: Record<string, StretchKind> = {
  Pulling: "pulling",
  Building: "building",
  Creating: "starting",
};

/** The step a log line reports, if it reports one. */
function stepIn(
  message: string,
): { service: string; kind: StretchKind } | null {
  const step = STEP.exec(message);
  if (step) return { service: step[1]!, kind: STEP_KIND[step[2]!]! };
  const state = STATE.exec(message);
  if (state) {
    return {
      service: state[1]!,
      kind: state[2] === "healthy" ? "up" : "failed",
    };
  }
  return null;
}

/**
 * Read a deployment's lanes out of its log, in the order its services started.
 *
 * @param logs - The log, oldest line first.
 * @param span - The deployment's span; lanes are cut to it.
 * @param failed - Whether the deployment failed, which marks the step it was on.
 */
export function lanesFor(
  logs: readonly LogEvent[],
  span: Span,
  failed: boolean,
): Lane[] {
  const lanes = new Map<string, Lane>();
  const clamp = (t: number): number =>
    Math.min(span.end, Math.max(span.start, t));
  /** Start a new stretch, which ends the one before it. */
  const turn = (lane: Lane, kind: StretchKind, at: number): void => {
    const last = lane.stretches[lane.stretches.length - 1]!;
    if (last.kind === kind) return;
    // A crash is the end of the step it happened in, so that step is what
    // failed. A stretch of its own would be too short to see.
    if (kind === "failed" && last.kind === "starting") {
      last.kind = "failed";
      return;
    }
    last.end = at;
    lane.stretches.push({ kind, start: at, end: span.end });
  };
  const unfinished = (lane: Lane): boolean => {
    const kind = lane.stretches[lane.stretches.length - 1]!.kind;
    return kind !== "up" && kind !== "waiting";
  };

  for (const line of logs) {
    const at = clamp(new Date(line.ts).getTime());
    // A retried attempt runs through the services again, on the same lanes.
    if (GAVE_UP.test(line.message)) {
      for (const lane of lanes.values()) {
        if (unfinished(lane)) turn(lane, "waiting", at);
      }
      continue;
    }
    const step = stepIn(line.message);
    if (!step) continue;
    let lane = lanes.get(step.service);
    if (!lane) {
      lane = {
        service: step.service,
        seq: line.seq,
        stretches: [{ kind: "waiting", start: span.start, end: span.end }],
      };
      lanes.set(step.service, lane);
    }
    turn(lane, step.kind, at);
  }

  const all = [...lanes.values()];
  if (failed) {
    // Whatever was still under way when it failed is what failed.
    for (const lane of all) {
      const settled = lane.stretches.filter((s) => s.end > s.start);
      const last = settled[settled.length - 1];
      const stopped =
        last?.kind === "waiting" ? settled[settled.length - 2] : last;
      if (stopped && stopped.kind !== "up" && stopped.kind !== "waiting") {
        stopped.kind = "failed";
      }
    }
  }
  for (const lane of all) {
    // The last service often turns healthy as the deployment ends. That is
    // worth keeping, because it stays up afterwards.
    lane.stretches = lane.stretches.filter(
      (s, i) =>
        s.end > s.start || (s.kind === "up" && i === lane.stretches.length - 1),
    );
  }
  return all;
}

/** Seconds a running deployment's axis can end at. It moves up as time passes. */
const REACH = [15, 30, 60, 90, 120, 180, 300, 600, 900, 1800, 3600, 7200];
/** Seconds between two ruled lines. */
const RULES = [5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600];
/** Most lines ruled across a deployment. */
const MAX_RULES = 6;

/** A deployment's time axis: its length, and the spacing of its lines. */
export interface RunAxis {
  /** Milliseconds from the start to the right edge. */
  length: number;
  /** Milliseconds between two lines. */
  step: number;
}

/**
 * The axis for a deployment that has taken this long. A finished one leaves a
 * little room after it, to show what is still up; one in progress leaves room
 * to go on, in steps, so the bars don't slide about every second.
 */
export function axisFor(duration: number, active: boolean): RunAxis {
  const seconds = Math.max(duration / 1000, 1);
  const length = active
    ? (REACH.find((r) => r >= seconds * 1.15) ?? seconds * 1.15)
    : seconds / 0.92;
  const step = RULES.find((r) => length / r <= MAX_RULES) ?? length / MAX_RULES;
  return { length: length * 1000, step: step * 1000 };
}
