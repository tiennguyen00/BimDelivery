/**
 * The one loader every Sanity collection uses (spec 0019, shared by spec
 * 0021): `projects` and `posts` each pass their collection name, query,
 * mapping, and order key, and get the same behaviour.
 *
 * - One query, in the perspective the build asks for: `published` (no token)
 *   for production, `drafts` (the Viewer token) for a preview.
 * - Each document is mapped to a new object (`toData`) and checked by the
 *   collection's schema. Every message names the collection, the document
 *   (`<lang>/<slug>` and its Sanity `_id`), then Zod's field.
 * - A failure, published and strict: the build stops, naming every invalid
 *   document. Published and lenient (a manual run): the document is left out
 *   with a warning. In a preview: the draft gives way to its published
 *   version when that passes, else it is left out, with a warning, so one
 *   unfinished draft never fails a preview.
 * - Two documents with one `<lang>/<slug>` are caught before either is
 *   stored: a strict build stops naming both ids; a lenient or preview build
 *   keeps the first by `orderKey` and warns.
 * - The store is cleared first, so an unpublished or deleted document never
 *   lingers from an earlier build.
 *
 * The build config is passed in rather than read here, so this file needs
 * nothing from `astro:env` and the collection file reads it once.
 */
import type { Loader } from 'astro/loaders';
import {
  documentLabel,
  entryIdOf,
  publishedId,
  sanityClient,
  type SanityBuildConfig,
  type SanityPerspective,
} from './sanity';

type Doc = Record<string, unknown>;

export type SanityLoaderOptions = Readonly<{
  /** The collection's name, as every build message says it. */
  collection: string;
  /** The GROQ query that returns every document of the collection. */
  query: string;
  /** One document as the collection's data, a new object; never throws. */
  toData: (doc: unknown) => Readonly<Record<string, unknown>>;
  /**
   * Which of two documents sharing one `<lang>/<slug>` comes first, and so is
   * kept by a lenient or preview build. The getters do the real sorting.
   */
  orderKey: (doc: Doc) => string;
  config: SanityBuildConfig;
}>;

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

type Checked =
  | Readonly<{
      ok: true;
      id: string;
      order: string;
      data: Record<string, unknown>;
      label: string;
    }>
  | Readonly<{ ok: false; message: string }>;

export const sanityLoader = ({
  collection,
  query,
  toData,
  orderKey,
  config,
}: SanityLoaderOptions): Loader => ({
  name: `sanity-${collection}`,
  load: async ({ store, parseData, logger, generateDigest }) => {
    const preview = config.perspective === 'drafts';
    const strict = !preview && !config.lenient;

    const read = async (
      perspective: SanityPerspective,
    ): Promise<readonly Doc[]> => {
      const result = sanityClient(config, perspective, collection);
      if (!result.ok) throw new Error(result.reason);
      try {
        return await result.client.fetch(query);
      } catch (error) {
        throw new Error(
          `[content] ${collection}: could not read Sanity project "${config.projectId}", dataset "${config.dataset}" (${perspective}): ${messageOf(error)}`,
          { cause: error },
        );
      }
    };

    const check = async (doc: Doc): Promise<Checked> => {
      const label = documentLabel(doc);
      try {
        const data = await parseData({
          id: entryIdOf(doc) ?? label,
          data: { ...toData(doc) },
        });
        return {
          ok: true,
          id: entryIdOf(doc) ?? '',
          order: orderKey(doc),
          data,
          label,
        };
      } catch (error) {
        return {
          ok: false,
          message: `[content] ${collection}: ${label} is invalid. ${messageOf(error)}`,
        };
      }
    };

    const [documents, published] = await Promise.all([
      read(config.perspective),
      preview ? read('published') : Promise.resolve([]),
    ]);

    const results = await Promise.all(
      documents.map(async (doc): Promise<Checked> => {
        const first = await check(doc);
        if (first.ok || !preview) return first;
        const fallback = published.find(
          (candidate) => publishedId(candidate._id) === publishedId(doc._id),
        );
        const second =
          fallback === undefined ? undefined : await check(fallback);
        if (second?.ok) {
          logger.warn(
            `${first.message}\nThis preview shows its published version instead.`,
          );
          return second;
        }
        return {
          ok: false,
          message: `${first.message}\nLeft out of this preview: it has no valid published version.`,
        };
      }),
    );

    const failures = results.flatMap((result) =>
      result.ok ? [] : [result.message],
    );
    if (strict && failures.length > 0) {
      throw new Error(failures.join('\n\n'));
    }
    failures.forEach((message) => {
      logger.warn(
        preview ? message : `${message}\nLeft out of this lenient run.`,
      );
    });

    const valid = results
      .flatMap((result) => (result.ok ? [result] : []))
      .toSorted((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0));
    const kept = valid.filter((entry, index) => {
      const earlier = valid
        .slice(0, index)
        .find((other) => other.id === entry.id);
      if (earlier === undefined) return true;
      const message = `[content] ${collection}: ${earlier.label} and ${entry.label} share "${entry.id}". Each slug must be unique within a language.`;
      if (strict) throw new Error(message);
      logger.warn(`${message}\nKeeping the first, leaving out the second.`);
      return false;
    });

    store.clear();
    kept.forEach(({ id, data }) => {
      store.set({ id, data, digest: generateDigest(data) });
    });
  },
});
