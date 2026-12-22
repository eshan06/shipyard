import { describe, expect, it } from "vitest";

import { axisFor, lanesFor, spanOf } from "./lanes";

import type { Deployment, LogEvent } from "./api-types";

const T0 = Date.UTC(2026, 5, 16, 14, 0);
const SECOND = 1000;

/** A log from `[seconds in, message]` pairs. */
const log = (...lines: Array<[number, string]>): LogEvent[] =>
  lines.map(([at, message], i) => ({
    seq: i + 1,
    level: "INFO",
    source: "DEPLOY",
    message,
    ts: new Date(T0 + at * SECOND).toISOString(),
  }));

const span = (seconds: number, active = false) => ({
  start: T0,
  end: T0 + seconds * SECOND,
  active,
});

/** Each lane as `service: kind start-end, …`, in seconds. */
const read = (lanes: ReturnType<typeof lanesFor>): string[] =>
  lanes.map(
    (l) =>
      `${l.service}: ${l.stretches
        .map(
          (s) =>
            `${s.kind} ${(s.start - T0) / SECOND}-${(s.end - T0) / SECOND}`,
        )
        .join(", ")}`,
  );

const FINISHED = log(
  [0, "Building preview storefront-pr-412 @ a1b2c3d4e5f6"],
  [1, "Planning preview storefront-pr-412"],
  [4, "postgres: Pulling postgres:16-alpine"],
  [8, "[postgres] Pulled postgres:16-alpine"],
  [10, "postgres: Creating postgres"],
  [10, "service postgres is starting"],
  [11, "postgres: Waiting for postgres"],
  [15, "service postgres is healthy"],
  [15, "web: Building shipyard/storefront-pr-412-web:latest"],
  [16, "[web] web: Creating a production build"],
  [40, "web: Creating web"],
  [48, "service web is healthy"],
);

describe("lanesFor", () => {
  it("follows each service from waiting to healthy", () => {
    expect(read(lanesFor(FINISHED, span(48), false))).toEqual([
      "postgres: waiting 0-4, pulling 4-10, starting 10-15, up 15-48",
      "web: waiting 0-15, building 15-40, starting 40-48, up 48-48",
    ]);
  });

  it("remembers where each service starts in the log", () => {
    expect(lanesFor(FINISHED, span(48), false).map((l) => l.seq)).toEqual([
      3, 9,
    ]);
  });

  it("marks the step a deployment failed on, and only that one", () => {
    const failed = log(
      [2, "postgres: Pulling postgres:16-alpine"],
      [5, "postgres: Creating postgres"],
      [9, "service postgres is healthy"],
      [9, "web: Building shipyard/web:latest"],
      [30, "Deploy failed: TS2304 Cannot find name 'ProductGallery'"],
    );
    expect(read(lanesFor(failed, span(31), true))).toEqual([
      "postgres: waiting 0-2, pulling 2-5, starting 5-9, up 9-31",
      "web: waiting 0-9, failed 9-30, waiting 30-31",
    ]);
  });

  it("marks a service that crashed", () => {
    const crashed = log(
      [2, "api: Pulling acme/api:1"],
      [5, "api: Creating api"],
      [12, "service api is crashed"],
    );
    expect(read(lanesFor(crashed, span(14), true))).toEqual([
      "api: waiting 0-2, pulling 2-5, failed 5-14",
    ]);
  });

  it("puts a retry on the same lane", () => {
    const retried = log(
      [0, "web: Building shipyard/web:latest"],
      [20, "Deploy failed (attempt 1/3, will retry): connect ETIMEDOUT"],
      [30, "web: Building shipyard/web:latest"],
      [50, "web: Creating web"],
      [55, "service web is healthy"],
    );
    expect(read(lanesFor(retried, span(60), false))).toEqual([
      "web: building 0-20, waiting 20-30, building 30-50, starting 50-55, up 55-60",
    ]);
  });

  it("has nothing to say about a log it can't read", () => {
    expect(lanesFor(log([1, "hello"]), span(5), false)).toEqual([]);
  });
});

describe("spanOf", () => {
  const deployment = (over: Partial<Deployment>): Deployment =>
    ({
      status: "SUCCEEDED",
      queuedAt: new Date(T0).toISOString(),
      finishedAt: null,
      durationMs: null,
      ...over,
    }) as Deployment;

  it("runs to now while a deployment is in progress", () => {
    const now = T0 + 9 * SECOND;
    expect(spanOf(deployment({ status: "DEPLOYING" }), now)).toEqual({
      start: T0,
      end: now,
      active: true,
    });
  });

  it("stops at the finish afterwards", () => {
    const finishedAt = new Date(T0 + 88 * SECOND).toISOString();
    expect(
      spanOf(deployment({ finishedAt }), T0 + 9999 * SECOND).end - T0,
    ).toBe(88 * SECOND);
  });
});

describe("axisFor", () => {
  it("leaves room after a finished deployment", () => {
    const { length, step } = axisFor(92 * SECOND, false);
    expect(length).toBe(100 * SECOND);
    expect(step).toBe(20 * SECOND);
  });

  it("only moves in steps while a deployment runs", () => {
    expect(axisFor(3 * SECOND, true).length).toBe(15 * SECOND);
    expect(axisFor(12 * SECOND, true).length).toBe(15 * SECOND);
    expect(axisFor(14 * SECOND, true).length).toBe(30 * SECOND);
  });

  it("never rules more than six lines", () => {
    for (const seconds of [1, 7, 45, 300, 5000, 90_000]) {
      const { length, step } = axisFor(seconds * SECOND, false);
      expect(length / step).toBeLessThanOrEqual(6);
    }
  });
});
