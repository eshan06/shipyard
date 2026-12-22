"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { DeploymentProgress } from "@/components/deployment-progress";
import { Fact, Facts } from "@/components/facts";
import { LogViewer } from "@/components/log-viewer";
import { PageHeader } from "@/components/page-header";
import { PreviewTitle } from "@/components/preview-name";
import { ErrorState, LoadingRows } from "@/components/states";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { isInFlight } from "@/lib/berth";
import { useDeployment, usePreview } from "@/lib/hooks";
import { TRIGGER_LABEL } from "@/lib/labels";
import { absoluteTime } from "@/lib/time";
import { formatDuration, shortSha } from "@/lib/utils";

const PARENT = { href: "/deployments", label: "All deployments" };

/**
 * The Deployment detail page: what was deployed and how it went, its live log,
 * and the build's facts. Polls while the deployment is in flight.
 */
export default function DeploymentDetailPage(): React.JSX.Element {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [confirmCancel, setConfirmCancel] = React.useState(false);

  const { data: deployment, error, isLoading, mutate } = useDeployment(id);
  const preview = usePreview(deployment?.previewId ?? null);

  if (error && !deployment) {
    return (
      <>
        <PageHeader title="Deployment" parent={PARENT} />
        <ErrorState
          title="Couldn't load this deployment"
          description={error.message}
          onRetry={() => void mutate()}
        />
      </>
    );
  }
  if (isLoading || !deployment) {
    return (
      <>
        <PageHeader title="Deployment" parent={PARENT} />
        <LoadingRows label="Loading deployment" />
      </>
    );
  }

  const cancel = async (): Promise<void> => {
    try {
      await api.cancelDeployment(deployment.id);
      toast.success("Deployment cancelled");
      void mutate();
    } catch (err) {
      toast.error("Couldn't cancel the deployment", {
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  const active = isInFlight(deployment.status);
  const { build } = deployment;
  const pr = preview.data?.pullRequest;
  const name = deployment.preview?.name ?? deployment.preview?.slug;
  const reason = deployment.errorSummary ?? build?.errorSummary;

  return (
    <>
      <PageHeader
        parent={PARENT}
        title={pr ? <PreviewTitle {...pr} /> : (name ?? "Deployment")}
        summary={
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <Status
              status={deployment.status}
              kind="deployment"
              className="font-semibold text-ink"
            />
            <span className="font-mono text-sm">
              {shortSha(deployment.commitSha)}
            </span>
            <span>{TRIGGER_LABEL[deployment.trigger]}</span>
            <time dateTime={deployment.queuedAt}>
              {absoluteTime(deployment.queuedAt)}
            </time>
          </div>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/previews/${deployment.previewId}`}>
                View preview
              </Link>
            </Button>
            {active ? (
              <Button variant="danger" onClick={() => setConfirmCancel(true)}>
                Cancel deployment
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <DeploymentProgress deployment={deployment} />
          {reason ? (
            <p
              role="alert"
              className="mt-5 max-w-prose border-l-4 border-oxide pl-3 [overflow-wrap:anywhere]"
            >
              {reason}
            </p>
          ) : null}
          <div className="mt-5">
            <LogViewer
              deploymentId={deployment.id}
              active={active}
              heightClass="h-[32rem] max-h-[70dvh]"
            />
          </div>
        </div>

        <aside className="grid content-start gap-10">
          <section>
            <h2 className="mb-3 text-lg font-bold">Timing</h2>
            <Facts>
              <Fact label="Queued">{absoluteTime(deployment.queuedAt)}</Fact>
              <Fact label="Started">
                {deployment.startedAt
                  ? absoluteTime(deployment.startedAt)
                  : "Not yet"}
              </Fact>
              <Fact label="Finished">
                {deployment.finishedAt
                  ? absoluteTime(deployment.finishedAt)
                  : "Not yet"}
              </Fact>
              {deployment.durationMs != null ? (
                <Fact label="Took">
                  {formatDuration(deployment.durationMs)}
                </Fact>
              ) : null}
            </Facts>
          </section>
          {build ? (
            <section>
              <h2 className="mb-3 text-lg font-bold">Build</h2>
              <Facts>
                <Fact label="Result">
                  <Status status={build.status} kind="build" />
                </Fact>
                {build.imageTag ? (
                  <Fact label="Image">
                    {build.imageTag}
                  </Fact>
                ) : null}
                <Fact label="Cache">
                  {build.cacheHit ? "Used cached layers" : "Not used"}
                </Fact>
                {build.exitCode != null ? (
                  <Fact label="Exit code">
                    {build.exitCode}
                  </Fact>
                ) : null}
              </Facts>
            </section>
          ) : null}
        </aside>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="Cancel this deployment?"
        description="The build stops where it is. You can redeploy the preview afterwards."
        confirmLabel="Cancel deployment"
        destructive
        onConfirm={cancel}
      />
    </>
  );
}
