/**
 * `/robots.txt` (spec 0023, AC-9), prerendered at build like every page.
 * It is an endpoint, not a file in `public/`, because a `SITE_NOINDEX` build
 * (the dev link) must leave out the `Sitemap` line: that build writes no
 * sitemap, since every one of its pages is `noindex`.
 *
 * Cloudflare's managed robots.txt stays off in the zone, so this file is the
 * one crawlers read.
 */
import type { APIRoute } from 'astro';
import { SITE_NOINDEX } from 'astro:env/server';
import { robotsTxt } from '../lib/seo';

export const GET: APIRoute = ({ site }) => {
  if (site === undefined) {
    throw new Error('[seo] `site` is not set in astro.config.mjs');
  }
  const sitemap = SITE_NOINDEX ? undefined : new URL('/sitemap.xml', site).href;
  return new Response(robotsTxt(sitemap), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
