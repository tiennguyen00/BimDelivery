/**
 * The build step that reads every finished page (spec 0023). It runs in
 * `astro:build:done` on every build (local, production, the dev link, and
 * every build a Sanity publish starts), so no build can skip it.
 *
 * It reads every `.html` file under the client output folder and nothing
 * outside it, and writes one file there, `sitemap.xml`, listing the pages
 * without `noindex`. A build where every page is `noindex` (the dev link's
 * previews) writes no sitemap. The rules live in `seo-check.ts`; this file is
 * only the edge: the folder, the files, and the log.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import {
  pathFromFile,
  readPage,
  sitemapEntries,
  sitemapXml,
  type BuiltPage,
} from './seo-check';

/** Every file under `root`, as a path relative to it with `/` separators. */
const listFiles = async (root: string): Promise<readonly string[]> =>
  (await readdir(root, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) =>
      join(entry.parentPath, entry.name)
        .slice(root.length)
        .replaceAll('\\', '/')
        .replace(/^\/+/, ''),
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

export const seoIntegration = (): AstroIntegration => ({
  name: 'seo-check',
  hooks: {
    'astro:build:done': async ({ dir, logger }) => {
      const root = fileURLToPath(dir);
      const files = await listFiles(root);
      // The pages land in `dist/client/` with the Cloudflare adapter. A
      // folder with no 404 page is the wrong one: refuse rather than write a
      // sitemap of nothing next to the wrong files.
      if (!files.includes('404.html')) {
        throw new Error(
          `[seo] no 404.html in ${root}; the build step is reading the wrong folder`,
        );
      }
      const pages = await readBuiltPages(root, files);
      const entries = sitemapEntries(pages);
      if (entries.length === 0) {
        logger.info(
          `read ${pages.length} pages in ${root}; every page is noindex, so no sitemap.xml`,
        );
        return;
      }
      await writeFile(join(root, 'sitemap.xml'), sitemapXml(entries), 'utf8');
      logger.info(
        `read ${pages.length} pages in ${root}; sitemap.xml lists ${entries.length}`,
      );
    },
  },
});
