/**
 * The pure half of the build step that reads every finished page (spec
 * 0023): what a page's HTML says about itself, the address its file is
 * served at, and the sitemap. No file system here; `seo-integration.ts` is
 * the edge that reads `dist/client/` and writes `sitemap.xml`.
 *
 * The scanner is a handful of regular expressions over our own markup, not
 * an HTML parser. Each tag pattern takes any attribute order, extra
 * attributes, and single or double quotes, and decodes the entities Astro
 * writes. Headings and the title are read only after every `<script>`,
 * `<style>`, `<template>`, `<noscript>`, and `<svg>` block is gone, so a
 * heading inside a string or an SVG `<title>` cannot fool it. A change to how
 * `SeoHead.astro` writes a tag keeps this file in step.
 */
import { canonicalPath } from '../lib/seo';

// Reading one page

export type MetaTag = Readonly<{ key: string; content: string }>;

export type Heading = Readonly<{ level: number; text: string }>;

/** What one built page says about itself, in document order. */
export type PageFacts = Readonly<{
  /** A `<meta http-equiv="refresh">` stub: not a route, skipped by every rule. */
  redirect: boolean;
  titles: readonly string[];
  canonicals: readonly string[];
  /** Every `<meta>` with a `name` or `property`, keyed by it in lowercase. */
  metas: readonly MetaTag[];
  headings: readonly Heading[];
  /** The raw text of every `application/ld+json` script. */
  jsonLd: readonly string[];
}>;

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
};

const decode = (value: string): string =>
  value.replaceAll(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    }
    if (entity.startsWith('#')) {
      return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    }
    return ENTITIES[entity.toLowerCase()] ?? whole;
  });

/** One tag's attribute text, quotes respected, so a `>` in a value is safe. */
const tagPattern = (name: string): RegExp =>
  new RegExp(`<${name}\\b((?:[^>"']|"[^"]*"|'[^']*')*)>`, 'gi');

const ATTRIBUTE =
  /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/** A tag's attributes, names in lowercase, values decoded. */
const attributes = (source: string): Readonly<Record<string, string>> =>
  Object.fromEntries(
    [...source.matchAll(ATTRIBUTE)].map((match) => [
      (match[1] ?? '').toLowerCase(),
      decode(match[2] ?? match[3] ?? match[4] ?? ''),
    ]),
  );

const tags = (
  html: string,
  name: string,
): readonly Readonly<Record<string, string>>[] =>
  [...html.matchAll(tagPattern(name))].map((match) =>
    attributes(match[1] ?? ''),
  );

const COMMENT = /<!--[\s\S]*?-->/g;
const SCRIPT =
  /<script\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/script\s*>/gi;
const HIDDEN_BLOCK =
  /<(script|style|template|noscript|svg)\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>/gi;
const TITLE = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/gi;
const HEADING = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi;
const ANY_TAG = /<[^>]*>/g;

/** Visible text: tags dropped, entities decoded, white space collapsed. */
const textOf = (markup: string): string =>
  decode(markup.replaceAll(ANY_TAG, ' ')).replaceAll(/\s+/g, ' ').trim();

const hasToken = (list: string | undefined, token: string): boolean =>
  (list ?? '')
    .toLowerCase()
    .split(/[\s,]+/)
    .includes(token);

export const readPage = (html: string): PageFacts => {
  const source = html.replaceAll(COMMENT, '');
  const jsonLd = [...source.matchAll(SCRIPT)]
    .filter((match) =>
      hasToken(attributes(match[1] ?? '').type, 'application/ld+json'),
    )
    .map((match) => match[2] ?? '');
  const visible = source.replaceAll(HIDDEN_BLOCK, '');
  const metaTags = tags(source, 'meta');
  return {
    redirect: metaTags.some((meta) => hasToken(meta['http-equiv'], 'refresh')),
    titles: [...visible.matchAll(TITLE)].map((match) => textOf(match[1] ?? '')),
    canonicals: tags(source, 'link')
      .filter((link) => hasToken(link.rel, 'canonical'))
      .map((link) => link.href ?? ''),
    metas: metaTags.flatMap((meta) => {
      const key = meta.property ?? meta.name;
      return key === undefined
        ? []
        : [{ key: key.toLowerCase(), content: meta.content ?? '' }];
    }),
    headings: [...visible.matchAll(HEADING)].map((match) => ({
      level: Number(match[1]),
      text: textOf(match[2] ?? ''),
    })),
    jsonLd,
  };
};

export const metaValues = (facts: PageFacts, key: string): readonly string[] =>
  facts.metas.filter((meta) => meta.key === key).map((meta) => meta.content);

export const isNoindex = (facts: PageFacts): boolean =>
  metaValues(facts, 'robots').some((content) => hasToken(content, 'noindex'));

// Files and addresses

/**
 * The address a file in `dist/client/` is served at, relative to that
 * folder: `index.html` gives `/`, `about-us.html` gives `/about-us`,
 * `project/x.html` gives `/project/x`, and a nested `faq/index.html` gives
 * `/faq`. The 404 page, `404.html`, has none.
 */
export const pathFromFile = (relPath: string): string | undefined => {
  const file = relPath.replaceAll('\\', '/').replace(/^\/+/, '');
  return file === '404.html' ? undefined : canonicalPath(`/${file}`);
};

/** One built page: its file under `dist/client/`, its address, its facts. */
export type BuiltPage = Readonly<{
  file: string;
  /** Absent for the 404 page. */
  path: string | undefined;
  facts: PageFacts;
}>;

// The sitemap

type SitemapEntry = Readonly<{ path: string; loc: string; lastmod?: string }>;

const escapeXml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

/**
 * Every page a search engine should list: a route (not the 404 page, not a
 * redirect stub), without `noindex`, with its canonical as read. `lastmod`
 * is the page's `article:modified_time`, else its `article:published_time`.
 * Sorted by path, so the file only changes when the pages do.
 */
export const sitemapEntries = (
  pages: readonly BuiltPage[],
): readonly SitemapEntry[] =>
  pages
    .flatMap((page): readonly SitemapEntry[] => {
      const { path, facts } = page;
      const [loc] = facts.canonicals;
      if (path === undefined || facts.redirect || isNoindex(facts)) return [];
      if (loc === undefined) return [];
      const [lastmod] = [
        ...metaValues(facts, 'article:modified_time'),
        ...metaValues(facts, 'article:published_time'),
      ];
      return [lastmod === undefined ? { path, loc } : { path, loc, lastmod }];
    })
    .toSorted((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

/** The sitemap's XML text, one `<url>` per entry. */
export const sitemapXml = (entries: readonly SitemapEntry[]): string =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map(({ loc, lastmod }) =>
      lastmod === undefined
        ? `  <url><loc>${escapeXml(loc)}</loc></url>`
        : `  <url><loc>${escapeXml(loc)}</loc><lastmod>${escapeXml(lastmod)}</lastmod></url>`,
    ),
    '</urlset>',
    '',
  ].join('\n');
