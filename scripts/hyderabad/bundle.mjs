import { build } from "../../tmp/render/node_modules/esbuild/lib/main.js";
import { resolve } from "node:path";

const options = { nodePaths: [resolve("tmp/render/node_modules")], bundle: true, minify: true, format: "esm", target: "es2022" };
await Promise.all([
  build({
    ...options,
    format: "iife",
    alias: {
      pbf: resolve("tmp/render/node_modules/pbf"),
      "@mapbox/vector-tile": resolve("tmp/render/node_modules/@mapbox/vector-tile"),
    },
    entryPoints: ["scripts/hyderabad/district.js"],
    outfile: "public/atlas/district.js",
  }),
  build({
    ...options,
    stdin: { contents: 'export {Protocol} from "pmtiles";', resolveDir: process.cwd() },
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
