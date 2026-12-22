"use client";

/**
 * Standalone **simulated preview** page.
 *
 * With the mock deploy driver there is no real server behind a preview's
 * fabricated `*.preview.*` URL, so the dashboard's "Open preview" button routes
 * here instead of to a dead host (see {@link previewOpenTarget}). It stands in
 * for the deployed app, says so plainly, and shows the address that would serve
 * the real one. It sits outside the dashboard layout, so it has no top bar.
 *
 * @module
 */

import Link from "next/link";
import { useParams } from "next/navigation";
import * as React from "react";

import { Fact, Facts } from "@/components/facts";
import { Logo } from "@/components/logo";
import { ErrorState, LoadingRows } from "@/components/states";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { usePreview } from "@/lib/hooks";
import { relativeTime } from "@/lib/time";
import { shortSha } from "@/lib/utils";

/** The page a visitor would land on, if there were an app here to serve. */
export default function SimulatedPreviewPage(): React.JSX.Element {
  const { id } = useParams<{ id: string }>();
  const { data: preview, error, isLoading } = usePreview(id);

  return (
    <>
      <header className="border-b border-ink">
        <div className="mx-auto flex min-h-14 max-w-4xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2 md:px-8">
          <Logo />
          <Button asChild variant="outline">
            <Link href={`/previews/${id}`}>Back to the dashboard</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12 md:px-8">
        {isLoading ? (
          <LoadingRows label="Loading preview" />
        ) : error || !preview ? (
          <ErrorState
            title="Couldn't find this preview"
            description="It may have been destroyed, or you may not have access to it."
          />
        ) : (
          <>
            <h1 className="text-balance text-xl font-bold tracking-tight [font-stretch:108%]">
              {preview.status === "RUNNING" || preview.status === "DEGRADED"
                ? `Your ${preview.project.name} preview would open here`
                : `This ${preview.project.name} preview isn't running`}
            </h1>
            <p className="mt-2 max-w-prose text-md text-mid">
              This is a simulation. Nothing is deployed behind it, so there is
              no app to show. With a real deploy driver, the address below
              serves your pull request.
            </p>

            <Facts className="mt-8">
              <Fact label="Address">
                {preview.url ?? "Assigned once it is running"}
              </Fact>
              {preview.pullRequest ? (
                <Fact label="Pull request">
                  {preview.pullRequest.number} {preview.pullRequest.title}
                </Fact>
              ) : null}
              {preview.branch ? (
                <Fact label="Branch">{preview.branch}</Fact>
              ) : null}
              <Fact label="Commit" mono>
                {shortSha(preview.commitSha)}
              </Fact>
              <Fact label="Status">
                <Status status={preview.status} kind="preview" />
              </Fact>
              <Fact label="Updated">{relativeTime(preview.updatedAt)}</Fact>
            </Facts>

            {preview.services.length > 0 ? (
              <section className="mt-10">
                <h2 className="mb-3 text-lg font-bold">Services</h2>
                <ul className="border-t border-line">
                  {preview.services.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between gap-4 border-b border-line py-2.5"
                    >
                      <span className="font-semibold">{s.name}</span>
                      <Status status={s.status} kind="service" />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </main>
    </>
  );
}
