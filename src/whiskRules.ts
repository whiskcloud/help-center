export type Identity = Readonly<{
  audience: "anonymous" | "team" | "customer" | "service";
  userId?: string;
  email?: string;
  name?: string;
  groups: readonly string[];
  roles: readonly string[];
  requestId: string;
}>;

const list = (v: string | undefined) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export const identity = (h: (name: string) => string | undefined): Identity => ({
  audience: (h("x-whisk-audience") as Identity["audience"]) ?? "anonymous",
  userId: h("x-whisk-user-id"),
  email: h("x-whisk-email"),
  name: h("x-whisk-name"),
  groups: list(h("x-whisk-groups")),
  roles: list(h("x-whisk-roles")),
  requestId: h("x-whisk-request-id") ?? "",
});

export type ApiError = { code: string; message: string; fix?: string };

export class WhiskError extends Error {
  constructor(
    message: string,
    readonly api: ApiError | undefined,
  ) {
    super(message);
  }
}

export const appApiUrl = (queueUrl: string, path: string) => queueUrl.replace(/\/events$/, "") + path;

export const methodFor = (body: unknown) => (body === undefined ? "GET" : "POST");

export const appApiRequest = (token: string, body: unknown, method: string) => ({
  method,
  headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const apiMessage = (error: ApiError | undefined, status: number) => error?.message ?? `Whisk API ${status}`;

export const queueReady = (url: string | undefined, token: string | undefined, env: string | undefined) => !!url && !!token && !(env ?? "").startsWith("preview:");

export const isDevStub = (dev: string | undefined, queueUrl: string | undefined) => dev === "1" && !queueUrl;
