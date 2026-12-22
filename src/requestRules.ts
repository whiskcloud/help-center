import { notFound, type Answer } from "./answers.js";
import { isApiPath, wantsJsonError } from "./input.js";

export const missing = (path: string): Answer =>
  isApiPath(path)
    ? { json: { error: { code: "NOT_FOUND", message: "There is no such API endpoint.", fix: "GET /api/v1 lists the endpoints; /llms.txt says what this site offers." } }, status: 404 }
    : notFound();

export const refOf = (requestId: string) => requestId.replace(/[^A-Za-z0-9_-]/g, "") || "none";

export const crashed = (path: string, accept: string | undefined, ref: string): Answer =>
  wantsJsonError(path, accept) ? { json: { error: { code: "INTERNAL", message: "Something went wrong.", fix: `Try again. If it keeps happening, quote ${ref}.` } }, status: 500 } : { crash: ref };

export const stopGraceMs = (grace: string | undefined) => (Number(grace ?? 28) - 2) * 1000;
