/**
 * Plain-language labels for API enums that `@shipyard/core` ships no display
 * text for.
 *
 * @module
 */

import type {
  DeploymentTrigger,
  EnvScope,
  EnvTarget,
  MembershipRole,
  ReviewState,
  SeedKind,
} from "@shipyard/core";

/** What started a deployment. */
export const TRIGGER_LABEL: Record<DeploymentTrigger, string> = {
  PR_OPENED: "PR opened",
  PR_SYNC: "New push",
  MANUAL: "Manual",
  REDEPLOY: "Redeploy",
  ROLLBACK: "Rollback",
};

/** Where a reviewer stands. */
export const REVIEW_LABEL: Record<ReviewState, string> = {
  PENDING: "Not reviewed yet",
  COMMENTED: "Commented",
  APPROVED: "Approved",
  CHANGES_REQUESTED: "Changes requested",
  DISMISSED: "Review dismissed",
};

/** When a variable is available. */
export const ENV_TARGET_LABEL: Record<EnvTarget, string> = {
  BOTH: "Build and run time",
  BUILD: "Build only",
  RUNTIME: "Run time only",
};

/** Where a variable was set. */
export const ENV_SCOPE_LABEL: Record<EnvScope, string> = {
  PROJECT: "Project",
  PREVIEW: "This preview",
};

/** How a seed template fills a database. */
export const SEED_KIND_LABEL: Record<SeedKind, string> = {
  SQL: "SQL",
  SCRIPT: "Script",
  SNAPSHOT: "Snapshot",
};

/** A member's role in a team. */
export const ROLE_LABEL: Record<MembershipRole, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  MEMBER: "Member",
  VIEWER: "Viewer",
};

/** The frameworks Shipyard plans for, spelled the way each project spells it. */
const FRAMEWORK_LABEL: Record<string, string> = {
  next: "Next.js",
  nextjs: "Next.js",
  vite: "Vite",
  remix: "Remix",
  astro: "Astro",
  node: "Node.js",
  express: "Express",
  fastify: "Fastify",
};

/** A project's framework in words. The field is free-form, so others pass through. */
export function frameworkLabel(framework: string | null): string {
  if (!framework || framework === "unknown") return "Detected at build";
  return FRAMEWORK_LABEL[framework.toLowerCase()] ?? framework;
}
