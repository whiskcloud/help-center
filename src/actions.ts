import { contactEmail } from "./emails.js";
import { render as markdown } from "./markdown.js";
import { looserQuery, redirectOf, renames, type Article, type ArticleInput, type Viewer } from "./model.js";
import type { Io } from "./ports.js";
import type { Hit } from "./store.js";

export const bySlug = (io: Io, slug: string): Promise<Article | { redirect: string } | undefined> =>
  io.store.ownSlug(slug).then((a) => {
    if (a) return a;
    return io.store.redirectedSlug(slug).then((r) => (r ? { redirect: r.slug } : undefined));
  });

export const followSlug = (io: Io, slug: string) =>
  bySlug(io, slug).then((found) => {
    const moved = redirectOf(found);
    return moved ? bySlug(io, moved) : found;
  });

type Hits = Promise<readonly Hit[]>;
const noHits: readonly Hit[] = [];

export const search = (io: Io, v: Viewer, all: string, any: string, text: string, limit: number): Hits => {
  if (!all) return Promise.resolve(noHits);
  const fuzzily = (): Hits => io.store.hasTrigrams().then((able): Hits | readonly Hit[] => (able ? io.store.fuzzySearch(v, text, limit) : noHits));
  const loosely = (): Hits => {
    const looser = looserQuery(all, any);
    const loose: Hits = looser ? io.store.ftsSearch(v, looser, limit) : Promise.resolve(noHits);
    return loose.then((hits) => (hits.length ? hits : fuzzily()));
  };
  return io.store.ftsSearch(v, all, limit).then((exact): Hits | readonly Hit[] => (exact.length ? exact : loosely()));
};

export const createArticle = (io: Io, a: ArticleInput, author: Viewer) => io.store.createArticle(a, markdown(a.body).text, author);

export const updateArticle = (io: Io, id: number, a: ArticleInput, editor: Viewer) => {
  const { text } = markdown(a.body);
  return io.store.transaction((tx) =>
    io.store.lockedArticle(tx, id).then((old) => {
      if (!old) return false;
      return (renames(old, a) ? io.store.moveRedirect(tx, old.slug, a.slug, id) : Promise.resolve())
        .then(() => io.store.writeArticle(tx, id, a, text, editor, old.category_id !== a.category_id))
        .then(() => true);
    }),
  );
};

export const sendMessage = (io: Io, id: number): Promise<{ sent: boolean }> =>
  io.all([io.store.message(id), io.store.settings()]).then(([m, s]) => {
    if (!m || m.emailed_at || !s.contact_email || !io.demo.mayEmail) return { sent: false };
    const mail = contactEmail(m, s);
    return io
      .whiskApi("/email/send", { to: s.contact_email, reply_to: m.email, subject: mail.subject, html: mail.html, text: mail.text })
      .then(() => io.store.markEmailed(id))
      .then(() => ({ sent: true }));
  });

export const deliver = (io: Io, id: number): Promise<unknown> => {
  const attempt = (): Promise<unknown> => (io.queueAvailable() ? io.enqueue("message.received", { message_id: id }, `message-${id}`) : sendMessage(io, id));
  return Promise.resolve()
    .then(attempt)
    .catch((err: unknown) => io.log.error({ err: String(err), message_id: id }, "message kept but not emailed"));
};
