import { createHash } from "node:crypto";
import { rowId } from "./input.js";
import { checkArticle, checkCategory, dailySeries, uniqueSlug, type ArticleInput, type CategoryInput, type Status, type Visibility } from "./model.js";
import type { Insights, TeamArticle } from "./store.js";

export type ApiFailure = Readonly<{ status: 400 | 401 | 403 | 404 | 409 | 422; code: string; message: string; fix: string }>;
export type Result<T> = Readonly<{ ok: true; value: T } | { ok: false; error: ApiFailure }>;

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = (status: ApiFailure["status"], code: string, message: string, fix: string): Result<never> => ({ ok: false, error: { status, code, message, fix } });

export const keyPrefix = "help_";
export const keyFromBytes = (bytes: Uint8Array) => keyPrefix + Buffer.from(bytes).toString("base64url");
export const isKeyShape = (s: string) => /^help_[A-Za-z0-9_-]{32}$/.test(s);
export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");
export const shownPrefix = (key: string) => key.slice(0, 10);

export const keyLabel = (v: unknown): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 80) : "");

export const keyFrom = (h: Readonly<{ authorization?: string; xApiKey?: string; token?: string }>): string | undefined => {
  const auth = (h.authorization ?? "").trim();
  const bearer = /^bearer\s+(.+)$/i.exec(auth)?.[1];
  const basic = /^basic\s+(.+)$/i.exec(auth)?.[1];
  const user = basic ? Buffer.from(basic.trim(), "base64").toString("utf8").split(":")[0] : undefined;
  return [bearer, user, h.xApiKey, h.token].map((v) => v?.trim()).find((v): v is string => !!v);
};

export type Page = Readonly<{ limit: number; offset: number }>;
export const defaultLimit = 50;
export const maxLimit = 200;

const whole = (v: string | undefined, fallback: number) => (v === undefined || v === "" ? fallback : /^\d+$/.test(v) ? Number(v) : NaN);

export const pageFrom = (q: Readonly<{ limit?: string; offset?: string }>): Result<Page> => {
  const limit = whole(q.limit, defaultLimit);
  const offset = whole(q.offset, 0);
  if (!(limit >= 1 && limit <= maxLimit)) return fail(400, "LIMIT_INVALID", `limit must be a whole number from 1 to ${maxLimit}.`, `Send ?limit=${defaultLimit}, or leave it out.`);
  if (!(offset >= 0 && offset < 2 ** 31)) return fail(400, "OFFSET_INVALID", "offset must be a whole number, 0 or more.", "Send the next_offset from the previous page, or leave it out.");
  return ok({ limit, offset });
};

export const pageOf = <T>(items: readonly T[], p: Page): Readonly<{ items: readonly T[]; next_offset: number | null }> => ({
  items: items.slice(p.offset, p.offset + p.limit),
  next_offset: p.offset + p.limit < items.length ? p.offset + p.limit : null,
});

export const oneMore = (p: Page) => p.limit + 1;

export const matching = <T, F>(value: T | undefined, only: (value: T) => F, any: F): F => (value === undefined ? any : only(value));

export const pageOfFetched = <T>(rows: readonly T[], p: Page) => ({ items: rows.slice(0, p.limit), next_offset: rows.length > p.limit ? p.offset + p.limit : null });

export type Body = Readonly<Record<string, unknown>>;

export const bodyFrom = (parsed: unknown): Result<Body> =>
  parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
    ? ok(parsed as Body)
    : fail(400, "BODY_INVALID", "The body is not a JSON object.", 'Send Content-Type: application/json and a body like {"title": "…"}.');

export const readBody = (text: string): Result<Body> => {
  if (!text.trim()) return ok({});
  try {
    return bodyFrom(JSON.parse(text));
  } catch {
    return fail(400, "BODY_INVALID", "The body is not valid JSON.", 'Send Content-Type: application/json and a body like {"title": "…"}.');
  }
};

export const keyRefusal = (raw: string | undefined): ApiFailure => ({
  status: 401,
  code: raw ? "API_KEY_INVALID" : "API_KEY_REQUIRED",
  message: raw ? "That API key is not one this help center knows, or it was turned off." : "This needs an API key.",
  fix: "An editor makes a key under Team > Settings > API keys. Send it as Authorization: Bearer <key>.",
});

export const numberRef = (ref: string): Readonly<{ id: number | undefined }> | undefined =>
  /^\d+$/.test(ref) ? { id: Number(ref) < 2 ** 31 ? Number(ref) : undefined } : undefined;

const isText = (v: unknown) => v === undefined || typeof v === "string";

const statuses: readonly Status[] = ["draft", "published"];
const visibilities: readonly Visibility[] = ["public", "team"];

export type ArticleFilter = Readonly<{ status?: Status; visibility?: Visibility; category_id?: number; q: string }>;

export const articleFilterFrom = (q: Readonly<Record<string, string | undefined>>): Result<ArticleFilter> => {
  const status = q.status || undefined;
  const visibility = q.visibility || undefined;
  const cat = q.category_id ? Number(q.category_id) : undefined;
  if (status && !statuses.includes(status as Status)) return fail(400, "STATUS_INVALID", "status must be draft or published.", "Send ?status=draft, or leave it out for both.");
  if (visibility && !visibilities.includes(visibility as Visibility)) return fail(400, "VISIBILITY_INVALID", "visibility must be public or team.", "Send ?visibility=team, or leave it out for both.");
  if (cat !== undefined && !Number.isInteger(cat)) return fail(400, "CATEGORY_INVALID", "category_id must be a category's id.", "GET /api/v1/categories lists them.");
  return ok({ status: status as Status | undefined, visibility: visibility as Visibility | undefined, category_id: cat, q: (q.q ?? "").trim().toLowerCase() });
};

export const matchesFilter =
  (f: ArticleFilter) =>
  (a: Readonly<{ status: Status; visibility: Visibility; category_id: number | null; title: string; category: string | null }>) =>
    (!f.status || a.status === f.status) &&
    (!f.visibility || a.visibility === f.visibility) &&
    (f.category_id === undefined || a.category_id === f.category_id) &&
    (!f.q || a.title.toLowerCase().includes(f.q) || (a.category ?? "").toLowerCase().includes(f.q));

export type ArticleChange = Readonly<{ value: ArticleInput; slugGiven: boolean }>;

const blankArticle: ArticleInput = { title: "", slug: "", summary: "", body: "", category_id: null, visibility: "public", status: "draft" };

export const articleChange = (b: Body, current: ArticleInput | undefined, categoryIds: ReadonlySet<number>): Result<ArticleChange> => {
  const was = current ?? blankArticle;
  const texts = ["title", "slug", "summary", "body"] as const;
  const wrong = texts.find((k) => !isText(b[k]));
  if (wrong) return fail(400, "FIELD_INVALID", `${wrong} must be text.`, `Send "${wrong}" as a string.`);
  if (b.status !== undefined && !statuses.includes(b.status as Status)) return fail(400, "STATUS_INVALID", "status must be draft or published.", 'Send {"status": "published"}, or {"draft": false}.');
  if (b.draft !== undefined && typeof b.draft !== "boolean") return fail(400, "DRAFT_INVALID", "draft must be true or false.", 'Send {"draft": false} to publish.');
  if (b.visibility !== undefined && !visibilities.includes(b.visibility as Visibility)) return fail(400, "VISIBILITY_INVALID", "visibility must be public or team.", 'Send {"visibility": "team"} for the team only.');
  const cat = b.category_id;
  if (cat !== undefined && cat !== null && !(typeof cat === "number" && Number.isInteger(cat))) return fail(400, "CATEGORY_INVALID", "category_id must be a category's id or null.", "GET /api/v1/categories lists them.");
  if (typeof cat === "number" && !categoryIds.has(cat)) return fail(422, "CATEGORY_NOT_FOUND", `There is no category ${cat}.`, "GET /api/v1/categories lists them, or send null for none.");
  const status = (b.status as Status | undefined) ?? (b.draft === undefined ? was.status : b.draft ? "draft" : "published");
  const pick = (k: (typeof texts)[number]) => (b[k] === undefined ? was[k] : (b[k] as string));
  const title = pick("title");
  const slugGiven = typeof b.slug === "string" && b.slug.trim() !== "";
  const form = {
    title,
    slug: slugGiven ? (b.slug as string) : current ? was.slug : "",
    summary: pick("summary"),
    body: pick("body"),
    category_id: cat === undefined ? (was.category_id ?? "") : (cat ?? ""),
    visibility: b.visibility ?? was.visibility,
    status,
  };
  const checked = checkArticle(form, categoryIds);
  if (!checked.ok) return fail(422, "TITLE_REQUIRED", "An article needs a title.", 'Send {"title": "How to return an order"}.');
  return ok({ value: checked.value, slugGiven });
};

export const slugFor = (slug: string, given: boolean, taken: ReadonlySet<string>, what: "article" | "category"): Result<string> =>
  given && taken.has(slug)
    ? fail(409, "SLUG_TAKEN", `Another ${what} already uses the address "${slug}".`, "Send a different slug, or leave it out and one is made from the name.")
    : ok(given ? slug : uniqueSlug(slug, taken));

export type CategoryChange = Readonly<{ value: CategoryInput; slugGiven: boolean }>;

export const categoryChange = (b: Body, current: CategoryInput | undefined, icons: readonly string[]): Result<CategoryChange> => {
  const wrong = (["name", "slug", "description", "icon"] as const).find((k) => !isText(b[k]));
  if (wrong) return fail(400, "FIELD_INVALID", `${wrong} must be text.`, `Send "${wrong}" as a string.`);
  if (typeof b.icon === "string" && !icons.includes(b.icon)) return fail(422, "ICON_INVALID", `There is no icon "${b.icon}".`, `Use one of ${icons.join(", ")}.`);
  const was = current ?? { name: "", slug: "", description: "", icon: icons[0] };
  const slugGiven = typeof b.slug === "string" && b.slug.trim() !== "";
  const checked = checkCategory(
    { name: b.name ?? was.name, slug: slugGiven ? b.slug : current ? was.slug : "", description: b.description ?? was.description, icon: b.icon ?? was.icon },
    icons,
  );
  if (!checked.ok) return fail(422, "NAME_REQUIRED", "A category needs a name.", 'Send {"name": "Shipping"}.');
  return ok({ value: checked.value, slugGiven });
};

export type RequestStatus = "open" | "done";

export const requestStatusFrom = (v: unknown, where: "query" | "body"): Result<RequestStatus | undefined> =>
  v === undefined || (where === "query" && v === "")
    ? where === "body"
      ? fail(422, "STATUS_REQUIRED", "Send the status to set.", 'Send {"status": "done"} to mark it handled, or {"status": "open"} to reopen it.')
      : ok(undefined)
    : v === "open" || v === "done"
      ? ok(v)
      : fail(400, "STATUS_INVALID", "status must be open or done.", where === "query" ? "Send ?status=open, or leave it out for both." : 'Send {"status": "done"}.');

export type FeedbackFilter = Readonly<{ article_id?: number; helpful?: boolean; comments: boolean }>;

export const feedbackFilterFrom = (q: Readonly<Record<string, string | undefined>>): Result<FeedbackFilter> => {
  const id = q.article_id ? rowId(q.article_id) : undefined;
  if (id === 0) return fail(400, "ARTICLE_INVALID", "article_id must be an article's id.", "GET /api/v1/articles lists them.");
  const helpful = q.helpful === undefined || q.helpful === "" ? undefined : q.helpful === "true" || q.helpful === "yes" ? true : q.helpful === "false" || q.helpful === "no" ? false : null;
  if (helpful === null) return fail(400, "HELPFUL_INVALID", "helpful must be true or false.", "Send ?helpful=false for the votes that said no.");
  return ok({ article_id: id, helpful, comments: q.comments === "true" || q.comments === "1" });
};

export const daysFrom = (v: string | undefined): Result<number> => {
  const d = whole(v, 30);
  return d >= 1 && d <= 365 ? ok(d) : fail(400, "DAYS_INVALID", "days must be a whole number from 1 to 365.", "Send ?days=30, or leave it out.");
};

export const sinceDay = (today: string, days: number) => new Date(Date.parse(`${today}T00:00:00Z`) - (days - 1) * 86_400_000).toISOString().slice(0, 10);

type ArticleRow = Readonly<{
  id: number;
  slug: string;
  title: string;
  summary: string;
  body?: string;
  status: Status;
  visibility: Visibility;
  category_id: number | null;
  position: number;
  author_name: string;
  views: number;
  helpful_yes: number;
  helpful_no: number;
  updated_at: Date;
  published_at: Date | null;
}>;

export const articleJson = (a: ArticleRow, origin: string, category: string | null) => ({
  id: a.id,
  slug: a.slug,
  title: a.title,
  summary: a.summary,
  ...(a.body === undefined ? {} : { body: a.body }),
  draft: a.status === "draft",
  status: a.status,
  visibility: a.visibility,
  category_id: a.category_id,
  category,
  position: a.position,
  author_name: a.author_name,
  views: a.views,
  vote_sum: a.helpful_yes - a.helpful_no,
  vote_count: a.helpful_yes + a.helpful_no,
  helpful_yes: a.helpful_yes,
  helpful_no: a.helpful_no,
  updated_at: a.updated_at,
  published_at: a.published_at,
  html_url: `${origin}/a/${a.slug}`,
  markdown_url: `${origin}/a/${a.slug}.md`,
});

export const categoryJson = (c: Readonly<{ id: number; slug: string; name: string; description: string; icon: string; position: number; articles: number }>, origin: string) => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  description: c.description,
  icon: c.icon,
  position: c.position,
  article_count: c.articles,
  html_url: `${origin}/c/${c.slug}`,
});

export const requestJson = (
  m: Readonly<{ id: number; name: string; email: string; subject: string; body: string; article_id: number | null; article_title: string | null; article_slug: string | null; status: RequestStatus; emailed_at: Date | null; created_at: Date }>,
) => ({
  id: m.id,
  subject: m.subject,
  description: m.body,
  requester: { name: m.name, email: m.email },
  article: m.article_id === null ? null : { id: m.article_id, slug: m.article_slug, title: m.article_title },
  status: m.status,
  emailed_at: m.emailed_at,
  created_at: m.created_at,
});

export const feedbackJson = (f: Readonly<{ id: number; article_id: number; slug: string; title: string; helpful: boolean; comment: string; created_at: Date }>) => ({
  id: f.id,
  article: { id: f.article_id, slug: f.slug, title: f.title },
  helpful: f.helpful,
  value: f.helpful ? 1 : -1,
  comment: f.comment,
  created_at: f.created_at,
});

export const articleList = (all: readonly TeamArticle[], f: ArticleFilter, p: Page, origin: string) => {
  const matching = all.filter(matchesFilter(f));
  const page = pageOf(matching, p);
  return { articles: page.items.map((a) => articleJson(a, origin, a.category)), count: matching.length, next_offset: page.next_offset };
};

export const insightsJson = (i: Insights, days: number, today: string) => ({
  days,
  searches: i.searches,
  top_searches: i.top.map((s) => ({ query: s.query, count: s.n, results: s.results })),
  no_result_searches: i.empty.map((s) => ({ query: s.query, count: s.n })),
  votes: i.votes,
  top_articles: i.articles.map((a) => ({ id: a.id, slug: a.slug, title: a.title, views: a.views, helpful_yes: a.yes, helpful_no: a.no })),
  views: dailySeries(i.views, days, today).map((d) => ({ date: d.day, views: d.n })),
});
