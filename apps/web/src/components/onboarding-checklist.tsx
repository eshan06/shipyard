"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { SectionHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { ANALYTICS_EVENTS, trackEvent } from "@/lib/analytics";
import {
  useMe,
  usePreviews,
  useProjectEnv,
  useProjects,
  useTeamTokens,
} from "@/lib/hooks";
import {
  computeOnboardingSteps,
  onboardingProgress,
  type OnboardingStep,
} from "@/lib/onboarding";
import { cn } from "@/lib/utils";

/** localStorage key: the checklist was permanently dismissed. */
const DISMISS_KEY = "shipyard.onboarding.dismissed";

/** A single checklist row: ticked off, or with a link to do it. */
function StepRow({ step }: { step: OnboardingStep }): React.JSX.Element {
  return (
    <li className="grid grid-cols-[20px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-b border-line py-3 sm:grid-cols-[20px_minmax(0,1fr)_auto]">
      <span
        aria-hidden
        className="grid size-5 place-items-center self-start border border-ink sm:self-center"
      >
        {step.done ? <Check className="size-4" /> : null}
      </span>
      <div>
        <p className={cn("font-semibold", step.done && "text-mid")}>
          {step.title}
          {step.done ? <span className="sr-only">, done</span> : null}
        </p>
        <p className="text-mid">{step.description}</p>
      </div>
      {!step.done ? (
        <Button
          asChild
          variant="outline"
          className="justify-self-start max-sm:col-start-2"
        >
          <Link href={step.href}>{step.cta}</Link>
        </Button>
      ) : null}
    </li>
  );
}

/**
 * First-run onboarding checklist shown on the Overview page while it is empty. Derives each step's
 * completion from live account data (projects, previews, secrets, API tokens),
 * shows progress, and can be permanently dismissed. Renders nothing once every
 * step is complete or after dismissal, so it never nags established teams.
 */
export function OnboardingChecklist(): React.JSX.Element | null {
  const [mounted, setMounted] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      /* localStorage unavailable (private mode) — show the checklist */
    }
  }, []);

  const me = useMe();
  const projects = useProjects();
  const previews = usePreviews({ limit: 1 });
  const teamId = me.data?.memberships[0]?.teamId ?? null;
  const firstProjectId = projects.data?.data[0]?.id ?? null;
  const tokens = useTeamTokens(teamId);
  const projectEnv = useProjectEnv(firstProjectId);

  const steps = computeOnboardingSteps({
    hasProject: (projects.data?.data.length ?? 0) > 0,
    hasPreview: (previews.data?.data.length ?? 0) > 0,
    hasSecret: (projectEnv.data?.data.length ?? 0) > 0,
    hasToken: (tokens.data?.data.length ?? 0) > 0,
    firstProjectId,
  });
  const progress = onboardingProgress(steps);

  // Every contributing signal must have SETTLED before we trust completion: the
  // token/env queries only begin once me/projects resolve (null SWR keys until
  // then), so a step can read "not done" merely because its query is still in
  // flight. Treat a skipped (null-key) or errored query as settled.
  const previewsSettled =
    previews.data !== undefined || previews.error !== undefined;
  const tokensSettled =
    teamId === null || tokens.data !== undefined || tokens.error !== undefined;
  const envSettled =
    firstProjectId === null ||
    projectEnv.data !== undefined ||
    projectEnv.error !== undefined;
  const dataReady =
    Boolean(me.data) &&
    Boolean(projects.data) &&
    previewsSettled &&
    tokensSettled &&
    envSettled;

  // Emit onboarding analytics only for GENUINE in-session transitions. We
  // snapshot the starting state once every signal has settled — so an
  // already-onboarded team (on any device) emits no historical events — then
  // fire step/completed events as steps flip to done during this session.
  const doneSnapshot = React.useRef<Set<string> | null>(null);
  const completedFired = React.useRef(false);
  const doneKey = steps
    .filter((s) => s.done)
    .map((s) => s.key)
    .join(",");
  React.useEffect(() => {
    if (!mounted || !dataReady) return;
    const done = new Set(steps.filter((s) => s.done).map((s) => s.key));

    // Capture the baseline exactly once, after all signals have settled.
    if (doneSnapshot.current === null) {
      doneSnapshot.current = done;
      if (progress.complete) completedFired.current = true; // already onboarded
      return;
    }

    for (const key of done) {
      if (!doneSnapshot.current.has(key)) {
        trackEvent(ANALYTICS_EVENTS.onboardingStepCompleted, { step: key });
      }
    }
    doneSnapshot.current = done;

    if (progress.complete && !completedFired.current) {
      completedFired.current = true;
      trackEvent(ANALYTICS_EVENTS.onboardingCompleted, { steps: progress.total });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, dataReady, doneKey]);

  const dismiss = (): void => {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
    setDismissed(true);
    trackEvent(ANALYTICS_EVENTS.onboardingDismissed, {
      done: progress.done,
      total: progress.total,
    });
  };

  // Avoid hydration flicker / nagging: render nothing until mounted, while the
  // first signals load, once dismissed, or once fully complete.
  if (!mounted || dismissed) return null;
  if (!dataReady) return null;
  if (progress.complete) return null;

  return (
    <section className="mt-12 max-w-3xl">
      <SectionHeader
        title="Set up Shipyard"
        description={`${progress.done} of ${progress.total} steps done.`}
        actions={
          <Button variant="quiet" onClick={dismiss}>
            Hide this list
          </Button>
        }
      />
      <ul className="border-t border-ink">
        {steps.map((step) => (
          <StepRow key={step.key} step={step} />
        ))}
      </ul>
    </section>
  );
}
