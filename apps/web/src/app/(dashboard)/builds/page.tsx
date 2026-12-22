"use client";

import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";

import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { PreviewName } from "@/components/preview-name";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { api, ApiError } from "@/lib/api";
import { useDeployments, usePreviews } from "@/lib/hooks";
import { absoluteTime, relativeTime } from "@/lib/time";
import { formatDuration, shortSha } from "@/lib/utils";

import type {
  Build,
  Deployment,
  PreviewPullRequestRef,
} from "@/lib/api-types";

/** A deployment row guaranteed to carry a build summary. */
interface BuiltDeployment extends Deployment {
  build: Build;
}

/** Whether a deployment has an attached build summary. */
function hasBuild(d: Deployment): d is BuiltDeployment {
  return d.build != null;
}

/** Whether a built deployment represents a failed build. */
function isFailed(d: BuiltDeployment): boolean {
  return d.build.status === "FAILED" || d.status === "FAILED";
}

/** One line about the loaded builds. */
function summarize(built: readonly BuiltDeployment[], failed: number): string {
  if (built.length === 0) return "";
  const times = built.flatMap((d) =>
    d.build.durationMs != null ? [d.build.durationMs] : [],
  );
  const average =
    times.length > 0
      ? ` A build takes ${formatDuration(times.reduce((a, b) => a + b, 0) / times.length)} on average.`
      : "";
  return `${failed} of the last ${built.length} builds failed.${average}`;
}

/** One build: what it was for, what went wrong, and how to run it again. */
function BuildEntry({
  d,
  pr,
  retrying,
  onRetry,
}: {
  d: BuiltDeployment;
  pr: PreviewPullRequestRef | null | undefined;
  retrying: boolean;
  onRetry: () => void;
}): React.JSX.Element {
  const failed = isFailed(d);
  const error = d.build.errorSummary ?? d.errorSummary;
  const when = d.build.finishedAt ?? d.finishedAt;
  return (
    <li className="grid gap-x-8 gap-y-3 border-b border-line py-4 md:grid-cols-[8rem_minmax(0,1fr)_auto]">
      <Status
        status={failed ? "FAILED" : d.build.status}
        kind="build"
        className="self-start leading-5"
      />
      <div className="min-w-0">
        <h2 className="text-base font-semibold">
          <Link
            href={`/deployments/${d.id}`}
            className="underline-offset-4 hover:underline"
          >
            <PreviewName
              number={pr?.number}
              title={pr?.title ?? d.preview?.name ?? d.preview?.slug ?? "Preview"}
            />
          </Link>
        </h2>
        <p className="mt-0.5 flex flex-wrap gap-x-5 text-mid">
          <span className="font-mono text-sm leading-5">
            {shortSha(d.commitSha)}
          </span>
          {d.build.durationMs != null ? (
            <span>
              {failed ? "Failed after" : "Took"}{" "}
              {formatDuration(d.build.durationMs)}
            </span>
          ) : null}
          {when ? (
            <time dateTime={when} title={absoluteTime(when)}>
              {relativeTime(when)}
            </time>
          ) : null}
          {d.build.exitCode != null ? (
            <span>Exit code {d.build.exitCode}</span>
          ) : null}
        </p>
        {error ? (
          <pre className="scroll-quiet mt-3 max-h-60 overflow-auto whitespace-pre-wrap border-l-4 border-oxide bg-surface px-3 py-2 font-mono text-sm [overflow-wrap:anywhere]">
            {error.trim()}
          </pre>
        ) : failed ? (
          <p className="mt-2">
            The build didn&apos;t report a reason. Its log may say more.
          </p>
        ) : null}
      </div>
      <div className="flex items-start gap-2">
        {error ? (
          <CopyButton value={error} what="error" showLabel size="default" />
        ) : null}
        <Button
          variant="outline"
          disabled={retrying}
          onClick={onRetry}
          aria-label={`${failed ? "Retry" : "Redeploy"} ${pr?.title ?? d.preview?.name ?? "this preview"}`}
        >
          {failed ? "Retry" : "Redeploy"}
        </Button>
      </div>
    </li>
  );
}

/**
 * The Builds page: failed builds with their error in place, ready to retry.
 * Search narrows by preview or commit, and a switch adds the builds that worked.
 */
export default function BuildsPage(): React.JSX.Element {
  const [query, setQuery] = React.useState("");
  const [showAll, setShowAll] = React.useState(false);
  const [retryingId, setRetryingId] = React.useState<string | null>(null);

  const deployments = useDeployments({ limit: 100 });
  const previews = usePreviews({ limit: 100 });
  const prs = new Map(
    previews.data?.data.map((p) => [p.id, p.pullRequest]) ?? [],
  );

  const built = (deployments.data?.data ?? []).filter(hasBuild);
  const failed = built.filter(isFailed);
  const needle = query.trim().toLowerCase();
  const rows = (showAll ? built : failed).filter((d) => {
    const pr = prs.get(d.previewId);
    return [
      d.preview?.slug,
      d.preview?.name,
      d.commitSha,
      pr ? `${pr.number} ${pr.title}` : null,
    ].some((text) => text?.toLowerCase().includes(needle));
  });

  /** Re-deploy the preview behind a build. */
  const retry = async (d: BuiltDeployment): Promise<void> => {
    setRetryingId(d.id);
    try {
      await api.redeployPreview(d.previewId);
      toast.success("Redeploy started", {
        description: prs.get(d.previewId)?.title ?? d.preview?.name,
      });
      void deployments.mutate();
    } catch (err) {
      toast.error("Couldn't redeploy this preview", {
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Builds"
        summary={summarize(built, failed.length)}
        actions={
          <>
            <Input
              type="search"
              aria-label="Filter by preview or commit"
              placeholder="Preview or commit"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-56"
            />
            <label className="flex h-9 items-center gap-2.5 sm:pl-3 coarse:h-11">
              <Switch checked={showAll} onCheckedChange={setShowAll} />
              Show all builds
            </label>
          </>
        }
      />

      {deployments.error && !deployments.data ? (
        <ErrorState
          title="Couldn't load builds"
          description={deployments.error.message}
          onRetry={() => void deployments.mutate()}
        />
      ) : deployments.isLoading ? (
        <LoadingRows label="Loading builds" />
      ) : rows.length > 0 ? (
        <ul className="border-t border-ink">
          {rows.map((d) => (
            <BuildEntry
              key={d.id}
              d={d}
              pr={prs.get(d.previewId)}
              retrying={retryingId === d.id}
              onRetry={() => void retry(d)}
            />
          ))}
        </ul>
      ) : needle ? (
        <EmptyState
          title={`No ${showAll ? "" : "failed "}builds match “${query.trim()}”`}
          description={
            showAll
              ? "Try a pull request number, a title, or the start of a commit."
              : "Turn on “Show all builds” to search the ones that worked too."
          }
        />
      ) : showAll ? (
        <EmptyState
          title="No builds yet"
          description="Each deployment builds its images first, and those builds appear here."
        />
      ) : (
        <EmptyState
          title="No failed builds"
          description="When one fails, its error and a Retry button appear here."
        />
      )}
    </>
  );
}
