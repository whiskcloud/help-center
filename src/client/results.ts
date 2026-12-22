type Seg = readonly [string, boolean];
export type Hit = Readonly<{ slug: string; title: readonly Seg[]; snippet: readonly Seg[]; category: string | null }>;

type Element = Readonly<{ text?: undefined; tag: keyof HTMLElementTagNameMap; attributes: Readonly<Record<string, string>>; kids: readonly Drawn[] }>;
export type Drawn = Element | Readonly<{ text: string }>;

const node = (tag: keyof HTMLElementTagNameMap, attributes: Readonly<Record<string, string>>, ...kids: Drawn[]): Drawn => ({ tag, attributes, kids });

const words = (text: string): Drawn => ({ text });

const marked = (segs: readonly Seg[]) => segs.map(([t, hit]) => (hit ? node("mark", {}, words(t)) : words(t)));

const result = (h: Hit) =>
  node(
    "a",
    { class: "result", href: `/a/${h.slug}`, role: "option" },
    ...(h.category ? [node("span", { class: "eyebrow" }, words(h.category))] : []),
    node("b", {}, ...marked(h.title)),
    node("span", { class: "snippet" }, ...marked(h.snippet)),
  );

export const resultList = (q: string, hits: readonly Hit[]): readonly Drawn[] => {
  const foot = hits.length
    ? node("a", { class: "all", href: `/search?q=${encodeURIComponent(q)}` }, words(`See all results for “${q}”`))
    : node("div", { class: "none" }, node("b", {}, words("Nothing found")), node("a", { href: `/contact?q=${encodeURIComponent(q)}` }, words("Ask us")));
  return [...hits.map(result), foot];
};
