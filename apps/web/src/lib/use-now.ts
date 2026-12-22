"use client";

import * as React from "react";

/**
 * The time now, rounded up to a whole second. Everything counting on a page
 * reads the same second, so a "now" line drawn twice is in the same place, and
 * rounding up keeps it from falling before something that has just happened.
 */
function thisSecond(): number {
  return Math.ceil(Date.now() / 1_000) * 1_000;
}

/**
 * The current time, kept fresh: every second while something on screen is
 * counting, and twice a minute otherwise.
 *
 * @param ticking - Whether something is counting in seconds.
 */
export function useNow(ticking: boolean): number {
  const [now, setNow] = React.useState(thisSecond);
  React.useEffect(() => {
    const every = ticking ? 1_000 : 30_000;
    let id = 0;
    // Aim for just after the turn of the second, so every counter ticks at once.
    const wait = (): void => {
      id = window.setTimeout(
        () => {
          setNow(thisSecond());
          wait();
        },
        every - (Date.now() % 1_000) + 5,
      );
    };
    wait();
    return () => window.clearTimeout(id);
  }, [ticking]);
  return now;
}
