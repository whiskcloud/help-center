# Help center

A help center for your customers: articles grouped into topics, instant search, "Was this helpful?", a contact form, and a writing screen for your team. It replaces Zendesk Guide, Help Scout Docs or Intercom Articles for most small businesses.

![The help center home page, with a big search box and topic cards for Getting started, Ordering and Delivery](docs/screenshots/desktop.webp)

**[See it live](https://help.examples.whisk.page)**. Press **Look around** to use it as staff. It resets every night.

## Deploy your own

Paste this into Claude Code, Codex, Cursor or any coding agent:

> Read https://whisk.run/skill. Then clone https://github.com/whiskcloud/help-center, deploy it to Whisk as a new app, and give me its address.

Your agent signs you up to Whisk if you're new, deploys the app, and gives you its address. It comes with sample data so every screen has something to show.

Once it's live, ask your agent to make it yours in plain words, for example:

> Change the name to Maple Street Plumbing, use our logo and make it our shade of blue.
>
> Replace the sample articles with ones written from the FAQ page on our website.
>
> Email me every Monday with last week's searches that found nothing.

Prefer the command line? In a copy of this folder:

```
whisk init --name help
whisk deploy
```

The first deploy adds a sample help center for a plumbing supplier. Sign in, open **Team**, and rewrite or delete it.

## What is Whisk?

[Whisk](https://whisk.run) hosts business apps built with AI coding agents. Your agent creates the account, pushes the app, and it's live at its own address with sign-in, a database, backups, scheduled jobs, email and security already taken care of. This app is one of the [Whisk examples](https://whisk.run/examples): open source, MIT licensed, and yours to change.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/article.webp" width="100%" alt="An article with numbered steps, the topic's other articles on the left and a table of contents on the right"><br>An article, with its topic on the left and contents on the right.</td>
    <td width="50%"><img src="docs/screenshots/search.webp" width="100%" alt="Search results dropping down under the search box as you type faucet, with the matches highlighted"><br>Search answers as you type and highlights what matched.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/editor.webp" width="100%" alt="The article editor showing the article as readers see it, with a formatting toolbar, a table and a tip"><br>The editor: write the article as readers see it; it is saved as Markdown.</td>
    <td width="50%"><img src="docs/screenshots/insights.webp" width="100%" alt="Insights with views, searches, helpfulness, a daily views chart and the searches that found nothing"><br>Insights: views, helpfulness and searches that found nothing.</td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/phone.webp" width="100%" alt="The help center home page on a phone"><br>The home page on a phone.</td>
    <td width="50%"><img src="docs/screenshots/phone-article.webp" width="100%" alt="An article on a phone, with the topic's articles in a panel above it"><br>An article on a phone.</td>
  </tr>
</table>

## Features

**For your customers**

- **Articles** in Markdown with headings, tables, images, steps and callouts (`> [!TIP]`), plus a table of contents, reading time and related articles.
- **Topics** group articles, each with an icon and an order you set. The article you're reading stands out in its topic's list on the left.
- **Search** answers as you type, highlights what matched and forgives typos.
- **Feedback**: readers say whether an article helped and what was missing.
- **Contact**: a form for whatever the articles don't answer, with a bot check that needs no puzzle.
- **Dark mode** follows the reader's device, and every page works on a phone.

**For your team**

- **Writing**: a visual editor that saves Markdown: headings, bold, links, lists, steps, callouts, tables and images from the toolbar or shortcuts, and a Markdown button to edit the source. Each article is public or **team only**, and a draft until you publish it. Renaming an article keeps its old link working.
- **Messages**: contact requests land in the team's inbox and are emailed to your contact address.
- **Insights**: views per day, the most read articles, helpfulness, top searches and comments. Searches that found nothing are listed with a button to write that article.
- **Your brand**: name, greeting, color and logo under **Team > Settings**.
- **API keys** under **Team > Settings** for the JSON API below.

**For AI assistants and search engines**

- `/llms.txt`, `/llms-full.txt`, every article as Markdown at `/a/<slug>.md`, `/sitemap.xml`, and a public JSON search API.

## API

The team's work (articles, categories, messages, insights) has a JSON API under `/api/v1`. An
editor makes a key under **Team > Settings > API keys**; it starts with `help_` and is shown once.
Send it as `Authorization: Bearer <key>` (or `X-Api-Key`, Basic auth with the key as the user
name, or `?token=`). In the live demo, Look around and make a key on Settings to try it.

```
# Drafts waiting to go live
curl "https://<your app>/api/v1/articles?status=draft" -H "Authorization: Bearer help_..."

# Write and publish an article
curl -X POST https://<your app>/api/v1/articles -H "Authorization: Bearer help_..." \
  -H "Content-Type: application/json" \
  -d '{"title": "How to return an order", "body": "Start at **Orders**.", "category_id": 2, "status": "published"}'

# Open contact messages, then mark one handled
curl "https://<your app>/api/v1/requests?status=open" -H "Authorization: Bearer help_..."
curl -X PATCH https://<your app>/api/v1/requests/12 -H "Authorization: Bearer help_..." \
  -H "Content-Type: application/json" -d '{"status": "done"}'

# What people searched for and didn't find, over the last 30 days
curl "https://<your app>/api/v1/insights?days=30" -H "Authorization: Bearer help_..."
```

`GET /api/v1` lists every endpoint: articles (list with drafts, create, update, publish,
unpublish, delete), categories, contact requests, feedback on articles, and insights. Lists take
`?limit=` (up to 200) and `?offset=` and answer `next_offset`, `null` on the last page. Field names
follow Zendesk Guide where it has one (`draft`, `vote_sum`, `html_url`, `requester`). Errors are
`{"error": {"code", "message", "fix"}}` with 400, 401, 404, 409 or 422. The public
`/api/search?q=` and `/api/articles` need no key and show only what visitors can read.

## How it's built

Hono on Node 22, Postgres through `postgres`, Markdown through `marked`, no front-end framework.
Pages render on the server; the browser script adds live search and voting, and the editor page
loads a visual editor built on Tiptap. Search is Postgres full-text search with a typo-tolerant fallback.

```
src/model.ts         pure rules: who may read and edit, slugs, form checks, search terms, insights
src/input.ts         what a request's headers and fields mean, as pure functions
src/markdown.ts      Markdown to safe HTML, its contents and plain text; the editor reads articles with it
src/richtext.ts      the editor's document back to Markdown
src/store.ts         one small query per function
src/routes/          public pages and the public search API, team screens
src/api.ts           /api/v1, the team's API with keys from Settings
src/apirules.ts      the API's pure rules: keys, paging, reading bodies, JSON shapes
src/views/           layout, public pages, team screens, icons
src/client/          browser script, the visual editor, styles and the Figtree font; decide.ts holds
                     what the two scripts decide, as pure functions
src/functions.ts     emails each new message to the team (Inngest)
src/demo.ts          the live demo's guest, banner and nightly reset; off unless DEMO=1
migrations/          plain SQL, run in order by src/migrate.ts before each release
```

Whisk provides sign-in (`X-Whisk-*` headers), the database, image uploads (`storage: true`),
email (`email: true`), the queue (`functions`), and the bot check on the public forms
(`routes.challenge`).

### Where to change things

- **Who edits**: `viewerOf` in `src/model.ts`. Owners, admins and developers edit, and so does anyone in a `help-editors` group. The whole team reads team-only articles.
- **Look**: the color and logo are settings. Fonts, spacing and everything else are the tokens at the top of `src/client/app.css`.
- **Sample content**: `src/seed.ts` runs once, on an empty database.
- **Time zone** for dates and insights: `TIME_ZONE` in `whisk.yaml`.
- **The demo** lives in `src/demo.ts` and `demo/`, and is off unless `DEMO=1`, so a copy can keep it as it is.

## Run it locally

With Postgres running:

```
npm install && npm run build
DATABASE_URL=postgres://… node dist/migrate.js
DATABASE_URL=postgres://… WHISK_DEV=1 node dist/index.js
npm test
```

`whisk dev` runs it with the whole platform around it.

## License

MIT. Figtree is under the SIL Open Font License (`src/client/fonts/OFL-figtree.txt`).
