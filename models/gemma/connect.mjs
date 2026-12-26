// Connects Kavach to Gemma on Kaggle. See docs/gemma.md.
//   node models/gemma/connect.mjs cell             writes var/gemma-cell.txt, the cell to paste into the notebook
//   node models/gemma/connect.mjs https://…  [yes] saves the address the cell printed. "yes" allows sending practice text there
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL("../../" + path, import.meta.url)), env = at(".env");
const read = () => (existsSync(env) ? readFileSync(env, "utf8") : "");
const value = (name) => read().match(new RegExp("^" + name + "=(.*)$", "m"))?.[1].trim() ?? "";
/** Changes one line and leaves the rest of the file exactly as it is. */
function set(name, to) {
  const text = read(), line = new RegExp("^" + name + "=.*$", "m"), end = text && !text.endsWith("\n") ? "\n" : "";
  writeFileSync(env, line.test(text) ? text.replace(line, () => name + "=" + to) : text + end + name + "=" + to + "\n", { mode: 0o600 });
}

const [what, share] = process.argv.slice(2);
if (what === "cell") {
  if (!value("KAVACH_MODEL_KEY")) set("KAVACH_MODEL_KEY", randomBytes(32).toString("hex"));
  const hash = createHash("sha256").update(value("KAVACH_MODEL_KEY")).digest("hex");
  mkdirSync(at("var"), { recursive: true });
  writeFileSync(at("var/gemma-cell.txt"), readFileSync(at("models/gemma/serve.py"), "utf8").replace("@HASH@", hash));
  console.log("Paste var/gemma-cell.txt into a cell of the notebook and run it. It holds a fingerprint, not the key.");
} else if (/^https:\/\/[a-z0-9.-]+\/?$/.test(what ?? "")) {
  set("KAVACH_MODEL_URL", what.replace(/\/$/, ""));
  if (share === "yes") set("KAVACH_MODEL_SHARE", "yes");
  const ok = await fetch(value("KAVACH_MODEL_URL") + "/v1/models", { headers: { authorization: "Bearer " + value("KAVACH_MODEL_KEY") }, signal: AbortSignal.timeout(10000) }).then((r) => r.ok, () => false);
  console.log(ok ? "Gemma answers." : "Saved, but Gemma does not answer there yet.");
  console.log(value("KAVACH_MODEL_SHARE") === "yes" ? "Restart Kavach with npm run kavach." : 'Practice text is not sent yet. Run this again with "yes" at the end to allow it.');
} else {
  console.log("Use: node models/gemma/connect.mjs cell | <address> [yes]");
  process.exitCode = 1;
}
