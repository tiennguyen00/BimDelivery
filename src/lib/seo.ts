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

// The company's facts

/**
 * The countries an office address may be in, each with its calling code
 * (spec 0023). `settings.contact.address.country` is an enum of these keys,
 * so an address in a country missing here fails the build.
 */
export const COUNTRIES = ['VN'] as const;

export type Country = (typeof COUNTRIES)[number];

export const CALLING_CODES: Readonly<Record<Country, string>> = { VN: '84' };

/**
 * A phone as written for people (digits with optional spaces, dots, dashes,
 * and parentheses) in international form: only the digits stay; a number
 * written with a leading `+` keeps it, and any other drops one leading `0`
 * and takes the country's code. `0968906789` in `VN` gives `+84968906789`.
 */
export const internationalPhone = (phone: string, country: Country): string => {
  const written = phone.trim();
  const digits = written.replaceAll(/\D/g, '');
  return written.startsWith('+')
    ? `+${digits}`
    : `+${CALLING_CODES[country]}${digits.replace(/^0/, '')}`;
};

export type PostalAddress = Readonly<{
  street: string;
  city: string;
  country: Country;
}>;

/** The address as one line for people: `street, city`. */
export const formatAddress = (address: PostalAddress): string =>
  `${address.street}, ${address.city}`;

/**
 * The profile links worth naming as the company's (`sameAs`): a link to a
 * network's bare homepage, such as a placeholder `https://www.facebook.com/`,
 * says nothing about the company and is left out.
 */
export const sameAsLinks = (
  social: readonly Readonly<{ url: string }>[],
): readonly string[] =>
  social
    .map((account) => account.url)
    .filter((url) => new URL(url).pathname.replace(/\/+$/, '') !== '');

// Structured data

/** What the site graph needs from `settings`. */
export type SiteFacts = Readonly<{
  siteName: string;
  legalName?: string;
  alternateName?: string;
  contact: Readonly<{ email: string; phone: string; address: PostalAddress }>;
  /** The phone line's purpose, countries, and languages, when given. */
  contactPoint?: Readonly<{
    contactType: string;
    areaServed: readonly string[];
    availableLanguage: readonly string[];
  }>;
  social: readonly Readonly<{ url: string }>[];
}>;

/** A trail of pages as a `BreadcrumbList`, each item its canonical address. */
export const breadcrumbList = (crumbs: readonly Crumb[], site: URL) => ({
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map((crumb, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: crumb.name,
    item: canonicalUrl(crumb.path, site),
  })),
});

/**
 * The company's fixed `@id`, on every page in the site graph, so other
 * structured data (a blog post's `author` and `publisher`, spec 0021)
 * points at it instead of repeating the company.
 */
export const organizationId = (site: URL): string =>
  new URL('/#organization', site).href;

/**
 * The company's facts for machines (AC-7, AC-8): one `@graph` holding the
 * `Organization`, the `WebSite` it publishes, and the page's breadcrumbs
 * when it has any. Both `@id`s are fixed addresses on `site`, so other
 * structured data (a blog post's `author`, spec 0021) can point at them.
 * Write it through `jsonLdScript`, so no `<` can close the script.
 */
export const siteGraph = ({
  settings,
  site,
  lang,
  breadcrumbs,
}: Readonly<{
  settings: SiteFacts;
  site: URL;
  lang: string;
  breadcrumbs?: readonly Crumb[];
}>) => {
  const home = new URL('/', site).href;
  const companyId = organizationId(site);
  const { contact } = settings;
  const sameAs = sameAsLinks(settings.social);
  const telephone = internationalPhone(contact.phone, contact.address.country);
  const organization = {
    '@type': 'Organization',
    '@id': companyId,
    name: settings.siteName,
    ...(settings.legalName !== undefined && { legalName: settings.legalName }),
    ...(settings.alternateName !== undefined && {
      alternateName: settings.alternateName,
    }),
    url: home,
    logo: new URL('/apple-touch-icon.png', site).href,
    email: contact.email,
    telephone,
    address: {
      '@type': 'PostalAddress',
      streetAddress: contact.address.street,
      addressLocality: contact.address.city,
      addressCountry: contact.address.country,
    },
    ...(settings.contactPoint !== undefined && {
      contactPoint: {
        '@type': 'ContactPoint',
        telephone,
        ...settings.contactPoint,
      },
    }),
    ...(sameAs.length > 0 && { sameAs }),
  };
  const website = {
    '@type': 'WebSite',
    '@id': new URL('/#website', site).href,
    name: settings.siteName,
    url: home,
    inLanguage: lang,
    publisher: { '@id': companyId },
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organization,
      website,
      ...(breadcrumbs === undefined ? [] : [breadcrumbList(breadcrumbs, site)]),
    ],
  };
};

// Crawl rules

/**
 * What crawlers may do with the content once read, as a machine readable
 * line (Cloudflare's Content Signals, https://contentsignals.org): search
 * results, AI answers, and AI training, all allowed, in step with letting
 * every AI crawler in. The SEO team asked for usage permissions in the file
 * (their on-site report, 2026-11-25). Saying `no` to one is a client call.
 */
const CONTENT_SIGNAL = 'search=yes, ai-input=yes, ai-train=yes';

/**
 * The text of `/robots.txt` (AC-9): every crawler, AI ones included, may read
 * every page; only the contact endpoint, which takes nothing but POST, is
 * off limits. The `Sitemap` line is left out when there is no sitemap (a
 * `SITE_NOINDEX` build writes none).
 */
export const robotsTxt = (sitemap: string | undefined): string =>
  [
    'User-agent: *',
    `Content-Signal: ${CONTENT_SIGNAL}`,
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
  /** The SEO team's target phrases, the entry's `seo.keywords`. */
  keywords?: readonly string[];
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
