//purity:shell
import { randomBytes } from "node:crypto";
import { hashKey, isKeyShape, keyFromBytes, shownPrefix } from "./apirules.js";
import { sql, type Sql } from "./db.js";
import { isPublished, looserQuery, markers, renames, type Article, type ArticleCard, type ArticleInput, type Category, type CategoryInput, type Settings, type Viewer } from "./model.js";

export const settings = async (): Promise<Settings> => {
  const [s] = await sql<Settings[]>`select site_name, greeting, accent, logo_id, contact_email, contact_on from settings where id = 1`;
  return s;
};

export const saveSettings = (s: Settings) =>
  sql`update settings set site_name = ${s.site_name}, greeting = ${s.greeting}, accent = ${s.accent}, logo_id = ${s.logo_id},
      contact_email = ${s.contact_email}, contact_on = ${s.contact_on}, updated_at = now() where id = 1`;

const cardColumns = sql`a.id, a.category_id, a.slug, a.title, a.summary, a.status, a.visibility, a.position, a.author_name,
  a.views, a.helpful_yes, a.helpful_no, a.updated_at, a.published_at`;

const readable = (v: Viewer) => sql`(a.status = 'published' or ${v.editor}) and (a.visibility = 'public' or ${v.team})`;

export type CategoryWithCount = Category & Readonly<{ articles: number }>;

export const categories = (v: Viewer) =>
  sql<CategoryWithCount[]>`
    select c.id, c.slug, c.name, c.description, c.icon, c.position,
           count(a.id) filter (where a.id is not null and ${readable(v)})::int as articles
    from categories c left join articles a on a.category_id = c.id
    group by c.id order by c.position, c.id`;

export const cards = (v: Viewer) =>
  sql<ArticleCard[]>`select ${cardColumns} from articles a where ${readable(v)} order by a.position, a.id`;

export const popular = (v: Viewer, n: number) =>
  sql<ArticleCard[]>`select ${cardColumns} from articles a where ${readable(v)} and a.status = 'published' order by a.views desc, a.id limit ${n}`;

export const articleBySlug = async (slug: string): Promise<Article | { redirect: string } | undefined> => {
  const [a] = await sql<Article[]>`select ${cardColumns}, a.body from articles a where a.slug = ${slug}`;
  if (a) return a;
  const [r] = await sql<{ slug: string }[]>`select a.slug from slug_redirects r join articles a on a.id = r.article_id where r.slug = ${slug}`;
  return r ? { redirect: r.slug } : undefined;
};

export const articleById = async (id: number): Promise<Article | undefined> =>
  (await sql<Article[]>`select ${cardColumns}, a.body from articles a where a.id = ${id}`)[0];

export const fullArticles = (v: Viewer) =>
  sql<Article[]>`select ${cardColumns}, a.body from articles a where ${readable(v)} and a.status = 'published'
                 order by (select position from categories c where c.id = a.category_id), a.position, a.id`;

export type Hit = Readonly<{ id: number; slug: string; title: string; summary: string; category: string | null; snippet: string }>;

const snippetOptions = `StartSel=${markers.start}, StopSel=${markers.stop}, MaxWords=22, MinWords=10, MaxFragments=1, FragmentDelimiter=" … "`;

const ftsSearch = (v: Viewer, query: string, limit: number) =>
  sql<Hit[]>`
    select a.id, a.slug, a.title, a.summary, c.name as category,
           ts_headline('english', a.body_text, q, ${snippetOptions}) as snippet
    from articles a left join categories c on c.id = a.category_id, to_tsquery('english', ${query}) q
    where ${readable(v)} and a.status = 'published' and a.search @@ q
    order by ts_rank_cd(a.search, q, 1) desc, a.views desc limit ${limit}`;

let trigrams: Promise<boolean> | undefined;
const hasTrigrams = () => (trigrams ??= sql`select 1 from pg_extension where extname = 'pg_trgm'`.then((r) => r.length > 0, () => false));

const fuzzySearch = (v: Viewer, text: string, limit: number) =>
  sql<Hit[]>`
    select a.id, a.slug, a.title, a.summary, c.name as category, left(a.body_text, 160) as snippet
    from articles a left join categories c on c.id = a.category_id
    where ${readable(v)} and a.status = 'published' and word_similarity(${text}, a.title) > 0.35
    order by word_similarity(${text}, a.title) desc limit ${limit}`;

export const search = async (v: Viewer, all: string, any: string, text: string, limit = 8): Promise<readonly Hit[]> => {
  if (!all) return [];
  const exact = await ftsSearch(v, all, limit);
  if (exact.length) return exact;
  const looser = looserQuery(all, any);
  const loose = looser ? await ftsSearch(v, looser, limit) : [];
  if (loose.length) return loose;
  const fuzzy = await hasTrigrams();
  return fuzzy ? fuzzySearch(v, text, limit) : [];
};

export const logSearch = (query: string, results: number) => sql`insert into searches (query, results) values (${query}, ${results})`;

export const recordView = (id: number, day: string) =>
  sql.begin((tx) => [
    tx`update articles set views = views + 1 where id = ${id}`,
    tx`insert into article_views (article_id, day, n) values (${id}, ${day}, 1) on conflict (article_id, day) do update set n = article_views.n + 1`,
  ]);

export const vote = (id: number, helpful: boolean, comment: string) =>
  sql.begin((tx) => [
    helpful ? tx`update articles set helpful_yes = helpful_yes + 1 where id = ${id}` : tx`update articles set helpful_no = helpful_no + 1 where id = ${id}`,
    tx`insert into feedback (article_id, helpful, comment) values (${id}, ${helpful}, ${comment})`,
  ]);

export type Message = Readonly<{
  id: number;
  name: string;
  email: string;
  subject: string;
  body: string;
  article_id: number | null;
  article_title: string | null;
  article_slug: string | null;
  status: "open" | "done";
  emailed_at: Date | null;
  created_at: Date;
}>;

export const addMessage = async (m: { name: string; email: string; subject: string; body: string; article: string }): Promise<number> => {
  const [row] = await sql<{ id: number }[]>`
    insert into messages (name, email, subject, body, article_id)
    values (${m.name}, ${m.email}, ${m.subject}, ${m.body}, (select id from articles where slug = ${m.article}))
    returning id`;
  return row.id;
};

export type TeamArticle = ArticleCard & Readonly<{ category: string | null }>;

export const teamArticles = () =>
  sql<TeamArticle[]>`select ${cardColumns}, c.name as category from articles a left join categories c on c.id = a.category_id
                     order by a.updated_at desc`;

export const takenSlugs = async (exceptId: number): Promise<ReadonlySet<string>> =>
  new Set(
    (await sql<{ slug: string }[]>`select slug from articles where id <> ${exceptId} union select slug from slug_redirects where article_id <> ${exceptId}`).map(
      (r) => r.slug,
    ),
  );

export const createArticle = async (a: ArticleInput, text: string, author: Viewer): Promise<number> => {
  const published = isPublished(a.status);
  const [row] = await sql<{ id: number }[]>`
    insert into articles (category_id, slug, title, summary, body, body_text, status, visibility, author_id, author_name, published_at, position)
    values (${a.category_id}, ${a.slug}, ${a.title}, ${a.summary}, ${a.body}, ${text}, ${a.status}, ${a.visibility},
            ${author.userId ?? null}, ${author.name}, ${published ? sql`now()` : null},
            coalesce((select max(position) + 1 from articles where category_id is not distinct from ${a.category_id}), 0))
    returning id`;
  return row.id;
};

export const updateArticle = (id: number, a: ArticleInput, text: string, editor: Viewer) =>
  sql.begin(async (tx) => {
    const [old] = await tx<{ slug: string; category_id: number | null }[]>`select slug, category_id from articles where id = ${id} for update`;
    if (!old) return false;
    const renamed = renames(old, a);
    if (renamed) {
      await tx`delete from slug_redirects where slug = ${a.slug}`;
      await tx`insert into slug_redirects (slug, article_id) values (${old.slug}, ${id}) on conflict (slug) do update set article_id = excluded.article_id`;
    }
    const moved = old.category_id !== a.category_id;
    await tx`
      update articles set category_id = ${a.category_id}, slug = ${a.slug}, title = ${a.title}, summary = ${a.summary}, body = ${a.body},
        body_text = ${text}, status = ${a.status}, visibility = ${a.visibility}, author_id = ${editor.userId ?? null}, author_name = ${editor.name},
        published_at = case when ${a.status} = 'published' then coalesce(published_at, now()) else null end,
        position = case when ${moved} then coalesce((select max(position) + 1 from articles where category_id is not distinct from ${a.category_id}), 0) else position end,
        updated_at = now()
      where id = ${id}`;
    return true;
  });

export const deleteArticle = (id: number) => sql`delete from articles where id = ${id}`;

const reorder = (table: "articles" | "categories", ids: readonly number[]) =>
  sql.begin((tx) =>
    ids.map((id, i) =>
      ({
        articles: () => tx`update articles set position = ${i} where id = ${id}`,
        categories: () => tx`update categories set position = ${i} where id = ${id}`,
      })[table](),
    ),
  );

export const reorderArticles = (ids: readonly number[]) => reorder("articles", ids);
export const reorderCategories = (ids: readonly number[]) => reorder("categories", ids);

export const categoryIds = async (): Promise<ReadonlySet<number>> => new Set((await sql<{ id: number }[]>`select id from categories`).map((r) => r.id));

export const categorySlugs = async (exceptId: number): Promise<ReadonlySet<string>> =>
  new Set((await sql<{ slug: string }[]>`select slug from categories where id <> ${exceptId}`).map((r) => r.slug));

export const createCategory = async (c: CategoryInput) =>
  (
    await sql<{ id: number }[]>`insert into categories (slug, name, description, icon, position)
      values (${c.slug}, ${c.name}, ${c.description}, ${c.icon}, coalesce((select max(position) + 1 from categories), 0)) returning id`
  )[0].id;

export const updateCategory = (id: number, c: CategoryInput) =>
  sql`update categories set slug = ${c.slug}, name = ${c.name}, description = ${c.description}, icon = ${c.icon} where id = ${id}`;

export const deleteCategory = (id: number) => sql`delete from categories where id = ${id}`;

export const messages = (status: "open" | "done") =>
  sql<Message[]>`select m.*, a.title as article_title, a.slug as article_slug from messages m left join articles a on a.id = m.article_id
                 where m.status = ${status} order by m.created_at desc limit 200`;

export const message = async (id: number): Promise<Message | undefined> =>
  (await sql<Message[]>`select m.*, a.title as article_title, a.slug as article_slug from messages m left join articles a on a.id = m.article_id where m.id = ${id}`)[0];

export const setMessageStatus = (id: number, status: "open" | "done") => sql`update messages set status = ${status} where id = ${id}`;
export const markEmailed = (id: number) => sql`update messages set emailed_at = now() where id = ${id}`;

export const openMessages = async () => (await sql<{ n: number }[]>`select count(*)::int as n from messages where status = 'open'`)[0].n;

export type Insights = Readonly<{
  views: ReadonlyArray<{ day: string; n: number }>;
  searches: number;
  empty: ReadonlyArray<{ query: string; n: number }>;
  top: ReadonlyArray<{ query: string; n: number; results: number }>;
  articles: ReadonlyArray<{ id: number; slug: string; title: string; views: number; yes: number; no: number }>;
  comments: ReadonlyArray<{ comment: string; helpful: boolean; title: string; slug: string; created_at: Date }>;
  votes: Readonly<{ yes: number; no: number }>;
}>;

export const insights = async (days: number, since: string): Promise<Insights> => {
  const [views, [counts], empty, top, articles, comments, [votes]] = await Promise.all([
    sql<{ day: string; n: number }[]>`select to_char(day, 'YYYY-MM-DD') as day, sum(n)::int as n from article_views where day >= ${since} group by day`,
    sql<{ n: number }[]>`select count(*)::int as n from searches where created_at > now() - make_interval(days => ${days})`,
    sql<{ query: string; n: number }[]>`select query, count(*)::int as n from searches
      where results = 0 and created_at > now() - make_interval(days => ${days}) group by query order by n desc, query limit 12`,
    sql<{ query: string; n: number; results: number }[]>`select query, count(*)::int as n, min(results)::int as results from searches
      where created_at > now() - make_interval(days => ${days}) group by query order by n desc, query limit 12`,
    sql<{ id: number; slug: string; title: string; views: number; yes: number; no: number }[]>`
      select a.id, a.slug, a.title, coalesce(sum(v.n), 0)::int as views, a.helpful_yes as yes, a.helpful_no as no
      from articles a left join article_views v on v.article_id = a.id and v.day >= ${since}
      where a.status = 'published' group by a.id order by views desc, a.id limit 10`,
    sql<{ comment: string; helpful: boolean; title: string; slug: string; created_at: Date }[]>`
      select f.comment, f.helpful, a.title, a.slug, f.created_at from feedback f join articles a on a.id = f.article_id
      where f.comment <> '' order by f.created_at desc limit 8`,
    sql<{ yes: number; no: number }[]>`select count(*) filter (where helpful)::int as yes, count(*) filter (where not helpful)::int as no
      from feedback where created_at > now() - make_interval(days => ${days})`,
  ]);
  return { views, searches: counts.n, empty, top, articles, comments, votes };
};

export type ApiKey = Readonly<{ id: number; label: string; prefix: string; created_by: string; created_at: Date; last_used_at: Date | null; revoked_at: Date | null }>;

export const createKey = async (label: string, by: string): Promise<string> => {
  const key = keyFromBytes(randomBytes(24));
  await sql`insert into api_keys (label, prefix, hash, created_by) values (${label}, ${shownPrefix(key)}, ${hashKey(key)}, ${by})`;
  return key;
};

export const keyFor = async (key: string): Promise<ApiKey | undefined> => {
  const shaped = isKeyShape(key);
  return shaped
    ? (
        await sql<ApiKey[]>`update api_keys set last_used_at = now() where hash = ${hashKey(key)} and revoked_at is null
                            returning id, label, prefix, created_by, created_at, last_used_at, revoked_at`
      )[0]
    : undefined;
};

export const apiKeys = () =>
  sql<ApiKey[]>`select id, label, prefix, created_by, created_at, last_used_at, revoked_at from api_keys order by revoked_at nulls first, id desc limit 100`;

export const revokeKey = async (id: number): Promise<string | undefined> =>
  (await sql<{ label: string }[]>`update api_keys set revoked_at = now() where id = ${id} and revoked_at is null returning label`)[0]?.label;

export const messagesPage = (status: "open" | "done" | undefined, limit: number, offset: number) =>
  sql<Message[]>`select m.*, a.title as article_title, a.slug as article_slug from messages m left join articles a on a.id = m.article_id
                 where ${status ? sql`m.status = ${status}` : sql`true`} order by m.created_at desc, m.id desc limit ${limit + 1} offset ${offset}`;

export type Feedback = Readonly<{ id: number; article_id: number; slug: string; title: string; helpful: boolean; comment: string; created_at: Date }>;

export const feedbackPage = (f: Readonly<{ article_id?: number; helpful?: boolean; comments: boolean }>, limit: number, offset: number) =>
  sql<Feedback[]>`
    select f.id, f.article_id, a.slug, a.title, f.helpful, f.comment, f.created_at from feedback f join articles a on a.id = f.article_id
    where ${f.article_id === undefined ? sql`true` : sql`f.article_id = ${f.article_id}`}
      and ${f.helpful === undefined ? sql`true` : sql`f.helpful = ${f.helpful}`}
      and ${f.comments ? sql`f.comment <> ''` : sql`true`}
    order by f.created_at desc, f.id desc limit ${limit + 1} offset ${offset}`;

export type { Sql };
