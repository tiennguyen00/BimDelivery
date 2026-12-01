# 0021. Rationale: a blog the SEO team runs in Sanity

## Context

> ⚠️ Premise note: the request was a "post management page" for the SEO team to add, edit, and delete posts. The real job is that several non developers publish search content on their own, safely. An admin page is one way to do that, and here the most expensive one, because the site already has a hosted editing app (spec 0019) with sign in, drafts, preview, and Publish wired to deploys.
>
> This feature also assumed feature 11 (SEO foundation: canonical addresses, share cards, sitemap, robots), which had no spec when this one was written. Spec 0023 has since designed it and its head API is built, so on 2026-11-29 this spec was revised to use that API as built (see *The 2026-11-29 revision* below).

The site is a prerendered Astro site on Cloudflare Workers (spec 0001). Every route must be an HTML file at build, `output` stays `'static'`, and any new layer (auth, database) needs a spec. Projects already come from Sanity at build through a content collection checked by Zod, photos come from Sanity's image CDN, and Publish in the Studio starts a production build through a signed webhook, a relay Worker, and GitHub Actions (spec 0019). The client's editors already work there.

The SEO team is several people with no developer among them. They need to write long form posts with headings, lists, links, and images, control each post's address, search title, and description, preview a draft, and publish, fix, or delete without asking anyone. Search value depends on clean HTML, fast photos, accurate dates, structured data, and a sitemap.

Forces: Sanity's free plan (as of 2026-11-26) gives 20 seats but only the Administrator and Viewer roles; the Growth plan ($15 per editing seat per month) adds Editor, Developer, and Contributor; restricting someone to one document type needs Enterprise custom roles. The dataset has no backup yet (an open item in spec 0019). Every Publish is a full rebuild of a few minutes. The team runs one person's worth of developer time.

## Options considered

### Option 1: posts in the existing Sanity Studio, prerendered pages (chosen)

Add a `post` document type to the Studio and build `/blog` and `/blog/<slug>` at build time from a Sanity backed content collection, the same path projects take.

**Pros**:
- Sign in, drafts, preview, Publish, delete, media browser, and deploys already exist and are proven.
- Every page stays prerendered and Zod checked; no new layer, no new bill.
- One editing tool for the whole client side, not two.

**Cons**:
- On the free plan the SEO team are Administrators and can touch projects and settings.
- Publish to live takes minutes; every post change rebuilds the site.
- Two schemas (Studio and Zod) to keep in step.

### Option 2: Markdown or MDX in git, edited through a git based CMS (Decap, Keystatic, TinaCMS)

Posts live as files in the repo; an editing app commits them.

**Pros**:
- Content history is git history; a backup is free.
- No change to the Sanity setup.

**Cons**:
- Editors need GitHub accounts or a git provider login; spec 0019 ruled that out for the client's team.
- Images land in git or need a separate media store.
- A second editing system beside Sanity for the same client.

### Option 3: a custom admin inside the site (Workers, D1, R2, own sign in)

Build `/admin` with its own login, a database for posts, file storage for images, and a rich text editor.

**Pros**:
- Full control over roles: the SEO team could be limited to posts.
- No dependence on Sanity's plans.

**Cons**:
- Breaks the prerender rule (an admin needs server routes) and adds three new layers, each needing a spec.
- Rebuilds sign in, drafts, uploads, image resizing, and an editor that Sanity already provides; the security of a home made admin is now the developer's to own.
- Weeks of work before the first post.

### Option 4: a hosted blog platform on a subdomain (for example Ghost or WordPress at `blog.bimdelivery.vn`)

**Pros**:
- A mature writing tool with roles, scheduling, and SEO plugins on day one.

**Cons**:
- A subdomain splits search signals from the main site, and the blog no longer looks or loads like the site.
- A monthly bill and a second system to run, patch, and secure.

## Rationale

The job is self service publishing by non developers, and spec 0019 already built exactly that pipeline for projects. Reusing it costs one document type, one loader refactor, and three routes, and keeps every rule that protects the site: prerendered pages, Zod at build, a strict production build, and secrets held only by the relay. Options 2 to 4 each rebuild something that exists or split the site.

The real cost of Option 1 is permissions. Several Administrators can delete projects or change settings, and no free or Growth setting prevents that. The engineer accepted it for trusted staff on the condition that the dataset is backed up first, so the backup moved from a loose to do item into this spec's first build step. If the team grows or trust changes, the Growth plan's Editor role is the next step, priced per seat.

Building feature 11 first keeps the sitewide pieces (canonical addresses, share cards, sitemap, robots) in one place, so the blog adds only what is specific to posts: `BlogPosting` data, the share crop, the dates, and `lastmod`.

### The 2026-11-29 revision

Feature 11 landed close to the contract this spec asked for, so most of the revision is mechanical: posts hand `PageLayout` a `PageHead` with the cover as a photo, `withSiteName` is the title pattern, `shareImageUrl` is reused rather than built, the Organization has a fixed `@id`, the sitemap needs no blog code, and pages build to `blog.html` and `blog/<slug>.html` under `build.format: 'file'`.

Four points were real choices, because feature 11's build check now reads every page and fails a build on things this spec had allowed:

- **List page descriptions.** The check fails two pages sharing a description, and the first draft gave every list page `blogPage.seo.description`. A `pageDescription` template keeps every word in content, as `pageTitle` already did. Appending the page number in code was simpler but puts words outside content; marking pages 2 onward `noindex` would not pass the check (it reads `noindex` pages too) and slowly costs the links on those pages. The same pass dropped the `{title}` placeholder, since content titles already end in the site name.
- **Duplicates among posts.** A duplicate title or description fails every production build, projects included, until someone fixes it, and the SEO team is the group most likely to write two posts on one topic. Refusing clashes among posts at Publish catches that case with one query per field pair, on the slug check's pattern. Comparing against projects and YAML pages would need the site name inside the Studio and is rare; the build still catches it.
- **Preview builds.** Spec 0019 promised that content never fails a preview, and spec 0023's check runs on every build. Turning `enforce` on only for published builds keeps both promises: an editor always gets a preview, production stays strict. The cost is that a preview can show a page production would refuse, which the Studio rules make rare.
- **Sequencing.** Everything the blog uses from feature 11 is built. Its unfinished guard only turns warnings into failures, and the blog's pages are written to read clean from the first slice, so waiting would hold the SEO team back for no safety gain.

Two smaller calls were made in the revision, each with its runner up in `index.md`: `BlogPosting`'s `author` and `publisher` carry the `@id` plus the name and url, so the node stands on its own in a separate script; and a Studio warning for long titles without an SEO title, since the build's length warning reaches no editor.
