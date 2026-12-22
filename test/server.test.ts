import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { articleGate, askedFor } from "../src/routes/public.ts";
import { settingsToSave, teamGate } from "../src/routes/team.ts";
import { post, type Net } from "../src/client/flow.ts";
import type { Article, Settings, Viewer } from "../src/model.ts";

const anyone: Viewer = { team: false, editor: false, name: "" };
const staff: Viewer = { team: true, editor: false, name: "Sam" };
const editor: Viewer = { team: true, editor: true, name: "Dana" };
const article = (over: Partial<Article>) => ({ slug: "a", status: "published", visibility: "public", ...over }) as Article;

test("what an article's address answers", () => {
  const table: [string, Parameters<typeof articleGate>[0], Viewer, string | number][] = [
    ["public", article({}), anyone, "shown"],
    ["moved", { redirect: "b" }, anyone, "/a/b"],
    ["missing", undefined, anyone, 404],
    ["a draft", article({ status: "draft" }), staff, 404],
    ["a draft for an editor", article({ status: "draft" }), editor, "shown"],
    ["team only, signed out", article({ visibility: "team" }), anyone, "/.whisk/login?return=%2Fa%2Fa"],
    ["team only, staff", article({ visibility: "team" }), staff, "shown"],
  ];
  for (const [name, found, v, want] of table) {
    const gate = articleGate(found, { v, path: "/a/a" }, false);
    assert.equal("stop" in gate ? (gate.stop.to ?? gate.stop.opts?.status) : "shown", want, name);
  }
  assert.deepEqual(askedFor("returns.md"), { asMarkdown: true, slug: "returns" });
});

test("who gets into the team pages", () => {
  const at = (v: Viewer, demo: boolean) => {
    const answer = teamGate({ v, path: "/team" }, demo);
    return answer && (answer.to ?? answer.opts?.status ?? answer.title);
  };
  assert.equal(at(editor, false), undefined);
  assert.equal(at(anyone, false), "/.whisk/login?return=%2Fteam");
  assert.equal(at(staff, false), 403);
  assert.equal(at(anyone, true), "Look around");
});

test("the demo keeps its contact address and logo", () => {
  const current = { contact_email: "a@example.com", logo_id: "old" } as Settings;
  const wanted = { contact_email: "b@example.com", logo_id: "new" } as Settings;
  assert.deepEqual(settingsToSave(true, wanted, current), { contact_email: "", logo_id: "old" });
  assert.equal(settingsToSave(false, wanted, current), wanted);
});

test("a challenged post is solved and sent again", async () => {
  const challenge = { algorithm: "SHA-256", challenge: createHash("sha256").update("salt1234").digest("hex"), salt: "salt", signature: "sig", maxnumber: 3000 };
  const sent: (string | undefined)[] = [];
  const refusal = JSON.stringify({ error: { code: "CHALLENGE_REQUIRED", details: { challenge } } });
  const net: Net = {
    fetch: (_url, init) => {
      const proof = (init?.headers as Record<string, string>)["X-Altcha"];
      sent.push(proof);
      return Promise.resolve(proof ? new Response("ok") : new Response(refusal, { status: 403, headers: { "content-type": "application/json" } }));
    },
    digest: (text) => Promise.resolve(Uint8Array.from(createHash("sha256").update(text).digest()).buffer),
    all: Promise.all.bind(Promise),
    form: () => new FormData(),
  };
  assert.equal((await post(net, "/feedback", "x")).status, 200);
  assert.equal(JSON.parse(atob(sent[1]!)).number, 1234);
});
