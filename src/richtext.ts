export type Mark = Readonly<{ type: string; attrs?: Readonly<Record<string, unknown>> }>;
export type Node = Readonly<{ type: string; attrs?: Readonly<Record<string, unknown>>; content?: readonly Node[]; text?: string; marks?: readonly Mark[] }>;

export const calloutKinds = ["tip", "note", "important", "warning", "caution"] as const;
export type CalloutKind = (typeof calloutKinds)[number];

const attr = (n: Node | Mark, k: string) => n.attrs?.[k];

const address = (v: unknown) => String(v ?? "").replace(/[()\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);

const escapeInline = (s: string) => s.replace(/([\\`*_~[\]])/g, "\\$1");

const escapeLineStart = (line: string) =>
  line.replace(/^(\s*)(#{1,6}(?=\s|$)|>|[-+*](?=\s)|\d+(?=[.)]\s)|-{3,}|={3,})/, (_, sp: string, m: string) => `${sp}${/^\d/.test(m) ? `${m}\\` : `\\${m}`}`);

const order = ["link", "bold", "italic", "strike", "code"];
const sameMark = (a: Mark, b: Mark) => a.type === b.type && (a.type !== "link" || attr(a, "href") === attr(b, "href"));
const opener = (m: Mark) => (m.type === "link" ? "[" : m.type === "bold" ? "**" : m.type === "italic" ? "_" : m.type === "strike" ? "~~" : "`");
const closer = (m: Mark) => {
  if (m.type !== "link") return opener(m);
  const href = address(attr(m, "href"));
  const title = attr(m, "title") ? ` "${String(attr(m, "title")).replace(/"/g, '\\"')}"` : "";
  return `](${href}${title})`;
};

const codeSpan = (text: string) => {
  const ticks = "`".repeat(Math.max(0, ...(text.match(/`+/g) ?? []).map((t) => t.length)) + 1);
  return ticks.length > 1 || /^`|`$/.test(text) ? `${ticks} ${text} ${ticks}` : `\`${text}\``;
};

const bareLinks = (n: Node): Node =>
  n.type === "text" && n.marks?.some((m) => m.type === "link" && [n.text, `mailto:${n.text}`].includes(String(attr(m, "href"))))
    ? { ...n, marks: n.marks.filter((m) => m.type !== "link") }
    : n;

export const inline = (all: readonly Node[]): string => {
  const nodes = all.map(bareLinks);
  type State = Readonly<{ out: string; open: readonly Mark[]; pending: string }>;
  const closeTo = (s: State, keep: number): State => ({
    out: s.open.slice(keep).reduceRight((out, m) => out + closer(m), s.out) + s.pending,
    open: s.open.slice(0, keep),
    pending: "",
  });
  const step = (s: State, n: Node): State => {
    if (n.type === "hardBreak" || n.type === "image") {
      const closed = closeTo(s, 0);
      return { ...closed, out: closed.out + (n.type === "image" ? image(n) : "\\\n") };
    }
    if (n.type !== "text" || !n.text) return s;
    const want = order.flatMap((type) => (n.marks ?? []).filter((m) => m.type === type));
    const isCode = want.some((m) => m.type === "code");
    const marks = want.filter((m) => m.type !== "code");
    const common = s.open.findIndex((m, i) => !marks[i] || !sameMark(m, marks[i]));
    const keep = common === -1 ? s.open.length : common;
    const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(n.text)!;
    const closed = closeTo(s, keep);
    if (!core) return { ...closed, pending: closed.pending + lead + trail };
    const opening = marks.slice(keep);
    const body = isCode ? codeSpan(core) : escapeInline(core);
    return { out: closed.out + lead + opening.map(opener).join("") + body, open: marks, pending: trail };
  };
  return closeTo(nodes.reduce(step, { out: "", open: [], pending: "" }), 0).out;
};

const image = (n: Node) => {
  const alt = String(attr(n, "alt") ?? "").replace(/[[\]]/g, "");
  const src = address(attr(n, "src"));
  const title = attr(n, "title") ? ` "${String(attr(n, "title")).replace(/"/g, '\\"')}"` : "";
  return `![${alt}](${src}${title})`;
};

const indent = (text: string, first: string, rest: string) =>
  text
    .split("\n")
    .map((l, i) => (i === 0 ? first + l : l === "" ? "" : rest + l))
    .join("\n");

const quote = (text: string) =>
  text
    .split("\n")
    .map((l) => (l === "" ? ">" : `> ${l}`))
    .join("\n");

const cellText = (cell: Node) =>
  (cell.content ?? [])
    .map((p) => inline(p.content ?? []))
    .join(" ")
    .replace(/\\\n/g, " ")
    .replace(/\n/g, " ")
    .replace(/\|/g, "\\|")
    .trim();

const table = (n: Node) => {
  const rows = (n.content ?? []).map((r) => (r.content ?? []).map(cellText));
  if (rows.length === 0) return "";
  const width = Math.max(...rows.map((r) => r.length));
  const pad = (r: readonly string[]) => Array.from({ length: width }, (_, i) => r[i] ?? "");
  const line = (r: readonly string[]) => `| ${pad(r).join(" | ")} |`;
  return [line(rows[0]), `|${"---|".repeat(width)}`, ...rows.slice(1).map(line)].join("\n");
};

const list = (n: Node, marker: (i: number) => string) =>
  (n.content ?? [])
    .map((item, i) => {
      const m = marker(i);
      return indent(blocks(item.content ?? []), m, " ".repeat(m.length));
    })
    .join("\n");

export const block = (n: Node): string => {
  switch (n.type) {
    case "paragraph":
      return inline(n.content ?? [])
        .split("\n")
        .map(escapeLineStart)
        .join("\n");
    case "heading":
      return `${"#".repeat(Math.min(6, Math.max(2, Number(attr(n, "level") ?? 2))))} ${inline(n.content ?? []).replace(/\\\n/g, " ")}`;
    case "bulletList":
      return list(n, () => "- ");
    case "orderedList": {
      const start = Number(attr(n, "start") ?? 1);
      return list(n, (i) => `${start + i}. `);
    }
    case "blockquote":
      return quote(blocks(n.content ?? []));
    case "callout": {
      const kind = calloutKinds.includes(attr(n, "kind") as CalloutKind) ? String(attr(n, "kind")) : "tip";
      return quote(`[!${kind.toUpperCase()}]\n${blocks(n.content ?? [])}`);
    }
    case "codeBlock": {
      const text = (n.content ?? []).map((t) => t.text ?? "").join("");
      const fence = "`".repeat(Math.max(3, ...(text.match(/`{3,}/g) ?? []).map((t) => t.length + 1)));
      return `${fence}${String(attr(n, "language") ?? "")}\n${text}\n${fence}`;
    }
    case "horizontalRule":
      return "---";
    case "image":
      return image(n);
    case "table":
      return table(n);
    default:
      return n.content ? blocks(n.content) : "";
  }
};

const blocks = (nodes: readonly Node[]) =>
  nodes
    .map(block)
    .filter((b) => b.trim() !== "")
    .join("\n\n");

export const toMarkdown = (doc: Node): string => {
  const md = blocks(doc.content ?? []);
  return md === "" ? "" : `${md}\n`;
};
