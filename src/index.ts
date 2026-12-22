//purity:shell
import { serve as nodeServe } from "@hono/node-server";
import { Hono } from "hono";
import { serve as inngestServe } from "inngest/hono";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { api } from "./api.js";
import { sql } from "./db.js";
import * as demo from "./demo.js";
import { functions } from "./functions.js";
import { asFile, isApiPath, wantsJsonError } from "./input.js";
import { publicRoutes } from "./routes/public.js";
import { teamRoutes } from "./routes/team.js";
import { crashPage } from "./views/crash.js";
import { files, notFound, who } from "./web.js";
import { devStub, env, inngest, log } from "./whisk.js";

if (process.env.SENTRY_DSN) {
  const Sentry = await import("@sentry/node");
  Sentry.init({ dsn: process.env.SENTRY_DSN, environment: process.env.WHISK_ENV });
}

const app = new Hono();

app.use("*", async (c, next) => {
  const started = Date.now();
  await next();
  const id = who(c);
  log.info({ request_id: id.requestId, method: c.req.method, path: c.req.path, status: c.res.status, audience: id.audience, ms: Date.now() - started }, "request");
});

app.get("/health", async (c) => {
  try {
    await sql`select 1`;
    return c.json({ ok: true });
  } catch (err) {
    log.warn({ err: String(err) }, "health: database unreachable");
    return c.json({ ok: false, error: String(err) }, 503);
  }
});

const types: Readonly<Record<string, string>> = { css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", woff2: "font/woff2" };
app.get("/assets/*", (c) => {
  const f = files[c.req.path.slice("/assets/".length)];
  if (!f) return c.notFound();
  c.header("Cache-Control", "public, max-age=31536000, immutable");
  return c.body(new Uint8Array(f.body), 200, { "content-type": types[c.req.path.split(".").at(-1) ?? ""] ?? "application/octet-stream" });
});

const inngestHandler = inngestServe({ client: inngest, functions });
app.on(["GET", "POST", "PUT"], "/.whisk/inngest", (c) => inngestHandler(c));

const localStorage = devStub();
if (localStorage) {
  const dir = "/tmp/help-centre-dev-storage";
  await mkdir(dir, { recursive: true });
  const name = (id: string) => `${dir}/${id.replace(/[^A-Za-z0-9_-]/g, "")}`;
  app.post("/.dev/storage/:id", async (c) => {
    const file = asFile((await c.req.parseBody()).file);
    if (!file) return c.text("no file", 400);
    await writeFile(name(c.req.param("id")), new Uint8Array(await file.arrayBuffer()));
    return c.body(null, 204);
  });
  app.get("/.whisk/img/:id", async (c) => {
    const data = await readFile(name(c.req.param("id"))).catch(() => undefined);
    return data ? c.body(new Uint8Array(data), 200) : c.notFound();
  });
}

demo.routes(app);
app.route("/api/v1", api);
publicRoutes(app);
teamRoutes(app);

app.notFound((c) => {
  const api = isApiPath(c.req.path);
  return api
    ? c.json({ error: { code: "NOT_FOUND", message: "There is no such API endpoint.", fix: "GET /api/v1 lists the endpoints; /llms.txt says what this site offers." } }, 404)
    : notFound(c);
});

app.onError(async (err, c) => {
  log.error({ request_id: who(c).requestId, err: err.message, stack: err.stack }, "unhandled error");
  if (process.env.SENTRY_DSN) (await import("@sentry/node")).captureException(err);
  const ref = who(c).requestId.replace(/[^A-Za-z0-9_-]/g, "") || "none";
  const json = wantsJsonError(c.req.path, c.req.header("accept"));
  if (json) return c.json({ error: { code: "INTERNAL", message: "Something went wrong.", fix: `Try again. If it keeps happening, quote ${ref}.` } }, 500);
  return c.html(crashPage(ref), 500);
});

const server = nodeServe({ fetch: app.fetch, port: Number(env("PORT", "8080")), hostname: "0.0.0.0" }, (info) => log.info({ port: info.port }, "listening"));

const shutdown = () => {
  log.info("shutting down");
  server.close(async () => {
    await sql.end({ timeout: 5 });
    process.exit(0);
  });
  setTimeout(() => process.exit(1), (Number(process.env.WHISK_STOP_GRACE ?? 28) - 2) * 1000).unref();
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
