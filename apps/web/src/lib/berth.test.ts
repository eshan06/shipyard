import { describe, expect, it } from "vitest";

import {
  berthFor,
  departureFor,
  elapsed,
  groupBerths,
  noteFor,
  position,
  rangeCovering,
  rangeFor,
  ticksFor,
} from "./berth";

import type { Deployment, Preview } from "./api-types";

const NOW = new Date(2026, 5, 16, 14, 10).getTime();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const ago = (duration: number): string =>
  new Date(NOW - duration).toISOString();

/** A preview created two days ago; override what a test cares about. */
function preview(over: Partial<Preview> = {}): Preview {
  return {
    id: "p1",
    projectId: "proj",
    status: "RUNNING",
    isPinned: false,
    autoStopMinutes: 60,
    lastActivityAt: ago(4 * MINUTE),
    expiresAt: null,
    createdAt: ago(48 * HOUR),
    updatedAt: ago(4 * MINUTE),
    destroyedAt: null,
    latestDeployment: null,
    project: { id: "proj", name: "Storefront", slug: "s", teamId: "t" },
    ...over,
  } as Preview;
}

/** A deployment of `p1`, queued and finished that long ago. */
function deployment(
  id: string,
  status: Deployment["status"],
  queued: number,
  finished: number | null,
): Deployment {
  return {
    id,
    previewId: "p1",
    commitSha: `${id}00000000`,
    trigger: "PR_SYNC",
    status,
    queuedAt: ago(queued),
    finishedAt: finished === null ? null : ago(finished),
    errorSummary: null,
  } as Deployment;
}

const kinds = (p: Preview, ds: Deployment[]): string[] =>
  berthFor(p, ds, NOW).segments.map((s) => s.kind);

describe("berthFor", () => {
  it("covers the row from creation to now without gaps", () => {
    const { segments } = berthFor(
      preview(),
      [
        deployment("b", "SUCCEEDED", 10 * MINUTE, 9 * MINUTE),
        deployment("a", "FAILED", 30 * HOUR, 29 * HOUR),
      ],
      NOW,
    );
    expect(segments.map((s) => s.kind)).toEqual([
      "idle",
      "failed",
      "build",
      "live",
    ]);
    segments.slice(1).forEach((s, i) => {
      expect(s.start).toBe(segments[i]!.end);
    });
    expect(segments[segments.length - 1]!.end).toBe(NOW);
  });

  it("doesn't claim a replaced version ran the whole time", () => {
    expect(
      kinds(preview(), [
        deployment("a", "SUCCEEDED", 20 * HOUR, 19 * HOUR),
        deployment("b", "SUCCEEDED", 10 * MINUTE, 9 * MINUTE),
      ]),
    ).toEqual(["idle", "build", "earlier", "build", "live"]);
  });

  it("shows the deployment in progress up to now", () => {
    const berth = berthFor(
      preview({ status: "BUILDING" }),
      [deployment("a", "BUILDING", 64_000, null)],
      NOW,
    );
    expect(berth.segments[1]).toMatchObject({ kind: "working", end: NOW });
    expect(noteFor(berth, NOW).full).toBe("1m 04s so far");
  });

  it("ends a stopped preview at its auto-stop, even if it was updated since", () => {
    const stopped = preview({
      status: "STOPPED",
      lastActivityAt: ago(20 * HOUR),
      updatedAt: ago(HOUR),
    });
    const berth = berthFor(
      stopped,
      [deployment("a", "SUCCEEDED", 21 * HOUR, 20 * HOUR)],
      NOW,
    );
    expect(berth.stoppedAt).toBe(NOW - 19 * HOUR);
    expect(berth.segments.map((s) => s.kind)).toEqual([
      "idle",
      "build",
      "live",
      "idle",
    ]);
    expect(noteFor(berth, NOW)).toEqual({
      full: "Stopped 19 hours ago",
      short: "19 hours ago",
    });
  });

  it("stops the row when the preview was destroyed", () => {
    const { segments } = berthFor(
      preview({ status: "DESTROYED", destroyedAt: ago(5 * HOUR) }),
      [deployment("a", "SUCCEEDED", 21 * HOUR, 20 * HOUR)],
      NOW,
    );
    expect(segments[segments.length - 1]).toMatchObject({
      kind: "earlier",
      end: NOW - 5 * HOUR,
    });
  });

  it("uses the preview's own latest deployment when the list lacks it", () => {
    const berth = berthFor(
      preview({
        status: "QUEUED",
        latestDeployment: {
          id: "z",
          status: "QUEUED",
          trigger: "MANUAL",
          createdAt: ago(5_000),
        },
      }),
      [],
      NOW,
    );
    expect(berth.latest?.id).toBe("z");
    expect(berth.segments[1]).toMatchObject({ kind: "working" });
  });
});

describe("departureFor", () => {
  it("is the last activity plus the auto-stop time", () => {
    expect(departureFor(preview())).toEqual({
      kind: "stop",
      at: NOW + 56 * MINUTE,
    });
  });

  it("is nothing while pinned or not running", () => {
    expect(departureFor(preview({ isPinned: true }))).toBeNull();
    expect(departureFor(preview({ status: "STOPPED" }))).toBeNull();
  });

  it("prefers an expiry that comes first", () => {
    const expiresAt = new Date(NOW + 10 * MINUTE).toISOString();
    expect(departureFor(preview({ expiresAt }))?.kind).toBe("destroy");
  });
});

describe("groupBerths", () => {
  it("counts previews destroyed before the range instead of drawing them", () => {
    const groups = groupBerths(
      [
        preview(),
        preview({ id: "p2", status: "DESTROYED", destroyedAt: ago(72 * HOUR) }),
      ],
      [],
      NOW,
      NOW - 48 * HOUR,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ gone: 1 });
    expect(groups[0]!.berths).toHaveLength(1);
  });

  it("lists previews that stopped before the range instead of drawing them", () => {
    const slept = preview({
      id: "p3",
      status: "STOPPED",
      lastActivityAt: ago(60 * HOUR),
      updatedAt: ago(HOUR),
    });
    const [group] = groupBerths([preview(), slept], [], NOW, NOW - 48 * HOUR);
    expect(group!.berths.map((b) => b.preview.id)).toEqual(["p1"]);
    expect(group!.asleep.map((p) => p.id)).toEqual(["p3"]);
  });

  it("draws a stopped preview while the range still reaches it", () => {
    const slept = preview({
      status: "STOPPED",
      lastActivityAt: ago(20 * HOUR),
      updatedAt: ago(HOUR),
    });
    const [group] = groupBerths([slept], [], NOW, NOW - 48 * HOUR);
    expect(group!.berths).toHaveLength(1);
    expect(group!.asleep).toHaveLength(0);
  });
});

describe("the time axis", () => {
  it("places now and the edges", () => {
    const range = rangeFor("2d");
    expect(position(NOW, range, NOW)).toBe(80);
    expect(position(NOW - range.past, range, NOW)).toBe(0);
    expect(position(NOW + range.future, range, NOW)).toBe(100);
  });

  it("rules on round local hours and names midnight by its day", () => {
    const ticks = ticksFor(rangeFor("2d"), NOW);
    expect(ticks.every((t) => new Date(t.at).getHours() % 6 === 0)).toBe(true);
    expect(ticks.filter((t) => t.major).map((t) => t.label)).toEqual([
      "Mon 15",
      "Tue 16",
      "Wed 17",
    ]);
  });

  it("picks the shortest range that reaches back far enough", () => {
    expect(rangeCovering(NOW - HOUR, NOW).key).toBe("12h");
    expect(rangeCovering(NOW - 30 * HOUR, NOW).key).toBe("2d");
    expect(rangeCovering(NOW - 900 * HOUR, NOW).key).toBe("2w");
  });
});

describe("elapsed", () => {
  it("counts in the two largest useful units", () => {
    expect(elapsed(7_400)).toBe("7s");
    expect(elapsed(64_000)).toBe("1m 04s");
    expect(elapsed(130 * MINUTE)).toBe("2h 10m");
  });
});
