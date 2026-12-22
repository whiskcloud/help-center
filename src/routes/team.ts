import type { Hono } from "hono";
import { html } from "hono/html";
import { createArticle, updateArticle } from "../actions.js";
import { notFound, redirect, signIn, type Answer, type On, type PageAnswer, type PageHandler, type PageRequest } from "../answers.js";
import { keyLabel, sinceDay } from "../apirules.js";
import { chosenStatus, moveDirection, rowId, shownMessages, uploadRequest } from "../input.js";
import {
  checkArticle, checkCategory, checkSettings, createdNotice, dailySeries, dayIn, dayLabel, move, relativeTime, teamList, uniqueSlug, updatedNotice, type ArticleInput, type Settings,
} from "../model.js";
import type { Io } from "../ports.js";
import { categoryIcons } from "../views/icons.js";
import type { Html } from "../views/layout.js";
import { message } from "../views/public.js";
import * as views from "../views/team.js";
import { landing } from "../views/demo.js";

const flashes: Readonly<Record<string, string>> = {
  saved: "Saved",
  published: "Published",
  created: "Created",
  deleted: "Deleted",
  key_off: "Key turned off",
  done: "Marked done",
  reopened: "Reopened",
};
const flash = (req: PageRequest) => flashes[req.query("ok") ?? ""];
const idOf = (req: PageRequest) => rowId(req.param("id"));

const page = (io: Io, section: views.Section, title: string, body: Html, status?: 200 | 400): Promise<PageAnswer> =>
  io.store.openMessages().then((open) => ({ title, body: html`${views.teamNav(section, open)}${body}`, opts: { noindex: true, status } }));

const relative = (io: Io) => (d: Date) => relativeTime(d, io.nowMs(), io.showDate);

type Editing = Omit<Parameters<typeof views.editor>[0], "uploads" | "editorJs">;
const editor = (io: Io, o: Editing) => views.editor({ ...o, uploads: io.demo.mayUpload, editorJs: io.assets.editor });

const articles: PageHandler = (io, req) =>
  io.store.teamArticles().then((all) => {
    const shown = teamList(all, req.query("filter"), req.query("q"));
    return page(io, "articles", "Articles", views.articles({ ...shown, ok: flash(req), when: relative(io) }));
  });

const newArticle: PageHandler = (io, req) => {
  const title = (req.query("title") ?? "").slice(0, 160);
  return io.store.categories(req.v).then((cats) => {
    const v = { title, slug: "", summary: "", body: "", category_id: cats[0]?.id ?? null, visibility: "public" as const, status: "draft" as const };
    return page(io, "articles", "New article", editor(io, { v, cats, errors: {} }));
  });
};

const addArticle: PageHandler = (io, req) =>
  io.all([req.form(), io.store.categoryIds(), io.store.categories(req.v)]).then(([f, ids, cats]) => {
    const checked = checkArticle(f, ids);
    if (!checked.ok) return page(io, "articles", "New article", editor(io, { v: checked.value, cats, errors: checked.errors }), 400);
    return io.store.takenSlugs(0).then((taken) => {
      const a = { ...checked.value, slug: uniqueSlug(checked.value.slug, taken) };
      return createArticle(io, a, req.v).then((id) => redirect(`/team/articles/${id}?ok=${createdNotice(a.status)}`, 303));
    });
  });

const editArticle: PageHandler = (io, req) =>
  io.all([io.store.articleById(idOf(req)), io.store.categories(req.v)]).then(([a, cats]): Answer | Promise<Answer> => {
    if (!a) return notFound();
    return page(io, "articles", a.title, editor(io, { a, v: a, cats, errors: {}, ok: flash(req) }));
  });

const saveArticle: PageHandler = (io, req) => {
  const id = idOf(req);
  return io.all([io.store.articleById(id), req.form(), io.store.categoryIds(), io.store.categories(req.v)]).then(([a, f, ids, cats]): Answer | Promise<Answer> => {
    if (!a) return notFound();
    const checked = checkArticle(f, ids);
    if (!checked.ok) return page(io, "articles", a.title, editor(io, { a, v: checked.value, cats, errors: checked.errors }), 400);
    return io.store.takenSlugs(id).then((taken) => {
      const next: ArticleInput = { ...checked.value, slug: uniqueSlug(checked.value.slug, taken) };
      return updateArticle(io, id, next, req.v).then(() => redirect(`/team/articles/${id}?ok=${updatedNotice(a.status, next.status)}`, 303));
    });
  });
};

const deleteArticle: PageHandler = (io, req) => io.store.deleteArticle(idOf(req)).then(() => redirect("/team/articles?ok=deleted", 303));

const refusal = (status: 400 | 403 | 502, code: string, text: string, fix: string): Answer => ({ json: { error: { code, message: text, fix } }, status });

const upload: PageHandler = (io, req) => {
  if (!io.demo.mayUpload) return refusal(403, "DEMO_NO_UPLOADS", "The demo doesn't take uploads.", "Deploy your own copy to add images.");
  return req.form().then((f): Answer | Promise<Answer> => {
    const wanted = uploadRequest(f);
    if (!wanted) return refusal(400, "NOT_AN_IMAGE", "Only images can be added here.", "Choose a PNG, JPEG, WebP, GIF or SVG file.");
    return io
      .whiskApi<{ id: string; url: string; fields: Record<string, string> }>("/uploads", { ...wanted, max_bytes: 20 * 1024 * 1024, visibility: "public" })
      .then((up): Answer => ({ json: { id: up.id, url: up.url, fields: up.fields } }))
      .catch((err: unknown) => {
        io.log.error({ err: String(err) }, "upload not authorized");
        return refusal(502, "UPLOAD_FAILED", "The upload couldn't start.", "Try again in a moment.");
      });
  });
};

const categoriesPage = (io: Io, req: PageRequest, extra: { errors?: Record<string, string>; status?: 200 | 400; editing?: number } = {}) =>
  io.store.categories(req.v).then((cats) => page(io, "categories", "Categories", views.categories({ cats, errors: extra.errors ?? {}, ok: flash(req), editing: extra.editing }), extra.status));

const categories: PageHandler = (io, req) => categoriesPage(io, req);

const addCategory: PageHandler = (io, req) =>
  req.form().then((f): Answer | Promise<Answer> => {
    const checked = checkCategory(f, categoryIcons);
    if (!checked.ok) return categoriesPage(io, req, { errors: checked.errors, status: 400 });
    return io.store
      .categorySlugs(0)
      .then((taken) => io.store.createCategory({ ...checked.value, slug: uniqueSlug(checked.value.slug, taken) }))
      .then(() => redirect("/team/categories?ok=created", 303));
  });

const saveCategory: PageHandler = (io, req) => {
  const id = idOf(req);
  return req.form().then((f): Answer | Promise<Answer> => {
    const checked = checkCategory(f, categoryIcons);
    if (!checked.ok) return categoriesPage(io, req, { errors: checked.errors, status: 400, editing: id });
    return io.store
      .categorySlugs(id)
      .then((taken) => io.store.updateCategory(id, { ...checked.value, slug: uniqueSlug(checked.value.slug, taken) }))
      .then(() => redirect("/team/categories?ok=saved", 303));
  });
};

const moveCategory: PageHandler = (io, req) =>
  req.form().then((f) =>
    io.store
      .categories(req.v)
      .then((cats) => io.store.reorderCategories(move(cats.map((x) => x.id), idOf(req), moveDirection(f.dir))))
      .then(() => redirect("/team/categories", 303)),
  );

const deleteCategory: PageHandler = (io, req) => io.store.deleteCategory(idOf(req)).then(() => redirect("/team/categories?ok=deleted", 303));

const messages: PageHandler = (io, req) => {
  const status = shownMessages(req.query("status"));
  return io.all([io.store.messages(status), io.store.openMessages()]).then(([list, open]) => page(io, "messages", "Messages", views.messages({ list, status, open, when: relative(io) })));
};

const oneMessage: PageHandler = (io, req) =>
  io.store.message(idOf(req)).then((m): Answer | Promise<Answer> => (m ? page(io, "messages", m.subject || m.name, views.messageView(m, relative(io))) : notFound()));

export const afterMarking = (status: "open" | "done", id: number) => (status === "done" ? "/team/messages?ok=done" : `/team/messages/${id}`);

const markMessage: PageHandler = (io, req) =>
  req.form().then((f) => {
    const status = chosenStatus(f.status);
    return io.store.setMessageStatus(idOf(req), status).then(() => redirect(afterMarking(status, idOf(req)), 303));
  });

const insights: PageHandler = (io) => {
  const days = 30;
  const today = dayIn(io.now(), io.timeZone);
  return io.all([io.store.insights(days, sinceDay(today, days)), io.store.openMessages()]).then(([i, open]) =>
    page(io, "insights", "Insights", views.insights({ i: { ...i, views: dailySeries(i.views, days, today) }, open, when: dayLabel, ago: relative(io) })),
  );
};

const keysPanel = (io: Io, req: PageRequest, extra: { created?: string; error?: string } = {}): Promise<views.KeysPanel> =>
  io.store
    .apiKeys()
    .catch((err: unknown) => {
      io.log.error({ err: String(err) }, "api keys not read");
      return undefined;
    })
    .then((list) => ({ list, base: req.origin, created: extra.created, error: extra.error, when: relative(io) }));

const settingsPage = (io: Io, req: PageRequest, keys: views.KeysPanel, status?: 200 | 400) =>
  io.store.settings().then((s) => page(io, "settings", "Settings", views.settings({ s, errors: {}, ok: flash(req), uploads: io.demo.mayUpload, keys }), status));

const settings: PageHandler = (io, req) => keysPanel(io, req).then((keys) => settingsPage(io, req, keys));

const addKey: PageHandler = (io, req) =>
  req.form().then((f) => {
    const label = keyLabel(f.label);
    if (!label) return keysPanel(io, req, { error: "Give the key a name, like the script or tool that will use it." }).then((keys) => settingsPage(io, req, keys, 400));
    return io.store.createKey(label, req.v.name).then((key) => {
      io.log.info({ key: label, by: req.v.name }, "api key made");
      return keysPanel(io, req, { created: key }).then((keys) => settingsPage(io, req, keys));
    });
  });

const revokeKey: PageHandler = (io, req) =>
  io.store.revokeKey(idOf(req)).then((label) => {
    if (label) io.log.info({ key: label, by: req.v.name }, "api key turned off");
    return redirect("/team/settings?ok=key_off#api", 303);
  });

export const settingsToSave = (demo: boolean, wanted: Settings, current: Settings): Settings => (demo ? { ...wanted, contact_email: "", logo_id: current.logo_id } : wanted);

const saveSettings: PageHandler = (io, req) =>
  io.store.settings().then((current) =>
    req.form().then((f): Answer | Promise<Answer> => {
      const checked = checkSettings(f, current);
      if (!checked.ok)
        return keysPanel(io, req).then((keys) => page(io, "settings", "Settings", views.settings({ s: checked.value, errors: checked.errors, uploads: io.demo.mayUpload, keys }), 400));
      return io.store.saveSettings(settingsToSave(io.demo.on, checked.value, current)).then(() => redirect("/team/settings?ok=saved", 303));
    }),
  );

export const teamGate = (req: Pick<PageRequest, "v" | "path">, demo: boolean): Answer | undefined => {
  if (req.v.editor) return undefined;
  if (demo) return { title: "Look around", body: landing(), opts: { noindex: true } };
  if (!req.v.team) return signIn(req.path);
  return { title: "Not allowed", body: message("Editing is for the help-editors group"), opts: { status: 403, noindex: true } };
};

export const teamRoutes = (app: Hono, on: On, demo: boolean) => {
  const gate = on.guard((req) => teamGate(req, demo));
  app.use("/team", gate);
  app.use("/team/*", gate);

  app.get("/team", on.page(() => redirect("/team/articles")));
  app.get("/team/articles", on.page(articles));
  app.get("/team/articles/new", on.page(newArticle));
  app.post("/team/articles", on.page(addArticle));
  app.get("/team/articles/:id", on.page(editArticle));
  app.post("/team/articles/:id", on.page(saveArticle));
  app.post("/team/articles/:id/delete", on.page(deleteArticle));
  app.post("/team/uploads", on.page(upload));
  app.get("/team/categories", on.page(categories));
  app.post("/team/categories", on.page(addCategory));
  app.post("/team/categories/:id", on.page(saveCategory));
  app.post("/team/categories/:id/move", on.page(moveCategory));
  app.post("/team/categories/:id/delete", on.page(deleteCategory));
  app.get("/team/messages", on.page(messages));
  app.get("/team/messages/:id", on.page(oneMessage));
  app.post("/team/messages/:id/status", on.page(markMessage));
  app.get("/team/insights", on.page(insights));
  app.get("/team/settings", on.page(settings));
  app.post("/team/settings/keys", on.page(addKey));
  app.post("/team/settings/keys/:id/revoke", on.page(revokeKey));
  app.post("/team/settings", on.page(saveSettings));
};
