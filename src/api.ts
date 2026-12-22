//purity:shell
import { Hono, type Context } from "hono";
import * as calls from "./apiCalls.js";
import { keyFrom, keyRefusal } from "./apirules.js";
import { io } from "./io.js";
import type * as store from "./store.js";
import { categoryIcons } from "./views/icons.js";
import { origin } from "./web.js";

type Env = { Variables: { key: store.ApiKey } };
export const api = new Hono<Env>();

const send = (c: Context<Env>, reply: calls.Reply) => {
  if (reply.gone) return c.body(null, 204);
  return c.json(reply.json, reply.status);
};

const on = (call: calls.ApiCall) => async (c: Context<Env>) =>
  send(c, await call(io, { key: c.get("key"), origin: origin(c), param: (name) => c.req.param(name) ?? "", query: () => c.req.query(), text: () => c.req.text() }));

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
  const key = await calls.authorise(io, raw);
  if (!key) return send(c, calls.refused(keyRefusal(raw)));
  c.set("key", key);
  await next();
});

api.get("/articles", on(calls.listArticles));
api.post("/articles", on(calls.createArticle));
api.get("/articles/:id", on(calls.getArticle));
api.patch("/articles/:id", on(calls.patchArticle));
api.post("/articles/:id/publish", on(calls.publishArticle));
api.post("/articles/:id/unpublish", on(calls.unpublishArticle));
api.delete("/articles/:id", on(calls.deleteArticle));
api.get("/categories", on(calls.listCategories));
api.post("/categories", on(calls.createCategory(categoryIcons)));
api.get("/categories/:id", on(calls.getCategory));
api.patch("/categories/:id", on(calls.patchCategory(categoryIcons)));
api.delete("/categories/:id", on(calls.deleteCategory));
api.get("/requests", on(calls.listRequests));
api.get("/requests/:id", on(calls.getRequest));
api.patch("/requests/:id", on(calls.patchRequest));
api.get("/feedback", on(calls.listFeedback));
api.get("/insights", on(calls.getInsights));

api.notFound((c) => send(c, calls.refused({ status: 404, code: "NOT_FOUND", message: "There is no such API endpoint.", fix: "GET /api/v1 lists the endpoints." })));
