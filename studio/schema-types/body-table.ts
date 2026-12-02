import { defineArrayMember, defineField, defineType } from 'sanity';
import { tableProblems, type BodyItem } from '../../src/lib/post-fields';
import { BodyTableInput } from '../components/body-table-input';

/** One row of a table in a post's body: its cells, as plain text. */
export const bodyTableRow = defineType({
  name: 'bodyTableRow',
  title: 'Row',
  type: 'object',
  fields: [
    defineField({
      name: 'cells',
      title: 'Cells',
      type: 'array',
      of: [defineArrayMember({ type: 'string' })],
    }),
  ],
});

/**
 * A table inside a blog post's body (spec 0025): a grid of plain text cells,
 * edited in `@sanity/table`'s grid or pasted whole from Word, Excel, or
 * Google Docs. Its rules are `tableProblems`, the same function the site's
 * build runs; `bodyProblems` runs it too, so a bad table stops Publish with
 * its block's position.
 */
export const bodyTable = defineType({
  name: 'bodyTable',
  title: 'Table',
  type: 'object',
  description:
    'The first row heads the columns, and the first column names the rows. Plain text only.',
  fields: [
    defineField({
      name: 'rows',
      title: 'Rows',
      type: 'array',
      of: [defineArrayMember({ type: 'bodyTableRow' })],
    }),
  ],
  components: { input: BodyTableInput },
  validation: (rule) =>
    rule.custom((value) => {
      const problem = tableProblems((value as BodyItem | undefined)?.rows)[0];
      return problem === undefined ? true : `The table ${problem}`;
    }),
  preview: {
    select: { rows: 'rows' },
    prepare: ({ rows }: { rows?: BodyItem['rows'] }) => ({
      title: 'Table',
      subtitle: (rows?.[0]?.cells ?? []).join(' | '),
    }),
  },
});
