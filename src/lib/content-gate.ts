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
 * value of the call is the checking it does on the way. One check here is
 * its own: the navigation must link to every page a breadcrumb trail names
 * (spec 0023 for projects, spec 0021 for blog posts).
 *
 * When a real page takes a getter over, drop it from this list. When the list
 * is empty, delete the file.
 */
import { LOCALES, type Locale } from '../i18n/locales';
import { BLOG_PATH } from './blog';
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
 * The breadcrumbs take their names from the navigation: a project's from the
 * menu links to `/` and `/project` (spec 0023), a post's middle step from
 * the footer link to `/blog`, since the header has none (spec 0021). A
 * navigation missing any of them fails here, by language, rather than
 * leaving those pages without their trail.
 */
const checkBreadcrumbLinks = async (lang: Locale): Promise<void> => {
  const { items, footerLinks } = await getNavigation(lang);
  const missing = [
    ...BREADCRUMB_PARENTS.filter((href) => navLabel(items, href) === undefined),
    ...(navLabel(footerLinks, BLOG_PATH) === undefined
      ? [`${BLOG_PATH} (footer)`]
      : []),
  ];
  if (missing.length > 0) {
    throw new Error(
      `[content] navigation/${lang}: no link to ${missing.join(' or ')}; the project and blog post breadcrumbs take their names from these links (specs 0023 and 0021)`,
    );
  }
};

await Promise.all(
  LOCALES.flatMap((lang) => [
    checkBreadcrumbLinks(lang),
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
