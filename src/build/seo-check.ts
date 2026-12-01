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
import {
  SEO_DESCRIPTION_MAX,
  SEO_DESCRIPTION_MIN,
  SEO_TITLE_MAX,
} from '../lib/project-fields';
import { canonicalPath, canonicalUrl } from '../lib/seo';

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
  /** Whatever follows the last `</html>`, trimmed; empty on a sound page. */
  afterHtml: string;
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
  const htmlEnd = source.toLowerCase().lastIndexOf('</html>');
  return {
    afterHtml:
      htmlEnd === -1 ? '' : source.slice(htmlEnd + '</html>'.length).trim(),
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

// The rules

/** One broken rule, named for the build log: the file, the rule, the detail. */
export type Problem = Readonly<{ file: string; rule: string; detail: string }>;

type Finding = Readonly<{ rule: string; detail: string }>;

/** Long copy cut to a readable length for a log line. */
const short = (text: string): string =>
  text.length > 60 ? `${text.slice(0, 57)}...` : text;

/** Length as a reader counts it: one per character, not per UTF-16 unit. */
const characters = (text: string): number => [...text].length;

/** Exactly one tag, with something in it. */
const exactlyOne = (
  rule: string,
  values: readonly string[],
): readonly Finding[] => {
  if (values.length === 0) return [{ rule, detail: 'missing' }];
  if (values.length > 1) {
    return [{ rule, detail: `${values.length} found, expected one` }];
  }
  return values[0]?.trim() === '' ? [{ rule, detail: 'empty' }] : [];
};

/** AC-12: one `h1`, first, and no heading more than one level below the last. */
const headingFindings = (headings: readonly Heading[]): readonly Finding[] => {
  const label = (heading: Heading): string =>
    `h${heading.level} "${short(heading.text)}"`;
  const h1Count = headings.filter((heading) => heading.level === 1).length;
  const [first] = headings;
  return [
    ...(h1Count === 1
      ? []
      : [{ rule: 'headings', detail: `${h1Count} h1, expected one` }]),
    ...(first !== undefined && first.level !== 1
      ? [
          {
            rule: 'headings',
            detail: `the first heading is ${label(first)}, expected the h1`,
          },
        ]
      : []),
    ...headings.flatMap((heading, index) => {
      const before = headings[index - 1];
      return before !== undefined && heading.level > before.level + 1
        ? [
            {
              rule: 'headings',
              detail: `${label(heading)} follows ${label(before)}, skipping a level`,
            },
          ]
        : [];
    }),
  ];
};

const jsonLdFindings = (scripts: readonly string[]): readonly Finding[] =>
  scripts.flatMap((script, index) => {
    try {
      JSON.parse(script);
      return [];
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return [
        {
          rule: 'json-ld',
          detail: `script ${index + 1} does not parse: ${reason}`,
        },
      ];
    }
  });

/** A real calendar date written `YYYY-MM-DD`, the form spec 0021 stores. */
const isIsoDate = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

const dateFindings = (facts: PageFacts): readonly Finding[] =>
  ['article:published_time', 'article:modified_time'].flatMap((key) =>
    metaValues(facts, key)
      .filter((value) => !isIsoDate(value))
      .map((value) => ({
        rule: key,
        detail: `"${value}" is not a date written YYYY-MM-DD`,
      })),
  );

const isJpeg = (url: URL): boolean =>
  /\.jpe?g$/i.test(url.pathname) || url.searchParams.get('fm') === 'jpg';

/** The share photo: one, absolute, `https`, a JPEG, and on disk if it is ours. */
const shareImageFindings = (
  facts: PageFacts,
  site: URL,
  files: ReadonlySet<string>,
): readonly Finding[] => {
  const images = metaValues(facts, 'og:image');
  const [image] = images;
  const widths = metaValues(facts, 'og:image:width');
  const heights = metaValues(facts, 'og:image:height');
  const sized = widths.length > 0 || heights.length > 0;
  const fault = (detail: string): Finding => ({ rule: 'og:image', detail });
  const addressFindings = (): readonly Finding[] => {
    if (image === undefined) return [];
    if (!URL.canParse(image)) return [fault(`"${image}" is not absolute`)];
    const url = new URL(image);
    const file = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    return [
      ...(url.protocol === 'https:' ? [] : [fault(`${image} is not https`)]),
      ...(isJpeg(url) ? [] : [fault(`${image} is not a JPEG`)]),
      ...(url.origin === site.origin && !files.has(file)
        ? [fault(`${url.pathname} is not in dist/client/`)]
        : []),
    ];
  };
  return [
    ...exactlyOne('og:image', images),
    ...addressFindings(),
    ...(!sized ||
    (widths.length === 1 &&
      heights.length === 1 &&
      widths[0] === '1200' &&
      heights[0] === '630')
      ? []
      : [
          {
            rule: 'og:image:width',
            detail: `width ${widths.join(', ') || 'none'} and height ${heights.join(', ') || 'none'}, expected 1200 and 630 together or neither`,
          },
        ]),
  ];
};

/** AC-3 and AC-5: one title, description, and canonical, and the card's address. */
const addressFindings = (
  facts: PageFacts,
  expected: string,
  site: URL,
  files: ReadonlySet<string>,
): readonly Finding[] => {
  const ogUrls = metaValues(facts, 'og:url');
  return [
    ...exactlyOne('title', facts.titles),
    ...exactlyOne('description', metaValues(facts, 'description')),
    ...exactlyOne('canonical', facts.canonicals),
    ...facts.canonicals
      .filter((canonical) => canonical !== expected)
      .map((canonical) => ({
        rule: 'canonical',
        detail: `is ${canonical}, expected ${expected}`,
      })),
    ...exactlyOne('og:url', ogUrls),
    ...ogUrls
      .filter((url) => url !== expected)
      .map((url) => ({
        rule: 'og:url',
        detail: `is ${url}, expected the canonical ${expected}`,
      })),
    ...shareImageFindings(facts, site, files),
  ];
};

/** AC-11: the 404 page is `noindex` and names no address. */
const notFoundFindings = (facts: PageFacts): readonly Finding[] => {
  const shareTags = facts.metas
    .map((meta) => meta.key)
    .filter((key) => key.startsWith('og:') || key.startsWith('twitter:'));
  return [
    ...(isNoindex(facts)
      ? []
      : [{ rule: 'noindex', detail: 'the 404 page must be noindex' }]),
    ...(facts.canonicals.length === 0
      ? []
      : [{ rule: 'canonical', detail: 'the 404 page must not name one' }]),
    ...(shareTags.length === 0
      ? []
      : [
          {
            rule: 'share tags',
            detail: `the 404 page must carry none, found ${[...new Set(shareTags)].join(', ')}`,
          },
        ]),
  ];
};

/**
 * Nothing after `</html>`. Astro writes a `<script>` where it stands, so one
 * placed after a page's layout lands there; the HTML validator calls it a
 * stray tag and stops reading (the SEO team's report, 2026-11-25).
 */
const documentEndFindings = (facts: PageFacts): readonly Finding[] =>
  facts.afterHtml === ''
    ? []
    : [
        {
          rule: 'document end',
          detail: `"${short(facts.afterHtml)}" follows </html>; move the page's <script> inside its layout`,
        },
      ];

/**
 * Every rule one page can break on its own (AC-3, AC-5, AC-11 to AC-13). A
 * route's canonical must be `site` plus the address its file is served at.
 * `files` is every file under `dist/client/`, relative, with `/` separators.
 */
export const pageProblems = (
  page: BuiltPage,
  site: URL,
  files: ReadonlySet<string>,
): readonly Problem[] => {
  const { file, path, facts } = page;
  if (facts.redirect) return [];
  return [
    ...documentEndFindings(facts),
    ...headingFindings(facts.headings),
    ...jsonLdFindings(facts.jsonLd),
    ...dateFindings(facts),
    ...(path === undefined
      ? notFoundFindings(facts)
      : addressFindings(facts, canonicalUrl(path, site), site, files)),
  ].map((finding) => ({ file, ...finding }));
};

/** Pages sharing one value, as one problem naming every file. */
const duplicates = (
  pages: readonly BuiltPage[],
  rule: string,
  valueOf: (facts: PageFacts) => string | undefined,
): readonly Problem[] =>
  [
    ...Map.groupBy(
      pages.flatMap((page) => {
        const value = valueOf(page.facts);
        return value === undefined ? [] : [{ file: page.file, value }];
      }),
      (entry) => entry.value,
    ),
  ].flatMap(([value, entries]) => {
    const [first] = entries;
    return first === undefined || entries.length < 2
      ? []
      : [
          {
            file: first.file,
            rule,
            detail: `"${short(value)}" is on ${entries.length} pages: ${entries.map((entry) => entry.file).join(', ')}`,
          },
        ];
  });

/** AC-4: no two routes (the 404 page aside) share a title or a description. */
export const siteProblems = (
  pages: readonly BuiltPage[],
): readonly Problem[] => {
  const routes = pages.filter(
    (page) => page.path !== undefined && !page.facts.redirect,
  );
  return [
    ...duplicates(routes, 'duplicate title', (facts) => facts.titles[0]),
    ...duplicates(
      routes,
      'duplicate description',
      (facts) => metaValues(facts, 'description')[0],
    ),
  ];
};

/** The lengths search results show in full: a warning, never a failure. */
export const lengthWarnings = (page: BuiltPage): readonly Problem[] => {
  const { file, path, facts } = page;
  if (path === undefined || facts.redirect) return [];
  const [title] = facts.titles;
  const [description] = metaValues(facts, 'description');
  const titleLength = title === undefined ? 0 : characters(title);
  const descriptionLength =
    description === undefined ? undefined : characters(description);
  return [
    ...(titleLength > SEO_TITLE_MAX
      ? [
          {
            file,
            rule: 'title length',
            detail: `${titleLength} characters, over ${SEO_TITLE_MAX}`,
          },
        ]
      : []),
    ...(descriptionLength !== undefined &&
    (descriptionLength < SEO_DESCRIPTION_MIN ||
      descriptionLength > SEO_DESCRIPTION_MAX)
      ? [
          {
            file,
            rule: 'description length',
            detail: `${descriptionLength} characters, outside ${SEO_DESCRIPTION_MIN} to ${SEO_DESCRIPTION_MAX}`,
          },
        ]
      : []),
  ];
};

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
