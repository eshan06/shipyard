/**
 * The demo's in-memory backend state.
 *
 * Holds a mutable copy of the fixture dataset and implements the same state
 * transitions the real worker performs — including a scripted deploy
 * simulation that streams build/deploy log lines and status changes to
 * subscribers, so a redeploy in the demo behaves like a redeploy in
 * production (just without Docker).
 *
 * @module
 */

import { previewStatusDisplay } from "@shipyard/core/status";

import {
  API_TOKENS,
  AUDIT_LOGS,
  DEPLOYMENTS,
  ENV_VARS,
  FULL_STACK,
  ME,
  NOTIFICATIONS,
  PREVIEWS,
  PROJECTS,
  PULL_REQUESTS,
  REVIEWS,
  SEED_TEMPLATES,
  SERVICES,
  costRecordsFor,
  costSummary,
} from "./data";

import type {
  ApiToken,
  Deployment,
  LogEvent,
  Preview,
  PreviewStatusEvent,
  Service,
} from "@/lib/api-types";
import type { PreviewStatus } from "@shipyard/core";

/** Deep-clone a fixture array so mutations never touch the source module. */
function clone<T>(rows: T[]): T[] {
  return rows.map((row) => structuredClone(row));
}

/** The mutable demo database. */
export const db = {
  me: structuredClone(ME),
  projects: clone(PROJECTS),
  pullRequests: clone(PULL_REQUESTS),
  previews: clone(PREVIEWS),
  services: clone(SERVICES),
  deployments: clone(DEPLOYMENTS),
  reviews: clone(REVIEWS),
  envVars: clone(ENV_VARS),
  seeds: clone(SEED_TEMPLATES),
  notifications: clone(NOTIFICATIONS),
  auditLogs: clone(AUDIT_LOGS),
  tokens: clone(API_TOKENS),
  costSummary: costSummary(),
};

// Keep every preview's display metadata consistent with the shared helper the
// real API uses, rather than hand-maintaining labels in the fixtures.
for (const preview of db.previews) {
  preview.statusDisplay = previewStatusDisplay(preview.status);
}

/** Look up a preview by id, or `undefined`. */
export function findPreview(id: string): Preview | undefined {
  return db.previews.find((p) => p.id === id);
}

/** Services belonging to a preview. */
export function servicesFor(previewId: string): Service[] {
  return db.services.filter((s) => s.previewId === previewId);
}

/** Deployments for a preview, newest first. */
export function deploymentsFor(previewId: string): Deployment[] {
  return db.deployments.filter((d) => d.previewId === previewId);
}

export { costRecordsFor };

// ─────────────────────────────────────────────────────────────────────────────
// Live event plumbing (consumed by the fake EventSource)
// ─────────────────────────────────────────────────────────────────────────────

type LogListener = (event: LogEvent) => void;
type StatusListener = (event: PreviewStatusEvent) => void;

/** Live log listeners per deployment id. */
const logListeners = new Map<string, Set<LogListener>>();
/** Live status listeners per preview id. */
const statusListeners = new Map<string, Set<StatusListener>>();
/** Persisted log history per deployment id (replayed as SSE backfill). */
const logHistory = new Map<string, LogEvent[]>();

/**
 * Subscribe to a deployment's logs. Existing history is replayed immediately
 * (matching the real API's backfill-then-tail behaviour); the returned function
 * unsubscribes.
 */
export function subscribeLogs(deploymentId: string, listener: LogListener): () => void {
  for (const event of logHistory.get(deploymentId) ?? []) listener(event);

  let set = logListeners.get(deploymentId);
  if (!set) {
    set = new Set();
    logListeners.set(deploymentId, set);
  }
  set.add(listener);
  return () => set!.delete(listener);
}

/**
 * Subscribe to a preview's status stream. The current status is delivered
 * immediately (the API's "prime" event), then transitions follow.
 */
export function subscribeStatus(previewId: string, listener: StatusListener): () => void {
  const preview = findPreview(previewId);
  if (preview) {
    listener({
      previewId,
      status: preview.status,
      url: preview.url,
      at: new Date().toISOString(),
    });
  }

  let set = statusListeners.get(previewId);
  if (!set) {
    set = new Set();
    statusListeners.set(previewId, set);
  }
  set.add(listener);
  return () => set!.delete(listener);
}

/** Append a log line to history and fan it out to live listeners. */
function emitLog(
  deploymentId: string,
  level: LogEvent["level"],
  source: LogEvent["source"],
  message: string,
): void {
  const history = logHistory.get(deploymentId) ?? [];
  const event: LogEvent = {
    seq: history.length + 1,
    level,
    source,
    message,
    ts: new Date().toISOString(),
  };
  history.push(event);
  logHistory.set(deploymentId, history);
  for (const listener of logListeners.get(deploymentId) ?? []) listener(event);
}

/** Publish a preview status transition to live listeners. */
function emitStatus(preview: Preview): void {
  const event: PreviewStatusEvent = {
    previewId: preview.id,
    status: preview.status,
    url: preview.url,
    at: new Date().toISOString(),
  };
  for (const listener of statusListeners.get(preview.id) ?? []) listener(event);
}

/** Apply a status change + its display metadata, then publish it. */
function setPreviewStatus(preview: Preview, status: PreviewStatus, url?: string | null): void {
  preview.status = status;
  preview.statusDisplay = previewStatusDisplay(status);
  if (url !== undefined) preview.url = url;
  preview.updatedAt = new Date().toISOString();
  preview.lastActivityAt = preview.updatedAt;
  emitStatus(preview);
}

// ─────────────────────────────────────────────────────────────────────────────
// Historical log seeding
// ─────────────────────────────────────────────────────────────────────────────

/** One log line, and how long after the line before it, in rough seconds. */
type Beat = [
  after: number,
  level: LogEvent["level"],
  source: LogEvent["source"],
  message: string,
  /** What the line means for its service, when a live deploy plays it. */
  status?: Service["status"],
];

/** The lines before any service is touched. */
function openingBeats(preview: Preview): Beat[] {
  const sha = (preview.commitSha ?? "0000000").slice(0, 12);
  return [
    [0, "INFO", "BUILD", `Building preview ${preview.slug} @ ${sha}`],
    [2, "INFO", "DEPLOY", `Planning preview ${preview.slug}`],
    [1, "INFO", "DEPLOY", `Ensuring network shipyard-${preview.slug}`],
  ];
}

/**
 * One service's lines: get its image, start it, wait for its health check. The
 * wording and the order are the worker's and the deploy engine's, which bring
 * services up strictly one after another; the dashboard reads both.
 */
function serviceBeats(svc: Pick<Service, "name" | "type" | "image">): Beat[] {
  const { name } = svc;
  const image = svc.image ?? name;
  const stored = svc.type === "DATABASE" || svc.type === "CACHE";
  const fetching: Beat[] = stored
    ? [
        [1, "INFO", "BUILD", `${name}: Pulling ${image}`],
        [svc.type === "DATABASE" ? 6 : 4, "INFO", "RUNTIME", `[${name}] Pulled ${image}`],
      ]
    : [
        [1, "INFO", "BUILD", `${name}: Building ${image}`],
        [2, "INFO", "RUNTIME", `[${name}] Step 1/3 : FROM node:20-alpine`],
        [3, "INFO", "RUNTIME", `[${name}] Step 2/3 : COPY . .`],
        [svc.type === "WEB" ? 20 : 15, "INFO", "RUNTIME", `[${name}] Step 3/3 : CMD ["node", "server.js"]`],
        [3, "INFO", "RUNTIME", `[${name}] Successfully built ${image}`],
      ];
  return [
    ...fetching,
    [1, "INFO", "DEPLOY", `${name}: Creating ${name}`],
    [0, "INFO", "DEPLOY", `service ${name} is starting`, "STARTING"],
    [0, "INFO", "DEPLOY", `${name}: Started ${name}`],
    [1, "INFO", "DEPLOY", `${name}: Waiting for ${name}`],
    [stored ? 2 : 6, "INFO", "DEPLOY", `service ${name} is healthy`, "HEALTHY"],
  ];
}

/**
 * Write the log a deployment from before the page loaded would have left. One
 * that failed stops at the step its error names, and one still in progress
 * stops while its last service is being built.
 */
function seedHistory(deployment: Deployment): void {
  const preview = findPreview(deployment.previewId);
  if (!preview) return;
  // A destroyed preview's services are gone, but its logs aren't.
  const left = servicesFor(preview.id);
  const stack =
    left.length > 0
      ? left
      : FULL_STACK.map((s) => ({
          ...s,
          image: s.image.replace("{slug}", preview.slug),
        }));
  const last = stack[stack.length - 1];
  const beats = openingBeats(preview);

  if (deployment.status === "FAILED") {
    const reason = deployment.errorSummary ?? "deploy failed";
    const building = reason.startsWith("build failed");
    const culprit = building
      ? last
      : (stack.find((s) => s.type === "API") ?? last);
    for (const svc of stack) {
      const own = serviceBeats(svc);
      if (svc !== culprit) {
        beats.push(...own);
        continue;
      }
      if (building) {
        beats.push(...own.slice(0, 3), [14, "ERROR", "BUILD", `Deploy failed: ${reason}`]);
      } else {
        beats.push(
          ...own.slice(0, -1),
          [9, "WARN", "BUILD", `[${svc.name}] ${reason}`],
          [0, "INFO", "DEPLOY", `service ${svc.name} is crashed`],
          [1, "ERROR", "BUILD", `Deploy failed: ${reason}`],
        );
      }
      break;
    }
  } else if (deployment.status === "SUCCEEDED") {
    beats.push(
      ...stack.flatMap(serviceBeats),
      [0, "INFO", "DEPLOY", `Preview ${preview.slug} is running`],
    );
    if (preview.url) {
      beats.push([0, "INFO", "DEPLOY", `Preview ready at ${preview.url}`]);
    }
  } else {
    beats.push(
      ...stack.slice(0, -1).flatMap(serviceBeats),
      ...(last ? serviceBeats(last).slice(0, 3) : []),
    );
  }

  // Stretch the lines over the time the deployment is recorded as taking.
  const queued = new Date(deployment.queuedAt).getTime();
  const total = beats.reduce((n, [after]) => n + after, 0);
  const duration = deployment.durationMs ?? 58_000;
  let at = 0;
  logHistory.set(
    deployment.id,
    beats.map(([after, level, source, message], index) => {
      at += after;
      return {
        seq: index + 1,
        level,
        source,
        message,
        ts: new Date(queued + (at / total) * duration).toISOString(),
      };
    }),
  );
}

// Seed transcripts for every already-finished deployment so opening any
// preview shows real logs instead of an empty panel.
for (const deployment of db.deployments) {
  if (deployment.status !== "QUEUED") seedHistory(deployment);
}

/**
 * Drive the dataset's in-flight deployment to completion shortly after load.
 *
 * The seeded snapshot contains one preview mid-deploy. Left alone it would sit
 * there forever, which reads as a hung demo; instead it finishes a few
 * seconds in, so a visitor who lands on the dashboard sees a real build go
 * green on its own. Called once, from {@link installDemoBackend}.
 */
export function resumeInFlightDeploys(): void {
  for (const preview of db.previews) {
    if (preview.status !== "BUILDING" && preview.status !== "DEPLOYING") continue;
    const deployment = deploymentsFor(preview.id)[0];
    if (!deployment) continue;
    // A short head start so the page has painted before anything moves, then
    // the rest of the last service's lines.
    const last = servicesFor(preview.id).slice(-1);
    play(preview.id, deployment, last.flatMap((s) => serviceBeats(s).slice(3)), last, 2500);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Deploy simulation
// ─────────────────────────────────────────────────────────────────────────────

/** Timers for in-flight simulations, so a re-trigger can cancel the old one. */
const running = new Map<string, ReturnType<typeof setTimeout>[]>();

/**
 * Cancel any in-flight simulation for a preview.
 *
 * Also closes the deployment it was driving: clearing the timers alone would
 * strand that row at BUILDING/DEPLOYING forever, leaving a permanently
 * "Building" entry in the deployments list (and a status stream that never
 * settles) whenever a deploy is superseded or stopped mid-flight.
 */
function cancelSimulation(previewId: string): void {
  const timers = running.get(previewId);
  if (!timers) return;
  for (const timer of timers) clearTimeout(timer);
  running.delete(previewId);

  const inFlight = deploymentsFor(previewId).find(
    (d) => d.status === "BUILDING" || d.status === "DEPLOYING" || d.status === "QUEUED",
  );
  if (!inFlight) return;
  inFlight.status = "CANCELLED";
  inFlight.finishedAt = new Date().toISOString();
  inFlight.durationMs = Date.now() - new Date(inFlight.queuedAt).getTime();
  if (inFlight.build) inFlight.build.status = "CANCELLED";

  const preview = findPreview(previewId);
  if (preview?.latestDeployment?.id === inFlight.id) {
    preview.latestDeployment.status = "CANCELLED";
    preview.latestDeploymentStatus = "CANCELLED";
  }
}

/** Schedule `fn` at `delayMs`, tracked so it can be cancelled. */
function schedule(previewId: string, delayMs: number, fn: () => void): void {
  const timers = running.get(previewId) ?? [];
  timers.push(setTimeout(fn, delayMs));
  running.set(previewId, timers);
}

/** Generate the next id in a family (e.g. `dep_sf_412_4`). */
let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_d${idCounter}${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Run a full deploy for a preview: create a deployment row, move the preview
 * BUILDING → DEPLOYING → RUNNING, and stream a realistic log along the way.
 * Returns the new deployment.
 *
 * Timings are compressed (about 12s end to end) so a visitor sees the whole
 * lifecycle without waiting, while still reading as a real build.
 */
export function startDeploy(
  previewId: string,
  trigger: Deployment["trigger"] = "REDEPLOY",
): Deployment | undefined {
  const preview = findPreview(previewId);
  if (!preview) return undefined;
  cancelSimulation(previewId);

  const stack = servicesFor(previewId);
  const now = new Date().toISOString();
  const deploymentId = nextId(`dep_${previewId}`);

  const deployment: Deployment = {
    id: deploymentId,
    previewId,
    commitSha: preview.commitSha ?? "0000000",
    trigger,
    status: "BUILDING",
    createdById: "user_alice",
    queuedAt: now,
    startedAt: now,
    finishedAt: null,
    durationMs: null,
    errorSummary: null,
    build: {
      id: `bld_${deploymentId}`,
      deploymentId,
      status: "RUNNING",
      imageTag: null,
      cacheHit: trigger === "PR_SYNC",
      exitCode: null,
      errorSummary: null,
      startedAt: now,
      finishedAt: null,
      durationMs: null,
    },
    preview: { id: preview.id, slug: preview.slug, name: preview.name },
  };
  db.deployments.unshift(deployment);
  logHistory.set(deploymentId, []);

  preview.latestDeployment = {
    id: deployment.id,
    status: deployment.status,
    trigger: deployment.trigger,
    createdAt: deployment.queuedAt,
  };
  preview.latestDeploymentStatus = "BUILDING";
  setPreviewStatus(preview, "BUILDING", null);

  // Every service restarts from pending.
  for (const svc of stack) {
    svc.status = "PENDING";
    svc.updatedAt = now;
  }

  // The preview is Building while its code is checked out and planned, and
  // Deploying from the first service on, image builds included.
  const opening = openingBeats(preview);
  const [first, ...rest] = opening;
  if (first) emitLog(deploymentId, first[1], first[2], first[3]);
  rest.forEach(([, level, source, message], i) => {
    schedule(previewId, 500 + i * 300, () => emitLog(deploymentId, level, source, message));
  });
  schedule(previewId, 1200, () => {
    deployment.status = "DEPLOYING";
    preview.latestDeploymentStatus = "DEPLOYING";
    if (preview.latestDeployment) preview.latestDeployment.status = "DEPLOYING";
    setPreviewStatus(preview, "DEPLOYING", null);
  });
  play(previewId, deployment, stack.flatMap(serviceBeats), stack, 1200);
  return deployment;
}

/** Real milliseconds for each second a line is said to take. */
const DEMO_MS_PER_SECOND = 110;

/**
 * Play the rest of a deployment's log in real time, bringing services up as
 * their lines go by, then finish it: the preview goes RUNNING with a URL.
 *
 * Shared by {@link startDeploy} and {@link resumeInFlightDeploys}.
 */
function play(
  previewId: string,
  deployment: Deployment,
  beats: readonly Beat[],
  stack: readonly Service[],
  startAtMs: number,
): void {
  const preview = findPreview(previewId);
  if (!preview) return;
  const deploymentId = deployment.id;
  let t = startAtMs;

  for (const [after, level, source, message, status] of beats) {
    // At least a moment apart, so lines arrive one by one.
    t += Math.max(60, after * DEMO_MS_PER_SECOND);
    schedule(previewId, t, () => {
      const svc = status && stack.find((s) => message.startsWith(`service ${s.name} `));
      if (svc) {
        svc.status = status;
        svc.updatedAt = new Date().toISOString();
      }
      emitLog(deploymentId, level, source, message);
    });
  }

  schedule(previewId, t + 200, () => {
    const url = `https://${preview.slug}.preview.acme.dev`;
    const finishedAt = new Date().toISOString();
    deployment.status = "SUCCEEDED";
    deployment.finishedAt = finishedAt;
    deployment.durationMs = Date.now() - new Date(deployment.queuedAt).getTime();
    if (deployment.build) {
      deployment.build.status = "SUCCEEDED";
      deployment.build.imageTag = `shipyard/${preview.slug}-web:latest`;
      deployment.build.exitCode = 0;
      deployment.build.durationMs = deployment.durationMs;
      deployment.build.finishedAt = finishedAt;
    }
    preview.latestDeploymentStatus = "SUCCEEDED";
    if (preview.latestDeployment) preview.latestDeployment.status = "SUCCEEDED";
    preview.serviceCount = servicesFor(previewId).length;
    setPreviewStatus(preview, "RUNNING", url);
    emitLog(deploymentId, "INFO", "DEPLOY", `Preview ${preview.slug} is running`);
    emitLog(deploymentId, "INFO", "DEPLOY", `Preview ready at ${url}`);
    running.delete(previewId);
  });
}

/** Stop a preview: services down, URL cleared, status STOPPED. */
export function stopPreview(previewId: string): Preview | undefined {
  const preview = findPreview(previewId);
  if (!preview) return undefined;
  cancelSimulation(previewId);
  for (const svc of servicesFor(previewId)) {
    svc.status = "STOPPED";
    svc.updatedAt = new Date().toISOString();
  }
  setPreviewStatus(preview, "STOPPED", null);
  return preview;
}

/** Destroy a preview: tear down through DESTROYING to DESTROYED. */
export function destroyPreview(previewId: string): Preview | undefined {
  const preview = findPreview(previewId);
  if (!preview) return undefined;
  cancelSimulation(previewId);
  setPreviewStatus(preview, "DESTROYING", null);
  schedule(previewId, 1400, () => {
    // A destroyed preview's containers are gone, so its Service rows go too —
    // leaving them would contradict the serviceCount badge and the real API,
    // which prunes them on teardown.
    db.services = db.services.filter((s) => s.previewId !== previewId);
    preview.destroyedAt = new Date().toISOString();
    preview.serviceCount = 0;
    setPreviewStatus(preview, "DESTROYED", null);
    running.delete(previewId);
  });
  return preview;
}

/** Toggle the pinned flag. */
export function pinPreview(previewId: string, pinned: boolean): Preview | undefined {
  const preview = findPreview(previewId);
  if (!preview) return undefined;
  preview.isPinned = pinned;
  preview.updatedAt = new Date().toISOString();
  return preview;
}

/** Cancel an in-flight deployment. */
export function cancelDeployment(deploymentId: string): Deployment | undefined {
  const deployment = db.deployments.find((d) => d.id === deploymentId);
  if (!deployment) return undefined;
  if (deployment.status === "SUCCEEDED" || deployment.status === "FAILED") return deployment;
  cancelSimulation(deployment.previewId);
  deployment.status = "CANCELLED";
  deployment.finishedAt = new Date().toISOString();
  if (deployment.build) deployment.build.status = "CANCELLED";
  const preview = findPreview(deployment.previewId);
  if (preview) {
    preview.latestDeploymentStatus = "CANCELLED";
    setPreviewStatus(preview, "STOPPED", null);
  }
  return deployment;
}

/** Mint a demo API token (the raw value is shown once, as in the real API). */
export function createToken(
  teamId: string,
  name: string,
  scopes: string[],
): { token: string; apiToken: ApiToken } {
  const suffix = Math.random().toString(36).slice(2, 6);
  const apiToken: ApiToken = {
    id: nextId("tok"),
    teamId,
    userId: "user_alice",
    name,
    prefix: `sy_live_${suffix.toUpperCase()}`,
    scopes,
    lastUsedAt: null,
    expiresAt: null,
    createdAt: new Date().toISOString(),
  };
  db.tokens.unshift(apiToken);
  return {
    token: `${apiToken.prefix}_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`,
    apiToken,
  };
}

/** Revoke a token by id. */
export function revokeToken(tokenId: string): void {
  db.tokens = db.tokens.filter((t) => t.id !== tokenId);
}
