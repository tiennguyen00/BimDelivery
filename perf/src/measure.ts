/**
 * Measures the live site with Lighthouse on one device (spec 0027):
 *
 *   node src/measure.ts phone
 *   node src/measure.ts desktop
 *
 * Writes `results/<device>.json` for the report, and one full Lighthouse
 * report per page in `results/<device>/` for finding causes.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { launch } from 'chrome-launcher';
import lighthouse, { desktopConfig } from 'lighthouse';
import { PAGES, SITE } from './pages.ts';
import { isDevice, type Device, type Metrics } from './results.ts';
import type { DeviceResults, PageResult } from './results.ts';

/** Single runs vary, so each number is the middle one of three. */
const RUNS = 3;

/**
 * Where Google Analytics 4 and Cloudflare Web Analytics send their hits.
 * Blocked so that a report is never counted as visits. Their scripts still
 * load: visitors wait for them, so their cost belongs in the numbers. A tag
 * the SEO team adds for another service needs its own pattern here.
 */
const ANALYTICS_HITS = ['*/g/collect*', '*/ccm/collect*', '*/cdn-cgi/rum*'];

/**
 * Lighthouse's desktop preset has no connection speed for `devtools`
 * throttling, which would leave it at the speed of the machine. This is the
 * preset's own 40 ms and 10 Mbps, adjusted the way Lighthouse adjusts its
 * phone numbers (its `DEVTOOLS_*_ADJUSTMENT_FACTOR` constants).
 */
const DESKTOP_THROTTLING = {
  rttMs: 40,
  throughputKbps: 10 * 1024,
  requestLatencyMs: 40 * 3.75,
  downloadThroughputKbps: 10 * 1024 * 0.9,
  uploadThroughputKbps: 10 * 1024 * 0.9,
  cpuSlowdownMultiplier: 1,
};

const RESULTS = path.resolve(import.meta.dirname, '../results');

type Run =
  | { readonly ok: true; readonly metrics: Metrics; readonly html: string }
  | { readonly ok: false; readonly problem: string };

type GoodRun = Extract<Run, { ok: true }>;

/**
 * Kept as finely as the report shows it, so a page never fails a target with
 * a number that reads as meeting it.
 */
const round = (value: number, digits: number): number =>
  Number(value.toFixed(digits));

const runOnce = async (url: string, device: Device): Promise<Run> => {
  // A new browser each time, so no run starts with the last one's cache.
  const chrome = await launch({ chromeFlags: ['--headless=new'] });
  try {
    const result = await lighthouse(
      url,
      {
        port: chrome.port,
        output: 'html',
        logLevel: 'error',
        onlyCategories: ['performance'],
        blockedUrlPatterns: ANALYTICS_HITS,
        // Really slow the connection down. The default loads at full speed
        // and calculates the rest, and its answer flips between runs: the
        // same blog post read as 1.0 s or 3.2 s (spec 0027).
        throttlingMethod: 'devtools',
        ...(device === 'desktop' && { throttling: DESKTOP_THROTTLING }),
      },
      device === 'desktop' ? desktopConfig : undefined,
    );
    if (!result) return { ok: false, problem: 'Lighthouse returned nothing' };

    const { lhr, report } = result;
    if (lhr.runtimeError) {
      return { ok: false, problem: lhr.runtimeError.message };
    }
    const lcp = lhr.audits['largest-contentful-paint']?.numericValue;
    const cls = lhr.audits['cumulative-layout-shift']?.numericValue;
    const tbt = lhr.audits['total-blocking-time']?.numericValue;
    const score = lhr.categories['performance']?.score;
    if (lcp == null || cls == null || tbt == null || score == null) {
      return { ok: false, problem: 'Lighthouse left out a measurement' };
    }
    return {
      ok: true,
      metrics: {
        lcp: round(lcp / 1000, 2) * 1000,
        cls: round(cls, 3),
        tbt: round(tbt, 0),
        score: round(score * 100, 0),
      },
      html: String(report),
    };
  } catch (error) {
    // One bad page must not cost the report on the others.
    const problem = error instanceof Error ? error.message : String(error);
    return { ok: false, problem };
  } finally {
    chrome.kill();
  }
};

const middle = <T>(items: readonly T[], by: (item: T) => number): T => {
  const sorted = items.toSorted((a, b) => by(a) - by(b));
  const item = sorted[Math.floor(sorted.length / 2)];
  if (item === undefined) throw new Error('No runs to take the middle of');
  return item;
};

const middleMetrics = (runs: readonly GoodRun[]): Metrics => ({
  lcp: middle(runs, (run) => run.metrics.lcp).metrics.lcp,
  cls: middle(runs, (run) => run.metrics.cls).metrics.cls,
  tbt: middle(runs, (run) => run.metrics.tbt).metrics.tbt,
  score: middle(runs, (run) => run.metrics.score).metrics.score,
});

const measurePage = async (
  page: (typeof PAGES)[number],
  device: Device,
): Promise<PageResult> => {
  const runs: Run[] = [];
  // One at a time: two pages loading together would slow each other down.
  for (let i = 0; i < RUNS; i += 1) {
    runs.push(await runOnce(SITE + page.path, device));
  }

  const good = runs.filter((run) => run.ok);
  if (good.length === 0) {
    const problem = runs.find((run) => !run.ok)?.problem ?? 'Unknown problem';
    return { ...page, ok: false, problem };
  }

  const file = `${page.name.toLowerCase().replaceAll(' ', '-')}.html`;
  const { html } = middle(good, (run) => run.metrics.lcp);
  await writeFile(path.join(RESULTS, device, file), html);
  return { ...page, ok: true, metrics: middleMetrics(good) };
};

const device = process.argv[2];
if (!isDevice(device)) {
  console.error('Usage: node src/measure.ts <phone|desktop>');
  process.exit(1);
}

await rm(path.join(RESULTS, device), { recursive: true, force: true });
await mkdir(path.join(RESULTS, device), { recursive: true });

const pages: PageResult[] = [];
for (const page of PAGES) {
  const result = await measurePage(page, device);
  pages.push(result);
  console.log(
    result.ok
      ? `${page.path}: LCP ${Math.round(result.metrics.lcp)} ms, score ${result.metrics.score}`
      : `${page.path}: ${result.problem}`,
  );
}

const { version } = (
  await import('lighthouse/package.json', { with: { type: 'json' } })
).default;
const results: DeviceResults = {
  device,
  measuredAt: new Date().toISOString(),
  lighthouse: version,
  pages,
};
await writeFile(
  path.join(RESULTS, `${device}.json`),
  `${JSON.stringify(results, null, 2)}\n`,
);
