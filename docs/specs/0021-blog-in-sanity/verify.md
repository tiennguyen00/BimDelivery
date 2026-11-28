# Verify: SEO blog · spec 0021 · updated 2026-11-28

_Steps derived from spec 0021 acceptance criteria (and spec 0024's assumed page descriptions). `/check verify` runs these; `/test` locks the durable ones. Steps marked "after handoff" need a step outside the repo first (the webhook filter, the Studio deploy, the merge, the invites)._

Built pages use spec 0023's `build.format: 'file'`, so a route lands at `dist/client/blog.html`, `dist/client/blog/<slug>.html`, and `dist/client/blog/page/<n>.html`, not the `index.html` paths AC-19 names.

## UI / manual

- [ ] With no published posts, visit `/blog` → the h1, the intro, and the empty message from `blogPage`; no cards, no pagination → AC-10
- [ ] Open the home page, a service page, and `/faq` → the footer's bottom row has a "Blog" link to `/blog` (from `navigation.footerLinks`); the header nav is unchanged → AC-17
- [ ] With 13 posts, visit `/blog` → 12 cards, newest `publishedAt` first; give two posts one date → they sort by Sanity `_id` → AC-8
- [ ] On `/blog` → each card shows its cover, published date, title as an h2, and excerpt, and the whole card is one link to `/blog/<slug>` named by its title → AC-8, AC-20
- [ ] On `/blog` → the first card's cover has `loading="eager"` and `fetchpriority="high"`; every other cover is lazy → AC-13
- [ ] Resize `/blog` → one column at 390px, two on a tablet, three from 1024px; no sideways page scroll at 390px → AC-8
- [ ] Visit `/blog/page/2` → the 13th post; a labelled pagination nav reading "Page 2 of 2"; the current page is not a link and carries `aria-current="page"`; the previous link goes to `/blog` → AC-9, AC-20
- [ ] Try `/blog/page/1` → not built (404); view source on every list page → no `rel="prev"` or `rel="next"` → AC-9
- [ ] With 12 posts or fewer → no pagination nav on `/blog` and no `/blog/page/*` file in `dist/client/` → AC-9
- [ ] View source on `/blog/page/2` → its title is `blogPage.pageTitle` filled ("…, page 2"), its description is `blogPage.pageDescription` filled ("… Page 2 of 2."), and its canonical is `https://bimdelivery.vn/blog/page/2` → AC-14, spec 0024
- [ ] Open a post → from the top: an "All posts" link to `/blog`, the title as the h1, the published date as `<time datetime="YYYY-MM-DD">`, the cover (eager, high priority), the body, then the CTA band from `blogPage.cta` → AC-11
- [ ] Set, then clear, a post's `updatedAt` → the "Updated" line and its `<time>` show only while it is set → AC-11
- [ ] Open a post with a rich body → paragraphs, h2 and h3 headings, bullet and numbered lists two levels deep, bold, italic, links, and images as `<figure>` with a `<figcaption>` only when the caption is set; the text column is about 65 characters wide → AC-11
- [ ] Inspect body links → one with `nofollow` ticked has `rel="nofollow"`; every other link has no `rel`; none opens a new tab → AC-12
- [ ] Inspect cover and body photos → `cdn.sanity.io` `src` with a `srcset`, `auto=format`, `width` and `height`; the editor's crop is applied → AC-13
- [ ] Move a cover's focal point in the Studio and rebuild → its `object-position` follows, and the `og:image` 1200 by 630 crop moves with it → AC-13, AC-14
- [ ] View a post's head → `<title>` is `seo.title`; clear the SEO title and description → the title falls back to the site pattern on the post title, and the description falls back to the excerpt → AC-14
- [ ] View a post's head → canonical `https://bimdelivery.vn/blog/<slug>`, `og:type` `article`, `og:image` 1200 by 630, `article:published_time`, and `article:modified_time` only when `updatedAt` is set → AC-14
- [ ] Read a post's JSON-LD → exactly one `BlogPosting` with `headline`, `description` (same as the meta description), `image` (the 1200 by 630 address), `datePublished`, `dateModified` (`updatedAt`, else `publishedAt`), `inLanguage` (`post.lang`), `mainEntityOfPage` (the canonical), and `author` and `publisher` both the Organization `@id`; every `<` is written as `<` → AC-15
- [ ] Paste a built post into Google's Rich Results Test and the Schema.org validator → no errors → AC-15
- [ ] Open `sitemap.xml` → `/blog`, every `/blog/page/<n>`, and every `/blog/<slug>`, each post with `lastmod` = `updatedAt`, else `publishedAt` → AC-16
- [ ] Unpublish a post, then build → it leaves the sitemap and its page is gone → AC-16
- [ ] Turn on reduced motion → nothing moves on `/blog` or a post; turn it off → the heading block and post header play the entrance, and the cards rise with the stagger → AC-20
- [ ] Turn JavaScript off → every card and every post shows in full → AC-20
- [ ] Tab through `/blog`, `/blog/page/2`, and a post → every control shows the focus ring; each page has one h1 before any h2 → AC-20
- [ ] Change a label in `src/content/blogPage/en/blog.yaml` (the back link, "Published", the pagination labels) and rebuild → the page follows; no blog wording is hardcoded → AC-20
- [ ] Open `/styleguide` → a "Blog pieces" section with the post card, the body styles, and the pagination nav; `docs/design.md` records each with its contrast pairs → AC-21
- [ ] In the Studio → "Blog posts" sits beside "Projects", newest `publishedAt` first; "New document" offers Blog post and still hides `previewRequest` → AC-3
- [ ] In the Studio → create, edit, publish, unpublish, and delete a post → AC-3
- [ ] In the Studio, try each broken rule and expect Publish to be refused: a title of 101 characters; a slug that is empty, not kebab case, 97 characters, `page`, or already used in the same language; an excerpt of 49 or 161 characters; no cover, or empty alt text; no `publishedAt`, or tomorrow; `updatedAt` before `publishedAt` or after today; an SEO title of 61 characters; an SEO title without a description; an empty body; an h3 before the first h2; a list three levels deep; a `javascript:` link; a body image with no photo or empty alt; a caption of 201 characters → AC-4
- [ ] (after handoff: the Studio deploy) "Preview on site" on a post → its toast links `<dev link>/blog/<slug>`, or `<dev link>/blog` with no slug yet, and says a draft that breaks the Studio's rules will not appear → AC-6
- [ ] (after handoff: the Studio deploy) Preview a draft that breaks a rule → the preview shows its published version, or leaves it out when it has none, with a warning naming the post in the build log → AC-6
- [ ] (after handoff: `post` in the webhook filter) Publish, unpublish, then delete a test post → each starts one production build and bimdelivery.vn follows with no developer step; time it → AC-5
- [ ] (after handoff: `post` in the webhook filter) Save a draft and leave it for ten minutes → no build starts → AC-5

## Commands

- [ ] `pnpm check`, `pnpm lint`, `pnpm format:check`, `pnpm build` → all pass → AC-19
- [ ] `ls dist/client/blog.html dist/client/blog/ dist/client/blog/page/` → `blog.html`, one `blog/<slug>.html` per post, one `blog/page/<n>.html` per extra page → AC-19
- [ ] `grep -l astro-island dist/client/blog.html dist/client/blog/*.html dist/client/blog/page/*.html` → no file → AC-19
- [ ] Build before and after the shared loader and diff every `dist/client/project/*.html` → identical (checked 2026-11-28: all 23 files matched) → AC-19
- [ ] Build with one published post breaking the Zod schema → the build fails naming `<lang>/<slug>`, the Sanity `_id`, and the field → AC-7
- [ ] Same post, `SANITY_LENIENT=true pnpm build` → the build passes with a warning, and that post is left out → AC-7
- [ ] Build with two posts sharing one `<lang>/<slug>` → the build fails naming both `_id`s → AC-7
- [ ] Build with a service whose slug is `blog` → the build fails (reserved path); with a post slug `page` → the build fails → AC-18
- [ ] (after handoff: the merge) Run `backup.yml` by hand → green; its artifact is kept 90 days; the `.tar.gz` holds no `drafts.` ids and no asset files → AC-1
- [ ] (after handoff: the invites) Sanity members → every SEO editor is an Administrator, total 20 or fewer; the Cloudflare Access policy lists their emails → AC-2

## Acceptance-criteria coverage

- AC-1 backup run · AC-2 invites · AC-3 Studio list and actions · AC-4 Studio rules · AC-5 webhook builds · AC-6 Preview on site · AC-7 strict, lenient, duplicate builds · AC-8 list layout and order · AC-9 pagination · AC-10 empty list · AC-11 post page order and body · AC-12 link `rel` · AC-13 photos and loading · AC-14 head tags (and spec 0024's page descriptions) · AC-15 JSON-LD and validators · AC-16 sitemap · AC-17 footer link · AC-18 reserved slugs · AC-19 prerender, no island, gates, projects unchanged · AC-20 content sourced words, motion, accessibility · AC-21 design.md and `/styleguide`
