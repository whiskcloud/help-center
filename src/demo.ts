//purity:shell
import type { Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { sql } from "./db.js";
import { guestIdentity, oneDaySeconds } from "./model.js";
import { seed } from "./seed.js";
import { demoBar } from "./views/demo.js";
import { inngest, log } from "./whisk.js";
import type { Identity } from "./whiskRules.js";

export const on = process.env.DEMO === "1";

const cookie = "guest";

export const guest = (c: Context): Identity | undefined =>
  on ? guestIdentity(getCookie(c, cookie), c.req.header("x-whisk-audience"), c.req.header("x-whisk-request-id")) : undefined;

export const banner = (c: Context) => {
  if (!on) return "";
  return demoBar(!!guest(c));
};

export const routes = (app: Hono) => {
  if (!on) return;
  app.post("/demo/start", (c) => {
    setCookie(c, cookie, "1", { httpOnly: true, secure: true, sameSite: "Lax", path: "/", maxAge: oneDaySeconds });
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
