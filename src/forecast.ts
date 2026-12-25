import { readFileSync } from "node:fs";
import { forecast, type Forecast } from "./shared/intelligence.ts";
import { point, region } from "./shared/contracts.ts";
import { z } from "zod";

const archive = z.object({
  frames: z.array(z.object({
    date:z.iso.date(), rainMm:z.number().nonnegative(), flowM3s:z.number().nonnegative(),
    syntheticDepthM:z.number().nonnegative(),
  })),
  areas:z.array(z.object({id:region, name:z.string(), point, syntheticOffsetM:z.number(), syntheticExposed:z.int().positive()})),
}).parse(JSON.parse(readFileSync(new URL("../data/replay-2025-09.json",import.meta.url),"utf8")));

export function summarize(runs: (number | null)[]) {
  const valid = runs.filter(x => x !== null);
  const fraction = (limit:number) => valid.length ? valid.filter(d => d >= limit).length / valid.length : null;
  return { validRuns:valid.length, chanceWaist:fraction(1), chanceKnee:fraction(0.5) };
}

// Scenario depths are independent of the archived grid readings. They are NOT a calibrated
// conversion of historical discharge. Apply an illustrative release only to a gate-free baseline.
export function scenarioDepths(baseM:number, offsetM:number, releaseM3s:number, alreadyIncluded:boolean) {
  if (![baseM,offsetM,releaseM3s].every(Number.isFinite) || releaseM3s < 0 || (alreadyIncluded && releaseM3s > 0))
    throw Error("Invalid or duplicate release");
  return Array.from({length:51},(_,i) => Math.max(0,
    Math.round((baseM - offsetM + releaseM3s / 2000 + (i - 25) / 80) * 1000) / 1000));
}

export function replay() {
  return archive.frames.map(({date,rainMm,flowM3s,syntheticDepthM},index) => ({
    date, rainMm, flowM3s,
    zones:archive.areas.map(area => ({
      name:area.name, point:area.point,
      scenarios: [0,850].map(gates_m3s => {
        const runs = scenarioDepths(syntheticDepthM,area.syntheticOffsetM,gates_m3s,false);
        const { validRuns,chanceWaist,chanceKnee } = summarize(runs);
        const previous = index && archive.frames[index-1].syntheticDepthM;
        const prior = summarize(scenarioDepths(previous,area.syntheticOffsetM,0,false)).chanceKnee ?? 0;
        const minutesLeft = 180, minutesNeeded = 60 + Math.ceil(area.syntheticExposed / 50) * 25;
        let step: Forecast["step"] = "review";
        if (validRuns === runs.length && chanceKnee !== null && chanceWaist !== null) {
          if (chanceWaist >= 0.7) step = minutesLeft > minutesNeeded ? "evacuate" : "review";
          else if (chanceKnee >= 0.5 && prior >= 0.5) step = "get-ready";
          else if (chanceKnee >= 0.3) step = "watch";
        }
        return forecast.parse({ exercise:true,revision:index+1, region:"hyderabad",area:area.id,
          issuedAt:date+"T00:00:00+05:30",source:"Synthetic depth scenarios", model:"exercise-v1",
          mode:"replay",unit:"m",gates_m3s,runs,validRuns,chanceWaist,step,
          exposed:area.syntheticExposed,minutesLeft,minutesNeeded });
      })
    }))
  }));
}
