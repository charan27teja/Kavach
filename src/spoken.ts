// Speak to report, as in JalPehara. The browser talks to Gemini directly with a pass that works once, and this server
// keeps the key, the rules of the call and the limits. The report itself takes the same way as a written one.
import { readFileSync } from "node:fs";
import express from "express";
import { limited } from "./limits.ts";
import { z } from "zod";
import { loadCity } from "./city.ts";
import { haversineKm } from "./geo.ts";
import { Places, sound } from "./places.ts";
import type { Hazard } from "./shared/contracts.ts";
import { SPEECH, voicePass, type Speech } from "./voice.ts";
// @ts-expect-error Shared browser directory.
import { cityOf } from "../public/command-cities.js";
// @ts-expect-error Shared speech spelling corrections.
import { spokenPlace } from "../public/voice-location.js";

/** What a resident can report here. Anything else is written down as Other, never refused. */
export const KINDS: Hazard[] = ["flood", "earthquake", "cyclone", "landslide", "other"];
export const LINE = { name: "Pehara", kinds: KINDS };
type Spot = { name: string; lat: number; lng: number; radius: number };
const HOME = "hyderabad", WINDOW_MS = 600_000;
const point = z.strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().nonnegative().optional() });
const city = z.string().refine((id) => cityOf(id), "There is no desk for this city.");

/** The places of a city that a caller may name. Points come from our own list, never from Gemini. */
class Spots {
  #home?: Places;
  #hoods?: Record<string, { hoods: [string, number, number][] }>;
  #places() { return (this.#home ??= new Places(loadCity(HOME))); }
  #list(id: string): Spot[] {
    this.#hoods ??= JSON.parse(readFileSync(new URL("../public/pehara/places.json", import.meta.url), "utf8"));
    return (this.#hoods![id]?.hoods ?? []).map(([name, lat, lng]) => ({ name, lat, lng, radius: 500 }));
  }
  names(id: string): string[] { return id === HOME ? this.#places().names : this.#list(id).map((s) => s.name); }
  find(id: string, place: string, area = ""): Spot | null {
    if (id === HOME) return this.#places().find(spokenPlace(place, id), spokenPlace(area, id));
    const said = [place, area].map(sound).filter((s) => s.length > 3);
    return this.#list(id).filter((s) => said.some((t) => t.includes(sound(s.name)))).sort((a, b) => b.name.length - a.name.length)[0] ?? null;
  }
  beside(id: string, p: { lat: number; lng: number }): string | null {
    if (haversineKm(cityOf(id).center, p) > 45) return null;
    if (id === HOME) return this.#places().beside(p);
    const near = this.#list(id).map((s) => ({ s, km: haversineKm(s, p) })).sort((a, b) => a.km - b.km)[0];
    return near?.km < 2 ? "Near " + near.s.name : "Shared location";
  }
}

export function spokenRoutes(voice: { key: string; get?: typeof fetch } | null) {
  const router = express.Router(), spots = new Spots(), calls = new Map<string, number[]>();
  router.use(["/voice", "/place"], express.json({ limit: "4kb" }), (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const origin = req.get("origin");
    if (origin && !["https://" + req.get("host"), "http://" + req.get("host")].includes(origin)) return res.status(403).json({ error: "Use the app on this server." });
    if (!/^[a-f0-9]{32,64}$/.test(req.get("x-session-id") ?? "")) return res.status(400).json({ error: "Open a new browser session." });
    if (req.method === "POST" && !req.is("application/json")) return res.status(400).json({ error: "Use a JSON request." });
    next();
  });
  router.get("/voice", (_req, res) => { res.json({ on: !!voice }); });
  router.post("/voice", async (req, res) => {
    const asked = z.strictObject({ language: z.enum(Object.keys(SPEECH) as [Speech, ...Speech[]]), city, point: point.optional(), retry: z.boolean().optional() }).safeParse(req.body);
    if (!asked.success) return void res.status(400).json({ error: "Choose a language and a city." });
    if (!voice) return void res.status(503).json({ error: "Voice is not set up here. Use the form." });
    // Each call costs live audio, so one person cannot start many.
    const now = Date.now(), fresh = (list: number[] = []) => list.filter((t) => now - t < WINDOW_MS), who = req.get("x-session-id")!;
    for (const [k, list] of calls) if (!fresh(list).length) calls.delete(k);
    const mine = fresh(calls.get(who));
    if (limited() && (mine.length >= 6 || [...calls.values()].flatMap(fresh).length >= 40)) return void res.status(429).json({ error: "Voice is busy. Use the form, or try again in a few minutes." });
    calls.set(who, [...mine, now]);
    const { language, city: id, point: at, retry } = asked.data, near = at ? spots.beside(id, at) : null;
    try {
      res.json({ ...(await voicePass(voice.key, language, near, true, { names: spots.names(id) }, voice.get, retry ? "gemini-4-live" : undefined, LINE)), near });
    } catch (error) {
      console.error((error as Error).message);
      res.status(503).json({ error: "Voice is not available right now. Use the form." });
    }
  });
  router.post("/place", (req, res) => {
    const asked = z.strictObject({ place: z.string().max(200), area: z.string().max(200).optional(), city }).safeParse(req.body);
    if (!asked.success) return void res.status(400).json({ error: "Name a place." });
    const known = spots.find(asked.data.city, asked.data.place, asked.data.area);
    res.json(known ? { name: known.name, point: { lat: known.lat, lng: known.lng, accuracy: known.radius } } : {});
  });
  return router;
}
