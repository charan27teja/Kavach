// Connects Pehara to Gemma on Kaggle. See docs/gemma.md.
//   npm run gemma                    says what is missing and whether Gemma answers
//   npm run gemma https://…  [yes]   saves the address the notebook printed. "yes" allows sending the text of reports there
//   npm run gemma cell               only for whoever runs the notebook: writes var/gemma-cell.txt, the cell to paste into it
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL("../../" + path, import.meta.url)), env = at(".env");
const read = () => (existsSync(env) ? readFileSync(env, "utf8") : "");
const line = (name) => read().match(new RegExp("^" + name + "=(.*)$", "m"))?.[1].trim();
const value = (name) => line(name) ?? line(name.replace(/^PEHARA_/, "KAVACH_")) ?? ""; // the second is the old name
/** Changes one line and leaves the rest of the file exactly as it is. */
function set(name, to) {
  const text = read(), line = new RegExp("^" + name + "=.*$", "m"), end = text && !text.endsWith("\n") ? "\n" : "";
  writeFileSync(env, line.test(text) ? text.replace(line, () => name + "=" + to) : text + end + name + "=" + to + "\n", { mode: 0o600 });
}

const [what, share] = process.argv.slice(2);
if (what === "cell") {
  if (!value("PEHARA_MODEL_KEY")) set("PEHARA_MODEL_KEY", randomBytes(32).toString("hex"));
  const hash = createHash("sha256").update(value("PEHARA_MODEL_KEY")).digest("hex");
  mkdirSync(at("var"), { recursive: true });
  writeFileSync(at("var/gemma-cell.txt"), readFileSync(at("models/gemma/serve.py"), "utf8").replace("@HASH@", hash));
  console.log("Paste var/gemma-cell.txt into a cell of the notebook and run it. It holds a fingerprint, not the key.");
} else if (!what || /^https:\/\/[a-z0-9.-]+\/?$/.test(what)) {
  if (what) set("PEHARA_MODEL_URL", what.replace(/\/$/, ""));
  if (what && share === "yes") set("PEHARA_MODEL_SHARE", "yes");
  const url = value("PEHARA_MODEL_URL"), key = value("PEHARA_MODEL_KEY"), open = value("PEHARA_MODEL_SHARE").toLowerCase() === "yes";
  const status = url && key ? await fetch(url + "/v1/models", { headers: { authorization: "Bearer " + key }, signal: AbortSignal.timeout(10000) }).then((r) => r.status, () => 0) : 0;
  const missing = [
    !key && "The key is missing. Ask whoever runs the notebook for it in a private chat and put PEHARA_MODEL_KEY=... into .env.",
    !url && "The address is missing. Run: npm run gemma <address> yes",
    url && key && status === 404 && "Something answers there, but not with this key. Compare PEHARA_MODEL_KEY in .env with whoever runs the notebook.",
    url && key && status !== 200 && status !== 404 && "Gemma does not answer. The notebook is off, still starting, or has a newer address.",
    !open && 'Nothing is sent yet. Run: npm run gemma <address> yes   ("yes" allows sending the text of reports there)',
  ].filter(Boolean);
  console.log(missing.length ? missing.join("\n") : "Gemma answers. A running desk uses it within a few seconds, no restart needed.");
  if (missing.length) process.exitCode = 1;
} else {
  console.log("Use: npm run gemma | npm run gemma <address> [yes] | npm run gemma cell");
  process.exitCode = 1;
}
