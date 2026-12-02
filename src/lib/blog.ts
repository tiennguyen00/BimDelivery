/**
 * The blog's pure parts (spec 0021): addresses, the list's pages, dates, the
 * filled in copy, each page's head, the breadcrumbs, a post's `BlogPosting`,
 * and its extra structured data (spec 0025). Data in, strings and plain objects out; the routes in
 * `src/pages/blog/` and the components in `src/components/blog/` call them.
 */
import type { BlogPage, Link, NavItem, Post } from './content';
import { BLOG_PAGE_SIZE } from './post-fields';
import { navLabel } from './project-detail';
import { shareImageUrl } from './sanity-image';
import {
  canonicalUrl,
  organizationId,
  withSiteName,
  type Crumb,
  type PageHead,
} from './seo';

// Addresses

/** The list's first page; also the post breadcrumbs' middle step. */
export const BLOG_PATH = '/blog';

export const postHref = (slug: string): string => `${BLOG_PATH}/${slug}`;

/** Page 1 is `/blog` only; later pages are `/blog/page/<n>`. */
export const pageHref = (page: number): string =>
  page <= 1 ? BLOG_PATH : `${BLOG_PATH}/page/${page}`;

// Pages of the list

export type ListPage<T> = Readonly<{
  /** This page's posts, in list order. */
  posts: readonly T[];
  /** 1 based. */
  page: number;
  /** How many pages the list has; never less than 1. */
  total: number;
  prevHref?: string;
  nextHref?: string;
}>;

/**
 * The list split into pages of `perPage`, in order. No posts still give one
 * empty page 1, so `/blog` always builds (AC-10).
 */
export const blogPages = <T>(
  posts: readonly T[],
  perPage: number = BLOG_PAGE_SIZE,
): readonly ListPage<T>[] => {
  const total = Math.max(1, Math.ceil(posts.length / perPage));
  return Array.from({ length: total }, (_, index) => {
    const page = index + 1;
    return {
      posts: posts.slice(index * perPage, page * perPage),
      page,
      total,
      ...(page > 1 && { prevHref: pageHref(page - 1) }),
      ...(page < total && { nextHref: pageHref(page + 1) }),
    };
  });
};

// Words

/**
 * A template with its `{name}` placeholders filled, the FAQ's `countLine`
 * pattern. The blog's templates take `{page}` and `{total}`; the schema
 * refuses one without `{page}` or with any other placeholder.
 */
export const fill = (
  template: string,
  values: Readonly<Record<string, string | number>>,
): string =>
  Object.entries(values).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    template,
  );

/**
 * A post's date as people read it, "28 November 2026" in `en`. Read as UTC
 * and shown in UTC, so a plain `YYYY-MM-DD` never moves by a day.
 */
export const formatPostDate = (date: string, lang: string): string =>
  new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );

// Breadcrumbs

/**
 * Home, Blog, then the post (spec 0021). Home is the header link's label,
 * Blog the footer link's, since the header has no Blog link. Absent only
 * when either link is missing, which the content gate already refuses.
 */
export const postBreadcrumbs = (
  navigation: Readonly<{
    items: readonly NavItem[];
    footerLinks: readonly Link[];
  }>,
  post: Pick<Post, 'title' | 'slug'>,
): readonly [Crumb, Crumb, Crumb] | undefined => {
  const home = navLabel(navigation.items, '/');
  const blog = navLabel(navigation.footerLinks, BLOG_PATH);
  if (home === undefined || blog === undefined) return undefined;
  return [
    { name: home, path: '/' },
    { name: blog, path: BLOG_PATH },
    { name: post.title, path: postHref(post.slug) },
  ];
};

// Heads

/** A post's search title and description: its `seo`, else derived. */
const postWords = (
  post: Pick<Post, 'title' | 'excerpt' | 'seo'>,
  siteName: string,
): Readonly<{ title: string; description: string }> => ({
  title: post.seo?.title ?? withSiteName(post.title, siteName),
  description: post.seo?.description ?? post.excerpt,
});

/**
 * What a post page hands `PageLayout` (spec 0023's head API): its words, its
 * cover as the share card, an `article` with its dates, and its trail.
 */
export const postHead = (
  post: Post,
  siteName: string,
  breadcrumbs: readonly [Crumb, Crumb, ...Crumb[]] | undefined,
): PageHead => ({
  ...postWords(post, siteName),
  image: post.cover,
  type: 'article',
  article: {
    publishedTime: post.publishedAt,
    ...(post.updatedAt !== undefined && { modifiedTime: post.updatedAt }),
  },
  ...(breadcrumbs !== undefined && { breadcrumbs }),
});

/**
 * What a list page hands `PageLayout`: `/blog` takes `blogPage.seo` as it
 * is; page `n` takes its own whole title and description from the two
 * templates, filled with its number and the page count, so no two list
 * pages share either (AC-14). No image (the site's share photo) and no
 * breadcrumbs, as spec 0023 decided for list pages.
 */
export const listHead = (
  blogPage: Pick<BlogPage, 'seo' | 'pageTitle' | 'pageDescription'>,
  page: Pick<ListPage<unknown>, 'page' | 'total'>,
): PageHead => {
  if (page.page <= 1) return { ...blogPage.seo };
  const values = { page: page.page, total: page.total };
  return {
    title: fill(blogPage.pageTitle, values),
    description: fill(blogPage.pageDescription, values),
  };
};

// Structured data

/**
 * A post's `BlogPosting` (AC-15): its own words and dates, the share card
 * photo, its canonical address, and the company as both author and
 * publisher. The company carries the site graph's Organization `@id` and
 * also its name and address, since this is a script of its own and not
 * every reader joins `@id`s across scripts. Write it through
 * `jsonLdScript`, so no `<` can close the script.
 */
export const postJsonLd = (post: Post, siteName: string, site: URL) => {
  const company = {
    '@type': 'Organization',
    '@id': organizationId(site),
    name: siteName,
    url: new URL('/', site).href,
  };
  const url = canonicalUrl(postHref(post.slug), site);
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: postWords(post, siteName).description,
    image: shareImageUrl(post.cover),
    datePublished: post.publishedAt,
    dateModified: post.updatedAt ?? post.publishedAt,
    inLanguage: post.lang,
    url,
    mainEntityOfPage: url,
    author: company,
    publisher: company,
  };
};

/**
 * The editor's extra structured data (spec 0025), such as a `FAQPage`, as
 * one graph, or `undefined` when the post has none. Its parts are written as
 * pasted; `readStructuredData` has already refused any the site writes
 * itself. Write it through `jsonLdScript`, so no `<` can close the script.
 */
export const extraJsonLd = (post: Pick<Post, 'structuredData'>) =>
  post.structuredData === undefined
    ? undefined
    : { '@context': 'https://schema.org', '@graph': post.structuredData };
