// What Pehara is connected to right now, for the home screen of the control room. Every state comes from something that
// answered or did not answer, never from a setting alone. No number, name or address of a person is part of it.
import express from "express";
import type { SqliteIncidents } from "./shared/sqlite-incidents.ts";

export type State = "on" | "wait" | "down" | "off";
/** `seen`: when the other side answered last. `last`: when something came through it last. */
export type Connection = { id: string; name: string; group: "people" | "minds" | "data"; state: State; note: string; seen: number | null; last: number | null };
export type LineState = { via: string; state: State; note: string; seen?: number; phone?: number };
type Feed = { status: string; received?: number; data?: any };
export type Sources = {
  clock?: () => number; server?: boolean;
  lines?: () => LineState[];
  accounts?: () => { network: string; state: State; note: string; seen: number | null }[];
  radio?: () => { on: boolean; note: string; last: number | null } | null;
  feeds?: () => { feeds?: Record<string, Feed>; storms?: { at: number; names: string[] } | null; } | null;
  ground?: () => { status: string; at: number } | null;
  clouds?: () => number | null;
  river?: () => { gauge: { at: number; m: number }[] | null; lakes: { day: number } | null; seen: { gauge: number | null; lakes: number | null } } | null;
  soil?: () => { at: number; wet: number; seen: number } | null;
  gemini?: Probe; gemma?: Probe;
};
/** Asks a service now and then, and remembers what it said. */
export type Probe = { state: () => { state: State; note: string; seen: number | null } };
export function probe(ask: (() => Promise<boolean>) | null, every: number, words: { off: string; down: string; on: string }, clock = Date.now): Probe {
  let state: State = ask ? "wait" : "off", seen: number | null = null, asked = 0;
  const look = async () => { try { if (await ask!()) { state = "on"; seen = clock(); } else state = "down"; } catch { state = "down"; } };
  return { state() { if (ask && clock() - asked >= every) { asked = clock(); void look(); } return { state, note: state === "off" ? words.off : state === "down" ? words.down : state === "on" ? words.on : "Asking", seen }; } };
}

const MINUTE = 60_000, HOUR = 60 * MINUTE;
/** The SMS app reports at least every quarter of an hour. Longer than this, and the phone may be off. */
export const PHONE_SILENT = 50 * MINUTE;
const long = (ms: number) => ms < 90 * MINUTE ? Math.max(1, Math.round(ms / MINUTE)) + " min" : ms < 48 * HOUR ? Math.round(ms / HOUR) + " h" : Math.round(ms / HOUR / 24) + " days";

export function connections(store: SqliteIncidents, get: () => Sources, clock = Date.now) {
  const began = clock(), pages = new Map<string, number>();
  /** Phones and pages of residents that asked for something in the last minute and a half. Only counted. */
  function visit(session: string | undefined) {
    if (!session || !/^[a-f0-9]{32,64}$/.test(session)) return;
    pages.set(session, clock());
    if (pages.size > 20_000) for (const [k, at] of pages) if (clock() - at > 90_000) pages.delete(k);
  }
  function newest(channel: string, via?: string): number | null {
    const said = via ? Number(store.db.prepare("SELECT MAX(at) AS at FROM message_log WHERE via=? AND who='resident'").get(via)?.at) || 0 : 0;
    const row = store.db.prepare("SELECT MAX(json_extract(snapshot,'$.receivedAt')) AS at FROM incidents WHERE json_extract(snapshot,'$.report.channel')=?").get(channel), sent = Date.parse(String(row?.at ?? "")) || 0;
    return Math.max(said, sent) || null;
  }
  function rows(): Connection[] {
    const o = get(), now = clock(), lines = new Map((o.lines?.() ?? []).map((l) => [l.via, l])), out: Connection[] = [];
    const add = (group: Connection["group"], id: string, name: string, c: { state: State; note: string; seen?: number | null; last?: number | null }) => out.push({ id, name, group, state: c.state, note: c.note, seen: c.seen ?? null, last: c.last ?? null });
    const line = (via: string) => lines.get(via) ?? { state: "off" as const, note: "" };

    const sms = line("sms") as LineState, silent = sms.phone ? now - sms.phone : 0;
    add("people", "sms", "SMS", { ...sms, last: newest("sms", "sms"), ...(sms.state === "on" && silent > PHONE_SILENT ? { state: "down" as const, note: "The SMS phone was last online " + long(silent) + " ago" }
      : { note: sms.note || (sms.state === "on" ? "The SMS phone is online" : "Not switched on here") }) });
    const call = line("call") as LineState;
    add("people", "call", "Phone calls", { ...call, note: call.note || (call.state === "on" ? "The voice agent is ready" : "Not switched on here"), last: newest("voice", "call") });
    const telegram = line("telegram") as LineState;
    add("people", "telegram", "Telegram", { ...telegram, note: telegram.note || (telegram.state === "on" ? "Reading new messages" : "Not switched on here"), last: newest("telegram", "telegram") });
    const bluesky = o.accounts?.().find((a) => a.network === "Bluesky");
    add("people", "social", "Bluesky", bluesky ? { state: bluesky.state, note: bluesky.state === "on" ? "Reading posts and answering" : bluesky.note || "Connecting", seen: bluesky.seen, last: newest("social") } : { state: "off", note: "Not switched on here", last: newest("social") });
    const open = [...pages.values()].filter((at) => now - at < 90_000), n = open.length;
    add("people", "app", "App and web page", { state: "on", note: n ? n + (n === 1 ? " phone open now" : " phones open now") : "Open, nobody on it now", seen: n ? Math.max(...open) : null, last: newest("app") });
    const radio = o.radio?.();
    add("people", "relay", "Bluetooth SOS", radio ? { state: radio.on ? "on" : "down", note: radio.on ? "This computer listens" : radio.note, last: radio.last } : { state: "off", note: o.server ? "Phones with internet pass it on" : "Switched off here" });

    const gemini = o.gemini?.state(), gemma = o.gemma?.state();
    add("minds", "gemini", "Gemini", gemini ?? { state: "off", note: "No key" });
    add("minds", "gemma", "Gemma", gemma ?? { state: "off", note: "No model is set" });

    const river = o.river?.(), gauge = river?.gauge?.at(-1), soil = o.soil?.(), env = o.feeds?.(), feeds = env?.feeds ?? {}, clouds = o.clouds?.() ?? null, ground = o.ground?.();
    if (river) {
      add("data", "gauge", "Musi gauge", gauge ? { state: now - gauge.at < 36 * HOUR ? "on" : "wait", note: gauge.m.toFixed(2) + " m, water commission", seen: river.seen.gauge, last: gauge.at } : { state: "wait", note: "Waiting for the first reading" });
      add("data", "lakes", "City lakes", river.lakes ? { state: now - river.lakes.day < 8 * 24 * HOUR ? "on" : "wait", note: "Osman and Himayat Sagar", seen: river.seen.lakes, last: river.lakes.day } : { state: "wait", note: "Waiting for the report" });
    }
    const feed = (id: string, name: string, f: Feed | undefined, note: string) => add("data", id, name, !f || f.status === "loading" ? { state: "wait", note: "Loading" } : f.status === "fresh" ? { state: "on", note, seen: f.received, last: f.received } : f.status === "cached" ? { state: "wait", note: "Not answering, the last one is in use", seen: f.received, last: f.received } : { state: "down", note: "Not answering" });
    feed("weather", "Rain and wind", feeds.weather, "Forecast for 24 hours");
    feed("quakes", "Earthquakes", feeds.quakes, "Worldwide, from EMSC");
    if (ground) add("data", "ground", "Ground sensor", ground.status === "live" ? { state: "on", note: "Live shaking", seen: ground.at, last: ground.at } : { state: ground.status === "connecting" ? "wait" : "down", note: ground.status === "connecting" ? "Connecting" : "Not answering" });
    if (soil) add("data", "soil", "Soil wetness", { state: now - soil.at < 9 * 24 * HOUR ? "on" : "wait", note: Math.round(soil.wet * 100) + "%, from NASA", seen: soil.seen, last: soil.at });
    if (o.clouds) add("data", "clouds", "Satellite", clouds ? { state: now - clouds < 5 * HOUR ? "on" : "wait", note: "Clouds over India", seen: clouds, last: clouds } : { state: "wait", note: "Waiting for the first picture" });
    if (env && "storms" in env) add("data", "storms", "Cyclone alerts", env.storms ? { state: "on", note: env.storms.names.length ? env.storms.names.join(", ") : "No cyclone near India", seen: env.storms.at, last: env.storms.at } : { state: "wait", note: "Waiting for the list" });
    return out;
  }
  const router = express.Router(); // mounted behind the officer check of the desk
  router.get("/", (_req, res) => { res.set("Cache-Control", "no-store").json({ now: clock(), since: began, server: !!get().server, rows: rows() }); });
  return { router, visit, rows };
}
