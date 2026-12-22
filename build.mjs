//purity:shell
import { build } from "esbuild";
import { cp } from "node:fs/promises";

await Promise.all([
  build({
    entryPoints: ["src/index.ts", "src/migrate.ts"],
    outdir: "dist",
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    sourcemap: "linked",
    legalComments: "none",
    logLevel: "warning",
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  }),
  build({
    entryPoints: ["src/client/app.ts", "src/client/editor.ts", "src/client/app.css"],
    outdir: "dist/client",
    bundle: true,
    minify: true,
    platform: "browser",
    format: "iife",
    target: "es2022",
    legalComments: "none",
    logLevel: "warning",
    external: ["/assets/*"],
  }),
  cp("src/client/fonts", "dist/client/fonts", { recursive: true }),
]);
