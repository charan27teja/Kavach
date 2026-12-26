import { build } from "../../tmp/render/node_modules/esbuild/lib/main.js";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";

/** Every place laid out by hand, campus/*.json, as one list for the worker. */
const surveys = {
  name: "surveys",
  setup(b) {
    b.onResolve({ filter: /^surveys$/ }, (a) => ({ path: a.path, namespace: "surveys" }));
    b.onLoad({ filter: /.*/, namespace: "surveys" }, () => {
      const files = readdirSync("scripts/hyderabad/campus").filter((f) => f.endsWith(".json")).sort();
      return { contents: files.map((f, i) => `import s${i} from "./${f}";`).join("") + `export default [${files.map((_, i) => "s" + i)}];`, resolveDir: resolve("scripts/hyderabad/campus") };
    });
  },
};

const options = { nodePaths: [resolve("tmp/render/node_modules")], bundle: true, minify: true, format: "esm", target: "es2022" };
await Promise.all([
  build({
    ...options,
    format: "iife",
    alias: {
      pbf: resolve("tmp/render/node_modules/pbf"),
      "@mapbox/vector-tile": resolve("tmp/render/node_modules/@mapbox/vector-tile"),
    },
    plugins: [surveys],
    entryPoints: ["scripts/hyderabad/district.js"],
    outfile: "public/atlas/district.js",
  }),
  build({
    ...options,
    stdin: { contents: 'export {Protocol, PMTiles} from "pmtiles"; export {rises, DRY} from "./scripts/hyderabad/heights.js";', resolveDir: process.cwd() },
    outfile: "public/atlas/pm.js",
  }),
  build({
    ...options,
    // Preserve Three's GLSL whitespace as escaped text in the generated bundle.
    supported: { "template-literal": false },
    entryPoints: ["scripts/hyderabad/monument.js"],
    outfile: "public/atlas/monument.js",
  }),
]);
