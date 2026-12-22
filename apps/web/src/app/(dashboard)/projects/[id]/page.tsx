"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import * as React from "react";

import { BerthChart, BerthKey, RangeSwitch } from "@/components/berth-chart";
import { Fact, Facts } from "@/components/facts";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { rangeFor } from "@/lib/berth";
import { useDeployments, usePreviews, useProject } from "@/lib/hooks";
import { frameworkLabel } from "@/lib/labels";
import { absoluteTime } from "@/lib/time";

import { EnvManager } from "./_components/env-manager";
import { SeedManager } from "./_components/seed-manager";
import { DeploySettings, ProjectRemoval } from "./_components/settings-form";

import type { Project } from "@/lib/api-types";
import type { RangeKey } from "@/lib/berth";

const PARENT = { href: "/projects", label: "All projects" };

/** The Previews tab: the berth chart for this project, and its repository. */
function PreviewsTab({ project }: { project: Project }): React.JSX.Element {
  const [range, setRange] = React.useState<RangeKey>("2w");
  const previews = usePreviews({ projectId: project.id, limit: 100 });
  const deployments = useDeployments({ limit: 100 });
  const items = previews.data?.data ?? [];
  const ready =
    previews.data !== undefined &&
    (deployments.data !== undefined || deployments.error !== undefined);

  return (
    <div className="pt-6">
      {previews.error && !previews.data ? (
        <ErrorState
          title="Couldn't load previews"
          description={previews.error.message}
          onRetry={() => void previews.mutate()}
        />
      ) : !ready ? (
        <LoadingRows label="Loading previews" />
      ) : items.length === 0 ? (
        <EmptyState
          title="No previews yet"
          description="Open a pull request in this repository and its preview appears here."
        />
      ) : (
        <>
          <div className="mb-2 flex justify-end">
            <RangeSwitch value={range} onChange={setRange} />
          </div>
          <BerthChart
            previews={items}
            deployments={deployments.data?.data ?? []}
            range={rangeFor(range)}
            showProjects={false}
          />
          <BerthKey />
        </>
      )}

      <section className="mt-12 max-w-2xl">
        <SectionHeader title="Repository" />
        <Facts>
          <Fact label="Name">{project.repoFullName}</Fact>
          <Fact label="Default branch">{project.defaultBranch}</Fact>
          <Fact label="Framework">{frameworkLabel(project.framework)}</Fact>
          <Fact label="Root directory">
            {[".", "/", ""].includes(project.rootDirectory ?? "")
              ? "Top of the repository"
              : project.rootDirectory}
          </Fact>
          <Fact label="Connected">{absoluteTime(project.createdAt)}</Fact>
        </Facts>
      </section>
    </div>
  );
}

/**
 * The Project detail page: its previews on the berth chart, its environment
 * variables, its seed templates, and its settings.
 */
export default function ProjectDetailPage(): React.JSX.Element {
  const params = useParams<{ id: string }>();
  const { data: project, error, isLoading, mutate } = useProject(params.id);

  if (error && !project) {
    return (
      <>
        <PageHeader title="Project" parent={PARENT} />
        <ErrorState
          title="Couldn't load this project"
          description={error.message}
          onRetry={() => void mutate()}
        />
      </>
    );
  }
  if (isLoading || !project) {
    return (
      <>
        <PageHeader title="Project" parent={PARENT} />
        <LoadingRows label="Loading project" />
      </>
    );
  }

  const refresh = (): void => void mutate();
  const onGithub = project.provider.toLowerCase() === "github";

  return (
    <>
      <PageHeader
        parent={PARENT}
        title={project.name}
        summary={
          <>
            {project.repoFullName}
            {project.isArchived ? " (archived, no new previews)" : ""}
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/previews?projectId=${project.id}`}>
                List previews
              </Link>
            </Button>
            {onGithub ? (
              <Button asChild variant="outline">
                <a
                  href={`https://github.com/${project.repoFullName}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open on GitHub
                  <ExternalLink aria-hidden />
                  <span className="sr-only">(new tab)</span>
                </a>
              </Button>
            ) : null}
          </>
        }
      />

      <Tabs defaultValue="previews">
        <TabsList>
          <TabsTrigger value="previews">Previews</TabsTrigger>
          <TabsTrigger value="env">Environment variables</TabsTrigger>
          <TabsTrigger value="seeds">Seed templates</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
        <TabsContent value="previews">
          <PreviewsTab project={project} />
        </TabsContent>
        <TabsContent value="env" className="pt-6">
          <EnvManager projectId={project.id} />
        </TabsContent>
        <TabsContent value="seeds" className="pt-6">
          <SeedManager projectId={project.id} />
        </TabsContent>
        <TabsContent value="settings" className="grid gap-14 pt-6">
          <DeploySettings project={project} onSaved={refresh} />
          <ProjectRemoval project={project} onChanged={refresh} />
        </TabsContent>
      </Tabs>
    </>
  );
}
