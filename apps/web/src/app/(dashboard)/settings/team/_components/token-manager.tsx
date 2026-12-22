"use client";

import * as React from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { SectionHeader } from "@/components/page-header";
import { EmptyState, ErrorState, LoadingRows } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { ANALYTICS_EVENTS, trackEvent } from "@/lib/analytics";
import { api, ApiError } from "@/lib/api";
import { useTeamTokens } from "@/lib/hooks";
import { absoluteTime, relativeTime } from "@/lib/time";

import type { ApiToken } from "@/lib/api-types";

/** Report a failed request, with the API's reason when it gave one. */
function reportError(title: string, err: unknown): void {
  toast.error(title, {
    description: err instanceof ApiError ? err.message : undefined,
  });
}

/**
 * The create-token dialog. Collects a name and optional expiry, creates the
 * token, then swaps to a one-time reveal of the raw secret, which it says will
 * not be shown again.
 */
function CreateTokenDialog({
  teamId,
  open,
  onOpenChange,
  onCreated,
}: {
  teamId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}): React.JSX.Element {
  const [name, setName] = React.useState("");
  const [expiresAt, setExpiresAt] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  // The raw token, held only in local state for a single reveal, never refetched.
  const [rawToken, setRawToken] = React.useState<string | null>(null);

  // Reset the form/reveal whenever the dialog opens, and drop the secret from
  // memory as soon as it closes.
  React.useEffect(() => {
    setName("");
    setExpiresAt("");
    setRawToken(null);
    setBusy(false);
  }, [open]);

  const canSubmit = name.trim().length > 0 && !busy;

  const onSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    try {
      const result = await api.createTeamToken(teamId, {
        name: name.trim(),
        // Send an ISO string only when an expiry was chosen.
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      });
      setRawToken(result.token);
      onCreated();
      trackEvent(ANALYTICS_EVENTS.apiTokenCreated, { teamId });
    } catch (err) {
      reportError("Couldn't create the token", err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (busy ? null : onOpenChange(o))}>
      <DialogContent
        // A stray click must not lose a secret that can't be shown again.
        onInteractOutside={(e) => {
          if (rawToken !== null) e.preventDefault();
        }}
      >
        {rawToken === null ? (
          <>
            <DialogHeader
              title="Create an API token"
              description="Scripts and CI use it to act for this team."
            />
            <form className="grid gap-5" onSubmit={(e) => void onSubmit(e)}>
              <Field
                label="Name"
                htmlFor="token-name"
                hint="Say where it's used, so you know what breaks if you revoke it."
              >
                <Input
                  id="token-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="CI pipeline"
                  autoComplete="off"
                  spellCheck={false}
                  aria-describedby="token-name-note"
                />
              </Field>
              <Field
                label="Expires"
                htmlFor="token-expiry"
                hint="Leave this empty for a token that doesn't expire."
              >
                <Input
                  id="token-expiry"
                  type="date"
                  value={expiresAt}
                  min={new Date(Date.now() + 86_400_000)
                    .toISOString()
                    .slice(0, 10)}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  aria-describedby="token-expiry-note"
                />
              </Field>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={busy}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={!canSubmit}>
                  Create token
                </Button>
              </DialogFooter>
            </form>
          </>
        ) : (
          <>
            <DialogHeader
              title="Copy your token now"
              description="Shipyard doesn't keep a copy, so this is the only time you'll see it."
            />
            <Field label="Token" htmlFor="token-value">
              <div className="flex gap-2">
                <Input
                  id="token-value"
                  readOnly
                  value={rawToken}
                  className="font-mono"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <CopyButton
                  value={rawToken}
                  what="token"
                  showLabel
                  size="default"
                  variant="primary"
                />
              </div>
            </Field>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** When a token expires, or that it already has. */
function Expiry({ token }: { token: ApiToken }): React.JSX.Element {
  if (token.expiresAt == null) return <>Never</>;
  const expired = new Date(token.expiresAt).getTime() < Date.now();
  return expired ? (
    <span className="text-oxide">Expired {absoluteTime(token.expiresAt)}</span>
  ) : (
    <>{absoluteTime(token.expiresAt)}</>
  );
}

/**
 * API tokens for a team. Lists tokens (safe metadata only) and, for ADMIN/OWNER
 * roles, creates them (showing the raw secret exactly once) and revokes them.
 */
export function TokenManager({
  teamId,
  canManageTokens,
}: {
  teamId: string;
  canManageTokens: boolean;
}): React.JSX.Element {
  const tokens = useTeamTokens(teamId);
  const items = tokens.data?.data ?? [];
  const [createOpen, setCreateOpen] = React.useState(false);
  const [revoking, setRevoking] = React.useState<ApiToken | null>(null);

  const handleRevoke = async (): Promise<void> => {
    if (!revoking) return;
    try {
      await api.revokeTeamToken(teamId, revoking.id);
      trackEvent(ANALYTICS_EVENTS.apiTokenRevoked, { teamId });
      toast.success(`Revoked ${revoking.name}`);
      void tokens.mutate();
    } catch (err) {
      reportError(`Couldn't revoke ${revoking.name}`, err);
      throw err;
    }
  };

  return (
    <section>
      <SectionHeader
        title="API tokens"
        description={
          canManageTokens
            ? "Scripts and CI use these to act for this team."
            : "Scripts and CI use these to act for this team. Only owners and admins can change them."
        }
        actions={
          canManageTokens ? (
            <Button onClick={() => setCreateOpen(true)}>Create token</Button>
          ) : null
        }
      />

      {tokens.error && !tokens.data ? (
        <ErrorState
          title="Couldn't load API tokens"
          description={tokens.error.message}
          onRetry={() => void tokens.mutate()}
        />
      ) : tokens.isLoading ? (
        <LoadingRows rows={3} label="Loading API tokens" />
      ) : items.length === 0 ? (
        <EmptyState
          title="No tokens yet"
          description="Create one to deploy from CI or use the command line."
        />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th className="max-md:hidden">Starts with</Th>
              <Th>Last used</Th>
              <Th className="max-sm:hidden">Expires</Th>
              {canManageTokens ? (
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {items.map((token) => (
              <Tr key={token.id}>
                <Td className="font-medium">{token.name}</Td>
                <Td className="font-mono text-sm max-md:hidden">
                  {token.prefix}
                </Td>
                <Td>
                  {token.lastUsedAt ? relativeTime(token.lastUsedAt) : "Never"}
                </Td>
                <Td className="max-sm:hidden">
                  <Expiry token={token} />
                </Td>
                {canManageTokens ? (
                  <Td className="w-px text-right">
                    <Button
                      variant="quiet"
                      size="sm"
                      className="text-oxide"
                      aria-label={`Revoke ${token.name}`}
                      onClick={() => setRevoking(token)}
                    >
                      Revoke
                    </Button>
                  </Td>
                ) : null}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}

      <CreateTokenDialog
        teamId={teamId}
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => void tokens.mutate()}
      />
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(o) => (o ? null : setRevoking(null))}
        title={`Revoke ${revoking?.name ?? "this token"}?`}
        description="Anything using it loses access straight away. This can't be undone."
        confirmLabel="Revoke token"
        destructive
        onConfirm={handleRevoke}
      />
    </section>
  );
}
