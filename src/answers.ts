import type { Context, MiddlewareHandler } from "hono";
import type { Viewer } from "./model.js";
import { crashPage } from "./views/crash.js";
import type { Io } from "./ports.js";
import type { Html, Page as Layout } from "./views/layout.js";
import { message } from "./views/public.js";
import type { Identity } from "./whiskRules.js";

export type RenderOpts = Partial<Pick<Layout, "description" | "canonical" | "wide" | "search" | "noindex">> & { readonly status?: 200 | 400 | 403 | 404 };

type Key = "body" | "to" | "json" | "text" | "empty" | "crash" | "cache" | "headers";
type Only<A> = A & { readonly [K in Exclude<Key, keyof A>]?: undefined };
type Headers = Record<string, string>;

export type PageAnswer = Only<{ readonly title: string; readonly body: Html; readonly opts?: RenderOpts }>;
export type Answer =
  | PageAnswer
  | Only<{ readonly to: string; readonly status?: 301 | 303 }>
  | Only<{ readonly json: object; readonly status?: 400 | 403 | 404 | 500 | 502; readonly cache?: string }>
  | Only<{ readonly text: string; readonly headers?: Headers; readonly cache?: string }>
  | Only<{ readonly empty: true; readonly cache: string }>
  | Only<{ readonly crash: string }>;

export type PageRequest = {
  readonly v: Viewer;
  readonly who: Identity;
  readonly method: string;
  readonly path: string;
  readonly accept: string | undefined;
  readonly origin: string;
  readonly param: (name: string) => string | undefined;
  readonly query: (name: string) => string | undefined;
  readonly form: () => Promise<Readonly<Record<string, unknown>>>;
};

export type PageHandler = (io: Io, req: PageRequest) => Answer | Promise<Answer>;
export type On = {
  readonly page: (handler: PageHandler) => (c: Context) => Promise<Response>;
  readonly guard: (check: (req: PageRequest) => Answer | undefined) => MiddlewareHandler;
};

export const cacheFor = (personal: boolean, seconds: number) => (personal ? "private, no-store" : `public, max-age=${seconds}`);

export const cacheHeaders = (cache: string | undefined): Headers | undefined => (cache ? { "Cache-Control": cache } : undefined);

export const rawReply = (a: Answer): { readonly body: string | null; readonly status: 200 | 204 | 500; readonly headers: Headers | undefined } => {
  if (a.empty) return { body: null, status: 204, headers: cacheHeaders(a.cache) };
  if (a.crash) return { body: String(crashPage(a.crash)), status: 500, headers: { "content-type": "text/html; charset=UTF-8" } };
  return { body: a.text ?? "", status: 200, headers: { "content-type": "text/plain; charset=UTF-8", ...a.headers, ...cacheHeaders(a.cache) } };
};

export const redirect = (to: string, status?: 303): Answer => ({ to, status });

export const signIn = (back: string): Answer => redirect(`/.whisk/login?return=${encodeURIComponent(back)}`);

export const notFound = (): PageAnswer => ({ title: "Not found", body: message("Page not found", { href: "/", label: "Back to help" }), opts: { status: 404, noindex: true } });
