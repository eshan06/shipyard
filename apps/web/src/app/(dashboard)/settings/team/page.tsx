"use client";

import * as React from "react";

import { CopyButton } from "@/components/copy-button";
import { Fact, Facts } from "@/components/facts";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
import { Select } from "@/components/ui/select";
import { useMe } from "@/lib/hooks";
import { ROLE_LABEL } from "@/lib/labels";
import { absoluteTime } from "@/lib/time";
import { formatUsd } from "@/lib/utils";

import { TokenManager } from "./_components/token-manager";
import { canManage, useActiveTeam } from "./_components/use-active-team";

/**
 * Team settings: the team's facts, who you are in it, and its API tokens. The
 * active team and the caller's role come from {@link useActiveTeam}.
 */
export default function TeamSettingsPage(): React.JSX.Element {
  const me = useMe();
  const {
    memberships,
    teamId,
    active,
    role,
    setTeamId,
    isLoading,
    error,
    refresh,
  } = useActiveTeam();
  const user = me.data?.user;
  const team = active?.team;

  return (
    <>
      <PageHeader
        title="Team settings"
        summary={team?.name}
        actions={
          memberships.length > 1 && teamId ? (
            <Select
              label="Team"
              value={teamId}
              options={memberships.map((m) => ({
                value: m.teamId,
                label: m.team?.name ?? m.teamId,
              }))}
              onChange={setTeamId}
            />
          ) : null
        }
      />

      {error && memberships.length === 0 ? (
        <ErrorState
          title="Couldn't load your teams"
          description={error.message}
          onRetry={refresh}
        />
      ) : isLoading ? (
        <LoadingRows label="Loading team" />
      ) : !team || !teamId ? (
        <EmptyState
          title="You aren't in a team"
          description="Ask a team owner to add you, then reload this page."
        />
      ) : (
        <div className="grid gap-12">
          <div className="grid gap-x-16 gap-y-10 lg:grid-cols-2">
            <section>
              <h2 className="mb-3 text-lg font-bold">Team</h2>
              <Facts>
                <Fact label="Monthly budget">
                  {team.budgetUsdMonthly != null
                    ? formatUsd(team.budgetUsdMonthly)
                    : "Not set"}
                </Fact>
                <Fact label="Short name">{team.slug}</Fact>
                <Fact label="Created">{absoluteTime(team.createdAt)}</Fact>
                <Fact label="Team ID">
                  <span className="flex items-center justify-between gap-3">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {team.id}
                    </span>
                    <CopyButton
                      value={team.id}
                      what="team ID"
                      className="-my-2 coarse:-my-3"
                    />
                  </span>
                </Fact>
              </Facts>
            </section>
            {user ? (
              <section>
                <h2 className="mb-3 text-lg font-bold">You</h2>
                <Facts>
                  {user.name ? <Fact label="Name">{user.name}</Fact> : null}
                  <Fact label="Email">{user.email}</Fact>
                  {user.githubLogin ? (
                    <Fact label="GitHub">{user.githubLogin}</Fact>
                  ) : null}
                  {role ? <Fact label="Role">{ROLE_LABEL[role]}</Fact> : null}
                </Facts>
              </section>
            ) : null}
          </div>
          <TokenManager teamId={teamId} canManageTokens={canManage(role)} />
        </div>
      )}
    </>
  );
}
