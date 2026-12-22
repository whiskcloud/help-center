import type { TeamArticle } from "./store.js";
import type { Identity } from "./whiskRules.js";

export type Settings = Readonly<{
  site_name: string;
  greeting: string;
  accent: string;
  logo_id: string | null;
  contact_email: string;
  contact_on: boolean;
}>;

export type Category = Readonly<{
  id: number;
  slug: string;
  name: string;
  description: string;
  icon: string;
  position: number;
}>;

export type Status = "draft" | "published";
export type Visibility = "public" | "team";

export type Article = Readonly<{
  id: number;
  category_id: number | null;
  slug: string;
  title: string;
  summary: string;
  body: string;
  status: Status;
  visibility: Visibility;
  position: number;
  author_name: string;
  views: number;
  helpful_yes: number;
  helpful_no: number;
  updated_at: Date;
  published_at: Date | null;
}>;

export type ArticleCard = Omit<Article, "body">;

export type Viewer = Readonly<{ team: boolean; editor: boolean; name: string; userId?: string }>;

export const viewerOf = (id: Identity): Viewer => {
  const team = id.audience === "team";
  const editor = team && (["owner", "admin", "developer"].some((r) => id.roles.includes(r)) || id.groups.includes("help-editors"));
  return { team, editor, name: id.name?.trim() || id.email || "Someone", userId: id.userId };
};

export const mayRead = (a: Pick<Article, "status" | "visibility">, v: Viewer) =>
  (a.status === "published" || v.editor) && (a.visibility === "public" || v.team);

export const readableBy = <A extends Pick<Article, "status" | "visibility">>(v: Viewer, a: A | undefined): A | undefined => (a && mayRead(a, v) ? a : undefined);

export const needsSignIn = (a: Pick<Article, "visibility">, v: Viewer) => a.visibility === "team" && !v.team;

type Found = Article | Readonly<{ redirect: string }> | undefined;

export const redirectOf = (found: Found) => (found && "redirect" in found ? found.redirect : undefined);
export const articleOnly = (found: Found): Article | undefined => (found && !("redirect" in found) ? found : undefined);

export const looserQuery = (all: string, any: string) => (any !== all ? any : undefined);

export const groupByCategory = <A extends Pick<ArticleCard, "category_id">>(cards: readonly A[]): ReadonlyMap<number, readonly A[]> => {
  const ids = [...new Set(cards.flatMap((a) => a.category_id ?? []))];
  return new Map(ids.map((id) => [id, cards.filter((a) => a.category_id === id)]));
};

export const stockedCategory = <C extends Readonly<{ slug: string; articles: number }>>(cats: readonly C[], slug: string): C | undefined => {
  const found = cats.find((x) => x.slug === slug);
  return found && found.articles !== 0 ? found : undefined;
};

export const oneDaySeconds = 86_400;

export const guestIdentity = (cookie: string | undefined, audience: string | undefined, requestId: string | undefined): Identity | undefined => {
  if (cookie !== "1" || audience === "team") return undefined;
  return {
    audience: "team",
    userId: "demo-guest",
    email: "guest@example.com",
    name: "Guest",
    groups: ["help-editors"],
    roles: ["member"],
    requestId: requestId ?? "",
  };
};

export type ArticleFilterName = "all" | "published" | "draft" | "team";

const inFilter: Readonly<Record<ArticleFilterName, (a: TeamArticle) => boolean>> = {
  all: () => true,
  published: (a) => a.status === "published",
  draft: (a) => a.status === "draft",
  team: (a) => a.visibility === "team",
};

export const teamList = (all: readonly TeamArticle[], wanted: string | undefined, search: string | undefined) => {
  const filter = (["all", "published", "draft", "team"] as const).find((f) => f === wanted) ?? "all";
  const q = (search ?? "").trim().toLowerCase();
  const counts = { all: all.length, published: all.filter(inFilter.published).length, draft: all.filter(inFilter.draft).length, team: all.filter(inFilter.team).length };
  const list = all.filter(inFilter[filter]).filter((a) => !q || a.title.toLowerCase().includes(q) || (a.category ?? "").toLowerCase().includes(q));
  return { list, filter, q, counts };
};

export const createdNotice = (status: Status) => (status === "published" ? "published" : "created");
export const updatedNotice = (before: Status, after: Status) => (after === "published" && before !== "published" ? "published" : "saved");

export const renames = (before: Pick<Article, "slug">, after: Pick<Article, "slug">) => before.slug !== after.slug;
export const isPublished = (status: Status) => status === "published";

export const slugify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "") || "article";

export const uniqueSlug = (base: string, taken: ReadonlySet<string>): string => {
  const free = (n: number): string => {
    const s = n === 1 ? base : `${base}-${n}`;
    return taken.has(s) ? free(n + 1) : s;
  };
  return free(1);
};

export const isEmail = (s: string) => /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/.test(s);
export const isColor = (s: string) => /^#[0-9a-f]{6}$/i.test(s);

export const readingMinutes = (text: string) => Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 220));

export const helpfulPercent = (yes: number, no: number): number | null => (yes + no === 0 ? null : Math.round((yes / (yes + no)) * 100));

export type Errors = Readonly<Record<string, string>>;
export type Checked<T> = Readonly<{ ok: true; value: T } | { ok: false; errors: Errors; value: T }>;

const field = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const checked = <T>(value: T, errors: Errors): Checked<T> =>
  Object.keys(errors).length === 0 ? { ok: true, value } : { ok: false, errors, value };
const when = (pairs: ReadonlyArray<readonly [boolean, string, string]>): Errors =>
  Object.fromEntries(pairs.filter(([bad]) => bad).map(([, k, msg]) => [k, msg]));

export type ArticleInput = Readonly<{
  title: string;
  slug: string;
  summary: string;
  body: string;
  category_id: number | null;
  visibility: Visibility;
  status: Status;
}>;

export const checkArticle = (form: Readonly<Record<string, unknown>>, categoryIds: ReadonlySet<number>): Checked<ArticleInput> => {
  const title = field(form.title, 160);
  const cat = Number(form.category_id);
  const value: ArticleInput = {
    title,
    slug: slugify(field(form.slug, 100) || title),
    summary: field(form.summary, 300),
    body: field(form.body, 200_000),
    category_id: categoryIds.has(cat) ? cat : null,
    visibility: form.visibility === "team" ? "team" : "public",
    status: form.status === "published" ? "published" : "draft",
  };
  return checked(value, when([[!title, "title", "Required"]]));
};

export type CategoryInput = Readonly<{ name: string; slug: string; description: string; icon: string }>;

export const checkCategory = (form: Readonly<Record<string, unknown>>, icons: readonly string[]): Checked<CategoryInput> => {
  const name = field(form.name, 80);
  const icon = field(form.icon, 30);
  const value = { name, slug: slugify(field(form.slug, 80) || name), description: field(form.description, 240), icon: icons.includes(icon) ? icon : icons[0] };
  return checked(value, when([[!name, "name", "Required"]]));
};

export type MessageInput = Readonly<{ name: string; email: string; subject: string; body: string; article: string }>;

export const checkMessage = (form: Readonly<Record<string, unknown>>): Checked<MessageInput> => {
  const value = {
    name: field(form.name, 120),
    email: field(form.email, 200).toLowerCase(),
    subject: field(form.subject, 160),
    body: field(form.body, 5000),
    article: slugify(field(form.article, 100)),
  };
  return checked(
    value,
    when([
      [!value.name, "name", "Required"],
      [!isEmail(value.email), "email", "Enter an email address"],
      [value.body.length < 2, "body", "Required"],
    ]),
  );
};

export const checkSettings = (form: Readonly<Record<string, unknown>>, current: Settings): Checked<Settings> => {
  const accent = field(form.accent, 7).toLowerCase();
  const contact = field(form.contact_email, 200).toLowerCase();
  const value: Settings = {
    site_name: field(form.site_name, 60) || current.site_name,
    greeting: field(form.greeting, 80) || current.greeting,
    accent: isColor(accent) ? accent : current.accent,
    logo_id: form.logo_id === undefined ? current.logo_id : field(form.logo_id, 80) || null,
    contact_email: contact,
    contact_on: form.contact_on === "on" || form.contact_on === true,
  };
  return checked(value, when([[contact !== "" && !isEmail(contact), "contact_email", "Enter an email address"]]));
};

export const searchTerms = (q: string): readonly string[] =>
  (q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((t) => t.length <= 40).slice(0, 8);

export const tsQuery = (terms: readonly string[], join: "all" | "any" = "all") =>
  terms.map((t) => `${t}:*`).join(join === "all" ? " & " : " | ");

export type Segments = ReadonlyArray<readonly [string, boolean]>;

export const markers = { start: "\u0001", stop: "\u0002" } as const;

export const segmentsOf = (marked: string): Segments =>
  marked
    .split(markers.start)
    .flatMap((part, i) => {
      if (i === 0) return [[part, false] as const];
      const [hit, ...rest] = part.split(markers.stop);
      return [[hit, true] as const, [rest.join(""), false] as const];
    })
    .filter(([t]) => t !== "");

export const highlight = (text: string, terms: readonly string[]): Segments =>
  text
    .split(/([\p{L}\p{N}]+)/u)
    .map((part) => [part, /[\p{L}\p{N}]/u.test(part) && terms.some((t) => part.toLowerCase().startsWith(t))] as const)
    .filter(([t]) => t !== "")
    .reduce<Array<readonly [string, boolean]>>((out, [t, hit]) => {
      const last = out[out.length - 1];
      return last && last[1] === hit ? [...out.slice(0, -1), [last[0] + t, hit] as const] : [...out, [t, hit] as const];
    }, []);

export const move = <T>(ids: readonly T[], id: T, dir: "up" | "down"): readonly T[] => {
  const i = ids.indexOf(id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  return ids.map((x, k) => (k === i ? ids[j] : k === j ? ids[i] : x));
};

export const related = <A extends Pick<ArticleCard, "id" | "category_id" | "position" | "views">>(a: A, all: readonly A[], n = 3): readonly A[] => {
  const others = all.filter((x) => x.id !== a.id);
  const same = others.filter((x) => x.category_id === a.category_id).toSorted((x, y) => x.position - y.position);
  const rest = others.filter((x) => x.category_id !== a.category_id).toSorted((x, y) => y.views - x.views);
  return [...same, ...rest].slice(0, n);
};

export const dayIn = (d: Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

export const dailySeries = (rows: ReadonlyArray<{ day: string; n: number }>, days: number, today: string): ReadonlyArray<{ day: string; n: number }> => {
  const byDay = new Map(rows.map((r) => [r.day, r.n]));
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(end - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day, n: byDay.get(day) ?? 0 };
  });
};

export const normalizeQuery = (q: string) => searchTerms(q).join(" ");

export const relativeTime = (d: Date, now: number, showDate: (d: Date) => string) => {
  const mins = Math.round((now - new Date(d).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  if (mins < 60 * 24 * 7) return `${Math.round(mins / 1440)} d ago`;
  return showDate(d);
};

export const dayLabel = (d: string) => new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

export const dateFormat = (timeZone: string) => {
  const f = new Intl.DateTimeFormat("en-US", { timeZone, day: "numeric", month: "short", year: "numeric" });
  return (d: Date | string | null) => (d ? f.format(new Date(d)) : "");
};

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
