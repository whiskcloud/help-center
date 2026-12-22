//purity:shell
import type { Sql, TransactionSql } from "postgres";
import { plant, type Planter } from "./seedData.js";

const planter = (tx: TransactionSql): Planter => ({
  settings: () => tx`update settings set site_name = 'Summit Supply', greeting = 'How can we help?', contact_on = true where id = 1`,
  category: async (c, position) =>
    (await tx<{ id: number }[]>`insert into categories (slug, name, description, icon, position)
      values (${c.slug}, ${c.name}, ${c.description}, ${c.icon}, ${position}) returning id`)[0].id,
  article: (category, a, row, position) =>
    tx`insert into articles (category_id, slug, title, summary, body, body_text, status, visibility, position, author_name,
               views, helpful_yes, helpful_no, created_at, updated_at, published_at)
      values (${category}, ${a.slug}, ${a.title}, ${a.summary}, ${a.body}, ${row.text}, 'published', ${row.visibility}, ${position},
              'Summit Supply', ${row.views}, ${row.yes}, ${row.no},
              now() - make_interval(days => ${row.createdDays}), now() - make_interval(days => ${row.updatedDays}), now() - make_interval(days => ${row.createdDays}))`,
  views: () => tx`insert into article_views (article_id, day, n)
    select a.id, (current_date - d)::date,
           greatest(0, round(a.views / 30.0 * (case when extract(isodow from current_date - d) in (6, 7) then 0.45 else 1.2 end) * (0.75 + ((a.id * 7 + d * 13) % 10) / 20.0)))::int
    from articles a, generate_series(0, 29) d`,
  votes: () => tx`insert into feedback (article_id, helpful, created_at)
    select a.id, g <= a.helpful_yes, now() - make_interval(hours => (a.id * 31 + g * 53) % 720)
    from articles a, generate_series(1, a.helpful_yes + a.helpful_no) g`,
  search: ([q, results, count]) =>
    tx`insert into searches (query, results, created_at)
      select ${q}, ${results}, now() - make_interval(hours => (g * 17) % 700) from generate_series(1, ${count}) g`,
  comment: ([slug, helpful, comment]) =>
    tx`insert into feedback (article_id, helpful, comment, created_at) select id, ${helpful}, ${comment}, now() - interval '2 days' from articles where slug = ${slug}`,
  message: (m) => tx`insert into messages (name, email, subject, body, article_id, created_at)
    values (${m.name}, ${m.email}, ${m.subject}, ${m.body}, (select id from articles where slug = ${m.article}), now() - make_interval(hours => ${m.hoursAgo}))`,
});

export const seed = async (sql: Sql, opts: { activity?: boolean } = {}): Promise<boolean> => {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from categories`;
  if (n) return false;
  await sql.begin(async (tx) => {
    await plant(planter(tx), opts.activity);
  });
  return true;
};
