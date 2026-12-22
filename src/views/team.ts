import { html, raw } from "hono/html";
import { helpfulPercent, plural, type ArticleFilterName, type Article, type Category, type Errors, type Settings } from "../model.js";
import type { ApiKey, CategoryWithCount, Insights, Message, TeamArticle } from "../store.js";
import { categoryIcons, icon } from "./icons.js";
import { notice } from "./layout.js";

export type Section = "articles" | "categories" | "messages" | "insights" | "settings";

export const teamNav = (on: Section, open: number) => html`
<nav class="team-nav" aria-label="Team">
  <div class="wrap">
    ${(
      [
        ["articles", "/team/articles", "file", "Articles"],
        ["categories", "/team/categories", "folder", "Categories"],
        ["messages", "/team/messages", "inbox", "Messages"],
        ["insights", "/team/insights", "chart", "Insights"],
        ["settings", "/team/settings", "gear", "Settings"],
      ] as const
    ).map(
      ([key, href, ic, label]) =>
        html`<a href="${href}"${on === key ? raw(' aria-current="page"') : ""}>${icon(ic, 17)}<span>${label}</span>${key === "messages" && open ? html`<span class="count-pill">${open}</span>` : ""}</a>`,
    )}
  </div>
</nav>`;

const fieldError = (e: Errors, k: string) => (e[k] ? html`<span class="error">${e[k]}</span>` : "");
const statusPill = (a: Pick<TeamArticle, "status" | "visibility">) => html`
  <span class="pill ${a.status}">${a.status === "published" ? "Live" : "Draft"}</span>
  ${a.visibility === "team" ? html`<span class="pill team">${icon("lock", 11)} Team</span>` : ""}`;

export type Filter = ArticleFilterName;

export const articles = (p: Readonly<{ list: readonly TeamArticle[]; filter: Filter; q: string; counts: Readonly<Record<Filter, number>>; ok?: string; when: (d: Date) => string }>) => html`
<div class="wrap team-page">
  <div class="page-head">
    <h1>Articles</h1>
    <a class="btn primary" href="/team/articles/new">${icon("plus")} New article</a>
  </div>
  ${notice("good", p.ok)}
  <div class="toolbar">
    <div class="tabs" role="tablist">
      ${(
        [
          ["all", "All"],
          ["published", "Live"],
          ["draft", "Drafts"],
          ["team", "Team only"],
        ] as const
      ).map(([k, label]) => html`<a role="tab" href="?filter=${k}${p.q ? `&q=${encodeURIComponent(p.q)}` : ""}"${p.filter === k ? raw(' aria-selected="true"') : ""}>${label} <span class="n">${p.counts[k]}</span></a>`)}
    </div>
    <form class="filter" method="get"><input type="hidden" name="filter" value="${p.filter}">${icon("search", 16)}<input name="q" value="${p.q}" placeholder="Filter" aria-label="Filter articles"></form>
  </div>
  ${p.list.length === 0
    ? html`<div class="empty">${icon("file", 28)}<h2>No articles</h2><a class="btn primary" href="/team/articles/new">${icon("plus")} New article</a></div>`
    : html`<div class="table-card"><table class="list">
      <thead><tr><th>Title</th><th class="hide-sm">Category</th><th class="num hide-sm">Views</th><th class="num hide-sm">Helpful</th><th class="hide-sm">Updated</th></tr></thead>
      <tbody>${p.list.map((a) => {
        const h = helpfulPercent(a.helpful_yes, a.helpful_no);
        return html`<tr>
          <td><a class="row-link" href="/team/articles/${a.id}"><b>${a.title}</b></a><div class="row gap-s">${statusPill(a)}<span class="muted small show-sm">${a.category ?? ""}</span></div></td>
          <td class="hide-sm muted">${a.category ?? "–"}</td>
          <td class="num hide-sm">${a.views.toLocaleString("en-US")}</td>
          <td class="num hide-sm">${h === null ? html`<span class="muted">–</span>` : html`<span class="score ${h >= 80 ? "good" : h >= 60 ? "ok" : "bad"}">${h}%</span>`}</td>
          <td class="hide-sm muted small">${p.when(a.updated_at)}</td>
        </tr>`;
      })}</tbody>
    </table></div>`}
</div>`;

export type EditorData = Readonly<{
  a?: Article;
  v: Readonly<{ title: string; slug: string; summary: string; body: string; category_id: number | null; visibility: string; status: string }>;
  cats: readonly Category[];
  errors: Errors;
  ok?: string;
  uploads: boolean;
  editorJs: string;
}>;

export const editor = (p: EditorData) => {
  const action = p.a ? `/team/articles/${p.a.id}` : "/team/articles";
  const live = p.a?.status === "published";
  return html`
<form class="editor" method="post" action="${action}" data-post data-editor data-editor-js="${p.editorJs}">
  <div class="editor-bar">
    <div class="wrap spread">
      <a class="btn ghost small" href="/team/articles">${icon("back", 16)} Articles</a>
      <div class="row">
        ${p.a ? html`<span class="pill ${p.a.status}">${live ? "Live" : "Draft"}</span>` : ""}
        <span class="save-state muted small" data-save-state></span>
        ${p.a && live ? html`<a class="btn small ghost hide-sm" href="/a/${p.a.slug}" target="_blank">${icon("eye", 16)} View</a>` : ""}
        ${live
          ? html`<button class="btn small" type="submit" name="status" value="draft">Unpublish</button><button class="btn small primary" type="submit" name="status" value="published">${icon("check", 16)} Update</button>`
          : html`<button class="btn small" type="submit" name="status" value="draft">Save draft</button><button class="btn small primary" type="submit" name="status" value="published">${icon("rocket", 16)} Publish</button>`}
      </div>
    </div>
  </div>
  <div class="wrap">${notice("good", p.ok)}${Object.keys(p.errors).length ? notice("bad", "Check the fields marked below") : ""}</div>
  <div class="wrap editor-grid">
    <div class="pane write">
      <input class="title-input" name="title" value="${p.v.title}" placeholder="Title" required maxlength="160" aria-label="Title" ${p.a ? "" : raw("autofocus")}>
      ${fieldError(p.errors, "title")}
      <input class="summary-input" name="summary" value="${p.v.summary}" placeholder="Summary" maxlength="300" aria-label="Summary">
      <div class="meta-fields">
        <label>${icon("folder", 15)}<select name="category_id" aria-label="Category">
          <option value="">No category</option>
          ${p.cats.map((c) => html`<option value="${c.id}"${c.id === p.v.category_id ? raw(" selected") : ""}>${c.name}</option>`)}
        </select></label>
        <label>${icon("globe", 15)}<select name="visibility" aria-label="Who can read it">
          <option value="public"${p.v.visibility !== "team" ? raw(" selected") : ""}>Everyone</option>
          <option value="team"${p.v.visibility === "team" ? raw(" selected") : ""}>Team only</option>
        </select></label>
        <label class="slug">${icon("link", 15)}<span class="muted">/a/</span><input name="slug" value="${p.v.slug}" placeholder="address" maxlength="100" aria-label="Address" data-slug></label>
      </div>
      <div class="md-toolbar" role="toolbar" aria-label="Formatting" data-toolbar>
        <button type="button" data-cmd="heading" title="Heading">${icon("heading", 17)}</button>
        <button type="button" data-cmd="bold" title="Bold (Ctrl+B)">${icon("bold", 17)}</button>
        <button type="button" data-cmd="italic" title="Italic (Ctrl+I)">${icon("italic", 17)}</button>
        <button type="button" data-cmd="link" title="Link (Ctrl+K)">${icon("link", 17)}</button>
        <span class="sep"></span>
        <button type="button" data-cmd="bullets" title="Bullets">${icon("bullets", 17)}</button>
        <button type="button" data-cmd="steps" title="Numbered steps">${icon("list", 17)}</button>
        <button type="button" data-cmd="callout" title="Callout">${icon("callout", 17)}</button>
        <button type="button" data-cmd="table" title="Table">${icon("table", 17)}</button>
        ${p.uploads ? html`<button type="button" data-cmd="image" title="Image">${icon("image", 17)}</button><input type="file" accept="image/*" hidden data-image-input>` : ""}
        <span class="table-tools" hidden data-table-tools>
          <span class="sep"></span>
          <button type="button" data-cmd="row" title="Add row">${icon("row", 17)}</button>
          <button type="button" data-cmd="column" title="Add column">${icon("column", 17)}</button>
          <button type="button" data-cmd="droptable" title="Delete table">${icon("trash", 17)}</button>
        </span>
        <label class="link-field" hidden data-link-field>${icon("link", 15)}<input type="text" inputmode="url" placeholder="https://" aria-label="Link address" data-link-input></label>
        <button type="button" class="source-toggle" data-cmd="source" title="Markdown" aria-pressed="false">${icon("code", 17)}<span class="hide-sm">Markdown</span></button>
      </div>
      <div class="rich-host" data-rich hidden></div>
      <textarea class="body-input" name="body" rows="22" aria-label="Article in Markdown" data-body>${p.v.body}</textarea>
      ${p.a
        ? html`<div class="danger-zone"><button class="btn small ghost danger" type="submit" formaction="/team/articles/${p.a.id}/delete" data-confirm="Delete this article?" formnovalidate>${icon("trash", 16)} Delete</button></div>`
        : ""}
    </div>
  </div>
</form>`;
};

export const categories = (p: Readonly<{ cats: readonly CategoryWithCount[]; errors: Errors; ok?: string; editing?: number }>) => {
  const iconPicker = (current: string, name: string) => html`
    <div class="icon-pick" role="radiogroup" aria-label="Icon">
      ${categoryIcons.map((ic) => html`<label title="${ic}"><input type="radio" name="${name}" value="${ic}"${ic === current ? raw(" checked") : ""}>${icon(ic, 18)}</label>`)}
    </div>`;
  return html`
<div class="wrap team-page">
  <div class="page-head"><h1>Categories</h1></div>
  ${notice("good", p.ok)}
  <ol class="cat-admin">
    ${p.cats.map(
      (c, i) => html`<li class="card">
      <details${p.editing === c.id ? raw(" open") : ""}>
        <summary>
          <span class="cat-icon">${icon(c.icon, 20)}</span>
          <span class="grow"><b>${c.name}</b><span class="muted small">${plural(c.articles, "article")}</span></span>
          <span class="row gap-s">
            <button class="btn small ghost" form="move-${c.id}-up" ${i === 0 ? raw("disabled") : ""} title="Move up">${icon("up", 16)}</button>
            <button class="btn small ghost" form="move-${c.id}-down" ${i === p.cats.length - 1 ? raw("disabled") : ""} title="Move down">${icon("down", 16)}</button>
            <span class="btn small ghost" aria-hidden="true">${icon("edit", 16)}</span>
          </span>
        </summary>
        <form class="form" method="post" action="/team/categories/${c.id}" data-post>
          <div class="two">
            <label>Name <input name="name" value="${c.name}" required maxlength="80"></label>
            <label>Address <span class="prefix"><span class="muted">/c/</span><input name="slug" value="${c.slug}" maxlength="80"></span></label>
          </div>
          <label>Description <input name="description" value="${c.description}" maxlength="240"></label>
          ${iconPicker(c.icon, "icon")}
          <div class="row spread">
            <button class="btn small ghost danger" type="submit" formaction="/team/categories/${c.id}/delete" data-confirm="Delete this category? Its articles stay, without a category.">${icon("trash", 16)} Delete</button>
            <button class="btn primary" type="submit">Save</button>
          </div>
        </form>
      </details>
      <form id="move-${c.id}-up" method="post" action="/team/categories/${c.id}/move" data-post hidden><input type="hidden" name="dir" value="up"></form>
      <form id="move-${c.id}-down" method="post" action="/team/categories/${c.id}/move" data-post hidden><input type="hidden" name="dir" value="down"></form>
    </li>`,
    )}
  </ol>
  <form class="card form new-cat" method="post" action="/team/categories" data-post>
    <h2>${icon("plus")} New category</h2>
    <div class="two">
      <label>Name <input name="name" required maxlength="80">${fieldError(p.errors, "name")}</label>
      <label>Description <input name="description" maxlength="240"></label>
    </div>
    ${iconPicker("book", "icon")}
    <div class="row end"><button class="btn primary" type="submit">${icon("plus")} Add</button></div>
  </form>
</div>`;
};

export const messages = (p: Readonly<{ list: readonly Message[]; status: "open" | "done"; open: number; when: (d: Date) => string }>) => html`
<div class="wrap team-page">
  <div class="page-head"><h1>Messages</h1></div>
  <div class="toolbar"><div class="tabs">
    <a href="?status=open"${p.status === "open" ? raw(' aria-selected="true"') : ""}>Open <span class="n">${p.open}</span></a>
    <a href="?status=done"${p.status === "done" ? raw(' aria-selected="true"') : ""}>Done</a>
  </div></div>
  ${p.list.length === 0
    ? html`<div class="empty">${icon("inbox", 28)}<h2>${p.status === "open" ? "All caught up" : "Nothing here"}</h2></div>`
    : html`<ol class="inbox">${p.list.map(
        (m) => html`<li><a href="/team/messages/${m.id}">
          <span class="avatar" aria-hidden="true">${m.name.slice(0, 1).toUpperCase()}</span>
          <span class="grow"><span class="spread"><b>${m.name}</b><span class="muted small">${p.when(m.created_at)}</span></span>
          <span class="subject">${m.subject || m.body.slice(0, 80)}</span>
          <span class="muted small clamp">${m.body}</span></span></a></li>`,
      )}</ol>`}
</div>`;

export const messageView = (m: Message, when: (d: Date) => string) => html`
<div class="wrap team-page narrow">
  <a class="btn ghost small" href="/team/messages">${icon("back", 16)} Messages</a>
  <article class="card message">
    <header class="spread">
      <div class="row"><span class="avatar big" aria-hidden="true">${m.name.slice(0, 1).toUpperCase()}</span><div><b>${m.name}</b><div class="muted small">${m.email}</div></div></div>
      <span class="muted small">${when(m.created_at)}</span>
    </header>
    ${m.subject ? html`<h1>${m.subject}</h1>` : ""}
    ${m.article_slug ? html`<p class="about">${icon("file", 16)} <a href="/a/${m.article_slug}">${m.article_title}</a></p>` : ""}
    <div class="message-body">${m.body}</div>
    <footer class="row">
      <a class="btn primary" href="mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject || "Your message"}`)}">${icon("mail")} Reply</a>
      <form method="post" action="/team/messages/${m.id}/status" data-post>
        <input type="hidden" name="status" value="${m.status === "open" ? "done" : "open"}">
        <button class="btn" type="submit">${m.status === "open" ? html`${icon("check")} Mark done` : "Reopen"}</button>
      </form>
      ${m.emailed_at ? html`<span class="muted small">${icon("mail", 14)} Emailed</span>` : ""}
    </footer>
  </article>
</div>`;

const bars = (series: Insights["views"], when: (d: string) => string) => {
  const max = Math.max(1, ...series.map((d) => d.n));
  const w = 100 / series.length;
  return html`<svg class="bars" viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Views per day">
    ${series.map((d, i) => {
      const h = Math.max(0.6, (d.n / max) * 38);
      return html`<rect x="${(i * w + w * 0.14).toFixed(2)}" y="${(40 - h).toFixed(2)}" width="${(w * 0.72).toFixed(2)}" height="${h.toFixed(2)}" rx="0.6"><title>${when(d.day)}: ${d.n}</title></rect>`;
    })}
  </svg>`;
};

export const insights = (p: Readonly<{ i: Insights; open: number; when: (d: string) => string; ago: (d: Date) => string }>) => {
  const total = p.i.views.reduce((t, d) => t + d.n, 0);
  const helpful = helpfulPercent(p.i.votes.yes, p.i.votes.no);
  const emptyTotal = p.i.empty.reduce((t, q) => t + q.n, 0);
  return html`
<div class="wrap team-page">
  <div class="page-head"><h1>Insights</h1><span class="muted">Last 30 days</span></div>
  <div class="kpis">
    <div class="kpi card"><span class="eyebrow">${icon("eye", 14)} Views</span><b>${total.toLocaleString("en-US")}</b></div>
    <div class="kpi card"><span class="eyebrow">${icon("search", 14)} Searches</span><b>${p.i.searches.toLocaleString("en-US")}</b></div>
    <div class="kpi card"><span class="eyebrow">${icon("yes", 14)} Helpful</span><b>${helpful === null ? "–" : `${helpful}%`}</b><span class="muted small">${plural(p.i.votes.yes + p.i.votes.no, "vote")}</span></div>
    <a class="kpi card" href="/team/messages"><span class="eyebrow">${icon("inbox", 14)} Open messages</span><b>${p.open}</b></a>
  </div>
  <section class="card chart">
    <div class="spread"><h2>Views</h2><span class="muted small">${p.i.views.length ? `${p.when(p.i.views[0].day)} – ${p.when(p.i.views[p.i.views.length - 1].day)}` : ""}</span></div>
    ${bars(p.i.views, p.when)}
  </section>
  <div class="two-col">
    <section class="card">
      <h2>${icon("search", 18)} Searches with no results</h2>
      ${p.i.empty.length === 0
        ? html`<p class="muted">None</p>`
        : html`<p class="muted small">${plural(emptyTotal, "search", "searches")} found nothing</p><ol class="qlist">${p.i.empty.map(
            (q) => html`<li><span class="q">${q.query}</span><span class="n">${q.n}</span><a class="btn small" href="/team/articles/new?title=${encodeURIComponent(q.query)}">${icon("plus", 14)} Write</a></li>`,
          )}</ol>`}
    </section>
    <section class="card">
      <h2>Top searches</h2>
      ${p.i.top.length === 0
        ? html`<p class="muted">None</p>`
        : html`<ol class="qlist">${p.i.top.map((q) => html`<li><a class="q" href="/search?q=${encodeURIComponent(q.query)}">${q.query}</a><span class="n">${q.n}</span></li>`)}</ol>`}
    </section>
  </div>
  <section class="card">
    <h2>Most read</h2>
    <table class="list">
      <thead><tr><th>Article</th><th class="num">Views</th><th class="num">Helpful</th></tr></thead>
      <tbody>${p.i.articles.map((a) => {
        const h = helpfulPercent(a.yes, a.no);
        return html`<tr><td><a href="/team/articles/${a.id}">${a.title}</a></td><td class="num">${a.views.toLocaleString("en-US")}</td><td class="num">${h === null ? "–" : html`<span class="score ${h >= 80 ? "good" : h >= 60 ? "ok" : "bad"}">${h}%</span>`}</td></tr>`;
      })}</tbody>
    </table>
  </section>
  ${p.i.comments.length
    ? html`<section class="card">
    <h2>Comments</h2>
    <ol class="comments">${p.i.comments.map(
      (c) => html`<li><span class="vote-mark ${c.helpful ? "yes" : "no"}">${icon(c.helpful ? "yes" : "no", 14)}</span><div><p>${c.comment}</p><a class="muted small" href="/a/${c.slug}">${c.title}</a> <span class="muted small">· ${p.ago(c.created_at)}</span></div></li>`,
    )}</ol>
  </section>`
    : ""}
</div>`;
};

const swatches = ["#0f7b6c", "#2563eb", "#7c3aed", "#db2777", "#e85d2a", "#ca8a04", "#16a34a", "#1f2937"];

export type KeysPanel = Readonly<{ list?: readonly ApiKey[]; base: string; created?: string; error?: string; when: (d: Date) => string }>;

const keyRows = (k: KeysPanel) =>
  k.list === undefined
    ? notice("bad", "The keys couldn't be loaded. Reload the page to try again.")
    : k.list.length === 0
      ? html`<div class="empty small-empty">${icon("key", 24)}<p>No keys yet. Make one for each script or tool, so you can turn one off without stopping the others.</p></div>`
      : html`<table class="list keys"><tbody>${k.list.map(
          (key) => html`<tr${key.revoked_at ? raw(' class="faded"') : ""}>
            <td><b>${key.label}</b><div class="muted small"><code>${key.prefix}…</code> · made by ${key.created_by}</div></td>
            <td class="muted small">${key.revoked_at ? `Turned off ${k.when(key.revoked_at)}` : key.last_used_at ? `Used ${k.when(key.last_used_at)}` : "Not used yet"}</td>
            <td class="num">${key.revoked_at
              ? ""
              : html`<form method="post" action="/team/settings/keys/${key.id}/revoke" data-post><button class="btn small ghost danger" type="submit" data-confirm="Turn off ${key.label}? Anything using it stops working.">Turn off</button></form>`}</td>
          </tr>`,
        )}</tbody></table>`;

const keysCard = (k: KeysPanel) => html`
<section class="card form" id="api">
  <h2>${icon("key", 18)} API keys</h2>
  <p class="muted small">Scripts and AI agents use a key to write articles, answer contact messages and read insights through <code>${k.base}/api/v1</code>.</p>
  ${k.created
    ? html`<div class="new-key" role="status"><b>Copy the key now. It won't be shown again.</b>
        <div class="row"><input id="new-key" readonly value="${k.created}" aria-label="New API key" data-select><button class="btn small" type="button" data-copy="new-key">${icon("copy", 16)} Copy</button></div></div>`
    : ""}
  ${notice("bad", k.error)}
  ${keyRows(k)}
  <form class="row key-form" method="post" action="/team/settings/keys" data-post>
    <label class="grow">Name <input name="label" required maxlength="80" placeholder="Support bot"></label>
    <button class="btn" type="submit">${icon("plus", 16)} Make key</button>
  </form>
  <details>
    <summary class="small">How to use it</summary>
    <pre class="snippet">curl ${k.base}/api/v1/articles?status=draft \\
  -H "Authorization: Bearer YOUR_KEY"

curl -X POST ${k.base}/api/v1/articles \\
  -H "Authorization: Bearer YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"title": "How to return an order", "body": "Start at **Orders**…", "status": "published"}'</pre>
    <p class="muted small">GET ${k.base}/api/v1 lists every endpoint. Errors come back as {"error": {"code", "message", "fix"}}.</p>
  </details>
</section>`;

export const settings = (p: Readonly<{ s: Settings; errors: Errors; ok?: string; uploads: boolean; keys: KeysPanel }>) => html`
<div class="wrap team-page narrow">
  <div class="page-head"><h1>Settings</h1></div>
  ${notice("good", p.ok)}
  <form class="card form" method="post" action="/team/settings" data-post>
    <h2>Site</h2>
    <label>Name <input name="site_name" value="${p.s.site_name}" required maxlength="60"></label>
    <label>Heading <input name="greeting" value="${p.s.greeting}" maxlength="80"></label>
    <fieldset>
      <legend>Color</legend>
      <div class="swatches">
        ${swatches.map((c) => html`<button type="button" class="swatch${p.s.accent === c ? " on" : ""}" style="--c:${c}" data-swatch="${c}" title="${c}"><span class="sr">${c}</span></button>`)}
        <label class="swatch custom" title="Any color"><input type="color" name="accent" value="${p.s.accent}" aria-label="Any color" data-accent></label>
      </div>
    </fieldset>
    <fieldset>
      <legend>Logo</legend>
      <div class="row logo-field" data-logo>
        <span class="logo-preview">${p.s.logo_id ? html`<img src="/.whisk/img/${p.s.logo_id}?h=96" height="48" alt="">` : icon("image", 22)}</span>
        <input type="hidden" name="logo_id" value="${p.s.logo_id ?? ""}" data-logo-id>
        ${p.uploads ? html`<button class="btn small" type="button" data-logo-pick>${icon("image", 16)} Choose</button><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden data-logo-input>` : html`<span class="muted small">Not in the demo</span>`}
        ${p.s.logo_id ? html`<button class="btn small ghost" type="button" data-logo-clear>${icon("x", 16)} Remove</button>` : ""}
      </div>
    </fieldset>
    <h2>Contact form</h2>
    <label class="check"><input type="checkbox" name="contact_on"${p.s.contact_on ? raw(" checked") : ""}> On</label>
    <label>Send messages to <input name="contact_email" type="email" value="${p.s.contact_email}" maxlength="200" placeholder="help@yourbusiness.com"${p.uploads ? "" : raw(" disabled")}>${fieldError(p.errors, "contact_email")}</label>
    <div class="row end"><button class="btn primary" type="submit">Save</button></div>
  </form>
  ${keysCard(p.keys)}
</div>`;
