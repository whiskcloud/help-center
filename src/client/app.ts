//purity:shell
import { focusesSearch, grownHeight, keepsStatus, losesWork, savesForm, searchKey, slugOf, wrapIndex, saidYes } from "./decide.js";
import { ask, post, settle, submit, upload, type Net, type Search } from "./flow.js";
import { resultList, type Drawn } from "./results.js";

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T & Element>(sel) as (T & HTMLElement) | null;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T & Element>(sel)) as (T & HTMLElement)[];
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Readonly<Record<string, string>> = {}, ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  Object.entries(attributes).forEach(([name, value]) => e.setAttribute(name, value));
  e.append(...kids);
  return e;
};
const debounce = <A extends unknown[]>(ms: number, fn: (...a: A) => void) => {
  let t: ReturnType<typeof setTimeout> | undefined;
  return (...a: A) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};

const net: Net = {
  fetch: (url, init) => fetch(url, init),
  digest: (text) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  all: Promise.all.bind(Promise),
  form: (entries) => {
    const body = new FormData();
    entries.forEach(([name, value]) => body.append(name, value));
    return body;
  },
};

const showPage = async (res: Response) => {
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const main = $("main", doc);
  if (main) $("main")?.replaceWith(document.adoptNode(main));
  document.title = doc.title;
  wire();
  window.scrollTo({ top: 0 });
};

const toast = (text: string) => {
  const t = el("div", { class: "toast", role: "status" }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 4000);
};

const busy = (form: HTMLFormElement, buttons: readonly HTMLButtonElement[], on: boolean) => {
  buttons.forEach((b) => b.toggleAttribute("disabled", on));
  form.classList.toggle("busy", on);
};

const submitForm = (form: HTMLFormElement, submitter: HTMLElement | null) =>
  submit(
    {
      confirm: (text) => confirm(text),
      prepare: () => {
        const overrides = submitter?.hasAttribute("formaction");
        const action = overrides ? (submitter as HTMLButtonElement).formAction : form.action;
        const body = new FormData(form, submitter as HTMLButtonElement | null);
        const buttons = $$<HTMLButtonElement>("button", form);
        return { send: () => post(net, action, body), busy: (on) => busy(form, buttons, on) };
      },
      clean: () => form.setAttribute("data-dirty", ""),
      go: (url) => location.assign(url),
      show: showPage,
      toast,
    },
    submitter?.dataset.confirm,
  );

const wirePosts = () =>
  $$<HTMLFormElement>("form[data-post]").forEach((form) => {
    if (form.dataset.wired) return;
    form.setAttribute("data-wired", "1");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submitForm(form, (e as SubmitEvent).submitter);
    });
  });

document.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>("button[form]");
  if (!b) return;
  const form = document.getElementById(b.getAttribute("form") ?? "") as HTMLFormElement | null;
  if (form?.dataset.post === undefined) return;
  e.preventDefault();
  submitForm(form, b);
});

const draw = (d: Drawn): Node | string => d.text ?? el(d.tag, d.attributes, ...d.kids.map(draw));

const wireSearch = () =>
  $$<HTMLFormElement>("form[data-search]").forEach((form) => {
    if (form.dataset.wired) return;
    form.setAttribute("data-wired", "1");
    const input = $<HTMLInputElement>("input[name=q]", form)!;
    const panel = $(".results", form)!;

    const options = () => $$<HTMLAnchorElement>("a.result", panel);
    const activeOption = () => options().findIndex((o) => o.getAttribute("aria-selected") === "true");
    const setActive = (i: number) => {
      const opts = options();
      const active = wrapIndex(i, opts.length);
      opts.forEach((o, k) => o.setAttribute("aria-selected", String(k === active)));
      opts[active]?.scrollIntoView({ block: "nearest" });
    };
    const close = () => {
      panel.toggleAttribute("hidden", true);
      input.setAttribute("aria-expanded", "false");
    };
    const search: Search = {
      fetch: net.fetch,
      value: () => input.value,
      show: (q, hits) => {
        panel.replaceChildren(...resultList(q, hits).map(draw));
        panel.toggleAttribute("hidden", false);
        input.setAttribute("aria-expanded", "true");
      },
    };
    const live = debounce(120, (q: string) => (q ? ask(search, q, false) : close()));
    const later = debounce(1500, (q: string) => settle(search, q, form.getAttribute("data-logged"), (asked) => form.setAttribute("data-logged", asked)));

    input.addEventListener("input", () => {
      const q = input.value.trim();
      live(q);
      later(q);
    });
    input.addEventListener("focus", () => input.value.trim() && live(input.value.trim()));
    input.addEventListener("keydown", (e) => {
      if (panel.hidden) return;
      const active = activeOption();
      const pressed = searchKey(e.key, active);
      const moves = {
        next: () => (e.preventDefault(), setActive(active + 1)),
        previous: () => (e.preventDefault(), setActive(active - 1)),
        close,
        open: () => (e.preventDefault(), options()[active]?.click()),
        none: () => undefined,
      };
      moves[pressed]();
    });
    document.addEventListener("click", (e) => !form.contains(e.target as Node) && close());
  });

document.addEventListener("keydown", (e) => {
  const typing = (e.target as Element).closest("input, textarea, select, [contenteditable]");
  const wanted = focusesSearch(e, !!typing, !!$("[data-editor]"));
  if (!wanted) return;
  const input = $<HTMLInputElement>("form[data-search] input[name=q]");
  if (!input) return;
  e.preventDefault();
  input.focus();
  input.select();
});

const sent = (ok: boolean | undefined) => {
  if (!ok) toast("Your vote didn't go through. Try again later.");
};

const wireArticle = () => {
  const article = $("[data-article]");
  if (!article || article.dataset.wired) return;
  article.setAttribute("data-wired", "1");
  fetch(`/seen/${article.dataset.article}`, { credentials: "same-origin", keepalive: true }).catch(() => {});

  const links = $$<HTMLAnchorElement>(".toc a");
  if (links.length) {
    const byId = new Map(links.map((a) => [a.hash.slice(1), a]));
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => en.target.toggleAttribute("data-seen", en.isIntersecting));
        const first = $(".prose h2[id][data-seen], .prose h3[id][data-seen]");
        if (!first) return;
        links.forEach((a) => a.classList.toggle("on", a === byId.get(first.id)));
      },
      { rootMargin: "-80px 0px -60% 0px" },
    );
    $$(".prose h2[id], .prose h3[id]").forEach((h) => io.observe(h));
  }

  const vote = $("[data-vote]");
  if (!vote) return;
  const asking = $(".vote-ask", vote)!;
  const more = $<HTMLFormElement>(".vote-more", vote)!;
  const done = $(".vote-done", vote)!;
  const send = (helpful: "yes" | "no", comment = "") => {
    const body = net.form([
      ["article", vote.dataset.vote ?? ""],
      ["helpful", helpful],
      ["comment", comment],
    ]);
    asking.toggleAttribute("hidden", true);
    more.toggleAttribute("hidden", true);
    done.toggleAttribute("hidden", false);
    return post(net, "/feedback", body)
      .catch(() => undefined)
      .then((res) => sent(res?.ok));
  };
  $$<HTMLButtonElement>("[data-helpful]", vote).forEach((b) =>
    b.addEventListener("click", () => {
      const yes = saidYes(b.dataset.helpful);
      if (yes) return send("yes");
      asking.toggleAttribute("hidden", true);
      more.toggleAttribute("hidden", false);
      $<HTMLTextAreaElement>("textarea", more)?.focus();
    }),
  );
  more.addEventListener("submit", (e) => {
    e.preventDefault();
    send("no", $<HTMLTextAreaElement>("textarea", more)?.value ?? "");
  });
  $("[data-skip]", more)?.addEventListener("click", () => send("no"));
};

const sendImage = (file: File) => upload(net, file);

type EditorModule = { mount: (form: HTMLFormElement, hooks: { changed: () => void; upload: (file: File) => Promise<string>; toast: (text: string) => void }) => unknown };

let editorModule: Promise<EditorModule> | undefined;
const loadEditor = (src: string) =>
  (editorModule ??= new Promise<EditorModule>((resolve, reject) => {
    const script = el("script", { src });
    script.addEventListener("error", () => reject(new Error("The editor didn't load. Reload the page.")));
    script.addEventListener("load", () => resolve((window as unknown as { helpEditor: EditorModule }).helpEditor));
    document.head.append(script);
  }));

const wireEditor = () => {
  const form = $<HTMLFormElement>("form[data-editor]");
  if (!form || form.dataset.editorWired) return;
  form.setAttribute("data-editor-wired", "1");
  const ta = $<HTMLTextAreaElement>("[data-body]", form)!;
  const title = $<HTMLInputElement>("input[name=title]", form)!;
  const slug = $<HTMLInputElement>("[data-slug]", form)!;
  const state = $("[data-save-state]", form);
  slug.toggleAttribute("data-touched", !!slug.value);

  const changed = () => {
    form.setAttribute("data-dirty", "1");
    state?.replaceChildren("Unsaved");
  };
  const grow = () => {
    ta.style.setProperty("height", "auto");
    ta.style.setProperty("height", grownHeight(ta.scrollHeight));
  };
  grow();

  ta.addEventListener("input", () => (changed(), grow()));
  ta.addEventListener("grow", grow);
  $<HTMLInputElement>("input[name=summary]", form)!.addEventListener("input", changed);
  title.addEventListener("input", () => {
    const touched = slug.hasAttribute("data-touched");
    if (!touched) slug.value = slugOf(title.value);
    changed();
  });
  slug.addEventListener("input", () => (slug.toggleAttribute("data-touched", true), changed()));
  $$("select", form).forEach((s) => s.addEventListener("change", changed));

  document.addEventListener("keydown", (e) => {
    const saving = savesForm(e, document.contains(form));
    if (!saving) return;
    e.preventDefault();
    const published = $(".pill.published", form);
    const keep = $<HTMLButtonElement>(keepsStatus(!!published), form);
    form.requestSubmit(keep ?? undefined);
  });
  window.addEventListener("beforeunload", (e) => {
    const unsaved = losesWork(form.dataset.dirty, document.contains(form));
    if (unsaved) e.preventDefault();
  });

  if (form.dataset.editorJs)
    loadEditor(form.dataset.editorJs)
      .then((m) => m.mount(form, { changed, upload: sendImage, toast }))
      .catch((err: Error) => toast(err.message));
};

const wireSettings = () => {
  const accent = $<HTMLInputElement>("[data-accent]");
  if (accent && !accent.dataset.wired) {
    accent.setAttribute("data-wired", "1");
    const paint = (c: string) => {
      document.documentElement.style.setProperty("--accent", c);
      $$("[data-swatch]").forEach((s) => s.classList.toggle("on", s.dataset.swatch === c));
    };
    $$("[data-swatch]").forEach((s) => s.addEventListener("click", () => ((accent.value = s.dataset.swatch ?? accent.value), paint(accent.value))));
    accent.addEventListener("input", () => paint(accent.value));
  }
  const logo = $("[data-logo]");
  if (logo && !logo.dataset.wired) {
    logo.setAttribute("data-wired", "1");
    const input = $<HTMLInputElement>("[data-logo-input]", logo);
    const id = $<HTMLInputElement>("[data-logo-id]", logo)!;
    const show = (src?: string) => $(".logo-preview", logo)!.replaceChildren(src ? el("img", { src, height: "48", alt: "" }) : "");
    $("[data-logo-pick]", logo)?.addEventListener("click", () => input?.click());
    $("[data-logo-clear]", logo)?.addEventListener("click", () => ((id.value = ""), show()));
    input?.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      return sendImage(file)
        .then((uploaded) => {
          id.value = uploaded;
          show(URL.createObjectURL(file));
        })
        .catch((err: Error) => toast(err.message));
    });
  }
};

const wireCopy = () =>
  $$<HTMLButtonElement>("[data-copy]").forEach((b) => {
    if (b.dataset.wired) return;
    b.setAttribute("data-wired", "1");
    b.addEventListener("click", () => {
      const input = document.getElementById(b.dataset.copy ?? "") as HTMLInputElement | null;
      if (!input) return;
      input.select();
      return Promise.resolve()
        .then(() => navigator.clipboard.writeText(input.value))
        .then(() => toast("Copied"))
        .catch(() => toast("Select the key and copy it yourself."));
    });
    $<HTMLInputElement>("[data-select]")?.addEventListener("focus", (e) => (e.target as HTMLInputElement).select());
  });

const wire = () => {
  wirePosts();
  wireCopy();
  wireSearch();
  wireArticle();
  wireEditor();
  wireSettings();
};

wire();
