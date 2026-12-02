/**
 * The rules a blog post must meet, written once (spec 0021). The site's Zod
 * schema (`src/content.config.ts`) and the Sanity Studio's validation
 * (`studio/schema-types/post.ts` and its body types) both read these, so the
 * Studio refuses what the build would reject, and a limit changes in one
 * place.
 *
 * Plain values and pure functions only: the Studio bundles this file, so it
 * may import nothing from Astro.
 */
import { SEO_DESCRIPTION_MAX, SEO_DESCRIPTION_MIN } from './project-fields';

export const POST_TITLE_MAX = 100;
export const POST_SLUG_MAX = 96;

/**
 * The longest post title that still reads whole in search results once the
 * site name is added: about 60 characters, less the 15 of " | BIM Delivery".
 * Past it, the Studio asks for an SEO title (a warning, never a refusal).
 * Change it with `settings.siteName`.
 */
export const POST_TITLE_SEARCH_MAX = 45;

/**
 * Slugs a post may not take. `page` would collide with the list's later
 * pages, `/blog/page/<n>`.
 */
export const RESERVED_POST_SLUGS: readonly string[] = ['page'];

/**
 * The excerpt is the card's text and the default description, so it keeps
 * the description's limits and is always a valid fallback.
 */
export const EXCERPT_MIN = SEO_DESCRIPTION_MIN;
export const EXCERPT_MAX = SEO_DESCRIPTION_MAX;

export const CAPTION_MAX = 200;

/** Posts per list page: `/blog`, then `/blog/page/2` and on. */
export const BLOG_PAGE_SIZE = 12;

// The body's rich text: what the Studio offers and the build accepts.

/** Paragraphs and two heading levels; the post's title is its only `h1`. */
export const BODY_STYLES = ['normal', 'h2', 'h3'] as const;
export const BODY_LISTS = ['bullet', 'number'] as const;
export const BODY_DECORATORS = ['strong', 'em'] as const;
/** A list may nest one level inside another, and no deeper. */
export const LIST_LEVEL_MAX = 2;

/**
 * A link's address: `https://`, `http://`, `mailto:`, or a path on this site
 * starting with one `/`. Every other scheme (`javascript:` among them) and a
 * protocol relative `//host` are refused.
 */
export const LINK_PATTERN = /^(?:https?:\/\/\S+|mailto:\S+|\/(?!\/)\S*)$/;

/** A plain date, `YYYY-MM-DD`, with no time and no time zone. */
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `YYYY-MM-DD` and a real day of the calendar, so `2026-02-31` fails. */
export const isCalendarDate = (value: string): boolean => {
  const match = DATE_PATTERN.exec(value);
  if (match === null) return false;
  const [year, month, day] = [match[1], match[2], match[3]].map(Number) as [
    number,
    number,
    number,
  ];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

// The body's whole rules, as loose shapes: the Studio passes what an editor
// typed, the build what Sanity returned, and either may be half finished.

type BodySpan = Readonly<{ text?: string; marks?: readonly string[] }>;
type BodyMarkDef = Readonly<{ _key?: string }>;
type BodyTableRow = Readonly<{ cells?: readonly string[] }>;

export type BodyItem = Readonly<{
  _type?: string;
  style?: string;
  listItem?: string;
  level?: number;
  markDefs?: readonly BodyMarkDef[];
  children?: readonly BodySpan[];
  rows?: readonly BodyTableRow[];
}>;

const DECORATORS: readonly string[] = BODY_DECORATORS;

const hasText = (item: BodyItem): boolean =>
  item._type === 'block' &&
  (item.children ?? []).some((span) => (span.text ?? '').trim() !== '');

const isBlank = (cell: string | undefined): boolean =>
  (cell ?? '').trim() === '';

/**
 * What is wrong with one table, or none (spec 0025). The first row heads the
 * columns and the first column names the rows, so a table is at least 2 by
 * 2, every row has as many cells as the first, and every column but the
 * first has a heading (the corner cell may be blank).
 */
export const tableProblems = (
  rows: readonly BodyTableRow[] | undefined,
): readonly string[] => {
  const [head = [], ...body] = (rows ?? []).map((row) => row.cells ?? []);
  if (head.length < 2 || body.length < 1) {
    return ['needs at least two columns and two rows.'];
  }
  return [
    ...body.flatMap((cells, index) =>
      cells.length === head.length
        ? []
        : [
            `has ${cells.length} cells in row ${index + 2}, and ${head.length} in the first row. Give every row the same number.`,
          ],
    ),
    ...head.flatMap((cell, index) =>
      index > 0 && isBlank(cell)
        ? [`has no heading over column ${index + 1}.`]
        : [],
    ),
    ...(body.every((cells) => cells.every(isBlank))
      ? ['has no words under its headings.']
      : []),
  ];
};

/**
 * Every problem in a post's body, each naming the block's position, or none.
 * The Studio shows the first; the build lists them all. What it checks:
 *
 * - an empty body (no block with words, no image, and no table);
 * - a table `tableProblems` refuses;
 * - a small heading (`h3`) before the body's first `h2`;
 * - a list nested deeper than `LIST_LEVEL_MAX`;
 * - a span mark that is not bold, italic, or one of its block's links.
 */
export const bodyProblems = (
  body: readonly BodyItem[] | undefined,
): readonly string[] => {
  const items = body ?? [];
  const empty = !items.some(
    (item) =>
      hasText(item) || item._type === 'bodyImage' || item._type === 'bodyTable',
  );
  if (empty) return ['The body is empty. Write at least one paragraph.'];

  const firstH2 = items.findIndex(
    (item) => item._type === 'block' && item.style === 'h2',
  );
  return items.flatMap((item, index) => {
    const where = `Block ${index + 1}`;
    if (item._type === 'bodyTable') {
      return tableProblems(item.rows).map(
        (problem) => `${where} is a table that ${problem}`,
      );
    }
    if (item._type !== 'block') return [];
    const keys = (item.markDefs ?? []).map((def) => def._key);
    const marks = (item.children ?? []).flatMap((span) => span.marks ?? []);
    return [
      item.style === 'h3' &&
        (firstH2 === -1 || index < firstH2) &&
        `${where} is a small heading (H3) before the first H2. Start each section with an H2.`,
      (item.level ?? 1) > LIST_LEVEL_MAX &&
        `${where} is a list nested ${String(item.level)} levels deep. Lists go at most ${LIST_LEVEL_MAX} levels deep.`,
      marks.some(
        (mark) => !DECORATORS.includes(mark) && !keys.includes(mark),
      ) &&
        `${where} has a mark that is not bold, italic, or a link. Clear its formatting and mark it again.`,
    ].filter((problem): problem is string => typeof problem === 'string');
  });
};

// Extra structured data (spec 0025): the FAQ or how to parts of the SEO
// team's JSON-LD, pasted on a post.

/**
 * The types the site writes itself on every post (the site graph and the
 * `BlogPosting`), and the close relatives a generator uses for the same
 * thing. A pasted part of one of these would say it twice.
 */
export const SITE_SCHEMA_TYPES: readonly string[] = [
  'Organization',
  'Corporation',
  'LocalBusiness',
  'ProfessionalService',
  'WebSite',
  'BreadcrumbList',
  'Article',
  'BlogPosting',
  'NewsArticle',
  'TechArticle',
];

/** One part of the structured data: a JSON object with an `@type`. */
export type SchemaNode = Readonly<Record<string, unknown>>;

export type StructuredData =
  | Readonly<{ ok: true; nodes: readonly SchemaNode[] }>
  | Readonly<{ ok: false; problem: string }>;

const SCRIPT_WRAPPER = /^<script\b[^>]*>([\s\S]*)<\/script\s*>$/i;
const SCHEMA_ORG = /^https?:\/\/(?:www\.)?schema\.org\/?$/;
const SCHEMA_PREFIX = /^(?:https?:\/\/(?:www\.)?schema\.org\/|schema:)/;

const isNode = (value: unknown): value is SchemaNode =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A part's types, without the `https://schema.org/` some tools write. */
const typesOf = (node: SchemaNode): readonly string[] =>
  [node['@type']]
    .flat()
    .filter((type): type is string => typeof type === 'string' && type !== '')
    .map((type) => type.replace(SCHEMA_PREFIX, ''));

const parseJson = (
  source: string,
): Readonly<{ ok: true; value: unknown }> | Readonly<{ ok: false }> => {
  try {
    return { ok: true, value: JSON.parse(source) as unknown };
  } catch {
    return { ok: false };
  }
};

/**
 * What an editor pasted, as a list of parts, or the first thing wrong with
 * it. The `<script>` tags around the SEO team's files may stay; a single
 * part, a list of parts, and an `@graph` all read the same. The Studio and
 * the build both call this, so the Studio refuses what the build would.
 */
export const readStructuredData = (source: string): StructuredData => {
  const trimmed = source.trim();
  const json = SCRIPT_WRAPPER.exec(trimmed)?.[1] ?? trimmed;
  const parsed = parseJson(json);
  if (!parsed.ok) {
    return {
      ok: false,
      problem:
        'This is not valid JSON. Look for a missing or extra comma or bracket, or curly quotes from Word.',
    };
  }
  const roots = [parsed.value].flat();
  const objects = roots.filter(isNode);
  if (objects.length !== roots.length) {
    return { ok: false, problem: 'Each part must be inside { and }.' };
  }
  if (
    objects.some(
      ({ '@context': context }) =>
        context !== undefined &&
        !(typeof context === 'string' && SCHEMA_ORG.test(context)),
    )
  ) {
    return { ok: false, problem: 'The "@context" must be https://schema.org.' };
  }
  const parts = objects.flatMap((root): readonly unknown[] => {
    if (Array.isArray(root['@graph'])) return root['@graph'];
    return [
      Object.fromEntries(
        Object.entries(root).filter(([name]) => name !== '@context'),
      ),
    ];
  });
  const nodes = parts.filter(isNode);
  if (nodes.length === 0 || nodes.length !== parts.length) {
    return { ok: false, problem: 'Each part must be inside { and }.' };
  }
  const untyped = nodes.findIndex((node) => typesOf(node).length === 0);
  if (untyped !== -1) {
    return { ok: false, problem: `Part ${untyped + 1} has no "@type".` };
  }
  const repeated = [
    ...new Set(
      nodes.flatMap(typesOf).filter((type) => SITE_SCHEMA_TYPES.includes(type)),
    ),
  ];
  return repeated.length > 0
    ? {
        ok: false,
        problem: `Remove the ${repeated.join(', ')} part. The site already adds it to every post.`,
      }
    : { ok: true, nodes };
};
