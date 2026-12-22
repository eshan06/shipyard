"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";

import { BerthStrip } from "@/components/berth-chart";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DeploymentProgress } from "@/components/deployment-progress";
import { DeploymentsTable } from "@/components/deployments-table";
import { Fact, Facts } from "@/components/facts";
import { LogViewer } from "@/components/log-viewer";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { PreviewTitle } from "@/components/preview-name";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ANALYTICS_EVENTS, trackEvent } from "@/lib/analytics";
import { api, ApiError } from "@/lib/api";
import { departureFor, isInFlight } from "@/lib/berth";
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
import { formatUsd, shortSha } from "@/lib/utils";

import type { PreviewDetail, Service } from "@/lib/api-types";

const PARENT = { href: "/previews", label: "All previews" };

/** The actions a preview can take, with their analytics event. */
const ACTION_EVENT = {
  pin: ANALYTICS_EVENTS.previewPinned,
  redeploy: ANALYTICS_EVENTS.previewRedeployed,
  stop: ANALYTICS_EVENTS.previewStopped,
  destroy: ANALYTICS_EVENTS.previewDestroyed,
} as const;

/** Redeploy, pin, stop, and destroy, offered when the preview's state allows. */
function PreviewActions({
  preview,
  liveUrl,
  onRefresh,
}: {
  preview: PreviewDetail;
  liveUrl: string | null;
  onRefresh: () => void;
}): React.JSX.Element {
  const [busy, setBusy] = React.useState(false);
  const [confirm, setConfirm] = React.useState<"stop" | "destroy" | null>(null);

  const url = liveUrl ?? preview.url;
  const gone =
    preview.status === "DESTROYED" || preview.status === "DESTROYING";
  const stoppable = !gone && preview.status !== "STOPPED";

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

  return (
    <>
      <Button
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
      {url && !gone ? (
        <Button asChild variant="outline">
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
      {gone ? null : (
        <Button
          variant="outline"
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
      {stoppable ? (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => setConfirm("stop")}
        >
          Stop
        </Button>
      ) : null}
      {gone ? null : (
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => setConfirm("destroy")}
        >
          Destroy
        </Button>
      )}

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

/** One service: its image and port, and whether it is up. */
function ServiceRow({ s }: { s: Service }): React.JSX.Element {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-b border-line py-2.5">
      <span className="truncate font-semibold">{s.name}</span>
      <Status status={s.status} kind="service" />
      <span className="truncate text-sm text-mid">
        {s.image ?? "Built from source"}
      </span>
      <span className="text-right text-sm text-mid">
        {s.ports.length > 0
          ? `port${s.ports.length > 1 ? "s" : ""} ${s.ports.join(", ")}`
          : ""}
      </span>
      {s.restartCount > 0 ? (
        <span className="col-span-2 text-sm">
          Restarted {s.restartCount}{" "}
          {s.restartCount === 1 ? "time" : "times"}
        </span>
      ) : null}
    </li>
  );
}

/** What auto-stop will do, in words. */
function autoStopLine(preview: PreviewDetail): string {
  if (preview.isPinned) return "Off while pinned";
  const after = `After ${preview.autoStopMinutes} idle minutes`;
  const departure = departureFor(preview);
  return departure?.kind === "stop"
    ? `${after}, next ${absoluteTime(new Date(departure.at).toISOString())}`
    : after;
}

/** The preview's address and schedule. */
function PreviewFacts({
  preview,
  url,
}: {
  preview: PreviewDetail;
  url: string | null;
}): React.JSX.Element {
  return (
    <Facts>
      <Fact label="Address">
        {url ?? "Assigned once it is running"}
      </Fact>
      <Fact label="Auto-stop">{autoStopLine(preview)}</Fact>
      {preview.expiresAt ? (
        <Fact label="Teardown">{absoluteTime(preview.expiresAt)}</Fact>
      ) : null}
      <Fact label="Last activity">{relativeTime(preview.lastActivityAt)}</Fact>
      <Fact label="Created">{absoluteTime(preview.createdAt)}</Fact>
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
    return <LoadingRows rows={3} label={`Loading ${what}`} className="border-t-0" />;
  }
  if (query.data.data.length === 0) {
    return <EmptyState {...empty} className="border-t-0" />;
  }
  return <div className="pt-3">{children}</div>;
}

/**
 * The Preview detail page: status and actions, the preview's own strip of the
 * berth chart, its latest deployment with live output, its services, and its
 * history, reviewers, variables, and cost.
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

  return (
    <>
      <PageHeader
        parent={PARENT}
        title={pr ? <PreviewTitle {...pr} /> : preview.name}
        summary={
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <Status
              status={preview.status}
              kind="preview"
              className="font-semibold text-ink"
            />
            <Link
              href={`/projects/${preview.projectId}`}
              className="underline decoration-line underline-offset-4 hover:decoration-ink"
            >
              {preview.project.name}
            </Link>
            {preview.branch ? (
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {preview.branch}
                {pr ? ` into ${pr.baseRef}` : ""}
              </span>
            ) : null}
            {preview.commitSha ? (
              <span className="font-mono text-sm">
                {shortSha(preview.commitSha)}
              </span>
            ) : null}
            {pr ? <span>{pr.authorLogin}</span> : null}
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
        <BerthStrip preview={preview} deployments={history} />
      ) : null}

      <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0">
          <SectionHeader
            title="Latest deployment"
            actions={
              latest ? (
                <span className="text-mid">
                  {TRIGGER_LABEL[latest.trigger]}{" "}
                  {relativeTime(latest.queuedAt)}
                </span>
              ) : null
            }
          />
          {latest ? <DeploymentProgress deployment={latest} /> : null}
          {latest?.status === "FAILED" && latest.errorSummary ? (
            <p className="mt-5 max-w-prose border-l-4 border-oxide pl-3 [overflow-wrap:anywhere]">
              {latest.errorSummary}
            </p>
          ) : null}
          <div className="mt-5">
            <LogViewer
              deploymentId={latest?.id}
              active={latest ? isInFlight(latest.status) : false}
              heightClass="h-96 max-h-[60dvh]"
            />
          </div>
        </section>

        <aside className="grid content-start gap-10">
          <section>
            <h2 className="mb-3 text-lg font-bold">Services</h2>
            {preview.services.length > 0 ? (
              <ul className="border-t border-line">
                {preview.services.map((s) => (
                  <ServiceRow key={s.id} s={s} />
                ))}
              </ul>
            ) : (
              <p className="border-t border-line pt-2.5 text-mid">
                {preview.status === "DESTROYED"
                  ? "Removed when the preview was destroyed."
                  : "They appear with the first deployment."}
              </p>
            )}
          </section>
          <section>
            <h2 className="mb-3 text-lg font-bold">Details</h2>
            <PreviewFacts preview={preview} url={liveUrl ?? preview.url} />
          </section>
        </aside>
      </div>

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
              description: "People asked to review the pull request appear here.",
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
              description: "Add them on the project and every preview gets them.",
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
