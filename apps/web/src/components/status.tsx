"use client";

import * as React from "react";

import {
  DEPLOYMENT_STATUS_DISPLAY,
  PREVIEW_STATUS_DISPLAY,
} from "@shipyard/core/status";

import { cn } from "@/lib/utils";

import type {
  BuildStatus,
  DeploymentStatus,
  PreviewStatus,
  ServiceStatus,
} from "@shipyard/core";

/**
 * The shapes a status can take.
 *
 * Most are borrowed from the international signal flags, picked for what the
 * flag says at sea: `queued` is P (about to depart), `building` is G (I need a
 * pilot), `deploying` is K (I wish to communicate), `failed` is F (I am
 * disabled), `stopped` is M (I am stopped), and `cancelled` is N (no). Each has
 * its own pattern, so a status never depends on color.
 */
export type Mark =
  | "queued"
  | "building"
  | "deploying"
  | "running"
  | "degraded"
  | "failed"
  | "stopped"
  | "cancelled"
  | "destroying"
  | "destroyed";

/** Each mark drawn on a 14 x 14 grid. */
const MARK_ART: Record<Mark, React.JSX.Element> = {
  queued: (
    <>
      <path className="fill-hull" d="M0 0h14v14H0z" />
      <path className="fill-surface" d="M4.5 4.5h5v5h-5z" />
    </>
  ),
  building: (
    <>
      <path className="fill-signal" d="M0 0h14v14H0z" />
      <path className="fill-pitch" d="M4 0h2v14H4zM8 0h2v14H8z" />
      <path className="fill-none stroke-ink" strokeWidth="1.5" d="M.75.75h12.5v12.5H.75z" />
    </>
  ),
  deploying: (
    <>
      <path className="fill-signal" d="M0 0h7v14H0z" />
      <path className="fill-pitch" d="M7 0h7v14H7z" />
      <path className="fill-none stroke-ink" strokeWidth="1.5" d="M.75.75h12.5v12.5H.75z" />
    </>
  ),
  running: <path className="fill-hull" d="M0 0h14v14H0z" />,
  degraded: (
    <>
      <path className="fill-hull" d="M0 0h14v14H0z" />
      <path className="fill-surface" d="M0 3.5h14v7H0z" />
      <path className="fill-oxide" d="M0 4.75h14v4.5H0z" />
    </>
  ),
  failed: (
    <>
      <path className="fill-surface stroke-oxide" strokeWidth="1.5" d="M.75.75h12.5v12.5H.75z" />
      <path className="fill-oxide" d="m7 2 5 5-5 5-5-5z" />
    </>
  ),
  stopped: (
    <>
      <path className="fill-mid" d="M0 0h14v14H0z" />
      <path className="stroke-surface" strokeWidth="2.2" d="m0 0 14 14M14 0 0 14" />
    </>
  ),
  cancelled: (
    <>
      <path className="fill-surface" d="M0 0h14v14H0z" />
      <path className="fill-mid" d="M0 0h4.67v4.67H0zM9.33 0H14v4.67H9.33zM4.67 4.67h4.66v4.66H4.67zM0 9.33h4.67V14H0zM9.33 9.33H14V14H9.33z" />
      <path className="fill-none stroke-mid" d="M.5.5h13v13H.5z" />
    </>
  ),
  destroying: (
    <>
      <path className="fill-mid" d="M0 14 14 0v14z" />
      <path className="fill-none stroke-mid" strokeWidth="1.5" d="M.75.75h12.5v12.5H.75z" />
    </>
  ),
  destroyed: (
    <path className="fill-none stroke-mid" strokeWidth="1.5" d="M.75.75h12.5v12.5H.75z" />
  ),
};

/** A bare status mark. Decorative: always put its label beside it. */
export function StatusMark({
  mark,
  className,
}: {
  mark: Mark;
  className?: string;
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 14 14"
      aria-hidden
      className={cn("size-3.5 shrink-0", className)}
    >
      {MARK_ART[mark]}
    </svg>
  );
}

/** What kind of status a {@link Status} should resolve. */
export type StatusKind = "preview" | "deployment" | "service" | "build";

/** A resolved status: its mark and its label. */
interface StatusMeta {
  mark: Mark;
  label: string;
}

const PREVIEW_MARK: Record<PreviewStatus, Mark> = {
  QUEUED: "queued",
  BUILDING: "building",
  DEPLOYING: "deploying",
  RUNNING: "running",
  DEGRADED: "degraded",
  STOPPED: "stopped",
  FAILED: "failed",
  DESTROYING: "destroying",
  DESTROYED: "destroyed",
};

const DEPLOYMENT_MARK: Record<DeploymentStatus, Mark> = {
  QUEUED: "queued",
  BUILDING: "building",
  DEPLOYING: "deploying",
  SUCCEEDED: "running",
  FAILED: "failed",
  CANCELLED: "cancelled",
};

/** `@shipyard/core` ships no display map for services or builds. */
const SERVICE_META: Record<ServiceStatus, StatusMeta> = {
  PENDING: { label: "Pending", mark: "queued" },
  STARTING: { label: "Starting", mark: "deploying" },
  HEALTHY: { label: "Healthy", mark: "running" },
  UNHEALTHY: { label: "Unhealthy", mark: "degraded" },
  STOPPED: { label: "Stopped", mark: "stopped" },
  CRASHED: { label: "Crashed", mark: "failed" },
};

const BUILD_META: Record<BuildStatus, StatusMeta> = {
  PENDING: { label: "Pending", mark: "queued" },
  RUNNING: { label: "Building", mark: "building" },
  SUCCEEDED: { label: "Succeeded", mark: "running" },
  FAILED: { label: "Failed", mark: "failed" },
  CANCELLED: { label: "Cancelled", mark: "cancelled" },
};

/**
 * Resolve a status to its mark and label. Preview and deployment labels come
 * from `@shipyard/core`, so the wording stays in one place.
 */
export function statusMeta(status: string, kind: StatusKind): StatusMeta {
  if (kind === "preview" && status in PREVIEW_MARK) {
    const s = status as PreviewStatus;
    return { mark: PREVIEW_MARK[s], label: PREVIEW_STATUS_DISPLAY[s].label };
  }
  if (kind === "deployment" && status in DEPLOYMENT_MARK) {
    const s = status as DeploymentStatus;
    return {
      mark: DEPLOYMENT_MARK[s],
      label: DEPLOYMENT_STATUS_DISPLAY[s].label,
    };
  }
  if (kind === "service" && status in SERVICE_META) {
    return SERVICE_META[status as ServiceStatus];
  }
  if (kind === "build" && status in BUILD_META) {
    return BUILD_META[status as BuildStatus];
  }
  return { mark: "destroyed", label: status };
}

/**
 * How many times a value has changed since mount. Used as a `key` to replay the
 * `hoist` animation on a real change and never on first render.
 */
export function useChangeCount(value: string): number {
  const [seen, setSeen] = React.useState({ value, count: 0 });
  if (seen.value !== value) setSeen({ value, count: seen.count + 1 });
  return seen.count;
}

/** Props for {@link Status}. */
export interface StatusProps {
  /** The raw status value (its type matches `kind`). */
  status: PreviewStatus | DeploymentStatus | ServiceStatus | BuildStatus | string;
  /** Which display map to resolve the status against. */
  kind: StatusKind;
  /** Extra classes. */
  className?: string;
}

/**
 * A status: its mark plus its label in words. When the status changes while
 * mounted, the new mark is run up like a flag.
 */
export function Status({
  status,
  kind,
  className,
}: StatusProps): React.JSX.Element {
  const { mark, label } = statusMeta(String(status), kind);
  const changes = useChangeCount(mark);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 whitespace-nowrap align-top",
        mark === "failed" && "text-oxide",
        className,
      )}
    >
      <StatusMark
        key={changes}
        mark={mark}
        className={changes > 0 ? "hoist" : undefined}
      />
      {label}
    </span>
  );
}
