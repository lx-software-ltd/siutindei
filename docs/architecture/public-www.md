# Public Website (`apps/public_www`)

This document describes the design, hosting topology, security model, and
deployment lifecycle of the Siu Tin Dei marketing/public website.

## Goals

1. Serve a fast, statically-rendered marketing site to anonymous users.
2. Provide an isolated **staging** environment that mirrors production
   exactly so we can validate releases before promoting them.
3. Promote to production by **rebuilding** the chosen staging release
   with production env vars. The release id must exist under
   `releases/<id>/` in the staging bucket. Production syncs drop
   `fixtures/`.
4. Default-deny indexing on staging so search engines never see a draft.

## Hosting topology

One CloudFormation stack — `lxsoftware-siutindei-public-www` — provisions
**two parallel website environments** (production + staging). Each
environment has:

| Resource | Notes |
|---|---|
| S3 origin bucket | `BlockPublicAccess: BLOCK_ALL`, SSL-only, versioned, retain on delete, S3-managed encryption, server access logging into the logging bucket. |
| S3 logging bucket | Same hardening, 90-day expiration lifecycle, 30-day non-current expiration. |
| CloudFront Origin Access Identity | Restricts S3 reads to the distribution. |
| CloudFront Distribution | TLS 1.2 (2021), HTTP/2 + HTTP/3, CloudFront access logs into the logging bucket, `defaultRootObject=index.html`, custom 4xx → `/404.html`. |
| CloudFront Function (`pathRewriteFunction`) | 302s the unprefixed routes (`/`, `/search`, `/about`, `/privacy`, `/terms`, `/activity`) to `/zh-HK/…` when the top `Accept-Language` entry starts with `zh`, otherwise `/en/…`, keeping the raw query string. Then maps `/foo/` and `/foo` → `/foo/index.html` for Next.js `output: 'export'`. Source: `backend/infrastructure/lib/functions/public-www-path-rewrite.js`. |
| Response Headers Policy | HSTS (`max-age=31536000; includeSubDomains; preload`), CSP (`base-uri 'self'; object-src 'none'; frame-ancestors 'none'`), `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options`, `XSS-Protection`, restrictive `Permissions-Policy`, and `X-Robots-Tag: noindex,nofollow,noarchive` on **staging only**. |
| WAF (optional) | Reuses the admin web WebACL ARN from `params/production.json`. Attached via `CfnCondition` so the stack can deploy to lower environments before the WAF is created. |

CDK source: [`backend/infrastructure/lib/public-www-stack.ts`](../../backend/infrastructure/lib/public-www-stack.ts).
Stack registration: [`backend/infrastructure/bin/app.ts`](../../backend/infrastructure/bin/app.ts).

### Custom domains

Configured via `backend/infrastructure/params/production.json` and passed to
CloudFront as alternate domain names (CNAMEs). Production uses a dedicated
`us-east-1` ACM certificate covering `siutindei.com` and `*.siutindei.com`.
Staging uses that same certificate (`PublicWwwStagingCertificateArn`).
Hostnames must be listed on the certificate attached to that distribution.

| Environment | CloudFront alias |
|---|---|
| Production | `siutindei.com` |
| Staging | `www-staging.siutindei.com` (IP allow-list Worker; others get 302 to `https://siutindei.com`) |

`www.siutindei.com` 301s to the apex at the Cloudflare edge (Worker
`siutindei-canonical-redirects`). Leave `www` off the CloudFront alias
list; the Worker is the redirect.

### Resource naming

Both environments respect the 63-char S3 bucket name limit:

| Logical id | Physical name pattern | Length math (`ap-southeast-1`) |
|---|---|---|
| `PublicWwwBucket` | `lxsoftware-siutindei-www-{account12}-{region}` | 24+1+12+1+14 = 52 ≤ 63 |
| `PublicWwwLoggingBucket` | `lxsoftware-siutindei-www-logs-{account12}-{region}` | 29+1+12+1+14 = 57 ≤ 63 |
| `PublicWwwStagingBucket` | `lxsoftware-siutindei-stg-www-{account12}-{region}` | 28+1+12+1+14 = 56 ≤ 63 |
| `PublicWwwStagingLoggingBucket` | `lxsoftware-siutindei-stg-www-logs-{account12}-{region}` | 33+1+12+1+14 = 61 ≤ 63 |

Note the staging prefix uses `stg` (not `staging`) to leave headroom.

## Application

Source: [`apps/public_www`](../../apps/public_www).

- Next.js (App Router) with `output: 'export'`.
- TypeScript only.
- Tailwind CSS v4 via `@tailwindcss/postcss`.
- Vitest + Testing Library for unit/component tests.
- Lighthouse CI configured at `apps/public_www/.lighthouserc.json`.
  The workflow passes paths to `lighthouse-ci`. `/` becomes `/en/` so LCP
  does not include the locale redirect.
- Build script: `next build` → `inject-static-redirects.mjs` → `inject-html-lang.mjs` →
  `inject-structured-data.mjs` → `inject-csp-meta.mjs` →
  `validate-csp-meta.mjs`.

### Page composition (evolvesprouts-aligned)

- **Locales:** `src/content/en.json`, `zh-HK.json`, … with routes under
  `src/app/[locale]/…`. CloudFront 302s unprefixed routes to the
  visitor's locale; the exported unprefixed pages keep an `/en/`
  meta-refresh fallback for local static hosting.
- **Template:** `[locale]/layout.tsx` wraps routes with `PageLayout`
  (`Navbar` header + `<main>` + `Footer`). Below `sm` a floating WhatsApp
  button sits over the page; it shrinks to its icon over the search
  results, and the activity page and the phone map hide it. Wider screens
  use the footer icon.
- **Phones (below `md`):** the screen is kept for content.
  - The header is one row: the logo mark, the search bar as a two-line
    summary (place, then age and types), and the flag of the language to
    switch to. `--phone-header-height` in `globals.css` holds its height.
  - The search panel shows areas as a full-width "All Hong Kong" row over
    two columns of icon rows, ages as three icon tiles, and activity types
    as two columns of icon chips. Search stays pinned under them.
  - The home wizard uses smaller tiles so a step fits one screen, and pins
    Back, Continue, and See activities under the choices.
  - On the search page the filter row also carries sorting and the List /
    Map switch. The result count is read out to screen readers but not
    shown, and of the applied filters only a name search (`q`) keeps its
    chip, because the search bar and the filter row already show the rest.
  - The footer sets a small logo, shows the configured email, WhatsApp,
    Instagram, and Facebook contacts as coloured tiles from
    `public/images/contact/`, and sets the two link columns side by side.
- **Body:** About uses the article layout shared with privacy and terms
  (`ArticlePage`: title, intro, on-this-page links, anchored sections) from
  `pages.about` in the locale JSON. A 12-column CSS grid remains in
  `src/components/sections/grid/page-body-grid.tsx` for a page that defines
  `pages.<pageKey>.body` (`rows` → `cells` with `component`, `colStart`,
  `colSpan`, optional `props`).
  The home route renders `DiscoveryHomePage` (Airbnb-style discovery: the
  immersive "Small World" hero, a 3-step search navigator in the hero, and
  horizontal listing carousels fed by `/api/v1/public/activities/search`).
- **Brand & immersive homepage:** the "Small World" brand system lives in
  the `@theme` tokens in `src/app/globals.css` (golden-yellow base with
  earth-teal / leaf-green support colors and chocolate ink, sampled from
  the logo artwork), the cropped source logo assets (mark, wordmark,
  stacked lockup) and badge SVGs in `public/images/brand/`, a favicon
  copied from the logo mark (`public/favicon.svg` plus a 16×16 and 32×32
  `public/favicon.ico`). The navbar pairs the mark with the wordmark
  (the mark alone below `sm`) and stays sticky on inner pages. On the home route it stays off-screen
  until the hero search box scrolls out of view, then slides down. The
  hero and footer use the stacked lockup. Kind and topic icons
  reuse the Hong Kong kawaii pictures in `public/images/small-world/`.
  Sports, music, languages, STEM, and tutoring have drawings in the
  same palette under `public/images/categories/`. Each age has its own
  drawing in `public/images/ages/`.
  Display titles use the brand face Aero BC (`--font-display`,
  `.brand-title`: letter-spacing 0.09em, 52px at desktop) with rounded
  system fallbacks; the licensed webfont file is not committed. The hero
  (`src/components/sections/hero/small-world-hero.tsx`) shows a fixed,
  build-seeded set of 6 of the 20 original kawaii pictures cropped from
  the Hong Kong icon sheet (`public/images/small-world/bubble-*.webp`,
  `BUBBLE_BUILD_SEED` in `src/lib/small-world/kawaii-bubbles.ts`). They
  are rendered in the static HTML; 3 are hidden below `lg`. Motion is a
  CSS drift only. There is no WebGL / three.js upgrade.
- **Search & detail:**   `/[locale]/search/` opens the Google Maps split view
  when maps are enabled (explicit `?view=map`, or no `view` param). `?view=list`
  is the results grid. Search, See all, and discovery carousel links land on
  the map. The map canvas mounts as soon as the search page opens (including
  the first results fetch) so the Maps script can load in parallel. Script
  load waits until `importLibrary` / `Map` exist; `script.onload` alone is
  not enough because `loading=async` can fire before `window.google.maps` is
  assigned. Pins mark organisations. Activities of one organisation within
  about ten metres share a pin. The icon is the most common activity icon
  there, on a light-grey circle, and a selected pin keeps a wide yellow
  rim. Nearby organisations each get a pin, spread a short distance in
  organisation-id order so they stay near the place. A pin that holds
  several activities says so, and that another tap moves to the next one.
  Every search card is one organisation at one place. One activity in the
  results names that activity and does not say "1 activity". In the results
  grid it also shows the age and the price, and it fills one cell. A venue
  with several activities spans the row there. On the map the one-activity
  card stays a short link. Two or more say how many and open in place. In
  the two-column list beside the map, a closed card takes one cell and an
  open card spans both. A card pinned over the map opens upward and its
  header stays put. The first activities sit against that header. That is
  the phone row, the card at the bottom of the map below `lg`, and the same
  card when the map is enlarged. List view and the list beside the map open
  downward. The card on the map and the list keep separate open rows. On the
  list beside the map, the row selects that activity's pin and the chevron
  opens the page. A card over the map is the link to the page. Opening a
  card on the phone row selects its pin and brings that card to the centre.
  Tapping a pin selects that organisation's activity and, when the venue has
  several activities, opens its list row. A pin tap does not open a card over
  the map. When the list is its own scroll box, that row moves to the top,
  under the list padding. Tapping an organisation with several activities
  selects it and leaves the scroll position alone.
  On phones the map fills the screen under the header and the
  filter row: the page does not scroll, the footer is hidden, and one
  finger pans the map (`gestureHandling: 'greedy'`, since Google Maps asks
  for two fingers only on a page that scrolls). A row of cards sits over
  the map, and closed cards stay on the bottom edge while one is open.
  A tapped pin brings its card to the centre, and swiping to a
  card selects its pin and closes the open card. Landscape phones too short for that
  (`short:`) keep the scrolling layout. From `lg` (iPad landscape and computer) the default is a
  list beside the map, with enlarge/reduce controls. From 1024px up, a mouse
  pointer or keyboard focus on a list card draws that organisation's pin at
  the selected size and does not move the map. The pointer and the keyboard
  are tracked apart, so the pin stays highlighted while the card still has
  focus. The highlight clears when that card leaves the list or the search
  changes. A touch does not highlight. Enlarge hides the list
  and keeps the organisation card on the map, still opening upward. The
  enlarged map uses the same height offset as the split panes, so that card
  stays inside the viewport. The home carousels request `view=card` and page
  with the API `cursor` (Load more). The search page follows that cursor
  until every matching organisation and activity is loaded. The map keeps
  a pin for each of them, and the list beside it shows the ones inside the
  current map view, with no further page to load. Page sizes live in
  `src/lib/activities/search-limits.ts`. `search-client.ts` sorts query
  params so CloudFront cache keys are stable. Omitting `sort` orders
  results by the SHA-256 hex of the activity id. `sort=time` orders by
  day and time, and `sort=price` orders by the lowest price. The activity
  detail page requests `sort=time`. The related-activities carousel omits
  `sort` and follows the mixed default. List view keeps activities that
  arrived together in one venue card, and adds a later page as new cards
  at the end. In-app links open the pre-rendered activity page when the
  build exported one, and `/[locale]/activity/?id=<uuid>` otherwise.
  Optional `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` enables
  the activity-detail static map, map markers on the search map view, and CSP
  entries for
  `maps.googleapis.com` / `maps.gstatic.com`. The search bar **area** label links
  to the map view for the selected region. Search uses browser-side `fetch` to
  `NEXT_PUBLIC_SITE_ORIGIN` (`/api/v1/public/activities/search` on that
  host; the function strips `/api`) unless
  `NEXT_PUBLIC_STAGING_SEARCH_DATA_ENABLED=true`, in which case listings are
  loaded at runtime from
  `{NEXT_PUBLIC_SITE_ORIGIN}/fixtures/activity_search_staging.json` (static
  file copied from `shared/fixtures/` during the staging deploy build; canonical
  source is Git LFS). Controlled by the repository variable
  `STAGING_SEARCH_DATA_ENABLED`. A value on the staging GitHub Environment
  overrides the repository value. Unset defaults to `true`. Production promote
  always sets `NEXT_PUBLIC_STAGING_SEARCH_DATA_ENABLED=false` and uses the
  live search API / Aurora. `SEARCH_AREA_SCOPE` (GitHub variable, also
  inlined as `NEXT_PUBLIC_SEARCH_AREA_SCOPE`) limits which regions and
  neighbourhoods the search panel and home wizard offer. Regions with
  nothing in the list stay focusable and are labelled coming soon.
  Neighbourhoods outside it are omitted. When only one region is open,
  "All areas" is greyed out, that region is the starting choice, and its
  open neighbourhoods are shown even if there is only one. Submitting
  that starting choice does not write it into the search URL or the
  saved search. The bars name the open place, and the map link uses it.
  A link to a closed region is rewritten to that starting choice. When
  the scope names no neighbourhood, the wizard can still continue.
  The home popular heading names up to three places. That row takes
  at most twelve listings from the discovery sort and keeps one
  organisation out of any four consecutive tiles. It ends early when
  the fetched page has too few organisations to keep that gap. On that same
  homepage, a scope that names some but not all neighbourhoods shows
  street-name plates in the top-right corner, in the order the
  variable is written: a neighbourhood token is one plate, a region
  token is that region's plate, and a district token expands to its
  neighbourhoods. Up to three plates appear. The third waits until the
  screen is wide enough that it clears the heading, and the top-right
  floating picture is left out so the plates have the corner. On a
  phone the plates stay tall enough to read and the title block starts
  below them. A fully open
  region contributes its name; a partly open region contributes its
  neighbourhood names. A longer list says the open areas. A search that
  already names a place uses that place instead. A region carousel
  appears only when the results cover more than one region, and a
  partly open region with more than three neighbourhoods keeps the
  region name. When the scope matches nothing, that section says no
  areas are open yet and does not search.
  Unset shows every area. The search API enforces the same list; the website
  copy only changes the controls and, on staging fixture mode, the
  in-browser filter. A direct activity link still loads. Changing the
  variable needs a website build and a backend deploy.
  Optional fixture override on staging:
  `NEXT_PUBLIC_STAGING_SEARCH_FIXTURE_URL`.
  Deployed search and listing-event calls stay on the site origin, so CSP
  `connect-src 'self'` covers them. `NEXT_PUBLIC_SEARCH_API_BASE_URL` is a
  local override only. Deploy workflows do not set it. When that override
  is a different origin, the CSP injector adds it to `connect-src`.
  `src/lib/site-config.ts` reads each
  `NEXT_PUBLIC_*` via static `process.env.NEXT_PUBLIC_FOO` access so Next.js
  inlines values in the client bundle (dynamic `process.env[name]` is empty in
  the browser and breaks search).
- **SEO:** `buildLocalizedMetadata` (canonical, hreflang, `en_HK` /
  `zh_HK` Open Graph locales). Sitewide WebSite + Organization JSON-LD is
  injected into the exported locale home pages at build time
  (`scripts/inject-structured-data.mjs`, the `jsonld:inject` build step);
  `sameAs` lists `NEXT_PUBLIC_INSTAGRAM_URL` and `NEXT_PUBLIC_FACEBOOK_URL`
  when they are set, and `contactPoint` appears when `NEXT_PUBLIC_EMAIL` is
  set. The about page adds `AboutPage` and `BreadcrumbList` JSON-LD, a
  "What is Siu Tin Dei" block, and questions parents ask. The hub and
  landing pages answer age, day, price, and joining questions from the
  classes in the catalogue; catch-all age ranges and other kinds stay out
  of those answers. Each landing page also states its coverage: how many
  listings, how many a local parent checked, and the month of the last
  update.
- **`/llms.txt`:** a static route (`src/lib/llms-txt.ts`) with the site
  summary, the about and legal pages, and, when the build has a
  catalogue, the hub, each kind and topic page, and up to 200 activity
  pages.
- **Build-output check:** `scripts/validate-seo-output.mjs` (the last
  build step, `seo:validate`) fails the build when an indexable page has
  no single H1, title, description, or self canonical, when an activity
  page has no listing JSON-LD (`Course`, or `TouristAttraction`,
  `Restaurant`, or `Preschool` for those kinds), when a home page has no activity links
  although the build has a catalogue, or when `sitemap.xml` lists a page
  that is missing or `noindex`. Redirect stubs and `noindex` pages are
  skipped. Activity pages are the paths in `activity-pages.json`.
- **Catalogue pages:** `src/lib/activities/catalogue-snapshot.ts` reads the
  build-time catalogue: the snapshot `CatalogueSnapshotFunction` writes
  (`PUBLIC_WWW_CATALOGUE_SNAPSHOT_PATH`, downloaded by
  `scripts/deploy/fetch-public-www-catalogue-snapshot.sh`), or on staging
  with the fixture on, the first 60 fixture activities. Each activity gets
  `/<locale>/<organiser>/<area>/<name>/` (for example
  `/en/harbour-club/stanley/saturday-sailing/`) with its own title, description,
  share image, and listing + `BreadcrumbList` JSON-LD in the HTML. The
  breadcrumb follows that URL, and each crumb links to the canonical page
  for that step. A crumb that would point at the current page, or repeat
  its title, is left off, and the area crumb is left off when the
  organiser is only in that area. The organiser slug is its English name,
  cut on a word boundary around 40 characters, and it is the same in every
  area. A name with no Latin letters, or a clash with another organiser or
  a site page (`classes`, `about`, `areas`, `404`, and the other pages
  under the locale), adds eight characters of the id. The activity slug is
  unique for that organiser in that area. A name that starts with the
  organiser drops those words. A class and a camp that still share a name
  add the kind (`sailing-camp`) before a short id. When the organiser has
  one activity in the area and the activity name starts with the
  organiser, the page is `/<locale>/<organiser>/<area>/` (for example
  `/en/stanley-main-beach/stanley/`). That activity keeps the URL if a
  second activity is added later. An activity that already has its own
  slug does not later collapse onto the area.
  `/<locale>/<organiser>/` lists everything that organiser runs. It is
  indexed when that is two or more activities and one is in an open area.
  One activity points its canonical at that activity. Two or more
  activities that are all outside the open areas keep this page as the
  canonical and stay out of the index. The area page under
  the organiser is indexed when the organiser is in two or more areas and
  this area is open. An activity page is indexed for every known
  neighbourhood, including areas that do not have a directory yet.
  `/<locale>/activities/` is the hub. `/<locale>/classes/` (and `camps`,
  `places`, `nurseries`, `eat`) lists that kind. `/<locale>/classes/stanley/`
  lists that kind in the area, and `/<locale>/activities/stanley/` lists
  every kind there. A topic stays at `/<locale>/activities/art/`, and a
  topic in an area at `/<locale>/activities/stanley/art/`. Kind and topic
  pages across every area still need at least three listings. An open area
  and its kind and topic pages exist from one listing, so shortening an
  activity URL still lands on a page, and they are indexed from two. A slug
  kept from the previous build stays put when another activity is added
  or removed, including one that leaves the catalogue and comes back.
  A slug or venue URL that still belongs to an activity which has left
  is not given to a different activity, and a new organiser does not take
  the slug of an organiser that has left. The public
  `/activity-pages.json` lists only the pages this build exports.
  Departed ids stay in the digest, not in that file. On staging, an
  organiser page counts every listing that organiser has in the fixture.
  The build still pre-renders sixty activity pages. A snapshot build
  reads `<snapshot>.activity-pages.json` beside the snapshot, and a
  fixture build reads `fixtures/previous-activity-pages.json`, so those
  URLs stay put when a name changes. The digest script retries its
  download of the live path table three times, waiting up to 180 seconds
  each time, and also reads a digest already present under `RUNNER_TEMP`.
  That path table is stored inside
  `releases/production-catalogue-digests.json`, which the promote
  workflow already uploads. Paths from the previous three-part shape
  (`/classes/stanley/...`) are not redirected. The first promote in this
  shape asks IndexNow to recrawl the sitemap and those old URLs. The old
  `/areas/` pages and `/activities/classes/` permanently redirect to the
  kind and area paths. A topic keeps its place:
  `/areas/southern-stanley/art/` goes to `/activities/stanley/art/`. The
  hub links the open areas under "Where we are open".
  The hub, each landing page, and the home page list the kind pages
  under "Browse by type" and the topic pages under "Browse by topic"
  (`categoryLinkGroups` in `src/lib/activities/landing-page-data.ts`).
  An organiser page limits those links, and its search link, to that
  organiser. The search shows that organiser as a filter that can be
  removed. An area link that would open one collapsed activity while
  counting several listings goes to that search instead. A one-activity
  organiser says "1 activity", and the `?id=` page uses the organiser
  trail.
  The home page also links twelve activities.
- **Offered topics:** the wizard and the search panel offer only topics
  with at least one class or camp in the catalogue (`offeredTopicIds()`,
  passed to `OfferedKinds` in the locale layout), counting every
  published listing in scope, not only the pre-rendered sample. With no
  catalogue every topic is offered. A topic already picked, for example
  from a shared link, stays visible so it can be unpicked.
- **Session dates:** a schedule may carry `startsOn` and `endsOn` (a
  dated session, usually a camp week; `src/lib/activities/schedule-dates.ts`).
  Search and the build drop sessions that ended before today in Hong
  Kong, so a page built before a session ends still shows it until the
  next build. A card shows the next session ("21–25 Jul · 09:00–15:00"),
  the activity page lists the upcoming sessions under "Dates", and the
  camps page sorts by the next start. The weekend preset also sends
  `date_from` and `date_to` for the coming Saturday and Sunday; undated
  schedules match any window.
- **Eat pilot:** search, both staging stores, and the build drop an
  `eat` listing unless a parent verified its organiser. The build
  offers `eat` in the wizard and the results page (`OfferedKinds` in
  the locale layout, from `offeredPilotKindIds()`) only once three
  such listings give it the `/eat/` page. In map view a
  "Family-friendly food" toggle adds eat pins for the same area beside
  the results. Eat cards list the facts a parent checked, the missing
  ones included ("No high chairs").
- **Listing kinds:** every listing has a `kind` (a missing one reads as
  `class`). Cards and activity pages follow it
  (`listingCardRules` in `listing-card.tsx`): classes show weekly times,
  a free trial, and a per-class price; camps show neither weekly times
  nor a free trial; places and restaurants show "Open …" hours, no ages,
  and the facts a parent checked (`checkedFacts` in
  `src/lib/activities/listing-facts.ts`) under "Good to know". A
  parent-verified organiser shows the month of the check next to the
  badge. Topic icons and labels resolve through `categoryRootId`, so a
  leaf category files under its root topic; other kinds use their own
  category name and the kind icon. `/activity-pages.json`
  lists each pre-rendered id with its pathname; cards link to the static
  page when the id is listed and to `/<locale>/activity/?id=` otherwise,
  and that page forwards to the static page when one exists. Old
  `/<locale>/activity/<id>/` addresses are not kept. `/activity/` and `/search/`
  are `noindex, follow`. With no catalogue the build exports placeholder
  pages, which `scripts/prune-export-placeholders.mjs` deletes.
- **Organiser referrals:** a link to an organiser's own channel tells that
  organiser the visit came from Siu Tin Dei
  (`src/lib/activities/outbound-referral.ts`). A website gains
  `utm_source=siutindei` and `utm_medium=referral` appended to the query
  the organiser already published, unless it already has `utm_source` or
  a signed query (`signature`, `sig`, `md5`, `x-amz-*`, `x-goog-*`). The
  existing parameters keep their encoding. Social, video, and messaging
  hosts are not given those parameters, because an extra query does not
  reach the organiser and can stop the app opening the profile. The
  anchor drops `noreferrer` and keeps `noopener`. Dropping `noreferrer`
  is what lets the browser send a referrer. CloudFront already sends
  `Referrer-Policy: strict-origin-when-cross-origin`, so the destination
  receives `Referer: https://siutindei.com` and not the activity path.
  The anchor's `referrerpolicy` repeats that policy so a stricter page
  policy cannot drop the origin. A phone chat (`wa.me/<digits>` or
  `api.whatsapp.com/send`) prefills `whatsappReferral` from the activity
  page copy when the message does not already name the site. A business
  short link (`wa.me/message/…`) is left as the business wrote it. An
  email link sets `emailReferralSubject` from that same copy when none
  is set. A phone number and a WeChat id have no URL to decorate. The
  site's own footer, partner, and enquiry WhatsApp are not organiser
  channels and stay as they are.
- **Crawlers:** `robots.ts` admits AI search and user-action fetchers
  (`AI_SEARCH_USER_AGENTS`) and disallows training crawlers
  (`AI_TRAINING_USER_AGENTS`). The Cloudflare policy enforces the same
  split (`ai_search` / `ai_user` disabled, `ai_training: disallow` with
  Bot Preference Sync). `ai_training: block` is not used: Cloudflare
  applies it to Googlebot, Bingbot, and Applebot too, which stops
  indexing.
  Optional GTM / Meta Pixel via `NEXT_PUBLIC_GTM_ID` /
  `NEXT_PUBLIC_META_PIXEL_ID` and host allow-lists. Tags are emitted only
  when the build host is a production host on that list: staging (badge
  or a hostname containing `staging`) and localhost do not load the
  scripts, so they do not send data to the production property or pixel.
  CSP
  `script-src` / `connect-src` extended at build time when those env
  vars are set (`scripts/inject-csp-meta.mjs`).
  `deploy-public-www-staging.yml` and `promote-public-www.yml` pass
  `NEXT_PUBLIC_GTM_ID` / `NEXT_PUBLIC_GTM_ALLOWED_HOSTS`,
  `NEXT_PUBLIC_META_PIXEL_ID`, and `NEXT_PUBLIC_META_PIXEL_ALLOWED_HOSTS`
  into the pre-build and build steps. The pixel names are repository
  variables. Only the GTM container public ID (`GTM-…`) belongs in those
  vars — GA4 `G-` and Google Ads `AW-` IDs stay in the GTM container,
  not git.
- **Analytics consent:** GTM and the Meta Pixel are consent-gated. The init
  scripts (`public/scripts/init-gtm.js`, `init-meta-pixel.js`) only load the
  vendor scripts when `localStorage` key `siutindei-analytics-consent` is
  `granted`, or after the `siutindei-analytics-consent-granted` window event
  fires. `AnalyticsConsentBanner` (rendered from the root layout) collects
  the decision and links to `/privacy#cookies`. Legal pages (`/privacy`,
  `/terms`) render structured bilingual content from
  `src/content/legal/{en,zh-HK}.json` (loaded by `src/lib/legal-copy.ts`) via
  `src/components/sections/legal-page.tsx`; `docs/legal/README.md` documents
  the update procedure.
- **Data layer (GTM only):** After consent, `src/lib/analytics/data-layer.ts`
  no-ops until `siutindei-analytics-consent=granted`, then
  `window.dataLayer.push({ event, ...params })`. The site does not embed
  extra GA4 or Ads snippets. Events:

  | Event | When | Params |
  |---|---|---|
  | `view_item` | Activity detail listing loaded | `item_id`, `item_name`, `item_brand` (org), `price` (lower bound), `currency` |
  | `generate_lead` | WhatsApp click | `lead_type`: `whatsapp_activity` / `whatsapp_footer` / `whatsapp_partner`; item fields on the activity CTA |
  | `search` | Search results fetch succeeds | `search_term` / `area_id` / `age` / `category_id` when set |

  Wire-up: `activity-detail-page.tsx`, `footer.tsx`,
  the home partner button in `discovery-home-page.tsx`, and the
  search-results success path. GTM fires GA4 (and Ads, once an
  Ads conversion ID/label exists in the container) from these events.

The build is deliberately **gated** by:

| Script | Purpose |
|---|---|
| `assert-build-env-contract.mjs` | Build refuses to run if `NEXT_PUBLIC_SITE_ORIGIN` or `NEXT_PUBLIC_SITE_NAME` is missing. |
| `audit-assets.mjs` | Flags oversized or executable assets in `public/`. |
| `audit:deps:prod` | `npm audit --omit=dev --audit-level=high`. Production deps are
  the gate. Dev `extract-zip` (GHSA-jmr9-qjv8-65gv) is overridden to
  `@electron-internal/extract-zip` 1.0.5. `js-yaml` Highs are pinned
  via `overrides` to 3.15.2 / 4.3.2 / 5.5.0. |
| `inject-static-redirects.mjs` | Injects locale redirect fallbacks into the exported unprefixed pages. |
| `inject-html-lang.mjs` | Sets `<html lang>` per locale folder (`en`, `zh-HK`) for crawlers and no-JS. |
| `inject-structured-data.mjs` | Adds sitewide WebSite + Organization JSON-LD to the locale home pages. |
| `inject-csp-meta.mjs` | Adds a per-page CSP `<meta http-equiv>` with hashes for that page's inline scripts. Throws above 8192 bytes. |
| `validate-csp-meta.mjs` | Fails the build on a missing marker, an inline script whose hash is not in its page's policy, a policy over 8192 bytes, or a meta directive browsers ignore (`frame-ancestors`, `report-uri`, `sandbox`, matched case-insensitively). Every failure is printed in the same run. |

## Deployment lifecycle

```
push to staging (apps/public_www/**, deploy script, workflow)
        |
        v
deploy-public-www-staging.yml  ── npm ci → assert env → audit → build (with SHA as release id) ──> staging
        |                                                                                     │
        |                                                                                     │
        |                                                            staging bucket
        |                                                            ├── *.html, _next/static/*, …
        |                                                            └── releases/<sha>/<full export>
        |                                                            └── releases/latest-release-id.txt
        |
        v
workflow_dispatch (Promote Public Website Release)
        ├── promotion_mode=latest_staging  → reads marker, fresh prod build, upload + /* invalidation (default)
        ├── promotion_mode=release_id      → operator supplies sha, same fresh prod build and upload
        ├── promotion_mode=refresh_production → rebuild the live commit with the latest catalogue (daily schedule)
        └── promotion_mode=maintenance_on  → upload apps/public_www/maintenance/ to production
```

### Workflows

| Workflow | Trigger | Purpose |
|---|---|---|
| [`deploy-backend.yml`](../../.github/workflows/deploy-backend.yml) | `workflow_dispatch` (`public website` or `all stacks`), `push: backend/**` | CDK deploy of `lxsoftware-siutindei-public-www` (S3 + CloudFront for production and staging). |
| [`deploy-public-www-staging.yml`](../../.github/workflows/deploy-public-www-staging.yml) | `push: staging`, `workflow_dispatch`, `repository_dispatch: deploy-public-www-staging` | Build + sync to staging bucket, write release marker, then run the staging smoke checks against the deployed site. |
| [`promote-public-www.yml`](../../.github/workflows/promote-public-www.yml) | `workflow_dispatch`, `repository_dispatch`, `schedule` (daily 04:00 HKT) | Promote a staging release to production, flip production into maintenance mode, or, on the schedule, refresh the live release with the latest catalogue snapshot. |
| [`smoke-public-www-staging.yml`](../../.github/workflows/smoke-public-www-staging.yml) | `workflow_dispatch` | Crawl staging sitemap and assert every page responds 2xx/3xx. |
| [`lighthouse-public-www.yml`](../../.github/workflows/lighthouse-public-www.yml) | `workflow_dispatch` | Run Lighthouse CI on a local build from the committed catalogue fixture (`apps/public_www/tests/fixtures/catalogue-snapshot.json`). Default pages are `/en/`, `/zh-HK/`, `/en/activities/`, `/en/classes/`, and one fixture activity page. A bare `/` is rewritten to `/en/` because `/` is a locale redirect. `/en/search/` is not a default: this build has no search API, so that page's only large text is the client-rendered error. |

### Daily catalogue refresh

The hourly catalogue snapshot only reaches production when the site is
rebuilt. `promote-public-www.yml` runs `refresh_production` every day at
20:00 UTC (04:00 HKT):

1. After every production promotion or refresh, the workflow writes three
   markers to the staging bucket: `releases/production-release-id.txt`,
   `releases/production-build-sha.txt` (the commit that was built), and
   `releases/production-catalogue-digests.json` (one sha256 per activity,
   from `scripts/deploy/catalogue_snapshot_digests.py`; `generated_at` is
   ignored). The promote job reads `PublicWwwStagingBucketName` from the
   stack after it assumes the role. The bucket name includes the account
   id, and GitHub drops a job output that contains a secret.
2. The refresh checks out the recorded commit, so it never ships code
   that was not promoted, downloads the snapshot, and compares digests.
   When nothing changed it stops before `npm ci`. It skips with a notice
   until a promotion has written the markers.
3. Otherwise it builds and deploys through the normal promotion path.

Activities added between refreshes use the `?id=` page until the next
rebuild. The `production` GitHub Environment must not require reviewers,
or each scheduled run waits for approval.

### IndexNow

When `INDEXNOW_KEY` (a GitHub Environment variable, 8 to 128 letters,
digits, or hyphens; public by design) is set, production builds write
`/<key>.txt` and, after the deploy, `scripts/deploy/indexnow.py ping`
posts URLs to `api.indexnow.org` (Bing, Yandex, Naver, Seznam). A
promotion sends every sitemap URL; a refresh sends the added, changed,
and removed activity pages plus the home and activities pages. Failures
are warnings and never fail the deploy.

### Promotion script

The deploy script lives at
[`scripts/deploy/deploy-public-www.sh`](../../scripts/deploy/deploy-public-www.sh)
and is invoked by both workflows. It supports three primary modes:

1. **Standard deploy**: `PUBLIC_WWW_ENVIRONMENT=staging|production` syncs
   `apps/public_www/out` to the bucket, writes a release marker, and
   invalidates CloudFront with a site-scope path list (locale prefixes
   `/en*` and `/zh-HK*`, exported pages, `/_next/static/*`,
   `/fixtures/*`, `/api/v1/public*`, `/robots.txt`, `/sitemap.xml`,
   and the root and 404 pages). Promotion and maintenance still
   invalidate `/*`.
2. **Promotion**: when `PUBLIC_WWW_PROMOTE_RELEASE_ID` is set:
   - if `PUBLIC_WWW_PROMOTION_BUILD_DIR` is also set, the local build (with
     production env vars) is uploaded to production. The promote
     workflow always sets it;
   - otherwise the script does an S3-side `aws s3 sync` from
     `s3://staging/releases/<id>/` to `s3://production/`. CI does not
     use this path.
3. **Maintenance / pre-launch mode**: `PUBLIC_WWW_MAINTENANCE_MODE=true`
   uploads the branded coming-soon holding page from
   `apps/public_www/maintenance/` to the target bucket. HTML/CSS stay
   `Cache-Control: no-store`; `images/*` use
   `public, max-age=3600, must-revalidate`. The script first inlines
   `__MAINTENANCE_BUBBLES__` and `__MAINTENANCE_FOOTER__` from
   `maintenance/partials/`, then substitutes `__NEXT_PUBLIC_EMAIL__`,
   `__NEXT_PUBLIC_WHATSAPP_URL__`, `__NEXT_PUBLIC_INSTAGRAM_URL__`,
   `__NEXT_PUBLIC_FACEBOOK_URL__`, `__NEXT_PUBLIC_LX_SOFTWARE_URL__`,
   and `__NEXT_PUBLIC_BUILD_YEAR__`.
   Email and WhatsApp use the same public contacts as the full site:
   `NEXT_PUBLIC_EMAIL` and `NEXT_PUBLIC_WHATSAPP_URL` when set, otherwise
   `contactEmail` and `whatsappUrl` in
   `apps/public_www/build-env.defaults.json` (`hello@siutindei.com`,
   `https://wa.me/85294460861`). An unset Instagram or Facebook URL becomes `#`;
   an unset LX Software URL defaults to `https://www.lx-software.com`;
   an unset build year defaults to the current calendar year. It also
   copies `favicon.ico`,
   `favicon.svg`, the stacked logo, and the six Small World bubble images
   referenced by the holding page so those assets survive the `--delete`
   sync. The assembled `index.html` is also written to `en/index.html`
   and `zh-HK/index.html` (`MAINTENANCE_LOCALES`), because the CloudFront
   path-rewrite function redirects `/` to a locale root. The promote workflow passes `NEXT_PUBLIC_LX_SOFTWARE_URL` and
   `NEXT_PUBLIC_BUILD_YEAR` from GitHub Environment vars when set.

The script also enforces `robots.txt: User-agent: *\nDisallow: /` whenever
the target environment is `staging`.

CloudFront is the only edge cache on the production alias `siutindei.com`.
The apex is orange-cloud (proxied). Cloudflare adds `x-proxy-verify` and
the public-www rulesets; CloudFront refuses requests that arrive without
that header. `www-staging.siutindei.com` is proxied so the allow-list
Worker can run and inject the same header. `www.siutindei.com` is a
Cloudflare-proxied 301 to the apex. Direct CloudFront hostnames
(`d2zpx4ub70d0qj.cloudfront.net` production,
`d2y0sgtf8djbdr.cloudfront.net` staging) return 403.
Standard deploys do not invalidate `/*` so they stay under CloudFront's
15-wildcard-in-progress
cap. The site-scope list is aligned with evolvesprouts and adapted to
this site's locales, pages, staging search fixture, and search-API
proxy. Every unhashed object (anything outside `/_next/static/`) carries
`Cache-Control: public, max-age=300, must-revalidate,
stale-while-revalidate=60`, so browsers may keep a page for up to five
minutes after the CloudFront invalidation.

## Security headers and CSP

The CloudFront response headers policy applies in front of every viewer
response. The HTML produced by `next build` *also* carries an inline CSP
`<meta http-equiv>` tag (`scripts/inject-csp-meta.mjs`) so that CSP applies
even when an HTML file is rendered outside CloudFront (local QA, opened
from disk, archived snapshot).

The HTML meta CSP baseline (see `scripts/inject-csp-meta.mjs`) is:

```
default-src 'self'; img-src 'self' data: https:; style-src 'self';
script-src 'self' 'sha256-…' …; font-src 'self' data:; connect-src 'self';
base-uri 'self'; object-src 'none';
```

Styles load from external stylesheets (`/_next/static/chunks/*.css` and
`globals.css`); the app forbids JSX `style={...}` attributes. Scroll lock
and the optional staging badge use CSS classes instead of JS-assigned
inline styles so `style-src` does not need `'unsafe-inline'`.
Next.js static export embeds required inline flight/hydration scripts; the
build hashes each page's own inline scripts and writes a page-specific
`script-src` (at most 8192 bytes per meta tag) so React can hydrate
without allowing arbitrary inline script. Ad-hoc inline scripts and inline
event handlers remain disallowed via the `.cursor/rules/public-www.mdc`
"no `dangerouslySetInnerHTML`, no `eval`" rule.

CloudFront’s response headers policy applies `base-uri 'self'`,
`object-src 'none'`, and `frame-ancestors 'none'`. `frame-ancestors`
stays on that header, together with `X-Frame-Options: DENY`. A
`<meta http-equiv>` policy cannot deliver `frame-ancestors` (or
`report-uri` or `sandbox`); browsers ignore it and log “The Content
Security Policy directive 'frame-ancestors' is ignored when delivered
via a <meta> element.” The meta tag carries the rest of the policy
above so local QA and archived HTML still constrain scripts, styles,
and connections.

## Search API edge caching

The public website's activity-search calls are proxied and cached at the
CloudFront edge instead of paying for an API Gateway stage cache cluster
(a fixed hourly charge that dominated the API Gateway bill). Both website
distributions (production + staging) carry an extra cache behavior:

| Item | Value |
|---|---|
| Path pattern | `/api/v1/public/activities/search` (exact path; admin/other API paths are **not** exposed). The function strips `/api` before the origin. |
| Origin | `HttpOrigin` → API Gateway custom domain from the `SearchApiProxyOriginDomain` parameter (`api.siutindei.com`), HTTPS-only, TLS 1.2+. CloudFront adds `X-Origin-Verify` from `PublicWwwOriginVerifySecret`. That header is not forwarded from the viewer |
| Allowed methods | `GET`, `HEAD`, `OPTIONS` |
| Allow-list function | `${env}SearchProxyAllowlistFunction` CloudFront Function (viewer-request) returns `405` for any other method |
| Cache policy (`SearchApiCachePolicy`) | TTL min `0` / default `300s` / max `300s`; cache key = **all query strings**, **no** headers, **no** cookies (a single cached entry is shared across all callers) |
| Origin-request policy (`SearchApiOriginRequestPolicy`) | Forwards all query strings + `x-api-key`, `x-device-attestation`, `Accept` headers to the origin on a cache **miss** |

The search Lambda sends `Cache-Control: public, max-age=60,
s-maxage=300` on successful public searches, so CloudFront keeps each
query for up to 300 seconds and browsers for 60. Error responses and
partner search keep `no-store` from `get_security_headers()`, and
CloudFront does not cache them.

CloudFront Function creation is serialized across both environments via an
`addDependency` chain (prod path-rewrite → prod search-proxy → prod
listing-events → staging path-rewrite → staging search-proxy → staging
listing-events) so a single deploy does not breach the regional CloudFront
Functions API rate limit. Every one of those viewer-request functions
starts with the edge-verify check from
`lib/functions/public-www-edge-verify.js` (see [Cloudflare edge](#cloudflare-edge)).

## Listing-event ingest (first-party funnel)

Public www also posts consented `search` / `view_item` / `generate_lead`
events to **`POST /api/v1/public/listing-events`** so Aurora can feed
`listing_events_daily` / `v_funnel_daily`. The Executive Board already
reads GA4 via its `web` tools; this path is location-grained product
telemetry, not a GA4 pull.

| Item | Value |
|---|---|
| Path pattern | `/api/v1/public/listing-events` (exact path). The function strips `/api` before the origin. |
| Origin | Same API Gateway custom domain as search, including the `X-Origin-Verify` custom origin header when `PublicWwwOriginVerifySecret` is set |
| Allowed methods | CloudFront `ALLOW_ALL`, allow-list function permits `POST` / `OPTIONS` only |
| Cache | `CACHING_DISABLED` |
| Origin-request policy | Forwards `x-api-key`, `x-device-attestation`, `Accept`, `Content-Type`, `Origin`; no query strings |
| Auth | Same public search API key + static device-attestation token. The token is `CDK_PARAM_PUBLIC_WWW_ATTESTATION_TOKEN`. API Gateway accepts it only together with the CloudFront `X-Origin-Verify` secret |
| Consent | Same `siutindei-analytics-consent` gate as the GTM data layer |

Search and listing-event calls use `NEXT_PUBLIC_SITE_ORIGIN`, so ingest is
same-origin (`connect-src 'self'`). A local
`NEXT_PUBLIC_SEARCH_API_BASE_URL` overrides that origin and is not set in
deployed builds. Staging fixture mode does not post.
`src/lib/activities/search-client.ts` resolves
`new URL('/api/v1/public/activities/search', siteOrigin)`, which hits the CloudFront
behavior on that host. Production's origin is `https://siutindei.com` and
staging's is `https://www-staging.siutindei.com`. Calling
`api.siutindei.com` directly would miss the `X-Origin-Verify` header
CloudFront adds.

**Security/behavioral note:** on a cache **hit** CloudFront serves the cached
response without re-invoking the origin, so the per-request `x-api-key` /
`x-device-attestation` checks (anti-abuse controls, not data protection) are
not enforced for cached entries. This matches the intent of a *public* search
endpoint and the prior API Gateway method-cache behavior of returning cached
results. Abuse protection for that cached path is Cloudflare's rate
limit and the custom rules on `/api/v1/public/activities/search`. The CloudFront
WAF WebACL is detached from the public website distributions while the
origin lock is on. A caller who copies the public attestation token and calls
`api.siutindei.com` directly is denied: `X-Origin-Verify` is
added only by CloudFront. Only the exact `/api/v1/public/activities/search` path is
proxied, so admin endpoints (`/v1/admin/*`) are never reachable through the
website domain.
Distribution-level custom error responses (403/404 → `/404.html`) still apply
to this behavior; validate API error handling on staging before pointing
production traffic at the edge.

## Cloudflare edge

Plan: [`docs/plans/cloudflare-edge-protection.md`](../plans/cloudflare-edge-protection.md).
Origin lock: on. The apex is orange-cloud. Production and staging origin
locks are on (`PublicWwwEdgeVerifySecret` and
`PublicWwwStagingEdgeVerifySecret`). The Worker
`siutindei-www-staging-redirect-allowlist` sets `x-proxy-verify` on
allow-listed (or bypass) requests. Direct CloudFront hostnames return
403.

Cloudflare (Free plan) is the public entry point for `siutindei.com`
so that rate limits, request-shape rules, and AI-crawler blocking run where
the real client IP is visible, and CloudFront refuses requests that did not
come through Cloudflare. The configuration is code:

| Piece | Where |
|---|---|
| Desired state (zone settings, rate limit, custom rules, cache rules, transform rule, bot management, DNS proxy flag) | `scripts/cloudflare/public_www_edge_policy.json` |
| Plan/apply tool (`plan` is read-only; `apply` needs `--yes`, is idempotent, and can be limited with `--section`) | `scripts/cloudflare/edge_policy.py` |
| Contract test: the `limit` allow-list equals the values the site sends | `apps/public_www/tests/lib/cloudflare-edge-policy.test.ts` |
| Origin lock on CloudFront | `backend/infrastructure/lib/functions/public-www-edge-verify.js`, parameters `PublicWww[Staging]EdgeVerifySecret[Previous]` |

Request path:

```
browser → Cloudflare (siutindei.com, proxied)
            rate limit /api/v1/public/activities/search: 15 req / 10 s / IP, block 10 s
            custom rules on /api/v1/public/activities/search only (block):
              limit ∉ {1, 12, 24, 30}; Sec-Fetch-Site present and ≠ same-origin;
              empty or HTTP-library/headless User-Agent
            cache rules: bypass everything except /_next/static/*
            transform: add x-proxy-verify: <secret>
          → CloudFront (SSL mode strict, Host preserved)
              viewer-request functions: 403 unless x-proxy-verify matches the
              environment's current or previous secret; WAF detached while
              the secret is set
          → S3 / API Gateway as today
```

Rules of the design:

- Only `block` actions on the API path. A Managed Challenge returned to a
  `fetch()` is an HTML page the site cannot parse.
- No rule targets verified bots or HTML navigations, so indexing is
  unaffected. `robots.txt` disallows `/v1/` and `/cdn-cgi/` because they are
  not pages; training-only crawlers are refused by Cloudflare's
  `ai_training: disallow` with Bot Preference Sync, and search engines
  and AI search crawlers are let through. Cloudflare prepends its
  managed groups to the built `robots.txt`.
- Cloudflare does not cache HTML or the search API. CloudFront stays the
  single cache, so deploy invalidations keep their meaning and the
  five-minute search cache is not doubled.
- Zone settings `ssl=strict`, `email_obfuscation=off`,
  `browser_cache_ttl=0`, `rocket_loader=off`: no edge HTML rewriting, so
  the hash-based CSP `<meta>` keeps matching, and origin `Cache-Control`
  is respected.
- Bot Fight Mode stays **off**. On Free it cannot be scoped or skipped, so
  a false positive on the same-origin search fetch breaks search for that
  visitor, and its JavaScript Detections inline script is refused by a
  `<meta>` CSP without nonces.
- The origin lock is per environment. Both edge-verify parameters empty
  means no enforcement and the WAF stays attached. Production and staging
  secrets are set; the shared WAF WebACL is detached from both
  distributions. Its rate rule counts viewer IPs, and behind Cloudflare
  every viewer IP is a Cloudflare egress IP. Cloudflare's own rate limit
  and custom rules take over.
- Rotation: set `…Previous` to the live value, put the new value in the
  current parameter, deploy, then update the Cloudflare transform rule
  (`edge_policy.py apply --yes --section rulesets` with the new
  `PUBLIC_WWW_EDGE_VERIFY_SECRET`). Clearing the `…Previous` GitHub
  secret and redeploying does not drop the old value:
  `PublicWwwEdgeVerifySecretPrevious` and
  `PublicWwwStagingEdgeVerifySecretPrevious` are not in
  `pass_empty_params`, so an empty secret is skipped. Set those
  parameters to empty on `lxsoftware-siutindei-public-www` in the
  CloudFormation console, then clear the GitHub secrets so the next
  deploy leaves them empty.

Rollback of the apex is in
[`launch-checklist.md`](../deployment/launch-checklist.md). Disable the
origin lock in the CloudFormation console before
`edge_policy.py apply --yes --section dns --proxied false`. A workflow
deploy with the edge-verify secrets empty does not clear them. Greying
the apex while the lock is still on refuses direct visitors for the
deploy duration.

Not solved by this layer: a patient scraper with residential proxies and a
real browser stays under the limits and gets the catalogue in hours
instead of seconds. What the API returns per request is unchanged until
the backend field-minimisation work lands.
