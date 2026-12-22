import { createArticle as insertArticle, followSlug, updateArticle } from "./actions.js";
import {
  articleChange, articleFilterFrom, articleJson, articleList, categoryChange, categoryJson, daysFrom, feedbackFilterFrom, feedbackJson, hashKey, insightsJson, isKeyShape, keyFrom, keyRefusal,
  numberRef, oneMore, pageFrom, pageOf, pageOfFetched, readBody, requestJson, requestStatusFrom, sinceDay, slugFor, type ApiFailure, type Body, type Result,
} from "./apirules.js";
import { rowId } from "./input.js";
import { articleOnly, dayIn, type Article, type Viewer } from "./model.js";
import type { Io } from "./ports.js";
import type { ApiKey, CategoryWithCount } from "./store.js";

export type ApiRequest = {
  readonly key: ApiKey;
  readonly origin: string;
  readonly param: (name: string) => string;
  readonly query: () => Record<string, string>;
  readonly text: () => Promise<string>;
};

export type Reply = { readonly status?: 201 | ApiFailure["status"]; readonly json: unknown; readonly gone?: undefined } | { readonly gone: true };

type Answering = Reply | Promise<Reply>;
export type ApiCall = (io: Io, req: ApiRequest) => Answering;

export const refused = (e: ApiFailure): Reply => ({ status: e.status, json: { error: { code: e.code, message: e.message, fix: e.fix } } });
const json = (value: unknown, status?: 201): Reply => ({ status, json: value });
const gone: Reply = { gone: true };

const given = <T>(r: Result<T>, next: (value: T) => Answering): Answering => (r.ok ? next(r.value) : refused(r.error));
const found = <T>(item: T | undefined, missing: ApiFailure, next: (item: T) => Answering): Answering => (item ? next(item) : refused(missing));
const withBody = (req: ApiRequest, next: (body: Body) => Answering) => req.text().then((text) => given(readBody(text), next));

const numberedId = (req: ApiRequest) => rowId(req.param("id"));
const actor = (key: ApiKey): Viewer => ({ team: true, editor: true, name: `API key "${key.label}"` });

export const authorise = (io: Io, raw: ReturnType<typeof keyFrom>): Promise<ApiKey | undefined> =>
  raw && isKeyShape(raw) ? io.store.keyByHash(hashKey(raw)) : Promise.resolve(undefined);

const articleNotFound: ApiFailure = { status: 404, code: "ARTICLE_NOT_FOUND", message: "There is no article with that id or slug.", fix: "GET /api/v1/articles lists them." };

const lookUp = (io: Io, ref: string): Promise<Article | undefined> => {
  const numbered = numberRef(ref);
  if (!numbered) return followSlug(io, ref).then(articleOnly);
  return numbered.id === undefined ? Promise.resolve(undefined) : io.store.articleById(numbered.id);
};

const withArticle = (io: Io, req: ApiRequest, next: (a: Article) => Answering) => lookUp(io, req.param("id")).then((a) => found(a, articleNotFound, next));

const editorView: Viewer = { team: true, editor: true, name: "API" };

const categoryName = (io: Io, categoryId: number | null) =>
  categoryId === null ? Promise.resolve(null) : io.store.categories(editorView).then((all) => all.find((x) => x.id === categoryId)?.name ?? null);

const shown = (io: Io, req: ApiRequest, a: Article, status?: 201) => categoryName(io, a.category_id).then((name) => json({ article: articleJson(a, req.origin, name) }, status));

const oneArticle = (io: Io, req: ApiRequest, articleId: number, status?: 201) => io.store.articleById(articleId).then((a) => shown(io, req, a!, status));

export const listArticles: ApiCall = (io, req) =>
  given(pageFrom(req.query()), (p) => given(articleFilterFrom(req.query()), (f) => io.store.teamArticles().then((all) => json(articleList(all, f, p, req.origin)))));

export const createArticle: ApiCall = (io, req) =>
  withBody(req, (b) =>
    io.store.categoryIds().then((ids) =>
      given(articleChange(b, undefined, ids), ({ value, slugGiven }) =>
        io.store.takenSlugs(0).then((taken) =>
          given(slugFor(value.slug, slugGiven, taken, "article"), (slug) => insertArticle(io, { ...value, slug }, actor(req.key)).then((id) => oneArticle(io, req, id, 201))),
        ),
      ),
    ),
  );

export const getArticle: ApiCall = (io, req) => withArticle(io, req, (a) => shown(io, req, a));

const save =
  (change: (b: Body) => Body): ApiCall =>
  (io, req) =>
    withArticle(io, req, (a) =>
      withBody(req, (b) =>
        io.store.categoryIds().then((ids) =>
          given(articleChange(change(b), a, ids), ({ value, slugGiven }) =>
            io.store.takenSlugs(a.id).then((taken) =>
              given(slugFor(value.slug, slugGiven && value.slug !== a.slug, taken, "article"), (slug) =>
                updateArticle(io, a.id, { ...value, slug }, actor(req.key)).then(() => oneArticle(io, req, a.id)),
              ),
            ),
          ),
        ),
      ),
    );

export const patchArticle = save((b) => b);
export const publishArticle = save(() => ({ status: "published" }));
export const unpublishArticle = save(() => ({ status: "draft" }));

export const deleteArticle: ApiCall = (io, req) => withArticle(io, req, (a) => io.store.deleteArticle(a.id).then(() => gone));

const categoryNotFound: ApiFailure = { status: 404, code: "CATEGORY_NOT_FOUND", message: "There is no category with that id.", fix: "GET /api/v1/categories lists them." };

const findCategory = (io: Io, categoryId: number) => io.store.categories(editorView).then((all) => all.find((x) => x.id === categoryId));
const withCategory = (io: Io, req: ApiRequest, next: (cat: CategoryWithCount) => Answering) => findCategory(io, numberedId(req)).then((cat) => found(cat, categoryNotFound, next));

const oneCategory = (io: Io, req: ApiRequest, categoryId: number, status?: 201) =>
  findCategory(io, categoryId).then((cat) => json({ category: categoryJson(cat!, req.origin) }, status));

export const listCategories: ApiCall = (io, req) =>
  given(pageFrom(req.query()), (p) =>
    io.store.categories(editorView).then((all) => {
      const page = pageOf(all, p);
      return json({ categories: page.items.map((x) => categoryJson(x, req.origin)), count: all.length, next_offset: page.next_offset });
    }),
  );

export const createCategory = (icons: readonly string[]): ApiCall => (io, req) =>
  withBody(req, (b) =>
    given(categoryChange(b, undefined, icons), ({ value, slugGiven }) =>
      io.store.categorySlugs(0).then((taken) =>
        given(slugFor(value.slug, slugGiven, taken, "category"), (slug) => io.store.createCategory({ ...value, slug }).then((id) => oneCategory(io, req, id, 201))),
      ),
    ),
  );

export const getCategory: ApiCall = (io, req) => withCategory(io, req, (cat) => json({ category: categoryJson(cat, req.origin) }));

export const patchCategory = (icons: readonly string[]): ApiCall => (io, req) =>
  withCategory(io, req, (cat) =>
    withBody(req, (b) =>
      given(categoryChange(b, cat, icons), ({ value, slugGiven }) =>
        io.store.categorySlugs(cat.id).then((taken) =>
          given(slugFor(value.slug, slugGiven && value.slug !== cat.slug, taken, "category"), (slug) =>
            io.store.updateCategory(cat.id, { ...value, slug }).then(() => oneCategory(io, req, cat.id)),
          ),
        ),
      ),
    ),
  );

export const deleteCategory: ApiCall = (io, req) => withCategory(io, req, (cat) => io.store.deleteCategory(cat.id).then(() => gone));

const requestNotFound: ApiFailure = { status: 404, code: "REQUEST_NOT_FOUND", message: "There is no contact request with that id.", fix: "GET /api/v1/requests lists them." };

export const listRequests: ApiCall = (io, req) =>
  given(pageFrom(req.query()), (p) =>
    given(requestStatusFrom(req.query().status, "query"), (status) =>
      io.store.messagesPage(status, oneMore(p), p.offset).then((rows) => {
        const page = pageOfFetched(rows, p);
        return io.store.openMessages().then((open) => json({ requests: page.items.map(requestJson), open, next_offset: page.next_offset }));
      }),
    ),
  );

const withRequest = (io: Io, req: ApiRequest, next: (m: NonNullable<Awaited<ReturnType<Io["store"]["message"]>>>) => Answering) =>
  io.store.message(numberedId(req)).then((m) => found(m, requestNotFound, next));

export const getRequest: ApiCall = (io, req) => withRequest(io, req, (m) => json({ request: requestJson(m) }));

export const patchRequest: ApiCall = (io, req) =>
  withRequest(io, req, (m) =>
    withBody(req, (b) =>
      given(requestStatusFrom(b.status, "body"), (status) =>
        io.store
          .setMessageStatus(m.id, status!)
          .then(() => io.store.message(m.id))
          .then((after) => json({ request: requestJson(after!) })),
      ),
    ),
  );

export const listFeedback: ApiCall = (io, req) =>
  given(pageFrom(req.query()), (p) =>
    given(feedbackFilterFrom(req.query()), (f) =>
      io.store.feedbackPage(f, oneMore(p), p.offset).then((rows) => {
        const page = pageOfFetched(rows, p);
        return json({ feedback: page.items.map(feedbackJson), next_offset: page.next_offset });
      }),
    ),
  );

export const getInsights: ApiCall = (io, req) =>
  given(daysFrom(req.query().days), (days) => {
    const today = dayIn(io.now(), io.timeZone);
    return io.store.insights(days, sinceDay(today, days)).then((i) => json(insightsJson(i, days, today)));
  });
