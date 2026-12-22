//purity:shell
import { Editor, Node as TipNode } from "@tiptap/core";
import { Image } from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { DOMParser as SchemaParser } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import { render } from "../markdown.js";
import { calloutKinds, toMarkdown, type CalloutKind, type Node } from "../richtext.js";
import { altOf, calloutStep, headingStep, isShortcut, linkKey } from "./decide.js";

export type Hooks = Readonly<{ changed: () => void; upload: (file: File) => Promise<string>; toast: (text: string) => void }>;

const labels: Readonly<Record<CalloutKind, string>> = { tip: "Tip", note: "Note", important: "Important", warning: "Warning", caution: "Caution" };

const Callout = TipNode.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes: () => ({
    kind: { default: "tip", parseHTML: (el: HTMLElement) => calloutKinds.find((k) => el.classList.contains(k)) ?? "note", renderHTML: () => ({}) },
  }),
  parseHTML: () => [{ tag: "aside.callout", contentElement: ".callout-body" }],
  renderHTML: ({ node }) => {
    const kind = node.attrs.kind as CalloutKind;
    return ["aside", { class: `callout ${kind}` }, ["p", { class: "callout-title", contenteditable: "false" }, labels[kind] ?? "Tip"], ["div", { class: "callout-body" }, 0]];
  },
});

const extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3, 4] },
    underline: false,
    link: { openOnClick: false, autolink: false, defaultProtocol: "https", HTMLAttributes: { rel: null, target: null } },
  }),
  Image.configure({ inline: false }),
  TableKit.configure({ table: { resizable: false } }),
  Callout,
  Placeholder.configure({ placeholder: "Write the article" }),
];

const htmlOf = (markdown: string) => {
  const doc = new DOMParser().parseFromString(`<body>${render(markdown).html}</body>`, "text/html");
  doc.querySelectorAll("a.anchor").forEach((a) => a.remove());
  doc.querySelectorAll("aside.callout").forEach((aside) => {
    aside.querySelector(".callout-title")?.remove();
    const body = doc.createElement("div");
    body.setAttribute("class", "callout-body");
    body.append(...Array.from(aside.childNodes));
    aside.append(body);
  });
  doc.querySelectorAll("img").forEach((img) => ["srcset", "sizes", "loading"].forEach((a) => img.removeAttribute(a)));
  return doc.body;
};

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode) => root.querySelector<T>(sel);
const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode) => Array.from(root.querySelectorAll<T>(sel));

export const mount = (form: HTMLFormElement, hooks: Hooks) => {
  const ta = $<HTMLTextAreaElement>("[data-body]", form)!;
  const host = $("[data-rich]", form)!;
  const toolbar = $("[data-toolbar]", form)!;
  const linkField = $("[data-link-field]", form)!;
  const linkInput = $<HTMLInputElement>("[data-link-input]", form)!;
  const tableTools = $("[data-table-tools]", form)!;
  const source = $<HTMLButtonElement>("[data-cmd=source]", form)!;

  const docOf = (markdown: string) => SchemaParser.fromSchema(editor.schema).parse(htmlOf(markdown)).toJSON();
  const editor: Editor = new Editor({
    element: host,
    extensions,
    editorProps: { attributes: { class: "prose rich", "aria-label": "Article", spellcheck: "true" } },
    onUpdate: () => {
      ta.value = toMarkdown(editor.getJSON() as Node);
      hooks.changed();
    },
    onTransaction: () => paint(),
    onFocus: () => paint(),
    onBlur: () => paint(),
  });

  const inSource = () => form.classList.contains("source");
  const paint = () => {
    const on = (cmd: string, active: boolean) => $(`[data-cmd=${cmd}]`, toolbar)?.classList.toggle("on", active && editor.isFocused);
    on("heading", editor.isActive("heading"));
    on("bold", editor.isActive("bold"));
    on("italic", editor.isActive("italic"));
    on("link", editor.isActive("link"));
    on("bullets", editor.isActive("bulletList"));
    on("steps", editor.isActive("orderedList"));
    on("callout", editor.isActive("callout"));
    on("table", editor.isActive("table"));
    tableTools.toggleAttribute("hidden", inSource() || !editor.isActive("table"));
  };

  const openLink = () => {
    const raw = inSource();
    if (raw) return;
    editor.chain().focus().extendMarkRange("link").run();
    linkInput.value = (editor.getAttributes("link").href as string | undefined) ?? "";
    linkField.toggleAttribute("hidden", false);
    linkInput.focus();
    linkInput.select();
  };
  const closeLink = (apply: boolean) => {
    linkField.toggleAttribute("hidden", true);
    editor.view.focus();
    const href = linkInput.value.trim();
    const chain = editor.chain().focus().extendMarkRange("link");
    if (apply) (href ? chain.setLink({ href }) : chain.unsetLink()).run();
    editor.chain().focus().setTextSelection(editor.state.selection.to).unsetMark("link").run();
  };
  linkInput.addEventListener("keydown", (e) => {
    const pressed = linkKey(e.key);
    if (pressed) (e.preventDefault(), closeLink(pressed === "apply"));
  });
  linkInput.addEventListener("blur", () => !linkField.hidden && closeLink(true));

  const chain = () => editor.chain().focus();

  const callout = () => {
    const step = calloutStep(editor.isActive("callout"), editor.getAttributes("callout").kind);
    const steps = {
      wrap: () => chain().wrapIn("callout", { kind: "tip" }),
      change: () => chain().updateAttributes("callout", { kind: step.kind }),
      lift: () => chain().lift("callout"),
    };
    return steps[step.to]().run();
  };

  const heading = () => {
    const step = headingStep(editor.isActive("heading", { level: 2 }), editor.isActive("heading"));
    const steps = {
      two: () => chain().setHeading({ level: 2 }),
      three: () => chain().setHeading({ level: 3 }),
      paragraph: () => chain().setParagraph(),
    };
    return steps[step]().run();
  };

  const imageInput = $<HTMLInputElement>("[data-image-input]", form);
  imageInput?.addEventListener("change", async () => {
    const file = imageInput.files?.[0];
    imageInput.value = "";
    if (!file) return;
    const alt = altOf(file.name);
    const button = $<HTMLButtonElement>("[data-cmd=image]", toolbar);
    button?.classList.toggle("busy", true);
    try {
      const id = await hooks.upload(file);
      editor.chain().focus().setImage({ src: `/.whisk/img/${id}?w=1200`, alt }).run();
    } catch (err) {
      hooks.toast((err as Error).message);
    } finally {
      button?.classList.toggle("busy", false);
    }
  });

  const toggleSource = () => {
    const showing = form.classList.toggle("source");
    source.setAttribute("aria-pressed", String(showing));
    if (!showing) editor.commands.setContent(docOf(ta.value), { emitUpdate: false });
    host.toggleAttribute("hidden", showing);
    ta.toggleAttribute("hidden", !showing);
    linkField.toggleAttribute("hidden", true);
    $$<HTMLButtonElement>("[data-cmd]", toolbar).forEach((b) => b.toggleAttribute("disabled", showing && b !== source));
    paint();
    if (!showing) return editor.commands.focus();
    ta.dispatchEvent(new Event("grow"));
    ta.focus();
  };

  const commands: Readonly<Record<string, () => unknown>> = {
    heading,
    bold: () => editor.chain().focus().toggleBold().run(),
    italic: () => editor.chain().focus().toggleItalic().run(),
    link: openLink,
    bullets: () => editor.chain().focus().toggleBulletList().run(),
    steps: () => editor.chain().focus().toggleOrderedList().run(),
    callout,
    table: () => {
      const inside = editor.isActive("table");
      return inside ? undefined : chain().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run();
    },
    row: () => editor.chain().focus().addRowAfter().run(),
    column: () => editor.chain().focus().addColumnAfter().run(),
    droptable: () => editor.chain().focus().deleteTable().run(),
    image: () => imageInput?.click(),
    source: toggleSource,
  };
  toolbar.addEventListener("mousedown", (e) => {
    const onButton = (e.target as HTMLElement).closest("button");
    if (onButton) e.preventDefault();
  });
  toolbar.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-cmd]");
    if (b && !b.disabled) commands[b.dataset.cmd ?? ""]?.();
  });
  host.addEventListener("keydown", (e) => {
    const linking = isShortcut(e, "k");
    if (linking) (e.preventDefault(), openLink());
  });

  editor.commands.setContent(docOf(ta.value), { emitUpdate: false });
  host.toggleAttribute("hidden", false);
  ta.toggleAttribute("hidden", true);
  form.classList.toggle("rich-on", true);
  paint();
  return editor;
};

(window as unknown as { helpEditor: { mount: typeof mount } }).helpEditor = { mount };
