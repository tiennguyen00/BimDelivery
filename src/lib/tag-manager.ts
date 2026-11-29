/**
 * Google Tag Manager (2026-11-29): the SEO team's container
 * (`settings.google.tagManager`). It loads Google Analytics 4 and any tag
 * they add later from Tag Manager's own dashboard, with no change here, so
 * no other analytics snippet (such as `gtag.js`) goes beside it: that would
 * count every visit twice.
 *
 * It is the one third party script on the site, an exception the SEO team
 * asked for to the zero JavaScript rule. `PageLayout` writes it on
 * production builds only. Pure: an id in, the snippet's text out.
 */

const ORIGIN = 'https://www.googletagmanager.com';

/**
 * Google's install snippet, written out readably: it starts the `dataLayer`,
 * pushes the `gtm.js` event the container's page view trigger waits for, and
 * loads the container without holding up the page. For an inline
 * `<script>` in the `<head>`; the block keeps `gtm` out of the page's global
 * scope. The id is URL encoded inside a JSON string, so it can never close
 * the script.
 */
export const tagManagerScript = (id: string): string => {
  const src = JSON.stringify(`${ORIGIN}/gtm.js?id=${encodeURIComponent(id)}`);
  return [
    'window.dataLayer = window.dataLayer || [];',
    "window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });",
    '{',
    "  const gtm = document.createElement('script');",
    '  gtm.async = true;',
    `  gtm.src = ${src};`,
    '  document.head.append(gtm);',
    '}',
  ].join('\n');
};

/**
 * The address of the frame Google's snippet shows visitors without
 * JavaScript, inside a `<noscript>` at the top of the `<body>`.
 */
export const tagManagerFrame = (id: string): string =>
  `${ORIGIN}/ns.html?id=${encodeURIComponent(id)}`;
