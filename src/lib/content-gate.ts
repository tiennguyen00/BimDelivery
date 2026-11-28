/**
 * The one place that calls every getter in `content.ts`, once per build.
 *
 * Why this exists: the cross entry checks in `content.ts` (unique slugs and
 * orders, matching language folders, reserved paths, each project room's
 * category naming a real service in its own language) only run when the getter that owns them is
 * actually called. Until features 6 to 10 land, several getters have no page
 * reading them, so a broken content file would sail through the build and
 * surface much later, in the feature that finally reads it.
 *
 * `PageLayout.astro` imports this module, so every page pulls it in. A module
 * body runs once however many times it is imported, which is what makes this
 * one call site rather than one per page.
 *
 * It exists to throw. Nothing reads the result, and that is not a mistake: the
 * value of the call is the checking it does on the way. Two checks here are
 * its own: the navigation must link to the two pages the project breadcrumbs
 * name (spec 0023), and its footer to the blog, which the post breadcrumbs
 * name (spec 0024).
 *
 * When a real page takes a getter over, drop it from this list. When the list
 * is empty, delete the file.
 */
import { LOCALES, type Locale } from '../i18n/locales';
import { BLOG_PATH, footerLabel } from './blog';
import { BREADCRUMB_PARENTS, navLabel } from './project-detail';
import {
  getAboutPage,
  getContactPage,
  getHomePage,
  getNavigation,
  getNotFoundPage,
  getProjectPage,
  getProjects,
  getServices,
  getSettings,
  getStats,
} from './content';

/**
 * The project breadcrumbs name the navigation's links to `/` and `/project`
 * (spec 0023), so a menu without either fails here, by language, rather than
 * leaving every project page without its trail.
 */
const checkBreadcrumbLinks = async (lang: Locale): Promise<void> => {
  const { items } = await getNavigation(lang);
  const missing = BREADCRUMB_PARENTS.filter(
    (href) => navLabel(items, href) === undefined,
  );
  if (missing.length > 0) {
    throw new Error(
      `[content] navigation/${lang}: no menu link to ${missing.join(' or ')}; the project breadcrumbs take their names from these links (spec 0023)`,
    );
  }
};

/**
 * A post's middle breadcrumb is the footer link to `/blog` (spec 0024), so a
 * navigation without it fails here, by language, rather than leaving every
 * post without its trail.
 */
const checkBlogLink = async (lang: Locale): Promise<void> => {
  const { footerLinks } = await getNavigation(lang);
  if (footerLabel(footerLinks, BLOG_PATH) === undefined) {
    throw new Error(
      `[content] navigation/${lang}: no footer link to ${BLOG_PATH}; the blog posts' breadcrumbs take their middle name from it (spec 0024)`,
    );
  }
};

await Promise.all(
  LOCALES.flatMap((lang) => [
    checkBreadcrumbLinks(lang),
    checkBlogLink(lang),
    getSettings(lang),
    getNavigation(lang),
    getStats(lang),
    getHomePage(lang),
    getAboutPage(lang),
    getContactPage(lang),
    getProjectPage(lang),
    getNotFoundPage(lang),
    getServices(lang),
    getProjects(lang),
  ]),
);
