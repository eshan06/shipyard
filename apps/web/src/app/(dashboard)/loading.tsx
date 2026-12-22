import * as React from "react";

import { LoadingRows } from "@/components/states";

/**
 * Route-segment loading UI for every dashboard page.
 *
 * Next renders this instantly when you navigate to a dashboard tab (while the
 * route compiles in dev or its data loads in prod), so a tab click feels
 * immediate instead of leaving the previous page frozen. Individual routes can
 * still override this with their own `loading.tsx`.
 */
export default function DashboardLoading(): React.JSX.Element {
  return (
    // Starts where a page's own rows do, under a title and a line of facts.
    <LoadingRows rows={8} className="mt-20" />
  );
}
