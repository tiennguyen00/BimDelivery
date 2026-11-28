import { defineField, defineType } from 'sanity';
import { CAPTION_MAX } from '../../src/lib/post-fields';
import { photo } from './photo';

/**
 * A photo inside a blog post's body (spec 0021): the `photo` type's upload,
 * focal point, crop, alt text, and public upload notice, plus an optional
 * caption shown under it.
 */
export const bodyImage = defineType({
  name: 'bodyImage',
  title: 'Image',
  type: 'image',
  description: photo.description,
  options: photo.options,
  fields: [
    ...(photo.fields ?? []),
    defineField({
      name: 'caption',
      title: 'Caption',
      type: 'string',
      description: `Optional, shown under the photo. At most ${CAPTION_MAX} characters.`,
      validation: (rule) => rule.max(CAPTION_MAX),
    }),
  ],
  validation: (rule) =>
    rule.custom((value) =>
      value === undefined || value.asset ? true : 'Upload a photo.',
    ),
  preview: {
    select: { title: 'caption', subtitle: 'alt', media: 'asset' },
    prepare: ({ title, subtitle, media }) => ({
      title: typeof title === 'string' && title !== '' ? title : 'Image',
      subtitle,
      media,
    }),
  },
});
