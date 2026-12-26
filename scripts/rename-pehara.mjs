// The project is called Pehara since 26 December 2026. This changes the former name in a whole checkout, the same way in
// every copy. For a branch from before the change, in this order:
//   1. commit your own work, then: git fetch, git merge ed0f655          the last version with the old name
//   2. git show origin/zaraar:scripts/rename-pehara.mjs > scripts/rename-pehara.mjs
//      node scripts/rename-pehara.mjs, then: git add -A, git commit
//   3. git merge -s ours c5fa84a                                         says that the same rename is already done here
//   4. git merge origin/zaraar
// It can run twice without harm. Lines with the words "old name" stay as they are, because phones, links and settings
// from before still use it.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const at = (path) => resolve(root, path);
const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 1e8 }).split("\0").filter(Boolean);

// The earlier flood project JalKavach keeps its name in its own papers. The Android app is changed by hand, because its
// ID and its saved settings must stay. This file explains the change.
const apart = [/^docs\/legacy-jalkavach\//, /^docs\/superpowers\//, /^JALKAVACH\.md$/, /^android\//, /^public\/vendor\//, /^scripts\/rename-pehara\.mjs$/];
const keep = new RegExp([
  "Zaraar21-cloud/JalKavach", "charan27teja/Kavach", // on GitHub
  "(?:org|in)[./]kavach\\b", "R\\.drawable\\.kavach", // the Android app
  "kavach_(?:models|more)", "kavach-(?:models\\.ipynb|scores|more-scores)", // names inside the notebook on Kaggle
  "Kavach-(?:Master|Work-Split)\\.pdf", "JALKAVACH(?:_ADMIN_KEY|_DB|\\.md)", "legacy-jalkavach", "jalkavach-v2", "jalkavach hooks",
  "kavach-sos:", "\"jalkavach\"", "name: jalkavach", // receipts that exist, and the old service that is online
  "builds on JalKavach", "the JalKavach flood app", "JalKavach baseline", "JalKavach 6d470b6", "Extend JalKavach", "the JalKavach microphone", "drawn for JalKavach", // where the project comes from
  "the one of JalKavach", "such as JalKavach", "old JalKavach desk", "JalKavach set\\b", "the JalKavach logo", "the JalKavach colours",
].join("|"), "g");
const words = [["कवच", "पहरा"], ["కవచ్", "పెహరా"], ["KAVACH", "PEHARA"], ["Kavach", "Pehara"], ["kavach", "pehara"]];
const swap = (text) => { for (const [from, to] of words) text = text.replaceAll(from, to); return text; };
function change(line) {
  if (/old name/i.test(line)) return line;
  let out = "", from = 0;
  for (const m of line.matchAll(keep)) { out += swap(line.slice(from, m.index)) + m[0]; from = m.index + m[0].length; }
  return out + swap(line.slice(from));
}

let texts = 0, moved = 0;
for (const path of files) {
  if (apart.some((a) => a.test(path)) || !existsSync(at(path))) continue;
  const raw = readFileSync(at(path));
  if (raw.includes(0)) continue; // a picture, a map or another binary file
  const old = raw.toString("utf8");
  if (!/kavach|कवच|కవచ్/i.test(old)) continue;
  const now = old.split("\n").map(change).join("\n");
  if (now !== old) { writeFileSync(at(path), now); texts++; }
}
for (const path of files) {
  if (apart.some((a) => a.test(path)) || !existsSync(at(path)) || !/kavach/i.test(path)) continue;
  if (/\.pdf$/i.test(path) || /^models\/gemma\/kavach/.test(path)) continue;
  const to = swap(path);
  if (to === path) continue;
  if (existsSync(at(to))) { console.warn("Already there, left alone: " + path); continue; }
  mkdirSync(dirname(at(to)), { recursive: true });
  renameSync(at(path), at(to));
  for (let dir = dirname(path); dir !== "."; dir = dirname(dir)) try { rmdirSync(at(dir)); } catch { break; } // only empty folders
  moved++;
}
console.log(texts + " files changed, " + moved + " files moved.");
