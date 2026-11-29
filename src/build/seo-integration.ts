/**
 * The build step that reads every finished page (spec 0023). It runs in
 * `astro:build:done` on every build (local, production, the dev link, and
 * every build a Sanity publish starts), so no build can skip it.
 *
 * It reads every `.html` file under the client output folder and nothing
 * outside it, checks each page against the rules in `seo-check.ts`, and
 * writes one file there, `sitemap.xml`, listing the pages without `noindex`.
 * A build where every page is `noindex` (the dev link's previews) writes no
 * sitemap. A title or description longer or shorter than search results show
 * is only a warning.
 *
 * With `enforce` on, a broken rule fails the build: one error listing every
 * problem, the project's "a broken page found at build is a bug" rule, as
 * `content-gate.ts` does. With it off, the same list is logged as warnings.
 * On GitHub Actions each problem is also printed as an annotation, so a
 * failed publish build shows the reason on the run's summary page.
 *
 * This file is only the edge: the folder, the files, and the log.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import {
  lengthWarnings,
  pageProblems,
  pathFromFile,
  readPage,
  siteProblems,
  sitemapEntries,
  sitemapXml,
  type BuiltPage,
  type Problem,
} from './seo-check';

/** Every file under `root`, as a path relative to it with `/` separators. */
const listFiles = async (root: string): Promise<readonly string[]> =>
  (await readdir(root, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/'),
    );

const readBuiltPages = async (
  root: string,
  files: readonly string[],
): Promise<readonly BuiltPage[]> =>
  Promise.all(
    files
      .filter((file) => file.endsWith('.html'))
      .map(async (file) => ({
        file,
        path: pathFromFile(file),
        facts: readPage(await readFile(join(root, file), 'utf8')),
      })),
  );

const describe = (problem: Problem): string =>
  `${problem.file}: ${problem.rule}: ${problem.detail}`;

/** A GitHub Actions workflow command, its message escaped as GitHub asks. */
const annotation = (
  level: 'error' | 'warning',
  root: string,
  problem: Problem,
): string => {
  const file = relative(process.cwd(), join(root, problem.file)).replaceAll(
    '\\',
    '/',
  );
  const message = `${problem.rule}: ${problem.detail}`
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A');
  return `::${level} file=${file}::${message}`;
};

export const seoIntegration = (
  options: Readonly<{ enforce: boolean }>,
): AstroIntegration => {
  // Set once by `astro:config:done`, read by `astro:build:done`: the address
  // every canonical must start with.
  let site: URL | undefined;
  return {
    name: 'seo-check',
    hooks: {
      'astro:config:done': ({ config }) => {
        site = config.site === undefined ? undefined : new URL(config.site);
      },
      'astro:build:done': async ({ dir, logger }) => {
        if (site === undefined) {
          throw new Error('[seo] `site` is not set in astro.config.mjs');
        }
        const root = fileURLToPath(dir);
        const files = await listFiles(root);
        // The pages land in `dist/client/` with the Cloudflare adapter. A
        // folder with no 404 page is the wrong one: refuse rather than pass
        // a build of nothing and write a sitemap beside the wrong files.
        if (!files.includes('404.html')) {
          throw new Error(
            `[seo] no 404.html in ${root}; the build step is reading the wrong folder`,
          );
        }
        const pages = await readBuiltPages(root, files);
        const fileSet = new Set(files);
        const onGitHub = process.env.GITHUB_ACTIONS === 'true';

        const warnings = pages.flatMap(lengthWarnings);
        warnings.forEach((warning) => logger.warn(describe(warning)));

        // A `const` copy, since a callback cannot see the check above narrow
        // the `let`.
        const siteUrl = site;
        const problems = [
          ...pages.flatMap((page) => pageProblems(page, siteUrl, fileSet)),
          ...siteProblems(pages),
        ];
        const level = options.enforce ? 'error' : 'warning';
        if (onGitHub) {
          [
            ...warnings.map((warning) => annotation('warning', root, warning)),
            ...problems.map((problem) => annotation(level, root, problem)),
          ].forEach((line) => console.log(line));
        }
        if (problems.length > 0 && options.enforce) {
          throw new Error(
            `[seo] ${problems.length} page problem(s) found in the build (spec 0023):\n${problems.map((problem) => `  ${describe(problem)}`).join('\n')}`,
          );
        }
        problems.forEach((problem) =>
          logger.warn(`not yet enforced: ${describe(problem)}`),
        );

        const entries = sitemapEntries(pages);
        if (entries.length === 0) {
          logger.info(
            `read ${pages.length} pages in ${root}; every page is noindex, so no sitemap.xml`,
          );
          return;
        }
        await writeFile(join(root, 'sitemap.xml'), sitemapXml(entries), 'utf8');
        logger.info(
          `read ${pages.length} pages in ${root}; ${problems.length} problem(s), ${warnings.length} warning(s); sitemap.xml lists ${entries.length}`,
        );
      },
    },
  };
};
