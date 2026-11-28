import { orderableDocumentListDeskItem } from '@sanity/orderable-document-list';
import type { StructureResolver } from 'sanity/structure';

/**
 * The Studio's lists. Projects, in the site's order, reordered by drag and
 * drop (spec 0019); a reorder writes the published documents directly, so it
 * goes live at once, with no draft step. Blog posts (spec 0021), newest
 * published first, a plain list. `previewRequest` is not listed anywhere.
 */
export const structure: StructureResolver = (S, context) =>
  S.list()
    .title('Content')
    .items([
      orderableDocumentListDeskItem({
        type: 'project',
        title: 'Projects',
        S,
        context,
      }),
      S.listItem()
        .title('Blog posts')
        .schemaType('post')
        .child(
          S.documentTypeList('post')
            .title('Blog posts')
            .defaultOrdering([{ field: 'publishedAt', direction: 'desc' }]),
        ),
    ]);
