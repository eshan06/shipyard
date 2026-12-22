import * as React from "react";

import { LoadingRows } from "@/components/states";
import { Skeleton } from "@/components/ui/skeleton";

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
    <>
      <Skeleton className="mb-12 mt-1 h-6 w-44" />
      <LoadingRows rows={8} />
    </>
  );
}
