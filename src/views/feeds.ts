import type { Article, ArticleCard, Settings } from "../model.js";
import type { CategoryWithCount } from "../store.js";

export const markdownCopy = (a: Pick<Article, "title" | "summary" | "body">, url: string) =>
  `# ${a.title}\n\n${a.summary ? `> ${a.summary}\n\n` : ""}${a.body}\n\nSource: ${url}\n`;

export const articleIndex = (cards: readonly ArticleCard[], cats: readonly CategoryWithCount[], origin: string) => {
  const name = new Map(cats.map((x) => [x.id, x.name]));
  return cards
    .filter((a) => a.status === "published")
    .map((a) => ({ slug: a.slug, title: a.title, summary: a.summary, category: a.category_id ? name.get(a.category_id) : null, updated_at: a.updated_at, url: `${origin}/a/${a.slug}`, markdown: `${origin}/a/${a.slug}.md` }));
};

export const robotsTxt = (origin: string) => `User-agent: *\nAllow: /\nDisallow: /team\n\nSitemap: ${origin}/sitemap.xml\n`;

export const sitemap = (cats: readonly CategoryWithCount[], articles: readonly Article[], o: string) => {
  const urls = [
    `<url><loc>${o}/</loc></url>`,
    ...cats.filter((x) => x.articles > 0).map((x) => `<url><loc>${o}/c/${x.slug}</loc></url>`),
    ...articles.map((a) => `<url><loc>${o}/a/${a.slug}</loc><lastmod>${new Date(a.updated_at).toISOString().slice(0, 10)}</lastmod></url>`),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
};

export const llmsTxt = (s: Settings, cats: readonly CategoryWithCount[], articles: readonly Article[], o: string) => {
  const sections = cats
    .filter((x) => x.articles > 0)
    .map((x) => [`## ${x.name}`, "", ...articles.filter((a) => a.category_id === x.id).map((a) => `- [${a.title}](${o}/a/${a.slug}.md)${a.summary ? `: ${a.summary}` : ""}`)].join("\n"));
  return [`# ${s.site_name}`, "", `> Help articles. Every article is also at /a/<slug>.md as Markdown, all of them at ${o}/llms-full.txt, and search at ${o}/api/search?q=…`, "", ...sections, ""].join("\n");
};

export const llmsFullTxt = (s: Settings, articles: readonly Article[], o: string) =>
  [`# ${s.site_name}`, "", ...articles.map((a) => markdownCopy(a, `${o}/a/${a.slug}`))].join("\n---\n\n");
