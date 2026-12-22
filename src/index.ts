//purity:shell
import { serve as nodeServe } from "@hono/node-server";
import { Hono } from "hono";
import { serve as inngestServe } from "inngest/hono";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { api } from "./api.js";
import { sql } from "./db.js";
import * as demo from "./demo.js";
import { functions } from "./functions.js";
import { asFile, assetType, storageName } from "./input.js";
import { io } from "./io.js";
import { publicRoutes } from "./routes/public.js";
import { teamRoutes } from "./routes/team.js";
import { crashed, missing, refOf, stopGraceMs } from "./requestRules.js";
import { files, send, serving, who } from "./web.js";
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

app.get("/assets/*", (c) => {
  const f = files[c.req.path.slice("/assets/".length)];
  if (!f) return c.notFound();
  c.header("Cache-Control", "public, max-age=31536000, immutable");
  return c.body(new Uint8Array(f.body), 200, { "content-type": assetType(c.req.path) });
});

const inngestHandler = inngestServe({ client: inngest, functions });
app.on(["GET", "POST", "PUT"], "/.whisk/inngest", (c) => inngestHandler(c));

const localStorage = devStub();
if (localStorage) {
  const dir = "/tmp/help-centre-dev-storage";
  await mkdir(dir, { recursive: true });
  const name = (id: string) => `${dir}/${storageName(id)}`;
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

const on = serving(io);
demo.routes(app);
app.route("/api/v1", api);
publicRoutes(app, on);
teamRoutes(app, on, demo.on);

app.notFound((c) => send(c, missing(c.req.path)));

app.onError(async (err, c) => {
  log.error({ request_id: who(c).requestId, err: err.message, stack: err.stack }, "unhandled error");
  if (process.env.SENTRY_DSN) (await import("@sentry/node")).captureException(err);
  return send(c, crashed(c.req.path, c.req.header("accept"), refOf(who(c).requestId)));
});

const server = nodeServe({ fetch: app.fetch, port: Number(env("PORT", "8080")), hostname: "0.0.0.0" }, (info) => log.info({ port: info.port }, "listening"));

const shutdown = () => {
  log.info("shutting down");
  server.close(async () => {
    await sql.end({ timeout: 5 });
    process.exit(0);
  });
  setTimeout(() => process.exit(1), stopGraceMs(process.env.WHISK_STOP_GRACE)).unref();
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
