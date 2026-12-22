//purity:shell
import type { Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { html } from "hono/html";
import { sql } from "./db.js";
import { guestIdentity } from "./model.js";
import { seed } from "./seed.js";
import { icon } from "./views/icons.js";
import { inngest, log, type Identity } from "./whisk.js";

export const on = process.env.DEMO === "1";

const cookie = "guest";

export const guest = (c: Context): Identity | undefined =>
  on ? guestIdentity(getCookie(c, cookie), c.req.header("x-whisk-audience"), c.req.header("x-whisk-request-id")) : undefined;

export const banner = (c: Context) => {
  if (!on) return "";
  const isGuest = !!guest(c);
  return html`<div class="demo-bar"><div class="wrap spread">
    <span>${icon("sparkle", 16)} <b>Demo</b> <span class="muted">Resets every night</span></span>
    ${isGuest
      ? html`<span class="row"><span class="badge">Guest editor</span><a class="btn small ghost" href="/demo/leave">Leave demo</a></span>`
      : html`<form method="post" action="/demo/start" data-post><button class="btn small primary" type="submit">${icon("eye", 16)} Look around</button></form>`}
  </div></div>`;
};

export const landing = () => html`
<div class="wrap narrow done-page">
  <span class="done-mark">${icon("edit", 28)}</span>
  <h1>Edit this help center</h1>
  <p class="lead">Write articles, see what people search for, answer messages.</p>
  <form method="post" action="/demo/start" data-post><button class="btn primary big" type="submit">${icon("eye")} Look around</button></form>
</div>`;

export const routes = (app: Hono) => {
  if (!on) return;
  app.post("/demo/start", (c) => {
    setCookie(c, cookie, "1", { httpOnly: true, secure: true, sameSite: "Lax", path: "/", maxAge: 60 * 60 * 24 });
    return c.redirect("/team", 303);
  });
  app.get("/demo/leave", (c) => {
    deleteCookie(c, cookie, { path: "/", secure: true });
    return c.redirect("/", 303);
  });
};

export const mayEmail = !on;
export const mayUpload = !on;

export const reset = async () => {
  await sql.begin(async (tx) => {
    await tx`truncate articles, categories, slug_redirects, article_views, feedback, searches, messages, api_keys restart identity cascade`;
    await tx`update settings set site_name = default, greeting = default, accent = default, logo_id = null, contact_email = '', contact_on = true where id = 1`;
  });
  await seed(sql, { activity: true });
  log.info("demo reset to the sample help center");
};

const resetStep = "reset";

export const functions = on
  ? [
      inngest.createFunction(
        { id: "demo-reset", triggers: [{ cron: "TZ=America/New_York 0 3 * * *" }], retries: 2 },
        async ({ step }) => {
          await step.run(resetStep, reset);
        },
      ),
    ]
  : [];
