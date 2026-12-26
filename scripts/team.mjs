// Both upstream modules are part of this worktree. Never rebuild a pinned
// checkout or install dependencies behind the operator's back.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
if (process.argv.includes("--check")) {
  for (const args of [
    ["node_modules/typescript/bin/tsc","--noEmit"],
    ["--test","--test-concurrency=3","tests/**/*.test.ts","integration/*.test.ts"],
  ]) {
    const child = spawnSync(process.execPath,args,{stdio:"inherit"});
    if(child.error) throw child.error;
    if(child.status!==0) process.exit(child.status??1);
  }
} else if (process.argv.includes("--prepare")) {
  console.log(process.cwd());
} else {
  const {startTeam} = await import("../integration/team.ts");
  startTeam();
}
