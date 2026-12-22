//purity:shell
import { readdir, readFile } from "node:fs/promises";
import { sql } from "./db.js";
import { pendingMigrations } from "./input.js";
import { seed } from "./seed.js";

await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
const done = new Set((await sql<{ name: string }[]>`select name from schema_migrations`).map((r) => r.name));
const files = pendingMigrations(await readdir("migrations"), done);
for (const f of files) {
  const text = await readFile(`migrations/${f}`, "utf8");
  await sql.begin(async (tx) => {
    await tx.unsafe(text);
    await tx`insert into schema_migrations (name) values (${f})`;
  });
  console.log(`applied ${f}`);
}
const seeded = await seed(sql, { activity: process.env.DEMO === "1" });
if (seeded) console.log("added the sample help center");
await sql.end();
