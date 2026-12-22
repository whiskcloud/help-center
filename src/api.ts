//purity:shell
import { Hono, type Context } from "hono";
import {
  articleChange, articleFilterFrom, articleJson, articleList, categoryChange, categoryJson, daysFrom, feedbackFilterFrom, feedbackJson, insightsJson, keyFrom, keyRefusal,
  numberRef, pageFrom, pageOf, pageOfFetched, readBody, requestJson, requestStatusFrom, sinceDay, slugFor, type ApiFailure, type Result,
} from "./apirules.js";
import { render as markdown } from "./markdown.js";
import { rowId } from "./input.js";
import { articleOnly, dayIn, redirectOf, type Article, type Viewer } from "./model.js";
import * as store from "./store.js";
import { categoryIcons } from "./views/icons.js";
import { origin, timeZone } from "./web.js";

type Env = { Variables: { key: store.ApiKey } };
export const api = new Hono<Env>();

const send = (c: Context, e: ApiFailure) => c.json({ error: { code: e.code, message: e.message, fix: e.fix } }, e.status);

const whenOk = <T>(c: Context, r: Result<T>, then: (v: T) => Response | Promise<Response>) => (r.ok ? then(r.value) : send(c, r.error));

const body = async (c: Context) => readBody(await c.req.text());

const id = (c: Context, name = "id") => rowId(c.req.param(name));

const actor = (c: Context<Env>): Viewer => ({ team: true, editor: true, name: `API key "${c.get("key").label}"` });

const endpoints = [
  "GET    /api/v1/articles?status=draft|published&visibility=public|team&category_id=&q=&limit=&offset=",
  "POST   /api/v1/articles {title, body?, summary?, slug?, category_id?, visibility?: public|team, status?: draft|published (or draft: true|false)}",
  "GET    /api/v1/articles/:id (an id or a slug)",
  "PATCH  /api/v1/articles/:id {any of the fields above}",
  "POST   /api/v1/articles/:id/publish",
  "POST   /api/v1/articles/:id/unpublish",
  "DELETE /api/v1/articles/:id",
  "GET    /api/v1/categories?limit=&offset=",
  "POST   /api/v1/categories {name, description?, icon?, slug?}",
  "GET    /api/v1/categories/:id",
  "PATCH  /api/v1/categories/:id {name?, description?, icon?, slug?}",
  "DELETE /api/v1/categories/:id (its articles stay, with no category)",
  "GET    /api/v1/requests?status=open|done&limit=&offset=",
  "GET    /api/v1/requests/:id",
  "PATCH  /api/v1/requests/:id {status: done|open}",
  "GET    /api/v1/feedback?article_id=&helpful=true|false&comments=true&limit=&offset=",
  "GET    /api/v1/insights?days=30",
];

api.get("/", (c) =>
  c.json({
    endpoints,
    auth: "Authorization: Bearer <key> (or Basic with the key as the user name, X-Api-Key, or ?token=). An editor makes keys under Team > Settings > API keys.",
    paging: "Lists take ?limit= (1 to 200, default 50) and ?offset=, and answer next_offset, null on the last page.",
    errors: '{"error": {"code", "message", "fix"}}',
    public: ["GET /api/search?q=", "GET /api/articles"],
  }),
);

api.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  const raw = keyFrom({ authorization: c.req.header("authorization"), xApiKey: c.req.header("x-api-key"), token: c.req.query("token") });
  const key = raw ? await store.keyFor(raw) : undefined;
  if (!key) return send(c, keyRefusal(raw));
  c.set("key", key);
  await next();
});

const articleNotFound: ApiFailure = { status: 404, code: "ARTICLE_NOT_FOUND", message: "There is no article with that id or slug.", fix: "GET /api/v1/articles lists them." };

const findArticle = async (ref: string): Promise<Article | undefined> => {
  const numbered = numberRef(ref);
  if (numbered) return numbered.id === undefined ? undefined : store.articleById(numbered.id);
  const found = await store.articleBySlug(ref);
  const moved = redirectOf(found);
  return articleOnly(moved ? await store.articleBySlug(moved) : found);
};

const editorView: Viewer = { team: true, editor: true, name: "API" };

const categoryName = async (categoryId: number | null) =>
  categoryId === null ? null : ((await store.categories(editorView)).find((x) => x.id === categoryId)?.name ?? null);

const oneArticle = async (c: Context, articleId: number, status: 200 | 201 = 200) => {
  const a = (await store.articleById(articleId))!;
  return c.json({ article: articleJson(a, origin(c), await categoryName(a.category_id)) }, status);
};

api.get("/articles", (c) =>
  whenOk(c, pageFrom(c.req.query()), (p) =>
    whenOk(c, articleFilterFrom(c.req.query()), async (f) => {
      return c.json(articleList(await store.teamArticles(), f, p, origin(c)));
    }),
  ),
);

api.post("/articles", async (c) =>
  whenOk(c, await body(c), async (b) =>
    whenOk(c, articleChange(b, undefined, await store.categoryIds()), async ({ value, slugGiven }) =>
      whenOk(c, slugFor(value.slug, slugGiven, await store.takenSlugs(0), "article"), async (slug) => {
        const a = { ...value, slug };
        const newId = await store.createArticle(a, markdown(a.body).text, actor(c));
        return oneArticle(c, newId, 201);
      }),
    ),
  ),
);

api.get("/articles/:id", async (c) => {
  const a = await findArticle(c.req.param("id"));
  return a ? c.json({ article: articleJson(a, origin(c), await categoryName(a.category_id)) }) : send(c, articleNotFound);
});

const save = async (c: Context<Env>, ref: string, change: (b: Readonly<Record<string, unknown>>) => Readonly<Record<string, unknown>>) => {
  const a = await findArticle(ref);
  if (!a) return send(c, articleNotFound);
  return whenOk(c, await body(c), async (b) =>
    whenOk(c, articleChange(change(b), a, await store.categoryIds()), async ({ value, slugGiven }) =>
      whenOk(c, slugFor(value.slug, slugGiven && value.slug !== a.slug, await store.takenSlugs(a.id), "article"), async (slug) => {
        const next = { ...value, slug };
        await store.updateArticle(a.id, next, markdown(next.body).text, actor(c));
        return oneArticle(c, a.id);
      }),
    ),
  );
};

api.patch("/articles/:id", (c) => save(c, c.req.param("id"), (b) => b));
api.post("/articles/:id/publish", (c) => save(c, c.req.param("id"), () => ({ status: "published" })));
api.post("/articles/:id/unpublish", (c) => save(c, c.req.param("id"), () => ({ status: "draft" })));

api.delete("/articles/:id", async (c) => {
  const a = await findArticle(c.req.param("id"));
  if (!a) return send(c, articleNotFound);
  await store.deleteArticle(a.id);
  return c.body(null, 204);
});

const categoryNotFound: ApiFailure = { status: 404, code: "CATEGORY_NOT_FOUND", message: "There is no category with that id.", fix: "GET /api/v1/categories lists them." };

const findCategory = async (categoryId: number) => (await store.categories(editorView)).find((x) => x.id === categoryId);

const oneCategory = async (c: Context, categoryId: number, status: 200 | 201 = 200) => c.json({ category: categoryJson((await findCategory(categoryId))!, origin(c)) }, status);

api.get("/categories", (c) =>
  whenOk(c, pageFrom(c.req.query()), async (p) => {
    const all = await store.categories(editorView);
    const page = pageOf(all, p);
    return c.json({ categories: page.items.map((x) => categoryJson(x, origin(c))), count: all.length, next_offset: page.next_offset });
  }),
);

api.post("/categories", async (c) =>
  whenOk(c, await body(c), (b) =>
    whenOk(c, categoryChange(b, undefined, categoryIcons), async ({ value, slugGiven }) =>
      whenOk(c, slugFor(value.slug, slugGiven, await store.categorySlugs(0), "category"), async (slug) => oneCategory(c, await store.createCategory({ ...value, slug }), 201)),
    ),
  ),
);

api.get("/categories/:id", async (c) => {
  const cat = await findCategory(id(c));
  return cat ? c.json({ category: categoryJson(cat, origin(c)) }) : send(c, categoryNotFound);
});

api.patch("/categories/:id", async (c) => {
  const cat = await findCategory(id(c));
  if (!cat) return send(c, categoryNotFound);
  return whenOk(c, await body(c), (b) =>
    whenOk(c, categoryChange(b, cat, categoryIcons), async ({ value, slugGiven }) =>
      whenOk(c, slugFor(value.slug, slugGiven && value.slug !== cat.slug, await store.categorySlugs(cat.id), "category"), async (slug) => {
        await store.updateCategory(cat.id, { ...value, slug });
        return oneCategory(c, cat.id);
      }),
    ),
  );
});

api.delete("/categories/:id", async (c) => {
  const cat = await findCategory(id(c));
  if (!cat) return send(c, categoryNotFound);
  await store.deleteCategory(cat.id);
  return c.body(null, 204);
});

const requestNotFound: ApiFailure = { status: 404, code: "REQUEST_NOT_FOUND", message: "There is no contact request with that id.", fix: "GET /api/v1/requests lists them." };

api.get("/requests", (c) =>
  whenOk(c, pageFrom(c.req.query()), (p) =>
    whenOk(c, requestStatusFrom(c.req.query("status"), "query"), async (status) => {
      const page = pageOfFetched(await store.messagesPage(status, p.limit, p.offset), p);
      return c.json({ requests: page.items.map(requestJson), open: await store.openMessages(), next_offset: page.next_offset });
    }),
  ),
);

api.get("/requests/:id", async (c) => {
  const m = await store.message(id(c));
  return m ? c.json({ request: requestJson(m) }) : send(c, requestNotFound);
});

api.patch("/requests/:id", async (c) => {
  const m = await store.message(id(c));
  if (!m) return send(c, requestNotFound);
  return whenOk(c, await body(c), (b) =>
    whenOk(c, requestStatusFrom(b.status, "body"), async (status) => {
      await store.setMessageStatus(m.id, status!);
      return c.json({ request: requestJson((await store.message(m.id))!) });
    }),
  );
});

api.get("/feedback", (c) =>
  whenOk(c, pageFrom(c.req.query()), (p) =>
    whenOk(c, feedbackFilterFrom(c.req.query()), async (f) => {
      const page = pageOfFetched(await store.feedbackPage(f, p.limit, p.offset), p);
      return c.json({ feedback: page.items.map(feedbackJson), next_offset: page.next_offset });
    }),
  ),
);

api.get("/insights", (c) =>
  whenOk(c, daysFrom(c.req.query("days")), async (days) => {
    const today = dayIn(new Date(), timeZone);
    return c.json(insightsJson(await store.insights(days, sinceDay(today, days)), days, today));
  }),
);

api.notFound((c) => send(c, { status: 404, code: "NOT_FOUND", message: "There is no such API endpoint.", fix: "GET /api/v1 lists the endpoints." }));
