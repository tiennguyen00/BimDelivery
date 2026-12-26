/**
 * The Project page's filter (spec 0014, revised 2026-10-09): the service tabs
 * and the two dropdowns in the hero narrow the photo wall to the projects
 * that match every choice. It also pages the wall (2026-12-26): only the
 * first matching tiles show, a page at a time, and the More button under the
 * wall shows the next page.
 *
 * Like the other scripts, it enhances markup that is already complete. The
 * wall ships with every project showing, and the form ships `no-js:hidden`
 * and the More block `hidden`, so with JavaScript off the visitor sees the
 * whole wall and no control that does nothing. A failed script leaves the
 * form showing over a full wall, which still lists every project.
 *
 * Matching is by name. Each field's `name` is a `data-` attribute on every
 * tile, written at build from `src/lib/project-gallery.ts`, and a tile shows
 * when, for every field with a value, that value is one of its attribute's
 * values. An attribute may hold several, separated by `|` (a project's
 * categories, spec 0019); one with a single value must equal it. An empty
 * value ("All", "Any") matches everything. So a new filter is a new field
 * and a new attribute, never a change here.
 *
 * Paging comes after matching: the filter always searches every project, and
 * the page cuts the matches, never the wall before it. So a filter never
 * misses a match that sat past the first page. Each filter change starts
 * again from one page; each More press adds one page to the tiles already
 * showing, so the state lives in the DOM (which tiles are `hidden`), not here.
 *
 * It reads these hooks, written in markup, never in content:
 *
 * - `data-project-filter` on the form, holding the id of the list it filters.
 * - `data-project-filter-status` on the polite status line, with the page's
 *   `data-locale` and the `data-one` and `data-other` templates, each with a
 *   `{count}` slot. A browser script cannot see `Astro.currentLocale`, the
 *   reason `counters.ts` gives.
 * - `data-project-filter-empty` on the block shown in place of an emptied
 *   wall. Its button is a native `type="reset"` for the form.
 * - `data-project-more` on the More block, holding the page size, with
 *   `data-project-more-progress` (its `data-locale` and `data-template`,
 *   with `{shown}` and `{total}` slots) and `data-project-more-button`.
 *   Without it, or with no valid page size, every match shows.
 *
 * A tile is hidden with the `hidden` attribute, so the grid closes up behind
 * it. A tile the scroll reveal is still holding back (`reveal.ts`) reveals
 * as usual when the filter or More brings it into view. Nothing here
 * animates, so reduced motion needs no check of its own. After each change
 * the visitor makes, it sends `project-filter:change` from the list, naming
 * the tiles to play in (`detail.tiles`): every shown one after a filter
 * change, only the new ones after More. `enter.ts` plays them (2026-10-26);
 * with that script absent the event goes unheard and the wall simply redraws.
 *
 * After a More press, focus moves to the first new tile's link, so a
 * keyboard or screen reader visitor lands where the new projects start and
 * not on a button that may have gone.
 *
 * Writes go through `toggleAttribute` and `replaceChildren`,
 * never property assignment, for the `no-param-reassign` reason given in
 * `counters.ts`.
 */

/** Sent from the list after a visitor's change; `enter.ts` listens for it. */
const FILTER_EVENT = 'project-filter:change';

type More = Readonly<{
  root: HTMLElement;
  button: HTMLButtonElement;
  progress: HTMLElement | null;
  /** The tiles shown at first, and how many each press adds. */
  pageSize: number;
}>;

type Hooks = Readonly<{
  form: HTMLFormElement;
  list: HTMLElement;
  tiles: readonly HTMLElement[];
  status: HTMLElement | null;
  empty: HTMLElement | null;
  more: More | null;
}>;

/** What one redraw left on the wall. */
type Redraw = Readonly<{
  /** Every tile the form's choices match, in wall order. */
  matching: readonly HTMLElement[];
  /** The ones showing: the first of `matching`, up to the limit. */
  shown: readonly HTMLElement[];
}>;

/** The fields with a value: the visitor's active choices, by field name. */
const choicesOf = (
  form: HTMLFormElement,
): readonly (readonly [string, string])[] =>
  [...new FormData(form)].flatMap(([name, value]) =>
    typeof value === 'string' && value !== '' ? [[name, value] as const] : [],
  );

/** Between a key's values; `KEY_SEPARATOR` in `project-gallery.ts`. */
const SEPARATOR = '|';

const matches = (
  tile: HTMLElement,
  choices: readonly (readonly [string, string])[],
): boolean =>
  choices.every(([name, value]) =>
    (tile.dataset[name] ?? '').split(SEPARATOR).includes(value),
  );

const formatCount = (locale: string | undefined, count: number): string =>
  new Intl.NumberFormat(locale).format(count);

/**
 * "4 projects shown": the template the page's plural rules pick, `one` or
 * `other` (any other category falls back to `other`), with the count
 * formatted for the page's locale.
 */
const countLine = (status: HTMLElement, count: number): string => {
  const { locale, one = '', other = '' } = status.dataset;
  const template =
    new Intl.PluralRules(locale).select(count) === 'one' ? one : other;
  return template.replace('{count}', formatCount(locale, count));
};

/** "Showing 8 of 23 projects", for the More block's line. */
const progressLine = (
  progress: HTMLElement,
  shown: number,
  total: number,
): string => {
  const { locale, template = '' } = progress.dataset;
  return template
    .replace('{shown}', formatCount(locale, shown))
    .replace('{total}', formatCount(locale, total));
};

/** One page with paging on, else no limit at all. */
const firstPage = (more: More | null): number =>
  more?.pageSize ?? Number.POSITIVE_INFINITY;

/**
 * Shows the first `limit` matching tiles and hides the rest, then sets the
 * empty block and the More block to match: More shows only while some
 * matches are still hidden.
 */
const draw = ({ form, tiles, empty, more }: Hooks, limit: number): Redraw => {
  const choices = choicesOf(form);
  const matching = tiles.filter((tile) => matches(tile, choices));
  const shown = matching.slice(0, limit);
  const showing = new Set(shown);

  tiles.forEach((tile) => {
    tile.toggleAttribute('hidden', !showing.has(tile));
  });
  empty?.toggleAttribute('hidden', matching.length > 0);
  if (more) {
    more.root.toggleAttribute('hidden', shown.length >= matching.length);
    more.progress?.replaceChildren(
      progressLine(more.progress, shown.length, matching.length),
    );
  }
  return { matching, shown };
};

/**
 * Reads the redraw out on the status line: "Showing 8 of 12 projects" while
 * the matches run past one page, else "4 projects shown".
 */
const announce = ({ status, more }: Hooks, { matching, shown }: Redraw) => {
  if (!status) return;
  const progress =
    more && matching.length > more.pageSize ? more.progress : null;
  status.replaceChildren(
    progress
      ? progressLine(progress, shown.length, matching.length)
      : countLine(status, matching.length),
  );
};

/** Tells `enter.ts` which tiles to play in. */
const sendChange = (list: HTMLElement, tiles: readonly HTMLElement[]) => {
  list.dispatchEvent(
    new CustomEvent(FILTER_EVENT, { bubbles: true, detail: { tiles } }),
  );
};

const findMore = (): More | null => {
  const root = document.querySelector<HTMLElement>('[data-project-more]');
  const button = root?.querySelector<HTMLButtonElement>(
    '[data-project-more-button]',
  );
  const pageSize = Number(root?.dataset.projectMore);
  if (!root || !button || !Number.isInteger(pageSize) || pageSize < 1) {
    return null;
  }
  return {
    root,
    button,
    progress: root.querySelector<HTMLElement>('[data-project-more-progress]'),
    pageSize,
  };
};

const startFilter = (): void => {
  const form = document.querySelector<HTMLFormElement>(
    'form[data-project-filter]',
  );
  const list = form
    ? document.getElementById(form.dataset.projectFilter ?? '')
    : null;
  if (!form || !list) return;

  const hooks: Hooks = {
    form,
    list,
    tiles: [...list.children].filter(
      (child): child is HTMLElement => child instanceof HTMLElement,
    ),
    status: document.querySelector<HTMLElement>('[data-project-filter-status]'),
    empty: document.querySelector<HTMLElement>('[data-project-filter-empty]'),
    more: findMore(),
  };

  /** A filter change: back to one page of the new matches. */
  const refilter = (): void => {
    const redraw = draw(hooks, firstPage(hooks.more));
    announce(hooks, redraw);
    sendChange(list, redraw.shown);
  };

  form.addEventListener('change', refilter);

  // Enter in a field would submit the form and reload the page.
  form.addEventListener('submit', (event) => {
    event.preventDefault();
  });

  /**
   * The `reset` event fires before the fields go back to their defaults, so
   * the wall is redrawn on the next task, once they have. The reset button
   * lives in the empty block, which the redraw hides, so focus would fall to
   * the page: it moves to the first tile's link instead, the wall the
   * visitor asked for.
   */
  form.addEventListener('reset', () => {
    const fromEmpty = hooks.empty?.contains(document.activeElement) ?? false;
    setTimeout(() => {
      refilter();
      if (fromEmpty) list.querySelector<HTMLElement>('a')?.focus();
    });
  });

  /**
   * More: one page on from the tiles showing now. The new tiles are the ones
   * past the old count, since the choices have not changed. Focus moves to
   * the first of them, before the button can hide under it.
   */
  hooks.more?.button.addEventListener('click', () => {
    const before = hooks.tiles.filter((tile) => !tile.hidden).length;
    const redraw = draw(hooks, before + firstPage(hooks.more));
    const added = redraw.shown.slice(before);
    announce(hooks, redraw);
    sendChange(list, added);
    added[0]?.querySelector<HTMLElement>('a')?.focus();
  });

  // Catches up with a form the browser restored (the back button), quietly,
  // so a visitor arriving on the page hears nothing extra.
  draw(hooks, firstPage(hooks.more));
};

startFilter();
