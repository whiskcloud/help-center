//purity:shell
import type { Hono } from "hono";
import { render as markdown } from "../markdown.js";
import { voteFrom, votedArticleId, wantsLog } from "../input.js";
import {
  articleOnly, checkMessage, dayIn, groupByCategory, highlight, needsSignIn, normalizeQuery, readableBy, redirectOf, related, searchTerms, segmentsOf, stockedCategory, tsQuery, type Viewer,
} from "../model.js";
import * as store from "../store.js";
import { articleIndex, llmsFullTxt, llmsTxt, markdownCopy, robotsTxt, sitemap } from "../views/feeds.js";
import * as views from "../views/public.js";
import { enqueue, log, queueAvailable } from "../whisk.js";
import { sendMessage } from "../functions.js";
import { form, idParam, notFound, origin, render, showDate, timeZone, viewer, who } from "../web.js";

const searchFor = async (v: Viewer, q: string, limit = 8) => {
  const terms = searchTerms(q);
  const hits = await store.search(v, tsQuery(terms, "all"), tsQuery(terms, "any"), terms.join(" "), limit);
  return hits.map((h) => ({ slug: h.slug, title: highlight(h.title, terms), snippet: segmentsOf(h.snippet), category: h.category }));
};

export const publicRoutes = (app: Hono) => {
  app.get("/", async (c) => {
    const v = viewer(c);
    const [s, cats, cards, popular] = await Promise.all([store.settings(), store.categories(v), store.cards(v), store.popular(v, 6)]);
    return render(c, s.site_name, views.home({ s, cats, byCat: groupByCategory(cards), popular }), { description: s.greeting, canonical: `${origin(c)}/` });
  });

  app.get("/c/:slug", async (c) => {
    const v = viewer(c);
    const cats = await store.categories(v);
    const cat = stockedCategory(cats, c.req.param("slug"));
    if (!cat) return notFound(c);
    const cards = (await store.cards(v)).filter((a) => a.category_id === cat.id);
    return render(c, cat.name, views.category(cat, cards, cats), { search: true, description: cat.description, canonical: `${origin(c)}/c/${cat.slug}` });
  });

  app.get("/a/:slug", async (c) => {
    const v = viewer(c);
    const raw = c.req.param("slug");
    const asMarkdown = raw.endsWith(".md");
    const slug = asMarkdown ? raw.slice(0, -3) : raw;
    const found = await store.articleBySlug(slug);
    const moved = redirectOf(found);
    if (moved) return c.redirect(`/a/${moved}${asMarkdown ? ".md" : ""}`, 301);
    const article = articleOnly(found);
    if (!article) return notFound(c);
    const readable = readableBy(v, article);
    if (!readable) {
      const signIn = needsSignIn(article, v);
      return signIn ? c.redirect(`/.whisk/login?return=${encodeURIComponent(c.req.path)}`) : notFound(c);
    }
    const url = `${origin(c)}/a/${article.slug}`;
    if (asMarkdown) {
      c.header("Cache-Control", v.team ? "private, no-store" : "public, max-age=300");
      return c.text(markdownCopy(article, url), 200, { "content-type": "text/markdown; charset=utf-8" });
    }
    const [cats, cards, s] = await Promise.all([store.categories(v), store.cards(v), store.settings()]);
    const r = markdown(article.body);
    const cat = cats.find((x) => x.id === article.category_id);
    const siblings = cards.filter((x) => x.category_id === article.category_id);
    const page = views.article({
      a: article,
      ...r,
      cat,
      siblings,
      related: related(article, cards.filter((x) => x.status === "published")),
      s,
      v,
      updated: showDate(article.updated_at),
    });
    return render(c, article.title, page, { search: true, description: article.summary, canonical: url, noindex: article.status !== "published" || article.visibility !== "public" });
  });

  app.get("/seen/:id", async (c) => {
    const id = idParam(c);
    if (id) await store.recordView(id, dayIn(new Date(), timeZone)).catch((err) => log.warn({ err: String(err) }, "view not counted"));
    c.header("Cache-Control", "no-store");
    return c.body(null, 204);
  });

  app.get("/search", async (c) => {
    const v = viewer(c);
    const q = (c.req.query("q") ?? "").trim().slice(0, 200);
    const hits = q ? await searchFor(v, q, 30) : [];
    const query = normalizeQuery(q);
    if (query) await store.logSearch(query, hits.length);
    return render(c, q ? `“${q}”` : "Search", views.results(q, hits, await store.settings()), { noindex: true });
  });

  app.get("/api/search", async (c) => {
    const v = viewer(c);
    const q = (c.req.query("q") ?? "").trim().slice(0, 200);
    const hits = q ? await searchFor(v, q) : [];
    const query = normalizeQuery(q);
    const logged = wantsLog(query, c.req.query("log"));
    if (logged) await store.logSearch(query, hits.length);
    c.header("Cache-Control", v.team ? "private, no-store" : "public, max-age=60");
    return c.json({ query: q, results: hits.map((h) => ({ ...h, url: `${origin(c)}/a/${h.slug}` })) });
  });

  app.get("/api/articles", async (c) => {
    const v = viewer(c);
    const [cats, cards] = await Promise.all([store.categories(v), store.cards(v)]);
    c.header("Cache-Control", v.team ? "private, no-store" : "public, max-age=300");
    return c.json({ articles: articleIndex(cards, cats, origin(c)) });
  });

  app.post("/feedback", async (c) => {
    const f = await form(c);
    const id = votedArticleId(f.article);
    const found = id ? await store.articleById(id) : undefined;
    const a = readableBy(viewer(c), found);
    if (!a) return c.json({ error: { code: "NOT_FOUND", message: "No such article.", fix: "Vote from an article page." } }, 404);
    const { helpful, comment } = voteFrom(f);
    await store.vote(a.id, helpful, comment);
    return c.json({ ok: true });
  });

  app.get("/contact", async (c) => {
    const s = await store.settings();
    if (!s.contact_on) return notFound(c);
    const slug = c.req.query("article") ?? "";
    const about = slug ? await store.articleBySlug(slug) : undefined;
    const q = c.req.query("q") ?? "";
    return render(
      c,
      "Contact us",
      views.contact({
        v: { name: who(c).name ?? "", email: who(c).email ?? "", subject: q ? `About “${q.slice(0, 100)}”` : "", body: "", article: slug },
        errors: {},
        about: readableBy(viewer(c), articleOnly(about)),
      }),
      { search: true },
    );
  });

  app.post("/contact", async (c) => {
    const s = await store.settings();
    if (!s.contact_on) return notFound(c);
    const checked = checkMessage(await form(c));
    if (!checked.ok) return render(c, "Contact us", views.contact({ v: checked.value, errors: checked.errors }), { status: 400, search: true });
    const id = await store.addMessage(checked.value);
    await deliver(id);
    return c.redirect("/contact/sent", 303);
  });

  app.get("/contact/sent", (c) => render(c, "Message sent", views.sent(), { noindex: true }));

  app.get("/robots.txt", (c) => c.text(robotsTxt(origin(c))));

  app.get("/sitemap.xml", async (c) => {
    const anyone: Viewer = { team: false, editor: false, name: "" };
    const [cats, articles] = await Promise.all([store.categories(anyone), store.fullArticles(anyone)]);
    const o = origin(c);
    c.header("Cache-Control", "public, max-age=3600");
    return c.body(sitemap(cats, articles, o), 200, {
      "content-type": "application/xml; charset=utf-8",
    });
  });

  app.get("/llms.txt", async (c) => {
    const anyone: Viewer = { team: false, editor: false, name: "" };
    const [s, cats, articles] = await Promise.all([store.settings(), store.categories(anyone), store.fullArticles(anyone)]);
    const o = origin(c);
    c.header("Cache-Control", "public, max-age=3600");
    return c.text(llmsTxt(s, cats, articles, o));
  });

  app.get("/llms-full.txt", async (c) => {
    const anyone: Viewer = { team: false, editor: false, name: "" };
    const [s, articles] = await Promise.all([store.settings(), store.fullArticles(anyone)]);
    c.header("Cache-Control", "public, max-age=3600");
    return c.text(llmsFullTxt(s, articles, origin(c)));
  });
};

const deliver = async (id: number) => {
  try {
    const queued = queueAvailable();
    await (queued ? enqueue("message.received", { message_id: id }, `message-${id}`) : sendMessage(id));
  } catch (err) {
    log.error({ err: String(err), message_id: id }, "message kept but not emailed");
  }
};

