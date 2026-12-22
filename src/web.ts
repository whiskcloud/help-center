//purity:shell
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Context } from "hono";
import * as demo from "./demo.js";
import { isJsonType, originOf, rowId } from "./input.js";
import { dateFormat, viewerOf, type Viewer } from "./model.js";
import * as store from "./store.js";
import { layout, type Html, type Page } from "./views/layout.js";
import { message } from "./views/public.js";
import { identity, type Identity } from "./whisk.js";

export const timeZone = process.env.TIME_ZONE || "America/New_York";
export const showDate = dateFormat(timeZone);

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

type RenderOpts = Partial<Pick<Page, "description" | "canonical" | "wide" | "search" | "noindex">> & { status?: 200 | 400 | 403 | 404 };

export const render = async (c: Context, title: string, body: Html, opts: RenderOpts = {}) => {
  const v = viewer(c);
  c.header("Cache-Control", v.team || demo.on ? "private, no-store" : "public, max-age=60");
  return c.html(
    layout({ s: await store.settings(), v, title, body, here: c.req.path, assets, banner: demo.banner(c), ...opts }),
    opts.status ?? 200,
  );
};

export const notFound = (c: Context) => render(c, "Not found", message("Page not found", { href: "/", label: "Back to help" }), { status: 404, noindex: true });

export const origin = (c: Context) => {
  const host = c.req.header("host") ?? new URL(c.req.url).host;
  return originOf(host, c.req.header("x-forwarded-proto"));
};

export const form = async (c: Context): Promise<Readonly<Record<string, unknown>>> => {
  const json = isJsonType(c.req.header("content-type") ?? "");
  if (json) return ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  return (await c.req.parseBody()) as Record<string, unknown>;
};

export const idParam = (c: Context, name = "id") => rowId(c.req.param(name));
