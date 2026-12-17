/**
 * Google Tag Manager (2026-11-29): the SEO team's container
 * (`settings.google.tagManager`). It loads Google Analytics 4 and any tag
 * they add later from Tag Manager's own dashboard, with no change here, so
 * no other analytics snippet (such as a second `gtag.js` with the `G-…` id)
 * goes beside it: that would count every visit twice.
 *
 * It is the one third party script on the site, an exception the SEO team
 * asked for to the zero JavaScript rule. `PageLayout` writes Google's
 * current install snippet (support.google.com/tagmanager/answer/14847097),
 * on production builds only: this script, added once the page has loaded so
 * it never slows the first photo (2026-12-17), and a short inline one that
 * starts the `dataLayer` and `gtag`. The current snippet has no `<noscript>`
 * frame. Pure: an id in, the container's address out.
 */
export const tagManagerSrc = (id: string): string =>
  `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
