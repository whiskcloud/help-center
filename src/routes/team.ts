//purity:shell
import type { Context, Hono } from "hono";
import { html } from "hono/html";
import { keyLabel, sinceDay } from "../apirules.js";
import * as demo from "../demo.js";
import { render as markdown } from "../markdown.js";
import { chosenStatus, moveDirection, shownMessages, uploadRequest } from "../input.js";
import {
  checkArticle, checkCategory, checkSettings, createdNotice, dailySeries, dayIn, dayLabel, move, relativeTime, teamList, uniqueSlug, updatedNotice, type ArticleInput,
} from "../model.js";
import * as store from "../store.js";
import { categoryIcons } from "../views/icons.js";
import type { Html } from "../views/layout.js";
import { message } from "../views/public.js";
import * as views from "../views/team.js";
import { log, whiskApi } from "../whisk.js";
import { assets, form, idParam, notFound, origin, render, showDate, timeZone, viewer } from "../web.js";

const flashes: Readonly<Record<string, string>> = {
  saved: "Saved",
  published: "Published",
  created: "Created",
  deleted: "Deleted",
  key_off: "Key turned off",
  done: "Marked done",
  reopened: "Reopened",
};
const flash = (c: Context) => flashes[c.req.query("ok") ?? ""];

const page = async (c: Context, section: views.Section, title: string, body: Html, status?: 200 | 400) =>
  render(c, title, html`${views.teamNav(section, await store.openMessages())}${body}`, { noindex: true, status });

const relative = (d: Date) => relativeTime(d, Date.now(), showDate);

export const teamRoutes = (app: Hono) => {
  app.use("/team", gate);
  app.use("/team/*", gate);

  app.get("/team", (c) => c.redirect("/team/articles"));

  app.get("/team/articles", async (c) => {
    const all = await store.teamArticles();
    const shown = teamList(all, c.req.query("filter"), c.req.query("q"));
    return page(c, "articles", "Articles", views.articles({ ...shown, ok: flash(c), when: relative }));
  });

  app.get("/team/articles/new", async (c) => {
    const title = (c.req.query("title") ?? "").slice(0, 160);
    const cats = await store.categories(viewer(c));
    return page(
      c,
      "articles",
      "New article",
      views.editor({ v: { title, slug: "", summary: "", body: "", category_id: cats[0]?.id ?? null, visibility: "public", status: "draft" }, cats, errors: {}, uploads: demo.mayUpload, editorJs: assets.editor }),
    );
  });

  app.post("/team/articles", async (c) => {
    const [f, ids, cats] = await Promise.all([form(c), store.categoryIds(), store.categories(viewer(c))]);
    const checked = checkArticle(f, ids);
    if (!checked.ok) return page(c, "articles", "New article", views.editor({ v: checked.value, cats, errors: checked.errors, uploads: demo.mayUpload, editorJs: assets.editor }), 400);
    const a = { ...checked.value, slug: uniqueSlug(checked.value.slug, await store.takenSlugs(0)) };
    const id = await store.createArticle(a, markdown(a.body).text, viewer(c));
    return c.redirect(`/team/articles/${id}?ok=${createdNotice(a.status)}`, 303);
  });

  app.get("/team/articles/:id", async (c) => {
    const [a, cats] = await Promise.all([store.articleById(idParam(c)), store.categories(viewer(c))]);
    if (!a) return notFound(c);
    return page(c, "articles", a.title, views.editor({ a, v: a, cats, errors: {}, ok: flash(c), uploads: demo.mayUpload, editorJs: assets.editor }));
  });

  app.post("/team/articles/:id", async (c) => {
    const id = idParam(c);
    const [a, f, ids, cats] = await Promise.all([store.articleById(id), form(c), store.categoryIds(), store.categories(viewer(c))]);
    if (!a) return notFound(c);
    const checked = checkArticle(f, ids);
    if (!checked.ok) return page(c, "articles", a.title, views.editor({ a, v: checked.value, cats, errors: checked.errors, uploads: demo.mayUpload, editorJs: assets.editor }), 400);
    const next: ArticleInput = { ...checked.value, slug: uniqueSlug(checked.value.slug, await store.takenSlugs(id)) };
    await store.updateArticle(id, next, markdown(next.body).text, viewer(c));
    return c.redirect(`/team/articles/${id}?ok=${updatedNotice(a.status, next.status)}`, 303);
  });

  app.post("/team/articles/:id/delete", async (c) => {
    await store.deleteArticle(idParam(c));
    return c.redirect("/team/articles?ok=deleted", 303);
  });

  app.post("/team/uploads", async (c) => {
    if (!demo.mayUpload) return c.json({ error: { code: "DEMO_NO_UPLOADS", message: "The demo doesn't take uploads.", fix: "Deploy your own copy to add images." } }, 403);
    const f = await form(c);
    const wanted = uploadRequest(f);
    if (!wanted) return c.json({ error: { code: "NOT_AN_IMAGE", message: "Only images can be added here.", fix: "Choose a PNG, JPEG, WebP, GIF or SVG file." } }, 400);
    try {
      const up = await whiskApi<{ id: string; url: string; fields: Record<string, string> }>("/uploads", { ...wanted, max_bytes: 20 * 1024 * 1024, visibility: "public" });
      return c.json({ id: up.id, url: up.url, fields: up.fields });
    } catch (err) {
      log.error({ err: String(err) }, "upload not authorized");
      return c.json({ error: { code: "UPLOAD_FAILED", message: "The upload couldn't start.", fix: "Try again in a moment." } }, 502);
    }
  });

  const categoriesPage = async (c: Context, extra: { errors?: Record<string, string>; status?: 200 | 400; editing?: number } = {}) =>
    page(c, "categories", "Categories", views.categories({ cats: await store.categories(viewer(c)), errors: extra.errors ?? {}, ok: flash(c), editing: extra.editing }), extra.status);

  app.get("/team/categories", (c) => categoriesPage(c));

  app.post("/team/categories", async (c) => {
    const checked = checkCategory(await form(c), categoryIcons);
    if (!checked.ok) return categoriesPage(c, { errors: checked.errors, status: 400 });
    await store.createCategory({ ...checked.value, slug: uniqueSlug(checked.value.slug, await store.categorySlugs(0)) });
    return c.redirect("/team/categories?ok=created", 303);
  });

  app.post("/team/categories/:id", async (c) => {
    const id = idParam(c);
    const checked = checkCategory(await form(c), categoryIcons);
    if (!checked.ok) return categoriesPage(c, { errors: checked.errors, status: 400, editing: id });
    await store.updateCategory(id, { ...checked.value, slug: uniqueSlug(checked.value.slug, await store.categorySlugs(id)) });
    return c.redirect("/team/categories?ok=saved", 303);
  });

  app.post("/team/categories/:id/move", async (c) => {
    const f = await form(c);
    const ids = (await store.categories(viewer(c))).map((x) => x.id);
    await store.reorderCategories(move(ids, idParam(c), moveDirection(f.dir)));
    return c.redirect("/team/categories", 303);
  });

  app.post("/team/categories/:id/delete", async (c) => {
    await store.deleteCategory(idParam(c));
    return c.redirect("/team/categories?ok=deleted", 303);
  });

  app.get("/team/messages", async (c) => {
    const status = shownMessages(c.req.query("status"));
    const [list, open] = await Promise.all([store.messages(status), store.openMessages()]);
    return page(c, "messages", "Messages", views.messages({ list, status, open, when: relative }));
  });

  app.get("/team/messages/:id", async (c) => {
    const m = await store.message(idParam(c));
    if (!m) return notFound(c);
    return page(c, "messages", m.subject || m.name, views.messageView(m, relative));
  });

  app.post("/team/messages/:id/status", async (c) => {
    const f = await form(c);
    const status = chosenStatus(f.status);
    await store.setMessageStatus(idParam(c), status);
    const next = { done: "/team/messages?ok=done", open: `/team/messages/${idParam(c)}` };
    return c.redirect(next[status], 303);
  });

  app.get("/team/insights", async (c) => {
    const days = 30;
    const today = dayIn(new Date(), timeZone);
    const [i, open] = await Promise.all([store.insights(days, sinceDay(today, days)), store.openMessages()]);
    return page(c, "insights", "Insights", views.insights({ i: { ...i, views: dailySeries(i.views, days, today) }, open, when: dayLabel, ago: relative }));
  });

  const keysPanel = async (c: Context, extra: { created?: string; error?: string } = {}): Promise<views.KeysPanel> => {
    const list = await store.apiKeys().catch((err) => {
      log.error({ err: String(err) }, "api keys not read");
      return undefined;
    });
    return { list, base: origin(c), created: extra.created, error: extra.error, when: relative };
  };

  const settingsPage = async (c: Context, keys: views.KeysPanel, status?: 200 | 400) =>
    page(c, "settings", "Settings", views.settings({ s: await store.settings(), errors: {}, ok: flash(c), uploads: demo.mayUpload, keys }), status);

  app.get("/team/settings", async (c) => settingsPage(c, await keysPanel(c)));

  app.post("/team/settings/keys", async (c) => {
    const label = keyLabel((await form(c)).label);
    if (!label) return settingsPage(c, await keysPanel(c, { error: "Give the key a name, like the script or tool that will use it." }), 400);
    const key = await store.createKey(label, viewer(c).name);
    log.info({ key: label, by: viewer(c).name }, "api key made");
    return settingsPage(c, await keysPanel(c, { created: key }));
  });

  app.post("/team/settings/keys/:id/revoke", async (c) => {
    const label = await store.revokeKey(idParam(c));
    if (label) log.info({ key: label, by: viewer(c).name }, "api key turned off");
    return c.redirect("/team/settings?ok=key_off#api", 303);
  });

  app.post("/team/settings", async (c) => {
    const current = await store.settings();
    const checked = checkSettings(await form(c), current);
    if (!checked.ok) return page(c, "settings", "Settings", views.settings({ s: checked.value, errors: checked.errors, uploads: demo.mayUpload, keys: await keysPanel(c) }), 400);
    await store.saveSettings(demo.on ? { ...checked.value, contact_email: "", logo_id: current.logo_id } : checked.value);
    return c.redirect("/team/settings?ok=saved", 303);
  });
};

const gate = async (c: Context, next: () => Promise<void>) => {
  const v = viewer(c);
  if (v.editor) return next();
  if (demo.on) return render(c, "Look around", demo.landing(), { noindex: true });
  if (!v.team) return c.redirect(`/.whisk/login?return=${encodeURIComponent(c.req.path)}`);
  return render(c, "Not allowed", message("Editing is for the help-editors group"), { status: 403, noindex: true });
};
