// node scripts/kavach-vehicles/build.mjs [id …]   Builds the 3D vehicles of the control room into public/kavach/vehicles.
import { build } from "../../tmp/render/node_modules/esbuild/lib/main.js";
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : ["wheel", "engine", "truck", "pickup", "trailer", "boat"];
mkdirSync("public/kavach/vehicles", { recursive: true });
await build({ nodePaths: [resolve("tmp/render/node_modules")], bundle: true, platform: "node", format: "esm", logLevel: "error", entryPoints: ["scripts/kavach-vehicles/vehicles.mjs"], outfile: "tmp/render/models/vehicles.mjs" });
for (const id of wanted) { const r = spawnSync(process.execPath, ["tmp/render/models/vehicles.mjs", id], { stdio: "inherit" }); if (r.status) process.exitCode = 1; }
