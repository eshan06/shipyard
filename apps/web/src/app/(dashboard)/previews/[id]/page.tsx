"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";

import { BerthStrip } from "@/components/berth-chart";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { DeploymentRun } from "@/components/deployment-run";
import { DeploymentsTable } from "@/components/deployments-table";
import { Fact, Facts } from "@/components/facts";
import { PageHeader } from "@/components/page-header";
import { PreviewTitle } from "@/components/preview-name";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ANALYTICS_EVENTS, trackEvent } from "@/lib/analytics";
import { api, ApiError } from "@/lib/api";
import { berthFor, isInFlight, noteFor } from "@/lib/berth";
import {
  usePreview,
  usePreviewCosts,
  usePreviewDeployments,
  usePreviewEnv,
  usePreviewReviews,
} from "@/lib/hooks";
import {
  ENV_SCOPE_LABEL,
  ENV_TARGET_LABEL,
  REVIEW_LABEL,
  TRIGGER_LABEL,
} from "@/lib/labels";
import { previewOpenTarget } from "@/lib/preview-link";
import { usePreviewStatus } from "@/lib/sse";
import { absoluteTime, relativeTime } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { formatDuration, formatUsd, shortSha } from "@/lib/utils";

import type { Deployment, PreviewDetail } from "@/lib/api-types";

const PARENT = { href: "/previews", label: "All previews" };

/** The actions a preview can take, with their analytics event. */
const ACTION_EVENT = {
  pin: ANALYTICS_EVENTS.previewPinned,
  redeploy: ANALYTICS_EVENTS.previewRedeployed,
  stop: ANALYTICS_EVENTS.previewStopped,
  destroy: ANALYTICS_EVENTS.previewDestroyed,
} as const;

/**
 * What can be done with a preview in its current state. The one filled button
 * is what you most likely came for: opening it while it runs, and getting it
 * running again when it doesn't. A destroyed preview can't come back, so it
 * offers nothing.
 */
function PreviewActions({
  preview,
  liveUrl,
  onRefresh,
}: {
  preview: PreviewDetail;
  liveUrl: string | null;
  onRefresh: () => void;
}): React.JSX.Element | null {
  const [busy, setBusy] = React.useState(false);
  const [confirm, setConfirm] = React.useState<"stop" | "destroy" | null>(null);

  const url = liveUrl ?? preview.url;
  const { status } = preview;
  const gone = status === "DESTROYED" || status === "DESTROYING";
  const openable = url !== null && !gone;
  const down = status === "STOPPED" || status === "FAILED";

  /** Run an action, then refresh and say what happened. */
  const run = async (
    action: keyof typeof ACTION_EVENT,
    fn: () => Promise<unknown>,
    done: string,
  ): Promise<void> => {
    setBusy(true);
    try {
      await fn();
      trackEvent(ACTION_EVENT[action], { previewId: preview.id });
      toast.success(done);
      onRefresh();
    } catch (err) {
      const verb = action === "pin" && preview.isPinned ? "unpin" : action;
      toast.error(`Couldn't ${verb} this preview`, {
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  if (gone) return null;
  return (
    <>
      {openable ? (
        <Button asChild>
          <a
            href={previewOpenTarget({ id: preview.id, url }).href ?? url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open preview
            <ExternalLink aria-hidden />
            <span className="sr-only">(new tab)</span>
          </a>
        </Button>
      ) : null}
      <Button
        variant={down ? "primary" : "outline"}
        disabled={busy}
        onClick={() =>
          void run(
            "redeploy",
            () => api.redeployPreview(preview.id),
            "Redeploy started",
          )
        }
      >
        Redeploy
      </Button>
      <span className="flex max-sm:-ml-3.5">
        {status === "FAILED" ? null : (
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() =>
              void run(
                "pin",
                () => api.pinPreview(preview.id, !preview.isPinned),
                preview.isPinned
                  ? "Unpinned, auto-stop is back on"
                  : "Pinned, auto-stop is off",
              )
            }
          >
            {preview.isPinned ? "Unpin" : "Pin"}
          </Button>
        )}
        {down ? null : (
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() => setConfirm("stop")}
          >
            Stop
          </Button>
        )}
        <Button
          variant="quietDanger"
          disabled={busy}
          onClick={() => setConfirm("destroy")}
        >
          Destroy
        </Button>
      </span>

      <ConfirmDialog
        open={confirm === "stop"}
        onOpenChange={(o) => setConfirm(o ? "stop" : null)}
        title="Stop this preview?"
        description="Its services shut down and its address stops working. You can redeploy it at any time."
        confirmLabel="Stop preview"
        onConfirm={() =>
          run("stop", () => api.stopPreview(preview.id), "Stopping preview")
        }
      />
      <ConfirmDialog
        open={confirm === "destroy"}
        onOpenChange={(o) => setConfirm(o ? "destroy" : null)}
        title={
          preview.pullRequest
            ? `Destroy the preview of ${preview.pullRequest.number}?`
            : "Destroy this preview?"
        }
        description="This removes the environment and everything stored in it. It can't be undone."
        confirmLabel="Destroy preview"
        destructive
        onConfirm={() =>
          run(
            "destroy",
            () => api.destroyPreview(preview.id),
            "Destroying preview",
          )
        }
      />
    </>
  );
}

/** What follows from the preview's status, for the reader deciding what to do. */
function outlook(preview: PreviewDetail): string {
  switch (preview.status) {
    case "RUNNING":
    case "DEGRADED": {
      const next = preview.isPinned
        ? "Runs until someone unpins or stops it, or its pull request closes."
        : `It stops after ${preview.autoStopMinutes} minutes without a push or a deploy.`;
      return preview.status === "DEGRADED"
        ? `One of its services is unhealthy. ${next}`
        : next;
    }
    case "STOPPED":
      return "Redeploy to start it again.";
    case "FAILED":
      return "Push a fix, or redeploy to try the same commit again.";
    case "DESTROYING":
      return "Its containers and everything stored in them are being removed.";
    case "DESTROYED":
      return "Its containers and everything stored in them are gone. Reopening the pull request makes a new preview.";
    default:
      return "It opens once every service is healthy.";
  }
}

/** The state of things in words, beside the preview's bar. */
function Outlook({
  preview,
  deployments,
}: {
  preview: PreviewDetail;
  deployments: readonly Deployment[];
}): React.JSX.Element {
  const now = useNow(isInFlight(preview.status));
  const note = noteFor(berthFor(preview, deployments, now), now);
  return (
    <>
      <p className="font-semibold">{note.full}</p>
      <p className="text-pretty text-sm text-mid">{outlook(preview)}</p>
    </>
  );
}

/** What the latest deployment was, beside the wedge that opens it out. */
function RunHeading({ run }: { run: Deployment }): React.JSX.Element {
  return (
    <>
      <h2 className="text-lg font-bold">Latest deployment</h2>
      <p className="text-sm text-mid">
        {TRIGGER_LABEL[run.trigger]}{" "}
        <time dateTime={run.queuedAt} title={absoluteTime(run.queuedAt)}>
          {relativeTime(run.queuedAt)}
        </time>
        {run.durationMs != null
          ? `, took ${formatDuration(run.durationMs)}`
          : ""}
      </p>
      {run.status === "FAILED" && run.errorSummary ? (
        <p className="mt-1.5 text-oxide [overflow-wrap:anywhere]">
          {run.errorSummary}
        </p>
      ) : null}
    </>
  );
}

/** Where the preview comes from, and its dates. */
function PreviewFacts({
  preview,
}: {
  preview: PreviewDetail;
}): React.JSX.Element {
  const pr = preview.pullRequest;
  return (
    <Facts>
      <Fact label="Project">
        <Link
          href={`/projects/${preview.projectId}`}
          className="underline decoration-mid underline-offset-4 hover:decoration-2"
        >
          {preview.project.name}
        </Link>
      </Fact>
      {preview.branch ? (
        <Fact label="Branch">
          {preview.branch}
          {pr ? ` into ${pr.baseRef}` : ""}
        </Fact>
      ) : null}
      {pr ? <Fact label="Author">{pr.authorLogin}</Fact> : null}
      {preview.commitSha ? (
        <Fact label="Commit" mono>
          {shortSha(preview.commitSha)}
        </Fact>
      ) : null}
      <Fact label="Last activity">{relativeTime(preview.lastActivityAt)}</Fact>
      <Fact label="Created">{absoluteTime(preview.createdAt)}</Fact>
      {preview.expiresAt ? (
        <Fact label="Teardown">{absoluteTime(preview.expiresAt)}</Fact>
      ) : null}
      {preview.destroyedAt ? (
        <Fact label="Destroyed">{absoluteTime(preview.destroyedAt)}</Fact>
      ) : null}
    </Facts>
  );
}

/** Loading and failure for a tab whose data is only fetched once it is opened. */
function TabData({
  what,
  query,
  empty,
  children,
}: {
  /** What is being loaded, e.g. "reviewers". */
  what: string;
  query: {
    data?: { data: readonly unknown[] };
    error?: ApiError;
    mutate: () => Promise<unknown>;
  };
  empty: { title: string; description: string };
  children: React.ReactNode;
}): React.JSX.Element {
  if (query.error && !query.data) {
    return (
      <ErrorState
        title={`Couldn't load ${what}`}
        description={query.error.message}
        onRetry={() => void query.mutate()}
        className="border-t-0"
      />
    );
  }
  if (!query.data) {
    return (
      <LoadingRows rows={3} label={`Loading ${what}`} className="border-t-0" />
    );
  }
  if (query.data.data.length === 0) {
    return <EmptyState {...empty} className="border-t-0" />;
  }
  return <div className="pt-3">{children}</div>;
}

/**
 * The Preview detail page, which reads downwards from far to near: the
 * preview's own strip of the berth chart, its latest deployment opened out into
 * a lane per service, and the log those lanes come from. Then its history,
 * reviewers, variables, and cost.
 */
export default function PreviewDetailPage(): React.JSX.Element {
  const params = useParams<{ id: string }>();
  const id = params.id;

  // The other tabs' data is only fetched once that tab is opened, so opening
  // the page costs 2 requests (preview + deployments), not 5.
  const [tab, setTab] = React.useState("deployments");

  const { data: snapshot, error, isLoading, mutate } = usePreview(id);
  const deployments = usePreviewDeployments(id); // also feeds the strip and log
  const reviews = usePreviewReviews(tab === "reviewers" ? id : null);
  const env = usePreviewEnv(tab === "env" ? id : null);
  const costs = usePreviewCosts(tab === "cost" ? id : null);

  // Live status overlays the fetched snapshot for instant updates.
  const { event: statusEvent } = usePreviewStatus(id);
  const liveUrl = statusEvent?.url ?? null;

  // A live status event means the world changed behind the snapshot: a
  // redeploy created a new Deployment row (the log must switch to it) and
  // service states moved (Starting → Healthy). Revalidate both so the page
  // tracks reality without a manual refresh. Keyed on the EVENT OBJECT (a fresh
  // object per SSE message), not the status string: consecutive events can
  // carry the same status (e.g. RUNNING → redeploy → RUNNING) and must still
  // retrigger.
  const revalidateDeployments = deployments.mutate;
  // The stream's first message is a prime (current status sent on connect),
  // not a transition. SWR just fetched the same data, so skip it.
  const primedRef = React.useRef(false);
  React.useEffect(() => {
    if (!statusEvent) return;
    if (!primedRef.current) {
      primedRef.current = true;
      return;
    }
    void mutate();
    void revalidateDeployments();
    // Trailing settle: a fast deploy emits BUILDING→DEPLOYING→RUNNING within
    // SWR's 2s dedupe window, so the immediate revalidations above can all
    // join one in-flight fetch that captured a MID-deploy snapshot (stale
    // services/updatedAt). Refetch once more after the burst quiets; the timer
    // resets on every event so only the final transition pays it.
    const settle = window.setTimeout(() => {
      void mutate();
      void revalidateDeployments();
    }, 2_500);
    return () => window.clearTimeout(settle);
  }, [statusEvent, mutate, revalidateDeployments]);

  if (error && !snapshot) {
    return (
      <>
        <PageHeader title="Preview" parent={PARENT} />
        <ErrorState
          title="Couldn't load this preview"
          description={error.message}
          onRetry={() => void mutate()}
        />
      </>
    );
  }
  if (isLoading || !snapshot) {
    return (
      <>
        <PageHeader title="Preview" parent={PARENT} />
        <LoadingRows label="Loading preview" />
      </>
    );
  }

  const preview: PreviewDetail = {
    ...snapshot,
    status: statusEvent?.status ?? snapshot.status,
  };
  const pr = preview.pullRequest;
  const history = deployments.data?.data ?? [];
  const latest = history[0];
  const url = liveUrl ?? preview.url;
  const reachable =
    preview.status === "RUNNING" || preview.status === "DEGRADED";

  return (
    <>
      <PageHeader
        parent={PARENT}
        title={pr ? <PreviewTitle {...pr} /> : preview.name}
        long={(pr?.title ?? preview.name).length > 80}
        summary={
          <div className="flex min-h-9 flex-wrap items-center gap-x-6">
            <Status
              status={preview.status}
              kind="preview"
              className="font-semibold text-ink"
            />
            {url && reachable ? (
              <span className="flex min-w-0 items-center gap-1">
                <span className="min-w-0 text-ink [overflow-wrap:anywhere]">
                  {url.replace(/^https?:\/\//, "")}
                </span>
                <CopyButton value={url} what="address" />
              </span>
            ) : null}
          </div>
        }
        actions={
          <PreviewActions
            preview={preview}
            liveUrl={liveUrl}
            onRefresh={() => {
              void mutate();
              void revalidateDeployments();
            }}
          />
        }
      />

      {deployments.data || deployments.error ? (
        <>
          <BerthStrip
            preview={preview}
            deployments={history}
            aside={<Outlook preview={preview} deployments={history} />}
            opened={latest}
            heading={latest ? <RunHeading run={latest} /> : null}
          />
          {latest ? (
            <DeploymentRun
              deployment={latest}
              services={preview.services}
              current
            >
              <PreviewFacts preview={preview} />
            </DeploymentRun>
          ) : (
            <div className="mt-8 max-w-md">
              <PreviewFacts preview={preview} />
            </div>
          )}
        </>
      ) : (
        <LoadingRows
          rows={8}
          label="Loading its deployments"
          className="mt-9"
        />
      )}

      <Tabs value={tab} onValueChange={setTab} className="mt-12">
        <TabsList>
          <TabsTrigger value="deployments">Deployments</TabsTrigger>
          <TabsTrigger value="reviewers">
            Reviewers
            {preview.reviewerCount > 0 ? ` (${preview.reviewerCount})` : ""}
          </TabsTrigger>
          <TabsTrigger value="env">Environment</TabsTrigger>
          <TabsTrigger value="cost">Cost</TabsTrigger>
        </TabsList>

        <TabsContent value="deployments">
          <TabData
            what="deployments"
            query={deployments}
            empty={{
              title: "No deployments yet",
              description: "Redeploy to start one.",
            }}
          >
            <DeploymentsTable deployments={history} />
          </TabData>
        </TabsContent>

        <TabsContent value="reviewers">
          <TabData
            what="reviewers"
            query={reviews}
            empty={{
              title: "No reviewers",
              description:
                "People asked to review the pull request appear here.",
            }}
          >
            <Table className="max-w-2xl">
              <thead>
                <tr>
                  <Th>Reviewer</Th>
                  <Th>Review</Th>
                  <Th className="text-right">Updated</Th>
                </tr>
              </thead>
              <tbody>
                {(reviews.data?.data ?? []).map((r) => (
                  <Tr key={r.id}>
                    <Td className="font-medium">{r.login}</Td>
                    <Td>{REVIEW_LABEL[r.state]}</Td>
                    <Td className="text-right text-mid">
                      {relativeTime(r.updatedAt)}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TabData>
        </TabsContent>

        <TabsContent value="env">
          <TabData
            what="environment variables"
            query={env}
            empty={{
              title: "No environment variables",
              description:
                "Add them on the project and every preview gets them.",
            }}
          >
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Value</Th>
                  <Th className="max-sm:hidden">Set on</Th>
                  <Th className="max-sm:hidden">Available</Th>
                </tr>
              </thead>
              <tbody>
                {(env.data?.data ?? []).map((v) => (
                  <Tr key={v.id}>
                    <Td>{v.key}</Td>
                    <Td className="[overflow-wrap:anywhere]">
                      {v.isSecret ? (
                        <span className="font-sans text-mid">Hidden</span>
                      ) : (
                        (v.value ?? "")
                      )}
                    </Td>
                    <Td className="max-sm:hidden">
                      {ENV_SCOPE_LABEL[v.scope]}
                    </Td>
                    <Td className="max-sm:hidden">
                      {ENV_TARGET_LABEL[v.target]}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TabData>
        </TabsContent>

        <TabsContent value="cost">
          <TabData
            what="costs"
            query={costs}
            empty={{
              title: "No cost recorded yet",
              description: "Usage is priced while the preview runs.",
            }}
          >
            <p className="mb-4 text-md font-semibold">
              {formatUsd(costs.data?.totalUsd)} estimated so far
            </p>
            <Table className="max-w-2xl">
              <thead>
                <tr>
                  <Th>From</Th>
                  <Th>To</Th>
                  <Th className="text-right">Estimated cost</Th>
                </tr>
              </thead>
              <tbody>
                {(costs.data?.data ?? []).map((c) => (
                  <Tr key={c.id}>
                    <Td>{absoluteTime(c.periodStart)}</Td>
                    <Td>{absoluteTime(c.periodEnd)}</Td>
                    <Td className="text-right">
                      {formatUsd(c.estimatedUsd, 4)}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TabData>
        </TabsContent>
      </Tabs>
    </>
  );
}
