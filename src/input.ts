export const rowId = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : 0;
};

export const votedArticleId = (v: unknown) => {
  const id = Number(v);
  return Number.isInteger(id) && id > 0 ? id : 0;
};

export const voteFrom = (f: Readonly<Record<string, unknown>>) => ({
  helpful: f.helpful === "yes" || f.helpful === true,
  comment: typeof f.comment === "string" ? f.comment.trim().slice(0, 1000) : "",
});

export const wantsLog = (query: string, flag: string | undefined) => query !== "" && flag === "1";

export const originOf = (host: string, forwardedProto: string | undefined) => {
  const proto = forwardedProto ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
};

export const isJsonType = (contentType: string) => contentType.includes("application/json");

export const wantsJsonError = (path: string, accept: string | undefined) => path.startsWith("/api/") || (accept?.includes("application/json") ?? false);

export const isApiPath = (path: string) => path.startsWith("/api/");

export const uploadRequest = (f: Readonly<Record<string, unknown>>) => {
  const type = typeof f.content_type === "string" ? f.content_type : "";
  if (!/^image\/(png|jpeg|webp|gif|avif|heic|svg\+xml)$/.test(type)) return undefined;
  const filename = (typeof f.filename === "string" ? f.filename : "image").replace(/[^\w.\- ]/g, "").slice(0, 100) || "image";
  return { filename, content_type: type };
};

export const moveDirection = (v: unknown) => (v === "down" ? "down" : "up");

export const shownMessages = (v: string | undefined) => (v === "done" ? "done" : "open");

export const chosenStatus = (v: unknown) => (v === "open" ? "open" : "done");

export const devRoute = (path: string, method: string) => (path === "/uploads" && method === "POST" ? "upload" : path === "/email/send" ? "email" : "none");

export const asFile = (v: unknown): File | undefined => (v instanceof File ? v : undefined);
