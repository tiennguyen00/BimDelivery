# 0025 · SEO blog: tables and extra structured data

**Status**: Assumed
**Date**: 2026-12-02
**Authorized by**: tiennguyen00, during /develop
**Scope feature**: 20, SEO blog (`docs/scope/scope.md`), extending spec [0021](0021-blog-in-sanity/index.md)

## Owed decision

Spec 0021 allows no block in a post's body beyond text and images, and gives an editor no way to add structured data (the JSON summary search engines read, also called JSON-LD). The SEO team's first three articles each hold a table, and each comes with a JSON-LD file holding a `FAQPage`, and one a `HowTo`. Two things had no recorded decision: how a table is stored, edited, and drawn, and which pasted JSON-LD a post may carry.

## Assumption built on

1. **Extra structured data** is one optional text field on a post, `structuredData`, in Sanity. An editor pastes JSON, with or without its `<script>` tags. One pure function, `readStructuredData` (`src/lib/post-fields.ts`), reads it for both the Studio and the build. It refuses broken JSON, a part with no `@type`, a `@context` other than schema.org, and any part the site already writes (`SITE_SCHEMA_TYPES`: the company, the website, the breadcrumbs, and the article). Accepted parts are written as one more JSON-LD script on that post, after its `BlogPosting`, through `jsonLdScript`.
2. **A table** is a `bodyTable` block: rows of plain text cells. The first row heads the columns and the first column names the rows. `tableProblems` (same file) refuses fewer than two rows or columns, rows of different lengths, a column with no heading (the corner may be blank), and a table with no words under its headings.
3. **Editing a table** uses the grid from `@sanity/table`, pinned to 3.1.20, the newest release that shares the Studio's `@sanity/ui` 4.4.9. That grid has no paste of its own, so `studio/components/body-table-input.tsx` adds pasting from Word, Excel, and Google Docs.
4. **Drawing a table** is a real `<table>` in a box that scrolls sideways when it is too wide, so the page never does. The box takes keyboard focus and is named by the table's own headings.

## Code area

- `src/lib/post-fields.ts`, `src/lib/sanity.ts`, `src/lib/blog.ts`, `src/content.config.ts`
- `src/components/blog/body/PostTable.astro`, `src/components/blog/PostBody.astro`, `src/pages/blog/[slug].astro`
- `studio/schema-types/` (`body-table.ts`, `post-body.ts`, `post.ts`), `studio/components/`

## Requirements

- A post with no `structuredData` and no table builds exactly as before.
- A post with `structuredData` carries one extra JSON-LD script, and still exactly one `BlogPosting`.
- The Studio refuses to publish, and the build fails naming the post, when `structuredData` or a table breaks a rule above.
- A table pasted from Word or Excel fills the grid, with a line break inside a cell turned into a space.
- A table's headings are `<th>`s with a `scope`, and no screen size scrolls sideways.

## Ratify

This decision was recorded by /develop, not deliberated. Run `/architect SEO blog` to deliberate and ratify it, and to fold it into spec 0021's AC-4, AC-11, and AC-15. Until then it stays flagged as an owed decision; it does not block marking the feature `done`.
