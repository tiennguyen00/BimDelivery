/**
 * What every public page tells search engines and chat apps about itself
 * (spec 0023): its one address, its head, and the company's facts as
 * structured data. Pure: data in, strings and plain objects out. The
 * component that writes the tags is `src/layouts/SeoHead.astro`; the build
 * step that checks them is `src/build/seo-check.ts`.
 */
import type { ImageMetadata } from 'astro';
import type { SanityPhoto } from './sanity-image';

// One address per page

/**
 * The page's path as its one address: no `.html`, no trailing `/index`, no
 * trailing slash (except `/` itself). With `build.format: 'file'`,
 * `Astro.url.pathname` reads `/about-us.html` at build and `/about-us` in
 * dev, so every reader of it goes through here.
 *
 * `/index.html` and `/` give `/`; `/about-us.html`, `/about-us/`, and
 * `/about-us` give `/about-us`; `/project/x.html` gives `/project/x`.
 */
export const canonicalPath = (pathname: string): string => {
  const path = pathname
    .replace(/\.html$/, '')
    .replace(/\/index$/, '')
    .replace(/\/+$/, '');
  return path === '' ? '/' : path;
};

/** The page's absolute address on `site`: `https://bimdelivery.vn/about-us`. */
export const canonicalUrl = (pathname: string, site: URL): string =>
  new URL(canonicalPath(pathname), site).href;

/** A title that names the site after it: `Harbour Tower | BIM Delivery`. */
export const withSiteName = (title: string, siteName: string): string =>
  `${title} | ${siteName}`;

// Crawl rules

/**
 * The text of `/robots.txt` (AC-9): every crawler, AI ones included, may read
 * every page; only the contact endpoint, which takes nothing but POST, is
 * off limits. The `Sitemap` line is left out when there is no sitemap (a
 * `SITE_NOINDEX` build writes none).
 */
export const robotsTxt = (sitemap: string | undefined): string =>
  [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    ...(sitemap === undefined ? [] : ['', `Sitemap: ${sitemap}`]),
    '',
  ].join('\n');

// The head contract

/**
 * A photo a page offers as its share card: a Sanity upload, or a local file
 * or Pexels link with its alt text.
 */
export type ShareSource =
  SanityPhoto | Readonly<{ src: ImageMetadata | string; alt: string }>;

/** One step of a breadcrumb trail: its label and its path on this site. */
export type Crumb = Readonly<{ name: string; path: string }>;

/** A blog post's dates (spec 0021), each `YYYY-MM-DD`. */
export type ArticleTimes = Readonly<{
  publishedTime: string;
  modifiedTime?: string;
}>;

type HeadBase = Readonly<{
  title: string;
  description: string;
  /** Absent means `settings.shareImage`. */
  image?: ShareSource;
  /** Home first, the page itself last; never fewer than two. */
  breadcrumbs?: readonly [Crumb, Crumb, ...Crumb[]];
  /** The 404 page only. */
  noindex?: boolean;
}>;

/**
 * What a route hands `PageLayout` about itself. The canonical is not here on
 * purpose: `SeoHead` works it out from the page's own address. `article`
 * comes with `type: 'article'` and only with it.
 */
export type PageHead = HeadBase &
  (
    | Readonly<{ type?: 'website'; article?: never }>
    | Readonly<{ type: 'article'; article: ArticleTimes }>
  );
