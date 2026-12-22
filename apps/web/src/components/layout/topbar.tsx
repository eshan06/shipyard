"use client";

import { Bell, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import { mutate } from "swr";

import { useCommandPalette } from "@/components/command-palette";
import { NAV_ITEMS, isNavActive } from "@/components/layout/nav";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ANALYTICS_EVENTS, flushAnalytics, trackEvent } from "@/lib/analytics";
import { api } from "@/lib/api";
import { useMe, useNotifications } from "@/lib/hooks";
import { relativeTime } from "@/lib/time";
import { cn } from "@/lib/utils";

import type { Notification } from "@/lib/api-types";

/** One notification. It links to what it is about when the API says so. */
function NotificationRow({ n }: { n: Notification }): React.JSX.Element {
  const body = (
    <>
      <span className={cn("block", n.readAt === null && "font-semibold")}>
        {n.title}
      </span>
      {n.body ? <span className="block text-sm">{n.body}</span> : null}
      <span className="block text-sm text-mid">
        {n.readAt === null ? "New, " : ""}
        {relativeTime(n.createdAt)}
      </span>
    </>
  );
  const row = "block px-4 py-2.5";
  // Only in-app paths: a notification is not a reason to leave the dashboard.
  return n.link?.startsWith("/") ? (
    <PopoverClose asChild>
      <Link href={n.link} className={cn(row, "-outline-offset-2 hover:bg-water")}>
        {body}
      </Link>
    </PopoverClose>
  ) : (
    <div className={row}>{body}</div>
  );
}

/** The notifications panel and its button, which shows the unread count. */
function Notifications(): React.JSX.Element {
  const notifs = useNotifications();
  const items = notifs.data?.data ?? [];
  const unread = items.filter((n) => n.readAt === null).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="quiet"
          size="icon"
          className={cn(unread > 0 && "w-auto gap-1.5 px-2")}
          aria-label={
            unread > 0 ? `Notifications, ${unread} new` : "Notifications"
          }
        >
          <Bell aria-hidden />
          {unread > 0 ? <span aria-hidden>{unread}</span> : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Notifications">
        <h2 className="border-b border-ink px-4 py-2.5 font-bold">
          Notifications
        </h2>
        {notifs.error ? (
          <p className="px-4 py-4">Couldn&apos;t load notifications.</p>
        ) : items.length === 0 ? (
          <p className="px-4 py-4 text-mid">
            {notifs.isLoading ? "Loading…" : "Nothing new."}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {items.slice(0, 8).map((n) => (
              <li key={n.id}>
                <NotificationRow n={n} />
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

/**
 * The top bar: name, primary navigation, search, notifications, theme, and
 * account. The navigation sits in the bar from `lg` up and folds into a menu
 * under it below that.
 */
export function Topbar(): React.JSX.Element {
  const pathname = usePathname();
  const router = useRouter();
  const cmd = useCommandPalette();
  const me = useMe();
  const [menuOpen, setMenuOpen] = React.useState(false);

  // Following a link closes the phone menu.
  React.useEffect(() => setMenuOpen(false), [pathname]);

  // Real active team from the current user's memberships (no fabricated data).
  const team = me.data?.memberships[0]?.team;
  const email = me.data?.user.email ?? "";
  const name = me.data?.user.name ?? email;

  const onSignOut = React.useCallback(async (): Promise<void> => {
    // Record + flush the event *before* the session cookie is cleared (the
    // telemetry route is auth-gated, so a buffered post-logout event would 401).
    trackEvent(ANALYTICS_EVENTS.signedOut);
    await flushAnalytics().catch(() => undefined);
    await api.logout().catch(() => undefined);
    // Clear the cached identity so no stale user leaks into the next session.
    await mutate("/me", undefined, { revalidate: false });
    router.replace("/login");
  }, [router]);

  return (
    <header className="border-b border-ink">
      <div className="mx-auto flex h-14 max-w-page items-center gap-1 px-4 md:px-8">
        <Link href="/" className="mr-3 flex h-11 items-center xl:mr-5">
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden h-full lg:flex">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full items-center border-b-[3px] px-2.5 pt-[3px] -outline-offset-4 xl:px-3",
                  active
                    ? "border-ink font-bold"
                    : "border-transparent text-mid hover:text-ink",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            onClick={cmd.open}
            aria-label="Search"
            aria-keyshortcuts="Control+K Meta+K"
            className="flex size-9 items-center justify-center gap-2 text-mid hover:bg-water hover:text-ink xl:mr-2 xl:w-52 xl:justify-start xl:border xl:border-mid xl:bg-surface xl:px-2.5 coarse:size-11 xl:coarse:w-52"
          >
            <Search aria-hidden className="size-4 shrink-0" />
            <span className="hidden xl:inline">Search</span>
            <span className="ml-auto hidden text-sm xl:inline">Ctrl K</span>
          </button>
          <Notifications />
          <ThemeToggle />
          <div className="hidden sm:block">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="quiet"
                  className="max-w-44 px-2"
                  aria-label={`Account, ${name}`}
                >
                  <span className="truncate">{name.split(" ")[0]}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <div className="border-b border-line px-3 py-2.5">
                  <p className="font-semibold">{name}</p>
                  {email && email !== name ? (
                    <p className="text-sm text-mid">{email}</p>
                  ) : null}
                  {team ? <p className="text-sm text-mid">{team.name}</p> : null}
                </div>
                <DropdownMenuItem onSelect={() => void onSignOut()}>
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Button
            variant="quiet"
            size="icon"
            className="lg:hidden"
            aria-label={menuOpen ? "Close menu" : "Menu"}
            aria-expanded={menuOpen}
            aria-controls="main-menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <X aria-hidden /> : <Menu aria-hidden />}
          </Button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="main-menu"
          aria-label="Main"
          className="border-t border-line bg-surface lg:hidden"
        >
          <ul className="divide-y divide-line">
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(item, pathname);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-12 items-center border-l-4 px-3 text-md -outline-offset-2 md:px-7",
                      active ? "border-ink font-bold" : "border-transparent",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            <li className="flex min-h-12 items-center justify-between gap-4 px-4 py-2 sm:hidden">
              <span className="min-w-0 truncate text-mid">
                {name}
                {team ? `, ${team.name}` : ""}
              </span>
              <Button variant="outline" onClick={() => void onSignOut()}>
                Sign out
              </Button>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
