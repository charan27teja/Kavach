// Local, disposable desk. Only read the two Gemini settings, never start message channels.
import { parseEnv } from "node:util";
import { readFileSync } from "node:fs";
import { operations } from "../src/operations.ts";

const source = process.argv[2];
const config = source ? parseEnv(readFileSync(source, "utf8")) : process.env;
const key = config.GEMINI_API_KEY?.trim();
if (!key) throw Error("Set GEMINI_API_KEY or pass the path to your local Gemini .env file.");
if (config.GEMINI_LIVE_MODEL) process.env.GEMINI_LIVE_MODEL = config.GEMINI_LIVE_MODEL;
const app = operations({ file: ":memory:", showcase: { phoneOrigin: null }, voice: { key } });
const port = Number(process.env.PORT || 3101);
app.listen(port, "127.0.0.1", () => console.log("Pehara voice exercise · http://127.0.0.1:" + port + "/resident"));
