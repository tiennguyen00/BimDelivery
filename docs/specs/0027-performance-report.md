# 0027 · Performance report: one click to measure the live site

**Status**: Accepted
**Date**: 2026-12-17
**Authorized by**: tiennguyen00
**Scope feature**: 12, Performance & image handling (`docs/scope/scope.md`): this measures its "Done when"

## Why

Nothing measured the site's speed, so a slowdown went unseen and an improvement could not be proven. The report is for the developer. A plain language page for the client or the SEO team was offered and not asked for.

## Decision

A **Performance report** workflow in GitHub Actions, started by hand. It measures the live site with Lighthouse and writes the report on the run's own page.

1. **What it measures**: one page of each kind (9, listed in `perf/src/pages.ts`), on a phone and on a desktop, three times each. Each number is the middle one of the three.
2. **What it shows**: LCP, CLS, TBT, and Lighthouse's score, a pass or fail against the targets (2.5 s, 0.1, 200 ms), and the change since the last report that finished. A change too small to tell from chance is left out; the margins come from two reports of the unchanged site (`COLUMNS` in `perf/src/report.ts`). The full Lighthouse report of each page is attached for 90 days.
3. **It never blocks**: it does not run on a deploy, and a slow page leaves the run green. Only a page that could not be measured turns it red.
4. **Real throttling**: Lighthouse slows the connection down for real (`throttlingMethod: 'devtools'`). Its default loads at full speed and calculates the slow result, and on this site that answer flips: the blog post's LCP read as 1.0 s or 3.2 s with no change between runs, against 3.1 s six times out of six when throttled. The cost: the numbers are higher than PageSpeed Insights, which uses the default, so the two are not comparable.
5. **Not counted as visits**: the hits to Google Analytics 4 and Cloudflare Web Analytics are blocked. Their scripts still load, because visitors wait for them.

It lives in its own workspace package, `perf/`, so neither the site's install nor its deploy carries Lighthouse. It needs no secret.

## Approaches considered

- **GitHub Actions and Lighthouse** (chosen): free on this public repository, one click, the same setup as the other workflows. Only people with write access can click it, and the report page is public.
- **PageSpeed Insights by hand**: nothing to build, but one page at a time and no history.
- **A local command only**: the numbers move with whatever else the computer is doing. It still works for a quick look: `pnpm --filter bim-delivery-perf run measure phone`, then `run report`.
- **Paid monitoring**: more than a site this size needs.

## Limits

- These are simulated visits. Google ranks by real ones.
- INP, the third Core Web Vital, needs a real visitor's taps. TBT stands in for it.
- The project and the blog post it measures are fixed paths. If an editor renames or deletes one, the report says so and the path is changed in `perf/src/pages.ts`.
