/**
 * Reading a table off the clipboard (spec 0025). Pure, apart from the
 * browser's own HTML parser, which runs no script and loads nothing.
 */

export type Cells = readonly (readonly string[])[];

/** A cell of the grid, both counted from 0. */
export type Place = Readonly<{ row: number; column: number }>;

const tidy = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** A cell's words on one line: a line break or a new paragraph is a space. */
const cellText = (cell: Element): string => {
  const copy = cell.cloneNode(true) as Element;
  copy.querySelectorAll('br, p, div, li').forEach((node) => node.after(' '));
  return tidy(copy.textContent ?? '');
};

/** The first table in pasted HTML (Word, Excel, Google Docs and Sheets). */
const fromHtml = (html: string): Cells => {
  const table = new DOMParser()
    .parseFromString(html, 'text/html')
    .querySelector('table');
  return table === null
    ? []
    : [...table.rows].map((row) => [...row.cells].map(cellText));
};

/** Rows on lines, cells between tabs: what plain text keeps of a table. */
const fromText = (text: string): Cells =>
  text.includes('\t')
    ? text
        .replace(/\r?\n$/, '')
        .split(/\r?\n/)
        .map((line) => line.split('\t').map(tidy))
    : [];

/** Every row as wide as the widest, blank cells at the end. */
const squared = (cells: Cells): Cells => {
  const width = Math.max(0, ...cells.map((row) => row.length));
  return cells.map((row) =>
    Array.from({ length: width }, (_, column) => row[column] ?? ''),
  );
};

/** The pasted cells, or `undefined` when it is not more than one cell. */
export const pastedCells = (html: string, text: string): Cells | undefined => {
  const table = fromHtml(html);
  const cells = squared(table.length > 0 ? table : fromText(text));
  return cells.length > 1 || (cells[0] ?? []).length > 1 ? cells : undefined;
};

/** The grid with `pasted` written from `place` on, grown to hold it. */
export const fillFrom = (grid: Cells, pasted: Cells, place: Place): Cells => {
  const height = Math.max(grid.length, place.row + pasted.length);
  const rows = Array.from({ length: height }, (_, row) => {
    const before = grid[row] ?? [];
    const added = pasted[row - place.row] ?? [];
    const width = Math.max(
      before.length,
      added.length === 0 ? 0 : place.column + added.length,
    );
    return Array.from(
      { length: width },
      (_, column) => added[column - place.column] ?? before[column] ?? '',
    );
  });
  return squared(rows);
};
