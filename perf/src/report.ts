/**
 * Writes the performance report as Markdown (spec 0027):
 *
 *   node src/report.ts [results folder] [previous results folder]
 *
 * In GitHub Actions it goes to the run's page, elsewhere to the terminal.
 * It imports no package, so the workflow runs it without an install.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { SITE } from './pages.ts';
import { DEVICES } from './results.ts';
import type { Device, DeviceResults, Metrics, PageResult } from './results.ts';

type Column = {
  readonly key: keyof Metrics;
  readonly heading: string;
  readonly show: (value: number) => string;
  /** The most a page may reach and still pass. The score has no target. */
  readonly target?: number;
  /**
   * A smaller change than this is left out as chance. Two reports of the same
   * site, one after the other, differed by at most 100 ms (LCP), 0 (CLS),
   * 39 ms (TBT), and 1 point, so each margin is about twice that or more.
   */
  readonly noise: number;
};

const seconds = (ms: number): string => `${(ms / 1000).toFixed(2)} s`;

/**
 * LCP and CLS targets are Google's Core Web Vitals. The third vital, INP,
 * needs a real visitor's taps, so TBT stands in for it, as Google advises.
 */
const COLUMNS: readonly Column[] = [
  {
    key: 'lcp',
    heading: 'Main content visible (LCP)',
    show: seconds,
    target: 2500,
    noise: 200,
  },
  {
    key: 'cls',
    heading: 'Layout shift (CLS)',
    show: (value) => value.toFixed(3),
    target: 0.1,
    noise: 0.01,
  },
  {
    key: 'tbt',
    heading: 'Blocked from tapping (TBT)',
    show: (value) => `${value} ms`,
    target: 200,
    noise: 100,
  },
  { key: 'score', heading: 'Score', show: String, noise: 3 },
];

const TITLES: Readonly<Record<Device, string>> = {
  phone: 'Phone',
  desktop: 'Desktop',
};

const meets = (column: Column, value: number): boolean =>
  column.target === undefined || value <= column.target;

const passes = (page: PageResult): boolean =>
  page.ok && COLUMNS.every((column) => meets(column, page.metrics[column.key]));

const change = (column: Column, now: number, before: number): string => {
  const difference = now - before;
  if (Math.abs(difference) < column.noise) return '';
  const sign = difference > 0 ? '+' : '−';
  return ` (${sign}${column.show(Math.abs(difference))})`;
};

const cell = (column: Column, now: Metrics, before?: Metrics): string => {
  const value = now[column.key];
  const mark =
    column.target === undefined ? '' : meets(column, value) ? '✅ ' : '❌ ';
  const moved = before ? change(column, value, before[column.key]) : '';
  return `${mark}${column.show(value)}${moved}`;
};

/** Lighthouse's messages can hold line breaks and pipes, which end a row. */
const oneLine = (text: string): string =>
  text.replace(/\s+/g, ' ').replaceAll('|', '\\|');

const row = (page: PageResult, previous?: DeviceResults): string => {
  const link = `[${page.name}](${SITE}${page.path})`;
  if (!page.ok) {
    const blanks = COLUMNS.slice(1).map(() => '–');
    const problem = `⚠️ Could not be measured: ${oneLine(page.problem)}`;
    return `| ${[link, problem, ...blanks].join(' | ')} |`;
  }
  const last = previous?.pages.find(({ path }) => path === page.path);
  const before = last?.ok ? last.metrics : undefined;
  const cells = COLUMNS.map((column) => cell(column, page.metrics, before));
  return `| ${[link, ...cells].join(' | ')} |`;
};

const day = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'long',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));

const comparison = (now: DeviceResults, previous?: DeviceResults): string => {
  if (!previous) return 'There is no earlier report to compare with.';
  const tool =
    now.lighthouse === previous.lighthouse
      ? ''
      : ` Lighthouse went from ${previous.lighthouse} to ${now.lighthouse} in between, which can move the numbers by itself.`;
  return `Changes since the report of ${day(previous.measuredAt)} are in brackets.${tool}`;
};

const section = (now: DeviceResults, previous?: DeviceResults): string => {
  const passing = now.pages.filter(passes).length;
  const targets = COLUMNS.map(({ target, show }) =>
    target === undefined ? '–' : `_${show(target)} or less_`,
  );
  return [
    `## ${TITLES[now.device]}: ${passing} of ${now.pages.length} pages meet every target`,
    '',
    comparison(now, previous),
    '',
    `| Page | ${COLUMNS.map(({ heading }) => heading).join(' | ')} |`,
    `| --- | ${COLUMNS.map(() => '---').join(' | ')} |`,
    `| _Target_ | ${targets.join(' | ')} |`,
    ...now.pages.map((page) => row(page, previous)),
    '',
  ].join('\n');
};

/** Each device's file sits in the folder, or in its own artifact's folder. */
const read = (folder: string, device: Device): DeviceResults | undefined => {
  const file = [`${device}.json`, `perf-${device}/${device}.json`]
    .map((name) => path.join(folder, name))
    .find((name) => existsSync(name));
  return file === undefined
    ? undefined
    : (JSON.parse(readFileSync(file, 'utf8')) as DeviceResults);
};

const root = path.resolve(import.meta.dirname, '..');
const folder = process.argv[2] ?? path.join(root, 'results');
const previousFolder = process.argv[3] ?? path.join(root, 'previous');

const results = DEVICES.flatMap((device) => read(folder, device) ?? []);
if (results.length === 0) {
  console.error(`No results in ${folder}. Run measure.ts first.`);
  process.exit(1);
}

const report = [
  `# Performance of ${new URL(SITE).hostname}, ${day(results[0]!.measuredAt)}`,
  '',
  ...results.map((now) => section(now, read(previousFolder, now.device))),
  '---',
  '',
  'Each number is the middle one of three simulated visits. Phone means a mid range phone on slow 4G. Changes too small to tell from chance are left out. These are lab numbers: good for comparing one report with the next, but not the real visitor data Google ranks by.',
  '',
].join('\n');

const summary = process.env['GITHUB_STEP_SUMMARY'];
if (summary) appendFileSync(summary, report);
else console.log(report);

// The report is written either way, but a page that could not be measured
// turns the run red, so it is noticed and is never compared against.
const missed = results.flatMap(({ pages }) => pages.filter(({ ok }) => !ok));
if (missed.length > 0) {
  console.error(`${missed.length} page(s) could not be measured.`);
  process.exitCode = 1;
}
