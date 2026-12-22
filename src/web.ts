//purity:shell
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Context, MiddlewareHandler } from "hono";
import { cacheFor, cacheHeaders, rawReply, type Answer, type On, type PageAnswer, type PageRequest } from "./answers.js";
import * as demo from "./demo.js";
import { isJsonType, originOf } from "./input.js";
import { viewerOf, type Viewer } from "./model.js";
import type { Io } from "./ports.js";
import * as store from "./store.js";
import { layout } from "./views/layout.js";
import { identity, type Identity } from "./whiskRules.js";

export const who = (c: Context): Identity => demo.guest(c) ?? identity((n) => c.req.header(n));
export const viewer = (c: Context): Viewer => viewerOf(who(c));

const client = new URL("./client/", import.meta.url);
const load = async (file: string) => {
  const body = await readFile(new URL(file, client));
  return { body, hash: createHash("sha256").update(body).digest("hex").slice(0, 10) };
};
export const files = Object.fromEntries(
  await Promise.all(
    ["app.css", "app.js", "editor.js", "fonts/figtree-latin-wght-normal.woff2", "fonts/figtree-latin-ext-wght-normal.woff2"].map(async (f) => [f, await load(f)] as const),
  ),
);
export const assets = {
  css: `/assets/app.css?v=${files["app.css"].hash}`,
  js: `/assets/app.js?v=${files["app.js"].hash}`,
  editor: `/assets/editor.js?v=${files["editor.js"].hash}`,
};

export const origin = (c: Context) => {
  const host = c.req.header("host") ?? new URL(c.req.url).host;
  return originOf(host, c.req.header("x-forwarded-proto"));
};

const render = async (c: Context, { title, body, opts }: PageAnswer) => {
  const v = viewer(c);
  c.header("Cache-Control", cacheFor(v.team || demo.on, 60));
  return c.html(layout({ s: await store.settings(), v, title, body, here: c.req.path, assets, banner: demo.banner(c), ...opts }), opts?.status ?? 200);
};

export const send = async (c: Context, answer: Answer) => {
  if (answer.body) return render(c, answer);
  if (answer.to) return c.redirect(answer.to, answer.status);
  if (answer.json) return c.json(answer.json, answer.status, cacheHeaders(answer.cache));
  const raw = rawReply(answer);
  return c.newResponse(raw.body, raw.status, raw.headers);
};

const form = async (c: Context): Promise<Readonly<Record<string, unknown>>> => {
  const json = isJsonType(c.req.header("content-type") ?? "");
  if (json) return ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  return (await c.req.parseBody()) as Record<string, unknown>;
};

const requestOf = (c: Context): PageRequest => ({
  v: viewer(c),
  who: who(c),
  method: c.req.method,
  path: c.req.path,
  accept: c.req.header("accept"),
  origin: origin(c),
  param: (name) => c.req.param(name),
  query: (name) => c.req.query(name),
  form: () => form(c),
});

export const serving = (io: Io): On => ({
  page: (handler) => async (c) => send(c, await handler(io, requestOf(c))),
  guard:
    (check): MiddlewareHandler =>
    async (c, next) => {
      const answer = check(requestOf(c));
      if (answer) return send(c, answer);
      await next();
    },
});
