import type { Hono } from "hono";
import { bySlug, deliver, search } from "../actions.js";
import { cacheFor, notFound, redirect, signIn, type Answer, type On, type PageHandler, type PageRequest } from "../answers.js";
import { render as markdown } from "../markdown.js";
import { rowId, voteFrom, wantsLog } from "../input.js";
import {
  articleOnly, checkMessage, dayIn, groupByCategory, highlight, needsSignIn, normalizeQuery, readableBy, redirectOf, related, searchTerms, segmentsOf, stockedCategory, tsQuery, type Article, type Viewer,
} from "../model.js";
import type { Io } from "../ports.js";
import { articleIndex, llmsFullTxt, llmsTxt, markdownCopy, robotsTxt, sitemap } from "../views/feeds.js";
import * as views from "../views/public.js";

const searchFor = (io: Io, v: Viewer, q: string, limit: number) => {
  if (!q) return Promise.resolve([]);
  const terms = searchTerms(q);
  return search(io, v, tsQuery(terms, "all"), tsQuery(terms, "any"), terms.join(" "), limit).then((hits) =>
    hits.map((h) => ({ slug: h.slug, title: highlight(h.title, terms), snippet: segmentsOf(h.snippet), category: h.category })),
  );
};

const searched = (req: PageRequest) => (req.query("q") ?? "").trim().slice(0, 200);

const home: PageHandler = (io, req) =>
  io.all([io.store.settings(), io.store.categories(req.v), io.store.cards(req.v), io.store.popular(req.v, 6)]).then(([s, cats, cards, popular]) => ({
    title: s.site_name,
    body: views.home({ s, cats, byCat: groupByCategory(cards), popular }),
    opts: { description: s.greeting, canonical: `${req.origin}/` },
  }));

const category: PageHandler = (io, req) =>
  io.store.categories(req.v).then((cats) => {
    const cat = stockedCategory(cats, req.param("slug") ?? "");
    if (!cat) return notFound();
    return io.store.cards(req.v).then((all) => ({
      title: cat.name,
      body: views.category(cat, all.filter((a) => a.category_id === cat.id), cats),
      opts: { search: true, description: cat.description, canonical: `${req.origin}/c/${cat.slug}` },
    }));
  });

export const askedFor = (raw: string) => {
  const asMarkdown = raw.endsWith(".md");
  return { asMarkdown, slug: asMarkdown ? raw.slice(0, -3) : raw };
};

export const articleGate = (
  found: Awaited<ReturnType<typeof bySlug>>,
  req: Pick<PageRequest, "v" | "path">,
  asMarkdown: boolean,
): { readonly article: Article } | { readonly stop: Answer } => {
  const moved = redirectOf(found);
  if (moved) return { stop: { to: `/a/${moved}${asMarkdown ? ".md" : ""}`, status: 301 } };
  const article = articleOnly(found);
  if (!article) return { stop: notFound() };
  if (readableBy(req.v, article)) return { article };
  return { stop: needsSignIn(article, req.v) ? signIn(req.path) : notFound() };
};

const articlePage = (io: Io, req: PageRequest, article: Article, url: string) =>
  io.all([io.store.categories(req.v), io.store.cards(req.v), io.store.settings()]).then(([cats, cards, s]): Answer => {
    const page = views.article({
      a: article,
      ...markdown(article.body),
      cat: cats.find((x) => x.id === article.category_id),
      siblings: cards.filter((x) => x.category_id === article.category_id),
      related: related(article, cards.filter((x) => x.status === "published")),
      s,
      v: req.v,
      updated: io.showDate(article.updated_at),
    });
    const noindex = article.status !== "published" || article.visibility !== "public";
    return { title: article.title, body: page, opts: { search: true, description: article.summary, canonical: url, noindex } };
  });

const article: PageHandler = (io, req) => {
  const { asMarkdown, slug } = askedFor(req.param("slug") ?? "");
  return bySlug(io, slug).then((found): Answer | Promise<Answer> => {
    const gate = articleGate(found, req, asMarkdown);
    if ("stop" in gate) return gate.stop;
    const url = `${req.origin}/a/${gate.article.slug}`;
    if (!asMarkdown) return articlePage(io, req, gate.article, url);
    return { text: markdownCopy(gate.article, url), headers: { "content-type": "text/markdown; charset=utf-8" }, cache: cacheFor(req.v.team, 300) };
  });
};

const seen: PageHandler = (io, req) => {
  const id = rowId(req.param("id"));
  const counted = id
    ? io.store.recordView(id, dayIn(io.now(), io.timeZone)).catch((err: unknown) => io.log.warn({ err: String(err) }, "view not counted"))
    : Promise.resolve();
  return counted.then(() => ({ empty: true, cache: "no-store" }));
};

const results: PageHandler = (io, req) => {
  const q = searched(req);
  return searchFor(io, req.v, q, 30).then((hits) => {
    const query = normalizeQuery(q);
    return (query ? io.store.logSearch(query, hits.length) : Promise.resolve())
      .then(() => io.store.settings())
      .then((s) => ({ title: q ? `“${q}”` : "Search", body: views.results(q, hits, s), opts: { noindex: true } }));
  });
};

const apiSearch: PageHandler = (io, req) => {
  const q = searched(req);
  return searchFor(io, req.v, q, 8).then((hits) => {
    const query = normalizeQuery(q);
    return (wantsLog(query, req.query("log")) ? io.store.logSearch(query, hits.length) : Promise.resolve()).then(() => ({
      json: { query: q, results: hits.map((h) => ({ ...h, url: `${req.origin}/a/${h.slug}` })) },
      cache: cacheFor(req.v.team, 60),
    }));
  });
};

const apiArticles: PageHandler = (io, req) =>
  io.all([io.store.categories(req.v), io.store.cards(req.v)]).then(([cats, cards]) => ({
    json: { articles: articleIndex(cards, cats, req.origin) },
    cache: cacheFor(req.v.team, 300),
  }));

const noSuchArticle: Answer = { json: { error: { code: "NOT_FOUND", message: "No such article.", fix: "Vote from an article page." } }, status: 404 };

const feedback: PageHandler = (io, req) =>
  req.form().then((f) => {
    const id = rowId(f.article);
    return (id ? io.store.articleById(id) : Promise.resolve(undefined)).then((found): Answer | Promise<Answer> => {
      const a = readableBy(req.v, found);
      if (!a) return noSuchArticle;
      const { helpful, comment } = voteFrom(f);
      return io.store.vote(a.id, helpful, comment).then(() => ({ json: { ok: true } }));
    });
  });

export const contactStart = (who: PageRequest["who"], q: string, slug: string) => ({
  name: who.name ?? "",
  email: who.email ?? "",
  subject: q ? `About “${q.slice(0, 100)}”` : "",
  body: "",
  article: slug,
});

const contactForm: PageHandler = (io, req) =>
  io.store.settings().then((s): Answer | Promise<Answer> => {
    if (!s.contact_on) return notFound();
    const slug = req.query("article") ?? "";
    return (slug ? bySlug(io, slug) : Promise.resolve(undefined)).then((about) => ({
      title: "Contact us",
      body: views.contact({ v: contactStart(req.who, req.query("q") ?? "", slug), errors: {}, about: readableBy(req.v, articleOnly(about)) }),
      opts: { search: true },
    }));
  });

const sendContact: PageHandler = (io, req) =>
  io.store.settings().then((s): Answer | Promise<Answer> => {
    if (!s.contact_on) return notFound();
    return req.form().then((f): Answer | Promise<Answer> => {
      const checked = checkMessage(f);
      if (!checked.ok) return { title: "Contact us", body: views.contact({ v: checked.value, errors: checked.errors }), opts: { status: 400, search: true } };
      return io.store
        .addMessage(checked.value)
        .then((id) => deliver(io, id))
        .then(() => redirect("/contact/sent", 303));
    });
  });

const anyone: Viewer = { team: false, editor: false, name: "" };
const crawlable = cacheFor(false, 3600);

const siteMap: PageHandler = (io, req) =>
  io.all([io.store.categories(anyone), io.store.fullArticles(anyone)]).then(([cats, articles]) => ({
    text: sitemap(cats, articles, req.origin),
    headers: { "content-type": "application/xml; charset=utf-8" },
    cache: crawlable,
  }));

const llms: PageHandler = (io, req) =>
  io.all([io.store.settings(), io.store.categories(anyone), io.store.fullArticles(anyone)]).then(([s, cats, articles]) => ({
    text: llmsTxt(s, cats, articles, req.origin),
    cache: crawlable,
  }));

const llmsFull: PageHandler = (io, req) =>
  io.all([io.store.settings(), io.store.fullArticles(anyone)]).then(([s, articles]) => ({ text: llmsFullTxt(s, articles, req.origin), cache: crawlable }));

export const publicRoutes = (app: Hono, on: On) => {
  app.get("/", on.page(home));
  app.get("/c/:slug", on.page(category));
  app.get("/a/:slug", on.page(article));
  app.get("/seen/:id", on.page(seen));
  app.get("/search", on.page(results));
  app.get("/api/search", on.page(apiSearch));
  app.get("/api/articles", on.page(apiArticles));
  app.post("/feedback", on.page(feedback));
  app.get("/contact", on.page(contactForm));
  app.post("/contact", on.page(sendContact));
  app.get("/contact/sent", on.page(() => ({ title: "Message sent", body: views.sent(), opts: { noindex: true } })));
  app.get("/robots.txt", on.page((_io, req) => ({ text: robotsTxt(req.origin) })));
  app.get("/sitemap.xml", on.page(siteMap));
  app.get("/llms.txt", on.page(llms));
  app.get("/llms-full.txt", on.page(llmsFull));
};
