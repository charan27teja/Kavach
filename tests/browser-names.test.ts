import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// The pages are plain JavaScript, so nothing else notices a name that does not exist or is used before it is made.
// Such a mistake shows only when somebody presses the button that needs it.
test("the pages use no missing names and none before they exist", () => {
  const pages = ["command.js", "resident.js", "coordination.js", "tagged.js"].map((name) => fileURLToPath(new URL("../public/" + name, import.meta.url)));
  const program = ts.createProgram(pages, { allowJs: true, checkJs: true, noEmit: true, skipLibCheck: true, strict: false, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"], types: [] });
  const wrong = new Set([2304, 2305, 2307, 2448, 2451, 2552, 2588, 2614, 2724, 18004]), found: string[] = [];
  for (const file of program.getSourceFiles()) {
    if (!/\/public\//.test(file.fileName) || /\/(vendor|atlas)\//.test(file.fileName)) continue;
    for (const d of program.getSemanticDiagnostics(file)) if (wrong.has(d.code) && !/'\/vendor\//.test(ts.flattenDiagnosticMessageText(d.messageText, " "))) found.push(file.fileName.split("/public/")[1] + ":" + (file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1) + " " + ts.flattenDiagnosticMessageText(d.messageText, " "));
  }
  assert.deepEqual(found, []);
});
