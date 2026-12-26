import "./old-name.ts";
import { createLiveGateway } from "./ai/gateway.ts";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { operations } from "./operations.ts";
import { AlertFeed } from "./shared/alerts.ts";

import { environmentMonitor } from "./environment.ts";

// Enable the public non-commercial feeds only in the monitoring drill.
const monitor = process.argv.includes("--monitor") ? environmentMonitor() : undefined;
const source = process.argv.slice(2).find(arg => arg !== "--monitor");
const config = source ? parseEnv(readFileSync(source, "utf8")) : {};
const key = config.GEMINI_API_KEY?.trim();
if (config.GEMINI_LIVE_MODEL) process.env.GEMINI_LIVE_MODEL = config.GEMINI_LIVE_MODEL;
const alerts = new AlertFeed();
alerts.exercise({
  id: "drill-1", region: "hyderabad", hazard: "flood", source: "Pehara drill", severity: "moderate",
  headline: "Fictional river gauge rising at the training site.",
  issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600000).toISOString(),
});

// Optional approved gateway returning the normalized JSON array described in docs.
// Remote refresh is independent of local intake and never triggers real dispatch.
const endpoint = process.env.PEHARA_ALERT_URL;
const provider = process.env.PEHARA_ALERT_SOURCE?.trim();
if (endpoint && provider && /^https:\/\//i.test(endpoint)) {
  async function refresh() {
    const ok = await alerts.refresh(provider!, async () => {
      const response = await fetch(endpoint!, { signal: AbortSignal.timeout(5000), redirect: "error" });
      if (!response.ok) throw Error("Alert source unavailable");
      return response.json();
    });
    if (!ok) console.warn("Alert refresh failed. Unexpired records are marked cached.");
    setTimeout(refresh, 60_000).unref();
  }
  void refresh();
}
// The exercise reader is opt-in and only receives officer-selected fictional text.
const review = (config.PEHARA_TEXT_REVIEW ?? config.KAVACH_TEXT_REVIEW) === "true"; // the second is the old name
if (key && review) process.env.GEMINI_API_KEY = key;
const reader = key && review ? createLiveGateway() : null;
const app = operations({ exerciseReader: reader, file: ":memory:", exercise: true, environment: monitor?.snapshot, alerts, localSetup: true, voice: key ? { key } : null });
const port = Number(process.env.PORT ?? (monitor ? 3102 : 3100));
app.listen(port, "127.0.0.1", () => {
  monitor?.start();
  console.log("Pehara reporting drill · http://127.0.0.1:" + port + "/exercise · see docs/shared-api.md");
}).on("close", () => monitor?.stop());
