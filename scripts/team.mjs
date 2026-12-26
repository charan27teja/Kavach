// Assemble published teammate code and the coordination add-on without touching Git's index.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root=fileURLToPath(new URL("../",import.meta.url));
process.chdir(root);
const base="04fdd571136591dbf40f8c76300c5154f40848ea";
const additions=[
  "src/coordination.ts","src/shared/desk-matches.ts","src/shared/desk-store.ts",
  "public/coordination.js","public/coordination.css","public/coordination.html","public/coordination-map.js",
  "public/practice-report.js","public/practice-report.html","data/desk-replay.json","data/desk-watch.json",
  "docs/command-coordination.md","tests/coordination.test.ts",
  "integration/team.ts","integration/team.test.ts","integration/tsconfig.json","integration/residents.ts",
  "integration/README.md","integration/team.env.example"
];
const hash=createHash("sha256").update(base).update(readFileSync(fileURLToPath(import.meta.url)));
for(const file of additions) hash.update(file).update(readFileSync(file));
const digest=hash.digest("hex");
const folder=resolve("tmp","team-"+digest.slice(0,12));
const manifest=join(folder,"team-build.json");
if(!existsSync(manifest)) {
  if(existsSync(folder)) throw Error("Incomplete build directory: "+folder);
  const git=(...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
  if(git("rev-parse","--verify",base+"^{commit}")!==base) throw Error("Fetch the published teja history first.");
  const upstream=new Set(git("ls-tree","-r","--name-only",base).split("\n"));
  for(const file of additions) if(upstream.has(file)) throw Error("Upstream already owns "+file);
  mkdirSync("tmp",{recursive:true});
  const tmp=mkdtempSync(resolve("tmp","team-stage-"));
  const archive=join(tmp,"upstream.tar");
  git("archive","--format=tar","-o",archive,base);
  mkdirSync(folder);
  execFileSync("tar",["-xf",archive,"-C",folder]);
  for(const file of additions) {
    const out=join(folder,file);
    mkdirSync(dirname(out),{recursive:true});
    copyFileSync(file,out);
  }
  writeFileSync(manifest,JSON.stringify({teja:base,coordination:digest,files:additions},null,2)+"\n");
  // Only the temporary archive created above, never an existing workspace path.
  const {unlinkSync,rmdirSync}=await import("node:fs");
  unlinkSync(archive);
  rmdirSync(tmp);
}
console.log("Team build",folder);
if(!process.argv.includes("--prepare")) {
  if(!existsSync(join(folder,"node_modules",".package-lock.json"))) {
    const npm=process.platform==="win32"?"npm.cmd":"npm";
    execFileSync(npm,["ci","--ignore-scripts","--no-audit","--no-fund","--prefer-offline"],{
      cwd:folder,stdio:"inherit",shell:process.platform==="win32"
    });
  }
  if(process.argv.includes("--check")) {
    for(const args of [
      ["node_modules/typescript/bin/tsc","-p","integration/tsconfig.json"],
      ["--test","--test-concurrency=3","tests/**/*.test.ts","integration/team.test.ts"]
    ]) execFileSync(process.execPath,args,{cwd:folder,stdio:"inherit"});
  } else {
    const result=spawnSync(process.execPath,["integration/team.ts"],{cwd:folder,stdio:"inherit",
      env:{...process.env,TEAM_DATA:resolve(process.env.TEAM_DATA??"var/team")}});
    if(result.error) throw result.error;
    process.exitCode=result.status??1;
  }
}
