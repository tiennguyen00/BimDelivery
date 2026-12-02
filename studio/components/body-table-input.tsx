import type { ClipboardEvent } from 'react';
import { TableComponent, type TableRow, type TableValue } from '@sanity/table';
import { Card, Stack, Text, TextArea } from '@sanity/ui';
import { set, type ObjectInputProps } from 'sanity';
import { fillFrom, pastedCells, type Cells, type Place } from './pasted-table';

const ROW_TYPE = 'bodyTableRow';

/** The grid as rows Sanity stores, each row that was there keeping its key. */
const toRows = (cells: Cells, before: readonly TableRow[]): TableRow[] =>
  cells.map((row, index) => ({
    _type: ROW_TYPE,
    _key: before[index]?._key ?? crypto.randomUUID(),
    cells: [...row],
  }));

/** Which cell of the grid an element sits in; the first when it is in none. */
const placeOf = (target: EventTarget): Place => {
  const cell = target instanceof Element ? target.closest('td') : null;
  const row = cell?.closest('tr');
  return { row: row?.rowIndex ?? 0, column: cell?.cellIndex ?? 0 };
};

/**
 * A table's editor (spec 0025): `@sanity/table`'s grid, which has no paste of
 * its own, plus pasting a whole table from Word, Excel, or Google Docs. Into
 * an empty table it fills the whole table; into a cell it fills from that
 * cell on, adding rows and columns when it needs them. One pasted value is
 * left to the browser.
 */
export const BodyTableInput = (props: ObjectInputProps) => {
  const value = props.value as TableValue | undefined;
  const rows = value?.rows ?? [];

  const paste = (event: ClipboardEvent) => {
    if (props.readOnly === true) return;
    const pasted = pastedCells(
      event.clipboardData.getData('text/html'),
      event.clipboardData.getData('text/plain'),
    );
    if (pasted === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    const grid = fillFrom(
      rows.map((row) => row.cells ?? []),
      pasted,
      placeOf(event.target),
    );
    props.onChange(set(toRows(grid, rows), ['rows']));
  };

  return (
    <div onPasteCapture={paste}>
      <Stack gap={3}>
        {rows.length === 0 ? (
          <TextArea
            aria-label="Paste a table"
            placeholder="Paste a table here from Word, Excel, or Google Docs"
            readOnly
            rows={2}
          />
        ) : (
          <Text size={1} muted>
            Paste cells from Word, Excel, or Google Docs into any cell to fill
            from there.
          </Text>
        )}
        <Card overflow="auto">
          <TableComponent
            {...(props as Parameters<typeof TableComponent>[0])}
            rowType={ROW_TYPE}
          />
        </Card>
      </Stack>
    </div>
  );
};
