import type { SlugValidationContext } from 'sanity';
import { API_VERSION } from '../project';

/**
 * A slug check for one document type: the slug is unique within its language
 * (spec 0019, and spec 0021 for posts). Two languages may share one, since
 * each language gets its own pages. The draft and the published copy of the
 * same document do not count as a clash.
 */
export const uniqueInLanguage =
  (type: string) =>
  async (slug: string, context: SlugValidationContext): Promise<boolean> => {
    const { document, getClient } = context;
    const id = (document?._id ?? '').replace(/^drafts\./, '');
    const count = await getClient({ apiVersion: API_VERSION }).fetch<number>(
      'count(*[_type == $type && slug.current == $slug && lang == $lang && !(_id in [$id, $draft])])',
      { type, slug, lang: document?.lang ?? '', id, draft: `drafts.${id}` },
    );
    return count === 0;
  };
