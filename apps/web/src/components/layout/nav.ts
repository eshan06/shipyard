/** A primary navigation entry. */
export interface NavItem {
  /** Visible label. */
  label: string;
  /** Route href. */
  href: string;
  /**
   * When true, the item is active only on an exact path match; when false
   * (default) it is active for the href and any sub-path (prefix match).
   */
  exact?: boolean;
}

/** The dashboard's primary navigation, in display order. */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Overview", href: "/", exact: true },
  { label: "Previews", href: "/previews" },
  { label: "Deployments", href: "/deployments" },
  { label: "Builds", href: "/builds" },
  { label: "Costs", href: "/costs" },
  { label: "Projects", href: "/projects" },
  { label: "Settings", href: "/settings/team" },
];

/**
 * Determine whether a nav item is active for the current pathname.
 *
 * @param item - The nav item.
 * @param pathname - The current pathname.
 * @returns `true` if the item should render as active.
 */
export function isNavActive(item: NavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
