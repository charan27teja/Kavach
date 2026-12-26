// node scripts/hyderabad/models/build.mjs [id …]   Rebuilds landmark models in parallel processes.
import { build } from "../../../tmp/render/node_modules/esbuild/lib/main.js";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { readdirSync } from "node:fs";

const here = "scripts/hyderabad/models/",
  shared = new Set(["kit.mjs", "deccan.mjs", "civic.mjs", "musi-kit.mjs", "snist-kit.mjs", "snist-ground.mjs", "build.mjs"]);
const all = readdirSync(here).filter((f) => f.endsWith(".mjs") && !shared.has(f)).map((f) => f.slice(0, -4));
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : all;
await build({
  nodePaths: [resolve("tmp/render/node_modules")],
  bundle: true, loader: { ".json": "json" }, platform: "node", format: "esm", logLevel: "error",
  entryPoints: wanted.map((id) => here + id + ".mjs"),
  outdir: "tmp/render/models", outExtension: { ".js": ".mjs" },
});
const queue = [...wanted];
let failed = 0;
await Promise.all(
  // Each model bakes on several threads, so only two run at once.
  Array.from({ length: 2 }, async () => {
    for (let id; (id = queue.shift()); )
      await new Promise((done) =>
        spawn(process.execPath, ["tmp/render/models/" + id + ".mjs"], { stdio: "inherit" }).on("exit", (code) => {
          if (code) failed++;
          done();
        }),
      );
  }),
);
process.exitCode = failed ? 1 : 0;
