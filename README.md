# Muhammad Subhan — personal portfolio

Requires Node 22.13 or later. No package installation is needed.

Run `node scripts/build.mjs` to create the public static site in `dist`.
Run `node scripts/server.mjs` to inspect it at http://127.0.0.1:4173.
Run `node scripts/server.mjs --preview` for the local fixture preview, generated separately in `.preview`. Never deploy that directory.
Run `node scripts/server.mjs --preview-insights` for the local Insights preview, generated separately in `.insights-preview`. It uses the current portfolio around local articles or, when there are none, the development fixtures.
Run `node --test` for content gating, routing, escaping and production isolation checks.

## Content integration

Edit `content/site.json` to update the live-ready copy. Home, About and Work draw on the existing portfolio, and Contact uses the supplied email. Empty sections automatically disappear. Add new projects, writing and other public contact methods as they are supplied.

Add confirmed affiliations to `memberships` in `content/site.json`. Each entry uses `name`, `grade`, `since` in `YYYY-MM` format and an official HTTPS `website`. The `abbreviation`, `chapter`, organisation `description` and `logo` are optional. Save permitted official logos in `public/images/memberships/` and give each a `src`, `width` and `height`. The same entries populate About and the Person structured data.

Chronology entries accept `date`, `title`, `institution`, `status`, `role`, `description`, `outcome` and `details` (paragraph array). Set `current` on the qualification that should appear on Home. Projects and articles accept a unique lowercase hyphenated `slug`, `title`, `date`, `category`, `description`, optional `body` paragraphs and optional HTTPS `url`. Detailed pages appear when body paragraphs or structured `sections` exist. Each section has a `title` and `paragraphs` array. Optional `sources` contain a `label` and HTTPS `url`. ISO publication dates display as day, month and year. Put articles in reading order to control previous and next links. Set `selected` to true on projects to include them on Home. Work leads with the first selected project. Short projects remain readable directly in the index.

Use `workIntroduction` and `writingIntroduction` for approved index introductions. Contact accepts `introduction`, `email`, an optional approved `phone`, `links` with `label`, `url` and optional `display`, and an optional local PDF path in `cv`. Put approved assets in `public`. Missing linked local assets fail the build. Verify external destinations before publishing.

The contact form posts to FormSubmit through `contact.formEndpoint`. The address in the endpoint must match `contact.email` so submissions reach the public contact address and enter MS Mail Intelligence. A replacement endpoint must accept form data and return a JSON acknowledgement such as `ok: true`, `status: "success"` or `success: true`. When changing providers, update the form origin in both `public/_headers` and `functions/_middleware.js`.

The evidence map uses the subject tags on projects and courses. The capabilities and Journey sections refer to the same records by keys such as `work:global-airports-forum` and `education:igcses`. Keep IDs stable so shared links keep working. Enter Journey milestones oldest first and use date labels that match the source records. Event briefs use the record's logo or an optional milestone-specific logo. Journey uses each milestone's `image` or the linked record's image. Set an image's `caption` and optional HTTPS `source` to credit a photograph or identify an illustration. The entries in `journey.chapters` set the titles at year boundaries.

The optional `portrait` and project `image` fields accept `src`, descriptive `alt`, integer `width` and `height`, optional `caption`, and optional `sources` entries with `src` and `width` for responsive delivery. Supply compressed WebP or AVIF assets at appropriate sizes. The Home portrait is framed in a 4:5.8 crop and the featured Work image uses 16:10. The image directory includes WebP, JPEG and PNG assets.

Set `seo.origin` to the public HTTPS origin. The build uses it for canonicals, the sitemap, robots.txt, social URLs and structured data. Set `seo.image` to a local social image with `src`, `alt`, `width` and `height`. Detail entries can override it with `socialImage` and customise search snippets with `seoTitle` and `seoDescription`. A verified profile in `contact.links` can set `identity` to appear on About and in Person structured data. The local server binds to loopback only.

Google Analytics starts automatically on the configured public origin. The footer explains the analytics services. The site has no analytics preference buttons and ignores older saved site preferences. Local previews, direct editing links and browser privacy signals continue to be excluded.

### Publishing Insights

1. Keep your draft in `content/insights/drafts/<slug>.json` with `"status": "draft"`. Git ignores this directory. Use a stable lowercase, hyphenated slug that matches the filename. Run `node scripts/server.mjs --preview-insights` and open [the local Insights preview](http://127.0.0.1:4173/insights/).
2. Review the copy, citation links, dates and media. Add approved images to `public/images/` and use root-relative paths in the article. Preview a private draft with existing public images, or leave its images out until they are approved.
3. Once the article is approved for public release, move its file to `content/insights/<slug>.json` and set `"status": "published"`. Set `published` to the release date. On a substantive revision, keep the original publication date and slug and update `updated`.
4. Run `node --test` and `node scripts/build.mjs`. Release the approved JSON and regenerated `dist/` together through the existing `main` deployment. The first published article adds Insights to the menu between Experiences and Writing. The landing page and articles enter the sitemap and IndexNow workflow automatically.

Each article has `slug`, `status`, `title`, `description`, `category`, and a nonempty `body` array. Leave `published` unset on undated drafts. Published articles require the real release date in `YYYY-MM-DD` format. An optional `archiveDate` in the same format sets the labelled archive date and listing order. Structured data and sharing metadata use the real release date. `author` defaults to Muhammad Subhan. Optional `updated` must be on or after the publication date. Specify `cover` with `src`, `alt`, `width` and `height`, plus an optional `caption` and responsive `sources` as for other portfolio images. Covers appear on the article page and on its cards. Use the caption to identify illustrations or credit documentary photos. Set the optional featured position to 1, 2 or 3 to place the article above the topic archive.

| Body block | Fields |
| --- | --- |
| `paragraph` or `heading` | `text` |
| `quote` | `text` and optional `attribution` |
| `image` | `image` with the same fields as `cover` |
| `table` | `caption`, `headers` (column labels), and `rows` (one cell per column) |
| `explainer` | `caption`, two to four `items` with `label` and `text`, optional `ordered` and `note` |

Use a string for text, or an array of strings and `{"text":"link label","url":"/work/"}` objects for inline links. For example, a paragraph block is `{"type":"paragraph","text":["See my ",{"text":"experiences","url":"/work/"}," for context."]}`. Use portfolio paths or HTTPS URLs. HTML in article text is escaped.

Set `references` to a list of `{"label":"…","url":"…"}` entries, and optionally add `related` with the slugs of articles that should appear first in Related insights. Published articles can only link to published related entries. The build uses same-category articles when available and estimates reading time at 225 words per minute. Optional `seo` fields are `title`, `description`, `socialTitle`, `socialDescription`, and `image` (with the same fields as a cover). SEO titles omit the author suffix, which the build adds.

For numbered citations, set a source's `id` and use `{"cite":"source-id"}` inside a paragraph's inline text array. The corresponding reference can supply `author`, `title`, `url`, optional `date` and optional `doi`. Order sources by their first use. Each citation links to its numbered entry in References.

## Design decisions

Warm ivory, stone beige and charcoal form the base palette. Forest emerald (#285547) marks the active navigation item, keyboard focus and directional details. Muted text uses #62594F for contrast. Locally hosted DM Serif Text and Source Sans 3 use Latin WOFF2 subsets totalling 40,208 bytes. Their OFL licenses are in `public/fonts`. Native disclosures, static routes and an HTML navigation fallback keep the site usable without JavaScript.

## Verification and publication

Cloudflare Pages serves the committed `dist/` directory from the `main` branch. Run `node --test`, then include the rebuilt `dist/` alongside the source changes in each release commit. The repository contains the public portfolio copy and reading excerpt. Keep supporting documents, drafts and credentials out of it. Add exact routes to `public/_redirects` when old content has a current equivalent. Cloudflare Pages serves the site's 404 for retired content with no replacement. The old host's domain redirect runs before these path rules.

The **Notify IndexNow** GitHub Actions workflow runs for `main` pushes. The build publishes the public IndexNow verification key and a manifest of sitemap URLs with hashes of their generated HTML. The workflow waits until `msubhan.me` serves both, then compares the release with the last successful notification and submits added, updated and removed URLs in one batch for a site this size. The first run submits the current sitemap. If a deployment takes more than eight minutes or a submission fails, run **Notify IndexNow** from the Actions tab on `main` after production is ready. No paid service, additional secret or Cloudflare credential is required.

To update the Now section, go to `/#edit`. The link opens the editor in a fresh page that blocks third-party scripts. Edit the text, enter the publishing code and select **Publish update**. Saving updates the date in Riyadh time. The same publishing code unlocks Ctrl+K for 30 minutes across tabs in that browser. After the session expires, Ctrl+K opens the Now editor so the owner can unlock again. **Lock tools** also ends that session on the server.

After unlocking, choose **View article opens** in the editor or run `insights views` from Ctrl+K. Counts are grouped by article and Riyadh calendar day. Apply `scripts/article-views.sql` to the production `NOW_DB` binding before the first deploy of the counter.

The production Pages project needs a D1 binding named `NOW_DB` provisioned with `scripts/now-schema.sql`, and an encrypted secret named `NOW_EDITOR_CODE`. The editor accepts 8 to 128 printable ASCII characters without whitespace. Prefer a long random code and keep it out of the repository. Short codes also require a separate `NOVEL_SIGNUP_SECRET` of at least 24 characters to sign Ctrl+K sessions. The build uses `content/now.txt` for the initial page. The deployed editor stores later updates in D1.

The novel release form stores opt-ins in the same D1 database, using `scripts/novel-subscriptions.sql`. It requires an encrypted `NOVEL_SIGNUP_SECRET` for the signup limits. Apply both SQL files before deploying any Functions changes, including upgrades of existing databases.

Signup saves a pending request. Before release, the author sends each pending reader an individual confirmation request from the public contact address. Only an affirmative reply from that same address verifies ownership. Mark that specific row with a bound update setting `consent_version = 'novel-release-confirmed-v1'`. Existing unverified requests follow the same process. Send the announcement only on the author's instruction and only to rows in `novel_release_recipients`. Include the recipient's private unsubscribe URL (`/api/novel/unsubscribe?token=...`) and set that row's `notified_at` after successful delivery. Delete all subscriber rows within 30 days of release, including unconfirmed requests. Confirmation, dispatch and final deletion are operator tasks. Keep addresses and tokens out of public artifacts and Git.
