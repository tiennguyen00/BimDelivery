# Content entries

Every word and image on the site lives here (spec 0002), except projects.
One folder per collection, one folder per language inside it:
`src/content/<collection>/<lang>/<file>`. The schemas are in
`src/content.config.ts`; pages read content only through `src/lib/content.ts`.

**Projects live in Sanity** (spec 0019), not here: the client's team edits
them in the Studio (`studio/`), and the build reads the published ones. Each
room carries its own category, a service's slug, and a project is listed
under every category its rooms have. The Studio refuses what the build would
reject; a project that still breaks a rule fails the build naming
`<lang>/<slug>`, its Sanity `_id`, and the field. The other pages move to
Sanity one at a time, later.

- Every entry has a `lang` field equal to its language folder.
- Image paths are relative to the entry file, for example
  `../../../assets/images/services/scan-to-bim.jpg`. Record every new stock
  photo in `src/assets/images/CREDITS.md`.
- Every image needs a non empty `alt`, or `decorative: true`.
- A service is one YAML file built from ordered sections. See the recipes
  under Services below.
- A broken entry fails `pnpm build` with a message naming the file.

## Services

Each service is one YAML file, `services/<lang>/<slug>.yaml` (spec 0013).
Its `sections` list is the page, top to bottom. Every section is a block with
a `type`, what it holds, and a `layout`, the design that draws it. The build
checks every file and names the file and the field when something is wrong.

### Edit a service's words or photos

1. Open its file and change the text. `**phrase**` makes a phrase bold and
   `==phrase==` makes it the brass accent. A block's `surface` is `stripe` or
   `dots`, the pattern it sits on.
2. The photos are the intro's `images`: one to three Pexels links, the first
   shown first. Add each new photo to `src/assets/images/CREDITS.md`.

### Reorder, add, remove, or repeat a section

1. Move a block within `sections` to move its band, delete it to remove the
   band, or copy it to repeat the band.
2. Keep the two rules: exactly one `intro`, and it stays first; at most one
   `presence`.
3. Only that service's page changes.

### Give one service its own presence

1. Add `content` to its `presence` block, with every field `home.presence`
   has in `home/<lang>/home.yaml`: `heading`, `locations`, and `legend`. It
   is all or nothing.
2. Only that page shows it. Delete `content` to go back to the shared copy.
3. Remember that a company wide region change then needs this file edited
   too.

### Give one service a new look

A look only one service wants is a new layout, never an edit to a shared band
component, so the other services stay exactly as they are.

1. Record the layout in spec 0013's block table (`/architect service pages`).
2. Add its strict schema in `src/content.config.ts`. When a type gains its
   second layout, that type becomes a union on `layout`, as `features` is.
3. Add a component in `src/components/service/`, named for its key, for
   example `AudiencesList.astro` for `audiences/list`.
4. Add the key to `bands` in `src/pages/[service].astro` and to
   `BAND_BACKGROUND` in `src/lib/service-page.ts`. `pnpm check` names
   whichever is still missing.
5. Set `layout` on the block in that one service's file.

### Add a new kind of section

Follow the steps for a new look, with a new `type` instead of a new layout:
record it, add its schema to the `block` union, then its component and its
two map entries. Its heading id (`<type>-heading`) comes from its type.

### Add a service

1. Copy a file in `services/<lang>/` to `<new-slug>.yaml`.
2. Give it a unique `slug` and `order`, then its own `title`, `summary`,
   `seo`, `subServices`, and sections.
3. Build. Its page exists at `/<slug>`, and it appears in the nav and in the
   contact form's choices, in `order`. For project rooms to name it, add it
   to `CATEGORIES` in `studio/project.ts` and redeploy the Studio.
4. It is not on the home page until you add an item to `services.featured`
   in `home/<lang>/home.yaml`, which lists one to three services: its id as
   `service` (`<lang>/<slug>`), and optionally an `image`, a local file with
   its `alt`, cut to 4:5 (see `src/assets/images/CREDITS.md`). Without an
   `image` the card shows the first photo of the service's intro carousel.

### A home only service card

A service with no page of its own yet gets a card on the
home page through `services.extra` in `home/<lang>/home.yaml`: a `title`, a
`summary`, and an `image` (a Pexels link with its `alt`). It is drawn after
the featured cards and is not a link. `featured` and `extra` together hold at
most four cards; a fifth fails the build.

### Remove a service

1. Delete its file.
2. Build. The build fails and names everything that still points at the
   service: each project room in Sanity whose category is its slug, and
   `home.yaml` when `services.featured` lists it.
3. Give each of those rooms another category in the Studio (and drop the
   slug from `CATEGORIES` in `studio/project.ts`), and take the id out of
   `services.featured`. The build passes.
4. The removed page's old URL now serves the 404 page. Redirects are a follow
   up.

### Check copy that counts the services

No code counts the services, but some copy does: the home services intro in
`home/<lang>/home.yaml` says "Three core services". Update it whenever the
number of services changes.

## FAQ

The FAQ (spec 0020) is one page, `/faq`, and one file,
`faqPage/<lang>/faq.yaml`: its `seo`, the `hero` (eyebrow, title, intro, and
photo), the search box's words, every question in page order, and the
closing band. The questions are the client's own, supplied on 2026-11-26.

### Edit or add a question

Each question is an `id`, the `question`, and the `answer`. The answer may
mark phrases with `**bold**` and `==accent==`. The `id` is the question's
address, `/faq#<id>`, so keep it when you reword a question: links people
already shared keep working. An `id` is lowercase kebab case, unique on the
page, never starts with `faq-`, and is never `main`. The page holds 1 to 30
questions. A new question shows in the list, the search, and the page's
structured data with no code change.

## Site settings and search

`settings/<lang>/site.yaml` holds what every page shares: the site name, the
logo, the contact details, the social links, and the footer copy. Spec 0023
added and changed these fields:

- `shareImage` (required): the share card photo for a page with no photo of
  its own, with its `alt`. The build crops it to 1200 by 630. Today it is the
  home hero; swap it for a designed brand card when there is one.
- `legalName` (optional): the registered company name. It appears only in
  the structured data search engines read. Leave it out until it is
  confirmed.
- `alternateName` (optional): another name the company goes by, such as a
  short form. It appears only in the structured data search engines read.
  Today it repeats `siteName`, as the SEO team's schema asked.
- `contact.address` is three fields: `street`, `city`, and `country` (a code
  such as `VN`). Pages show `street, city`. The country picks the calling
  code that every phone link dials, so `0968906789` becomes
  `tel:+84968906789`. A country needs an entry in `CALLING_CODES` in
  `src/lib/seo.ts` before an address can use it.
- `contact.website` is gone. The footer's website line reads `site` in
  `astro.config.mjs`.
- `social` links that point at a network's bare homepage (such as
  `https://www.facebook.com/`) are left out of the structured data. Paste the
  real profile addresses and they reach it with no code change.

The SEO team's handover (2026-11-29) added two optional groups:

- `contactPoint`: the phone line as search engines read it, the
  Organization's `contactPoint` in the structured data. `contactType` (such
  as `customer service`), `areaServed` (two letter country codes such as
  `US`), and `availableLanguage` (codes such as `en`). It dials
  `contact.phone`. Leave the group out and the structured data has none.
- `google.siteVerification`: the `content` of the Search Console meta tag,
  written into every page's head. `google.tagManager`: the Tag Manager
  container id (`GTM-…`), loaded on production builds only. Google Analytics
  4 is set up inside that container, so its `G-…` id never goes here, and no
  other analytics snippet goes beside it.

### Search titles and descriptions

Every page entry's `seo` sets its title (at most 60 characters) and its
description (50 to 160). A project without its own `seo` in the Studio uses
`<title> | <site name>` and its summary, or its first intro paragraph when the
summary is a short line outside 50 to 160 (such as "Middle East"). After every
build a check reads each page. Two pages sharing a title or a description, a
page lacking one, headings that skip a level, or anything after `</html>`
are problems: with `seoIntegration({ enforce: true })` in `astro.config.mjs`
they fail the build, and with `enforce: false` they are logged as warnings. A
length outside those limits is always only a warning. Give each page its own
words.

An entry's `seo` may also list `keywords`, the SEO team's target phrases
(2026-11-27), written as `<meta name="keywords">`. Google ignores that tag,
so it never replaces a good title and description.
