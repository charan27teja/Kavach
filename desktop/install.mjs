// Builds Pehara.exe on this computer and puts it on the desktop.
//   npm run desktop                          the program runs the desk of this folder
//   npm run desktop -- --folder ../Kavach    ... or the one of another copy of the project
//   npm run desktop -- --build               only builds, into tmp/desktop
// Nothing has to be installed for it: the compiler and the web engine (WebView2) are part of Windows 11.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const stop = (why) => { console.error(why); process.exit(1); };
if (process.platform !== "win32") stop("The program is for Windows. On other computers run npm run pehara and open http://127.0.0.1:3215/admin in a browser.");

const root = dirname(dirname(fileURLToPath(import.meta.url))), here = join(root, "desktop"), out = join(root, "tmp", "desktop");
const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1]; };
const folder = resolve(arg("--folder") ?? root), windows = process.env.SystemRoot ?? "C:\\Windows";
if (!existsSync(join(folder, "src", "pehara.ts"))) stop("There is no Pehara project in " + folder);

// The connection to the web engine, from Microsoft's package on NuGet. The checksum is NuGet's own.
const version = "1.0.4443.33", sum = "iNDOkbiSHNefKVZGSZcs6gMuyCIAd874TL/OIjkQV0Bh40VZDe08eBF/DNA1DAWnvnQqpVyHbj2LGdP4NKpwOQ==";
const kit = join(root, "tmp", "webview2-" + version), pack = join(kit, "kit.nupkg"), good = () => existsSync(pack) && createHash("sha512").update(readFileSync(pack)).digest("base64") === sum;
const parts = ["lib/net462/Microsoft.Web.WebView2.Core.dll", "lib/net462/Microsoft.Web.WebView2.WinForms.dll", "runtimes/win-x64/native/WebView2Loader.dll"];
mkdirSync(kit, { recursive: true });
mkdirSync(out, { recursive: true });
if (!good()) {
  console.log("Downloading the connection to the web engine (10 MB, once)");
  const res = await fetch(`https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/${version}/microsoft.web.webview2.${version}.nupkg`).catch((e) => stop("The download needs internet: " + e.message));
  if (!res.ok) stop("The download failed: " + res.status);
  writeFileSync(pack, Buffer.from(await res.arrayBuffer()));
  if (!good()) stop("The download is damaged. Run this again.");
}
execFileSync(join(windows, "System32", "tar.exe"), ["-xf", "kit.nupkg", ...parts], { cwd: kit });

const [core, forms] = parts.map((p) => join(kit, p)), file = (name) => join(here, name);
try {
  execFileSync(join(windows, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe"), ["/nologo", "/target:winexe", "/platform:x64", "/optimize+", "/codepage:65001", "/out:" + join(out, "Pehara.exe"),
    "/win32icon:" + file("pehara.ico"), "/win32manifest:" + file("app.manifest"), "/r:" + core, "/r:" + forms, "/r:System.Windows.Forms.dll", "/r:System.Drawing.dll",
    "/resource:" + file("pehara.ico") + ",pehara.ico", "/resource:" + file("pehara.png") + ",pehara.png", "/resource:" + file("bar.js") + ",bar.js", file("Pehara.cs")], { stdio: ["ignore", "pipe", "inherit"] });
} catch (e) { stop("Pehara.exe could not be built.\n" + (e.stdout ?? e.message)); }
for (const p of parts) copyFileSync(join(kit, p), join(out, p.split("/").at(-1)));
copyFileSync(file("app.config"), join(out, "Pehara.exe.config"));
if (process.argv.includes("--build")) { console.log("Built " + join(out, "Pehara.exe")); process.exit(); }

const home = join(process.env.LOCALAPPDATA, "Pehara"), exe = join(home, "Pehara.exe");
mkdirSync(home, { recursive: true });
for (const name of readdirSync(home)) if (name.endsWith(".old")) try { rmSync(join(home, name)); } catch { /* still open */ }
for (const name of ["Pehara.exe", "Pehara.exe.config", ...parts.map((p) => p.split("/").at(-1))]) {
  // Windows lets nobody overwrite a program that is open, but it can be moved aside. The new one runs from the next start on.
  if (existsSync(join(home, name))) renameSync(join(home, name), join(home, name + "." + Date.now() + ".old"));
  copyFileSync(join(out, name), join(home, name));
}
for (const name of readdirSync(home)) if (name.endsWith(".old")) try { rmSync(join(home, name)); } catch { /* still open */ }
writeFileSync(join(home, "folder.txt"), folder);
// The version that this was built from. When the project gets a newer desktop/, the program builds itself again.
let made = "";
try { made = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { /* without git */ }
writeFileSync(join(home, "built.txt"), made);
if (process.argv.includes("--no-icon")) { console.log("Pehara.exe is up to date"); process.exit(); }
const link = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
  "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $p=Join-Path ([Environment]::GetFolderPath('Desktop')) 'Pehara.lnk'; $s=(New-Object -ComObject WScript.Shell).CreateShortcut($p); $s.TargetPath=$env:PEHARA_EXE; $s.WorkingDirectory=Split-Path $env:PEHARA_EXE; $s.Description='Pehara control room'; $s.Save(); $p"],
  { env: { ...process.env, PEHARA_EXE: exe }, encoding: "utf8" }).trim();
console.log("Pehara is on the desktop: " + link + "\nIt runs the desk in " + folder);
