# Shipyard marketing site

The landing page that fronts the [interactive demo](../docs/DEMO.md). A single
static HTML file: no framework, no runtime dependencies, no JavaScript.

```bash
DEMO_URL=https://your-demo.vercel.app node build.mjs   # → site/dist/
npx serve dist                                          # preview locally
```

`build.mjs` copies `index.html` into `dist/`, substitutes `__DEMO_URL__` with
`$DEMO_URL`, copies the fonts from `fonts/` into `dist/fonts/`, and copies the
screenshots from `docs/media/` into `dist/img/`. The screenshots are not
duplicated in this folder on purpose: the README uses the same files, and a
second copy would drift.

Link previews need an absolute image address. The build takes the site's own
address from `SITE_URL`, or from the production domain Vercel provides, and
leaves the path relative when it has neither.

## Deploying (Vercel)

Import the repo as a **second Vercel project**, separate from the demo:

| Setting | Value |
| --- | --- |
| Root Directory | `site` |
| Framework Preset | Other |
| Build Command | `node build.mjs` |
| Output Directory | `dist` |
| Install Command | leave blank (no dependencies) |

Add one environment variable so the call-to-action buttons point at the live
demo rather than falling back to the GitHub repo:

```
DEMO_URL = https://<your-demo-project>.vercel.app
```

Leave "Include files outside the root directory" **on** — the build reads
`docs/media/`.

With a custom domain, put this project on the apex (`shipyard.dev`) and the
demo on a subdomain (`demo.shipyard.dev`), then set `DEMO_URL` to the
subdomain.

## Editing

Everything is in `index.html`. The colors are the dashboard's two themes and
the status marks are its marks, so change them together with
`apps/web/src/app/globals.css` and `apps/web/src/components/status.tsx`.

The chart in the first screen is drawn to scale, twice. The top row is a day
from 9 AM to 5 PM and the rows under it are the first 92 seconds of that day,
enlarged, with one lane per service. `--at` and `--w` are a stretch's start and
length as a percentage of the axis it sits on: for the day, minutes since 9 AM
divided by 480; for the lanes, seconds. The lanes follow what
`packages/deploy-engine/src/orchestrator.ts` does, which is one service at a
time: get its image, start it, wait for its health check.

The opening is CSS only and plays once. The day's line stops at 9:12 while the
92 seconds fill in, then runs on. With reduced motion the finished chart shows
straight away.

The page follows the visitor's light or dark setting, and so do the
screenshots: each one in `docs/media/` that the page uses has a `-dark` twin.

The fonts are the Latin files `next/font` builds for the dashboard, Archivo and
Chivo Mono. Their license is in [`fonts/OFL.txt`](fonts/OFL.txt).

The load figures come from
[`tools/loadtest/RESULTS.md`](../tools/loadtest/RESULTS.md), and the review
findings are what the offline provider reports on
`services/reviewbot/fixtures/demo-pr.diff`. Update them together.
