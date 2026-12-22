"use client";

import * as React from "react";

/**
 * The current time, kept fresh: every second while something on screen is
 * counting, and twice a minute otherwise.
 *
 * @param ticking - Whether something is counting in seconds.
 */
export function useNow(ticking: boolean): number {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = window.setInterval(
      () => setNow(Date.now()),
      ticking ? 1_000 : 30_000,
    );
    return () => window.clearInterval(id);
  }, [ticking]);
  return now;
}
