# 0024 · SEO blog: the descriptions of the later list pages

**Status**: Assumed
**Date**: 2026-11-28
**Authorized by**: tiennguyen00, during /develop
**Scope feature**: 20, SEO blog (`docs/scope/scope.md`), built from spec [0021](0021-blog-in-sanity/index.md)

## Owed decision

Spec 0021 gives `/blog` and every `/blog/page/<n>` the same description, `blogPage.seo.description` (AC-14; only the title adds the page number). Spec 0023's build check refuses two pages with one description (its AC-4, enforced once `enforce: true` is set), so the first time the blog passes 12 posts the build would fail. Spec 0021 names no other source for a later page's description.

A second, smaller gap of the same kind: spec 0023 says a post's breadcrumbs are "Home, Blog, the post title", and takes each name from a navigation link's label. The header has no Blog link (spec 0021 AC-17 keeps it unchanged), so the label for `/blog` had no named source.

## Assumption built on

1. `blogPage` gains a required `pageDescription`, a template with `{description}` and `{page}` (and optionally `{total}`), filled by the same pure `fill` as `pageTitle`, for page 2 onward. The schema refuses it without `{description}` and `{page}`, exactly as it refuses `pageTitle` without its placeholders. Page 1 (`/blog`) keeps `blogPage.seo.description` as is. The English copy is `{description} Page {page} of {total}.`, so a later page's description may run past 160 characters, which the build check only warns about.
2. The Blog crumb's name is the label of the `navigation.footerLinks` entry whose `href` is `/blog` (the footer link spec 0021 adds). The content gate fails the build when no footer link points at `/blog`, the way it already fails on a missing `/` or `/project` header link. Home keeps the header link's label, as projects do.

## Code area

- `src/content.config.ts` (the `blogPage` schema), `src/content/blogPage/en/blog.yaml`
- `src/lib/blog.ts` (`listHead`, `postBreadcrumbs`), `src/lib/content-gate.ts`

## Requirements

- `/blog/page/<n>` has a description no other page has, from `fill(blogPage.pageDescription, { description, page, total })`.
- A `pageDescription` without `{description}` or `{page}` fails the build by name.
- Each post's site graph holds a `BreadcrumbList`: Home, then the footer link's label for `/blog`, then the post title.
- A navigation entry with no footer link to `/blog` fails the build, naming the language.

## Ratify

This decision was recorded by /develop, not deliberated. Run `/architect SEO blog` to deliberate and ratify it, and to fold it into spec 0021's AC-14. Until then it stays flagged as an owed decision; it does not block marking the feature `done`.
