import { defineArrayMember, defineField, defineType } from 'sanity';
import {
  LINK_PATTERN,
  bodyProblems,
  type BodyItem,
} from '../../src/lib/post-fields';

/**
 * A blog post's body (spec 0021): paragraphs, two heading levels, bullet and
 * numbered lists, bold, italic, links, images, and tables (spec 0025). No
 * `h1` (the post's title is the page's one), no raw HTML, no other block
 * types.
 *
 * The whole body rules (an `h3` before the first `h2`, a list nested too
 * deep, a broken table, an empty body) are `bodyProblems` from `src/lib/post-fields.ts`, the
 * same function the site's build runs, so the two never disagree.
 */
export const postBody = defineType({
  name: 'postBody',
  title: 'Body',
  type: 'array',
  of: [
    defineArrayMember({
      type: 'block',
      styles: [
        { title: 'Paragraph', value: 'normal' },
        { title: 'Heading 2', value: 'h2' },
        { title: 'Heading 3', value: 'h3' },
      ],
      lists: [
        { title: 'Bullets', value: 'bullet' },
        { title: 'Numbers', value: 'number' },
      ],
      marks: {
        decorators: [
          { title: 'Bold', value: 'strong' },
          { title: 'Italic', value: 'em' },
        ],
        annotations: [
          defineArrayMember({
            name: 'link',
            title: 'Link',
            type: 'object',
            fields: [
              defineField({
                name: 'href',
                title: 'Address',
                type: 'string',
                description:
                  'A full address starting with https:// (or http://), an email as mailto:name@example.com, or a page on this site starting with /, for example /contact-us. Links open in the same tab.',
                validation: (rule) =>
                  rule
                    .required()
                    .custom((href) =>
                      href === undefined || LINK_PATTERN.test(href)
                        ? true
                        : 'Start with https://, http://, mailto:, or / for a page on this site.',
                    ),
              }),
              defineField({
                name: 'nofollow',
                title: 'Ask search engines not to follow this link',
                type: 'boolean',
                description:
                  'Tick it for a paid, sponsored, or untrusted link (rel="nofollow").',
                initialValue: false,
              }),
            ],
          }),
        ],
      },
    }),
    defineArrayMember({ type: 'bodyImage' }),
    defineArrayMember({ type: 'bodyTable' }),
  ],
  validation: (rule) =>
    rule.custom(
      (body) =>
        bodyProblems(body as readonly BodyItem[] | undefined)[0] ?? true,
    ),
});
