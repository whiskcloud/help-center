import { batch, challengeIn, hex, isHtml, isNewQuery, isQuery, mayBeChallenge, solutionOf, type Challenge } from "./decide.js";
import type { Hit } from "./results.js";

export type Net = {
  readonly fetch: (url: string, init?: RequestInit) => Promise<Response>;
  readonly digest: (text: string) => Promise<ArrayBuffer>;
  readonly all: PromiseConstructor["all"];
  readonly form: (entries: readonly (readonly [string, string | File])[]) => FormData;
};

const solve = (net: Net, ch: Challenge, start = 0): Promise<string | undefined> => {
  const numbers = batch(start, ch.maxnumber);
  if (!numbers.length) return Promise.resolve(undefined);
  return net.all(numbers.map((n) => net.digest(ch.salt + n))).then((hashes) => solutionOf(ch, numbers, hashes.map(hex)) ?? solve(net, ch, start + numbers.length));
};

const challengeOf = (res: Response): Promise<Challenge | undefined> => {
  if (!mayBeChallenge(res.ok, res.headers.get("content-type"))) return Promise.resolve(undefined);
  return res
    .clone()
    .json()
    .catch(() => ({}))
    .then(challengeIn);
};

export const post = (net: Net, url: string, body: FormData | string, headers: Record<string, string> = {}): Promise<Response> => {
  const send = (extra: Record<string, string> = {}) => net.fetch(url, { method: "POST", body, credentials: "same-origin", headers: { ...headers, ...extra } });
  return send().then((first) =>
    challengeOf(first).then((ch) => {
      if (!ch) return first;
      return solve(net, ch).then((solution) => (solution ? send({ "X-Altcha": solution }) : first));
    }),
  );
};

export const errorText = (res: Response): Promise<string> =>
  res
    .json()
    .catch(() => ({}))
    .then((body) => body?.error?.message ?? "Something went wrong. Try again.");

export type Submitting = {
  readonly confirm: (text: string) => boolean;
  readonly prepare: () => { readonly send: () => Promise<Response>; readonly busy: (on: boolean) => void };
  readonly clean: () => void;
  readonly go: (url: string) => void;
  readonly show: (res: Response) => Promise<void>;
  readonly toast: (text: string) => void;
};

const answered = (page: Submitting, res: Response): Promise<void> | void => {
  page.clean();
  if (res.redirected) return page.go(res.url);
  if (isHtml(res.headers.get("content-type"))) return void page.show(res);
  if (!res.ok) return errorText(res).then(page.toast);
};

export const submit = (page: Submitting, confirmText: string | undefined): Promise<void> => {
  if (confirmText && !page.confirm(confirmText)) return Promise.resolve();
  const { send, busy } = page.prepare();
  busy(true);
  return send()
    .then((res) => answered(page, res))
    .catch(() => page.toast("Couldn't reach the server. Check your connection and try again."))
    .finally(() => busy(false));
};

export const upload = (net: Net, file: File): Promise<string> =>
  post(net, "/team/uploads", JSON.stringify({ filename: file.name, content_type: file.type }), { "content-type": "application/json" })
    .then((res) => {
      if (!res.ok) return errorText(res).then((text) => Promise.reject(new Error(text)));
      return res.json() as Promise<{ id: string; url: string; fields: Record<string, string> }>;
    })
    .then((up) =>
      net.fetch(up.url, { method: "POST", body: net.form([...Object.entries(up.fields), ["file", file]]) }).then((put) => {
        if (!put.ok) return Promise.reject(new Error("The image didn't upload. Try a smaller one."));
        return up.id;
      }),
    );

export type Search = {
  readonly fetch: Net["fetch"];
  readonly value: () => string;
  readonly show: (q: string, hits: readonly Hit[]) => void;
};

export const ask = (search: Search, q: string, log: boolean): Promise<void> =>
  search
    .fetch(`/api/search?q=${encodeURIComponent(q)}${log ? "&log=1" : ""}`, { credentials: "same-origin" })
    .catch(() => undefined)
    .then((res) => {
      if (!res?.ok) return undefined;
      return (res.json() as Promise<{ results: Hit[] }>).then((body) => {
        if (isQuery(search.value(), q)) search.show(q, body.results);
      });
    });

export const settle = (search: Search, q: string, logged: string | null, remember: (q: string) => void) => {
  if (!isNewQuery(q, logged)) return;
  remember(q);
  void ask(search, q, true);
};
