import Link from "next/link";
import * as React from "react";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

/** Shown for any address that isn't a page. */
export default function NotFound(): React.JSX.Element {
  return (
    <main className="px-4 py-3.5 md:px-8">
      <Logo />
      <h1 className="mt-16 text-xl font-bold tracking-tight [font-stretch:108%]">
        There is no page here
      </h1>
      <p className="mb-5 mt-1.5 max-w-prose text-mid">
        The address may be mistyped, or the preview it pointed to is gone.
      </p>
      <Button asChild>
        <Link href="/">Go to the overview</Link>
      </Button>
    </main>
  );
}
