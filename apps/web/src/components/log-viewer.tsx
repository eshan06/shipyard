"use client";

import * as React from "react";

import { StatusMark } from "@/components/status";
import { Button } from "@/components/ui/button";
import { logTime } from "@/lib/time";
import { cn } from "@/lib/utils";

import type { LogEvent } from "@/lib/api-types";
import type { StreamState } from "@/lib/sse";

/** How each source is named in the log. */
const SOURCE_LABEL: Record<string, string> = {
  SYSTEM: "System",
  BUILD: "Build",
  DEPLOY: "Deploy",
  RUNTIME: "Runtime",
};

/**
 * A single rendered log line. Errors are marked and tinted across the row;
 * warnings are named. Memoized so appending a new line only mounts the one new
 * row instead of re-rendering the entire (up to thousands of lines) buffer on
 * every SSE message. Keys are stable `seq`s so React reconciles by row.
 */
const LogLine = React.memo(function LogLine({
  line,
  found,
}: {
  line: LogEvent;
  /** The line the reader asked to be shown. */
  found: boolean;
}): React.JSX.Element {
  const error = line.level === "ERROR";
  return (
    <div
      data-seq={line.seq}
      className={cn(
        "flex gap-x-4 px-4 py-px max-sm:flex-wrap max-sm:py-1",
        error && "bg-oxide/15",
        found && "bg-ink text-surface [&_*]:text-surface",
      )}
    >
      <span className="shrink-0 select-none text-mid">{logTime(line.ts)}</span>
      <span className="w-14 shrink-0 select-none text-mid">
        {SOURCE_LABEL[line.source] ?? line.source}
      </span>
      <span
        className={cn(
          "min-w-0 whitespace-pre-wrap max-sm:basis-full sm:flex-1 [overflow-wrap:anywhere]",
          line.level === "DEBUG" && "text-mid",
          error && "font-medium",
        )}
      >
        {error ? (
          <>
            <StatusMark
              mark="failed"
              className="mr-2 inline-block size-3 align-[-1px]"
            />
            <span className="sr-only">Error: </span>
          </>
        ) : line.level === "WARN" ? (
          <span className="font-medium">Warning: </span>
        ) : null}
        {line.message}
      </span>
    </div>
  );
});

/**
 * Cap on the number of log rows kept in the DOM. The stream buffer may hold more
 * (older lines stay in memory for backfill), but rendering only the tail keeps
 * the node count, and layout and paint cost, bounded on chatty deploys. The
 * viewer scrolls to the newest line, so the tail is what the user sees.
 */
const MAX_RENDERED_LINES = 1500;

/** Say what the stream is doing in a few words. */
function streamLabel(
  state: StreamState,
  paused: boolean,
  active: boolean,
): string {
  if (paused) return "Paused";
  if (state === "error") return "Connection lost, reconnecting";
  if (state === "connecting") return "Connecting";
  return active ? "Following live output" : "Complete log";
}

/** Lets the page scroll the log to a line. */
export interface LogViewerHandle {
  show: (seq: number) => void;
}

/** Props for {@link LogViewer}. */
export interface LogViewerProps {
  /** The lines to show, oldest first. */
  logs: readonly LogEvent[];
  /** The state of the stream they come from. */
  state: StreamState;
  /** Whether the deployment is still producing output. */
  active: boolean;
  paused: boolean;
  onPause: (paused: boolean) => void;
  onClear: () => void;
  className?: string;
}

/**
 * A deployment's log. Marks errors, and follows the newest line until the
 * reader scrolls up, when it offers a way back down. While it is live, the
 * reader can pause the stream or clear it. A short log takes only the room it
 * needs.
 */
export const LogViewer = React.forwardRef<LogViewerHandle, LogViewerProps>(
  function LogViewer(
    { logs, state, active, paused, onPause, onClear, className },
    ref,
  ) {
    const scrollRef = React.useRef<HTMLDivElement>(null);
    const [following, setFollowing] = React.useState(true);
    const [found, setFound] = React.useState<number | null>(null);

    const toEnd = (): void => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    };

    // Follow the newest line unless paused or scrolled up.
    React.useEffect(() => {
      if (following && !paused) toEnd();
    }, [logs, following, paused]);

    React.useImperativeHandle(ref, () => ({
      show: (seq) => {
        setFollowing(false);
        setFound(seq);
      },
    }));

    // Bring the line that was asked for to the top of the log.
    React.useEffect(() => {
      const el = scrollRef.current;
      if (found === null || !el) return;
      const line = el.querySelector<HTMLElement>(`[data-seq="${found}"]`);
      if (line) {
        el.scrollTop = line.offsetTop - 8;
        el.scrollIntoView({ block: "nearest" });
      }
      const t = window.setTimeout(() => setFound(null), 2_400);
      return () => window.clearTimeout(t);
    }, [found]);

    const onScroll = (): void => {
      const el = scrollRef.current;
      if (!el || found !== null) return;
      setFollowing(el.scrollHeight - el.scrollTop - el.clientHeight < 40);
    };

    const errors = logs.reduce((n, l) => n + (l.level === "ERROR" ? 1 : 0), 0);
    const shown =
      logs.length > MAX_RENDERED_LINES ? logs.slice(-MAX_RENDERED_LINES) : logs;

    return (
      <div
        className={cn(
          "relative min-w-0 border border-ink bg-surface",
          className,
        )}
      >
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 border-b border-line py-1 pl-4 pr-2 text-sm">
          <p>
            {streamLabel(state, paused, active)}
            {logs.length > 0 ? (
              <span className="pl-3 text-mid">
                {logs.length.toLocaleString()}{" "}
                {logs.length === 1 ? "line" : "lines"}
                {errors > 0
                  ? `, ${errors} ${errors === 1 ? "error" : "errors"}`
                  : ""}
              </span>
            ) : null}
          </p>
          {/* A finished log has nothing left to pause, and is there to be read. */}
          {active || paused ? (
            <div className="flex">
              <Button
                variant="quiet"
                size="sm"
                onClick={() => onPause(!paused)}
              >
                {paused ? "Resume" : "Pause"}
              </Button>
              <Button variant="quiet" size="sm" onClick={onClear}>
                Clear
              </Button>
            </div>
          ) : null}
        </div>
        <div
          ref={scrollRef}
          onScroll={onScroll}
          role="log"
          aria-label="Deployment log"
          aria-live="off"
          tabIndex={0}
          className={cn(
            "scroll-quiet relative overflow-y-auto py-2 font-mono text-sm leading-5 -outline-offset-2",
            // While lines are arriving the box keeps still; afterwards it fits.
            active
              ? "h-[26rem] max-h-[60dvh]"
              : logs.length === 0 && state === "connecting"
                ? "h-[32rem]"
                : "max-h-[32rem] min-h-48",
          )}
        >
          {logs.length === 0 ? (
            <p className="px-4 py-2 font-sans text-base text-mid">
              {paused
                ? "Paused. Resume to load the log again."
                : active
                  ? "Waiting for the first line."
                  : state === "connecting"
                    ? "Loading the log."
                    : "This deployment left no log."}
            </p>
          ) : null}
          {shown.length < logs.length ? (
            <p className="px-4 pb-1 font-sans text-mid">
              Showing the latest {shown.length.toLocaleString()} of{" "}
              {logs.length.toLocaleString()} lines.
            </p>
          ) : null}
          {shown.map((line) => (
            <LogLine key={line.seq} line={line} found={line.seq === found} />
          ))}
        </div>
        {!following && logs.length > 0 ? (
          <Button
            size="sm"
            className="absolute bottom-3 right-5"
            onClick={() => {
              toEnd();
              setFollowing(true);
            }}
          >
            Jump to latest
          </Button>
        ) : null}
      </div>
    );
  },
);
