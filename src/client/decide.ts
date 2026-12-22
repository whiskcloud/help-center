import { calloutKinds, type CalloutKind } from "../richtext.js";

export type Challenge = Readonly<{ algorithm: string; challenge: string; salt: string; signature: string; maxnumber: number }>;

export const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

export const batch = (start: number, max: number) => Array.from({ length: Math.min(1000, max - start + 1) }, (_, i) => start + i);

export const solutionOf = (ch: Challenge, numbers: readonly number[], hashes: readonly string[]): string | undefined => {
  const i = hashes.indexOf(ch.challenge);
  return i < 0 ? undefined : btoa(JSON.stringify({ algorithm: ch.algorithm, challenge: ch.challenge, number: numbers[i], salt: ch.salt, signature: ch.signature }));
};

export const mayBeChallenge = (ok: boolean, contentType: string | null) => !ok && (contentType ?? "").includes("json");

type Refusal = Readonly<{ error?: { code?: string; details?: { challenge?: Challenge } } }> | null | undefined;

export const challengeIn = (body: Refusal): Challenge | undefined => (body?.error?.code === "CHALLENGE_REQUIRED" ? body.error.details?.challenge : undefined);

export const isHtml = (contentType: string | null) => (contentType ?? "").includes("text/html");

type Press = Readonly<{ key: string; metaKey: boolean; ctrlKey: boolean }>;

export const isShortcut = (e: Press, letter: string) => (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === letter;

export const focusesSearch = (e: Press, typing: boolean, editing: boolean) => (e.key === "/" && !typing) || (e.key === "k" && (e.metaKey || e.ctrlKey) && !editing);

export type SearchKey = "next" | "previous" | "close" | "open" | "none";

export const searchKey = (key: string, active: number): SearchKey =>
  key === "ArrowDown" ? "next" : key === "ArrowUp" ? "previous" : key === "Escape" ? "close" : key === "Enter" && active >= 0 ? "open" : "none";

export const wrapIndex = (i: number, count: number) => (count ? (i + count) % count : -1);

export const isQuery = (value: string, q: string) => value.trim() === q;

export const isNewQuery = (q: string, logged: string | null) => q !== "" && q !== logged;

export const saidYes = (helpful: string | undefined) => helpful === "yes";

export const isDirty = (flag: string | undefined) => flag === "1";

export const savesForm = (e: Press, attached: boolean) => isShortcut(e, "s") && attached;

export const losesWork = (dirty: string | undefined, attached: boolean) => isDirty(dirty) && attached;

export const keepsStatus = (published: boolean) => `button[name=status][value=${published ? "published" : "draft"}]`;

export const grownHeight = (scrollHeight: number) => `${Math.max(420, scrollHeight + 4)}px`;

export const slugOf = (t: string) =>
  t
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

export const linkKey = (key: string): "apply" | "cancel" | undefined => (key === "Enter" ? "apply" : key === "Escape" ? "cancel" : undefined);

export const calloutStep = (inCallout: boolean, kind: unknown) => {
  const next = calloutKinds[calloutKinds.indexOf(kind as CalloutKind) + 1];
  const to: "wrap" | "change" | "lift" = !inCallout ? "wrap" : next ? "change" : "lift";
  return { to, kind: next ?? "tip" };
};

export const headingStep = (isLevelTwo: boolean, isHeading: boolean) => (isLevelTwo ? "three" : isHeading ? "paragraph" : "two");

export const altOf = (fileName: string) => fileName.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
