//purity:shell
import { randomBytes } from "node:crypto";
import { Inngest } from "inngest";
import pino from "pino";
import { devRoute } from "./input.js";
import { apiMessage, appApiRequest, appApiUrl, isDevStub, methodFor, queueReady, WhiskError, type ApiError } from "./whiskRules.js";

export type { ApiError, Identity } from "./whiskRules.js";

export const env = (name: string, fallback?: string): string => {
  const v = process.env[name] ?? fallback;
  if (v === undefined) throw new Error(`${name} is not set`);
  return v;
};

export const log = pino({ level: process.env.LOG_LEVEL ?? "info", base: { app: process.env.WHISK_APP_NAME } });

const deadline = (ms: number) => AbortSignal.timeout(ms);

export const whiskApi = async <T>(path: string, body?: unknown, method = methodFor(body)): Promise<T> => {
  const local = devStub();
  if (local) return (await devApi(path, body, method)) as T;
  const res = await fetch(appApiUrl(env("WHISK_QUEUE_URL"), path), { ...appApiRequest(env("WHISK_SERVICE_TOKEN"), body, method), signal: deadline(15_000) });
  const json = (await res.json().catch(() => ({}))) as { error?: ApiError };
  if (!res.ok) throw new WhiskError(apiMessage(json.error, res.status), json.error);
  return json as T;
};

export const inngest = new Inngest({
  id: process.env.WHISK_APP_NAME ?? "help-centre",
  eventKey: process.env.WHISK_INNGEST_EVENT_KEY,
  signingKey: process.env.WHISK_INNGEST_SIGNING_KEY,
  baseUrl: process.env.WHISK_INNGEST_URL,
  isDev: process.env.WHISK_DEV === "1",
  logger: log,
});

export const queueAvailable = () => queueReady(process.env.WHISK_QUEUE_URL, process.env.WHISK_SERVICE_TOKEN, process.env.WHISK_ENV);

export const enqueue = async (name: string, data: unknown, dedupeKey?: string): Promise<void> => {
  const res = await fetch(env("WHISK_QUEUE_URL"), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env("WHISK_SERVICE_TOKEN")}` },
    body: JSON.stringify({ name, data, dedupe_key: dedupeKey }),
    signal: deadline(10_000),
  });
  if (!res.ok) throw new Error(`enqueue ${name}: ${res.status} ${await res.text()}`);
};

export const devStub = () => isDevStub(process.env.WHISK_DEV, process.env.WHISK_QUEUE_URL);
const devBase = () => process.env.WHISK_PUBLIC_URL ?? "";

const devApi = async (path: string, body: unknown, method: string): Promise<unknown> => {
  const b = (body ?? {}) as Record<string, unknown>;
  const standIns = {
    upload: () => {
      const id = `up${randomBytes(8).toString("hex")}`;
      return { id, url: `${devBase()}/.dev/storage/${id}`, fields: { key: id } };
    },
    email: () => {
      log.info({ to: b.to, subject: b.subject }, "dev: email not sent");
      return { id: "dev" };
    },
    none: () => {
      throw new WhiskError(`No local stand-in for ${method} ${path}`, { code: "DEV_STUB", message: "Not available locally." });
    },
  };
  return standIns[devRoute(path, method)]();
};
