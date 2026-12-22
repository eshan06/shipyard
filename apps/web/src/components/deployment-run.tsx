"use client";

import * as React from "react";

import { QUAY, ROW_COLUMNS } from "@/components/berth-chart";
import { LogViewer, type LogViewerHandle } from "@/components/log-viewer";
import { RunChart } from "@/components/run-chart";
import { isInFlight } from "@/lib/berth";
import { useDeploymentLogs } from "@/lib/sse";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

import type { Deployment, Service } from "@/lib/api-types";

/** Props for {@link DeploymentRun}. */
export interface DeploymentRunProps {
  deployment: Deployment;
  /** The preview's services, when they are known. */
  services: readonly Service[];
  /** Also say how each service is doing now. */
  current?: boolean;
  /** Facts to set beside the log. */
  children?: React.ReactNode;
}

/**
 * A deployment, drawn and written out: a lane for each service, and under it
 * the log those lanes are read from. Both follow one stream, and choosing a
 * service finds its first line.
 */
export function DeploymentRun({
  deployment,
  services,
  current,
  children,
}: DeploymentRunProps): React.JSX.Element {
  const [paused, setPaused] = React.useState(false);
  /** Lines up to this one were cleared from view. The lanes still use them. */
  const [clearedTo, setClearedTo] = React.useState(-1);
  const active = isInFlight(deployment.status);
  const { logs, state } = useDeploymentLogs(deployment.id, {
    enabled: !paused,
  });
  const now = useNow(active);
  const viewer = React.useRef<LogViewerHandle>(null);

  // A new deployment starts with a log of its own.
  const [shown, setShown] = React.useState(deployment.id);
  if (shown !== deployment.id) {
    setShown(deployment.id);
    setPaused(false);
    setClearedTo(-1);
  }

  return (
    <>
      <RunChart
        deployment={deployment}
        logs={logs}
        services={services}
        current={current}
        reading={logs.length === 0 && state === "connecting"}
        now={now}
        onFind={(seq) => {
          setClearedTo(-1);
          viewer.current?.show(seq);
        }}
      />
      <div
        className={cn(
          "mt-6 max-md:-mx-4 max-md:flex max-md:flex-col",
          ROW_COLUMNS,
        )}
      >
        <div className="min-w-0 max-md:order-2 max-md:mt-8 max-md:px-4 md:pr-6">
          {children}
        </div>
        <LogViewer
          ref={viewer}
          className={cn(QUAY, "max-md:border-x-0")}
          logs={clearedTo < 0 ? logs : logs.filter((l) => l.seq > clearedTo)}
          state={state}
          active={active}
          paused={paused}
          onPause={(next) => {
            // Resuming loads the log again from the start.
            if (!next) setClearedTo(-1);
            setPaused(next);
          }}
          onClear={() => setClearedTo(logs[logs.length - 1]?.seq ?? -1)}
        />
      </div>
    </>
  );
}
