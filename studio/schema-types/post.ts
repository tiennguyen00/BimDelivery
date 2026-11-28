import { defineField, defineType } from 'sanity';
import { LOCALES } from '../../src/i18n/locales';
import {
  EXCERPT_MAX,
  EXCERPT_MIN,
  POST_SLUG_MAX,
  POST_TITLE_MAX,
  RESERVED_POST_SLUGS,
} from '../../src/lib/post-fields';
import { SLUG_PATTERN } from '../../src/lib/project-fields';
import { PHOTO_NOTICE } from './photo';
import { uniqueInLanguage } from './unique-slug';

const pad = (value: number): string => String(value).padStart(2, '0');

/**
 * Today in the editor's own time zone, `YYYY-MM-DD`. Only the Studio checks
 * dates against today: the build runs on UTC and editors on UTC+7, so a
 * build check would refuse a post published before 07:00 in Vietnam.
 */
const today = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const notAfterToday = (date: string | undefined): true | string =>
  date === undefined || date <= today() ? true : 'This date is in the future.';

/**
 * One blog post and its page, `/blog/<slug>` (spec 0021). Every rule here is
 * one the site's build checks too (`src/content.config.ts`), so the Studio
 * refuses to publish what the build would reject.
 */
export const post = defineType({
  name: 'post',
  title: 'Blog post',
  type: 'document',
  orderings: [
    {
      title: 'Newest first',
      name: 'publishedAtDesc',
      by: [{ field: 'publishedAt', direction: 'desc' }],
    },
  ],
  fields: [
    defineField({
      name: 'lang',
      title: 'Language',
      type: 'string',
      initialValue: LOCALES[0],
      // Read only while the site has one language.
      readOnly: LOCALES.length === 1,
      hidden: LOCALES.length === 1,
      options: { list: [...LOCALES] },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      description: `The page's main heading and the card's title. At most ${POST_TITLE_MAX} characters.`,
      validation: (rule) => rule.required().max(POST_TITLE_MAX),
    }),
    defineField({
      name: 'slug',
      title: 'Address',
      type: 'slug',
      description:
        'The post lives at /blog/<this>. Changing it after publishing breaks the old address, and the links and search ranking it earned, until redirects exist.',
      options: {
        source: 'title',
        maxLength: POST_SLUG_MAX,
        isUnique: uniqueInLanguage('post'),
      },
      validation: (rule) =>
        rule.required().custom((slug) => {
          const value = slug?.current;
          if (value === undefined) return true;
          if (!SLUG_PATTERN.test(value)) {
            return 'Lowercase words joined by hyphens, for example how-bim-cuts-rework.';
          }
          if (value.length > POST_SLUG_MAX) {
            return `At most ${POST_SLUG_MAX} characters.`;
          }
          return RESERVED_POST_SLUGS.includes(value)
            ? `"${value}" is kept for the blog's own pages. Pick another address.`
            : true;
        }),
    }),
    defineField({
      name: 'excerpt',
      title: 'Excerpt',
      type: 'text',
      rows: 3,
      description: `The card's text on /blog, and the search description when "Search engines" is empty. ${EXCERPT_MIN} to ${EXCERPT_MAX} characters.`,
      validation: (rule) => rule.required().min(EXCERPT_MIN).max(EXCERPT_MAX),
    }),
    defineField({
      name: 'cover',
      title: 'Cover photo',
      type: 'photo',
      description: `The card, the top of the post, and the share card. ${PHOTO_NOTICE}`,
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'publishedAt',
      title: 'Published on',
      type: 'date',
      description:
        'The date the post shows, and the list order (newest first). Not in the future.',
      initialValue: today,
      validation: (rule) =>
        rule.required().custom((date) => notAfterToday(date)),
    }),
    defineField({
      name: 'updatedAt',
      title: 'Updated on',
      type: 'date',
      description:
        'Set this only when you change what the post says, not for a typo fix. Not before the published date, not in the future.',
      validation: (rule) =>
        rule.custom((date, context) => {
          const publishedAt = (context.document as { publishedAt?: string })
            ?.publishedAt;
          if (
            date !== undefined &&
            publishedAt !== undefined &&
            date < publishedAt
          ) {
            return 'This is before the published date.';
          }
          return notAfterToday(date);
        }),
    }),
    defineField({
      name: 'seo',
      title: 'Search engines',
      type: 'seo',
      description:
        'Optional. Left empty, the search title is the post title with the site name, and the description is the excerpt.',
    }),
    defineField({
      name: 'body',
      title: 'Body',
      type: 'postBody',
      description:
        'Start each section with a Heading 2; use Heading 3 only inside one. Lists go at most two levels deep.',
    }),
  ],
  preview: {
    select: { title: 'title', subtitle: 'publishedAt', media: 'cover' },
  },
});
