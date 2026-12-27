// The ear of a server. Pehara on a server cannot hear Bluetooth, so a desk on a laptop listens for it: every call for help, name,
// voice message and wish for a call goes on to the server, and its answers and warnings go back into the air. Nothing is kept here
// longer than it takes, and phones cannot tell the difference. It needs no key: it uses the same open entrance as the app.
import { randomBytes } from "node:crypto";
import { decodeWarning, encodeWarning, type Warning } from "./alert-packet.ts";
import { type Answer, answersOf, decodePiece, decodeSos, encodeAnswers, encodeHeard, fromHex, toHex } from "./sos-packet.ts";
import { decodeWhoPart } from "./sos-who.ts";

const QUIET = 10 * 60_000, OLD = 24 * 3600_000, ASK = 12_000, MOST = 40;
type Call = { packet: Uint8Array; update: number; hops: number; heard: number; sent: number; asked: number; answer: Answer };
type Name = { edition: number; parts: Map<number, Uint8Array>; total: number; sent: boolean };
type Clip = { id: number; take: number; total: number; parts: Map<number, Uint8Array>; at: number; tried: number };

export function bridge(origin: string, o: { get?: typeof fetch; clock?: () => number; log?: (text: string) => void; every?: number } = {}) {
  const get = o.get ?? fetch, now = o.clock ?? Date.now, log = o.log ?? console.log, headers = { "x-session-id": randomBytes(24).toString("hex") };
  const calls = new Map<number, Call>(), names = new Map<number, Name>(), clips = new Map<string, Clip>(), whole = new Map<number, { take: number; at: number }>(), wishes = new Set<number>();
  let warnings: Warning[] = [], warned = 0, busy = false, down = false, closed = false;
  const hooks = new Set<() => void>(), changed = () => { for (const f of hooks) f(); };
  const onChange = (f: () => void) => { hooks.add(f); return () => hooks.delete(f); };
  const send = (path: string, init: RequestInit = {}) => get(origin + "/api/v1/" + path, { ...init, headers: { ...headers, ...init.headers as Record<string, string> }, redirect: "error", signal: AbortSignal.timeout(12_000) });
  const json = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
  let kick: NodeJS.Timeout | undefined;
  /** News leave almost at once. A short moment collects the name that follows an SOS. */
  const soon = () => { kick ??= setTimeout(() => { kick = undefined; void work(); }, 150); };

  async function work() {
    if (busy || closed) return;
    busy = true;
    try {
      const t = now();
      for (const [id, c] of calls) if (t - c.heard > QUIET) { calls.delete(id); names.delete(id); }
      for (const [key, c] of clips) if (t - c.at > QUIET) clips.delete(key);
      const due = [...calls].filter(([id, c]) => c.sent < c.update || t - c.asked >= ASK || (names.has(id) && !names.get(id)!.sent && names.get(id)!.parts.size === names.get(id)!.total && t - c.asked >= 1000)).sort((a, b) => a[1].sent - b[1].sent).slice(0, MOST);
      if (due.length) {
        const known = due.map(([id, c]) => ({ id, c, update: c.update })), named = known.map(({ id }) => names.get(id)).filter((n): n is Name => !!n && !n.sent && n.parts.size === n.total), about: Uint8Array[] = [], told: Name[] = [];
        for (const n of named) if (about.length + n.parts.size <= 50 - known.length) { about.push(...n.parts.values()); told.push(n); }
        for (const { c } of known) c.asked = t;
        const r = await send("resident/sos?heard=bluetooth", json({ packets: [...known.map(({ c }) => c.packet), ...about].map(toHex) }));
        if (!r.ok) throw Error("the server answered " + r.status);
        const { answers } = await r.json() as { answers: { answer: string }[] };
        let news = false;
        known.forEach(({ id, c, update }, i) => {
          const a = answersOf.find((x) => x === answers[i]?.answer) ?? "none";
          if (a === "none") return; // the server could not use it, so it is tried again
          if (c.sent < 0) log("Offline SOS: a call for help is on the server.");
          c.sent = Math.max(c.sent, update);
          if (a !== c.answer) { c.answer = a; news = true; }
          void id;
        });
        for (const n of told) n.sent = true;
        if (news) changed();
      }
      for (const [key, c] of clips) if (c.parts.size === c.total && t - c.tried >= 4000) {
        c.tried = t;
        const r = await send("resident/sos/voice?id=" + c.id.toString(16).padStart(8, "0") + "&take=" + c.take, { method: "POST", body: Buffer.concat(Array.from({ length: c.total }, (_, n) => c.parts.get(n)!)), headers: { "content-type": "audio/ogg" } });
        if (r.ok) { clips.delete(key); whole.set(c.id, { take: c.take, at: t }); log("Offline SOS: a voice message is on the server."); changed(); }
      }
      if (t - warned >= 5000) {
        warned = t;
        const r = await send("alerts?in=app"); // a laptop is not a phone that was reached
        if (r.ok) {
          const list = (await r.json() as { alerts: Omit<Warning, "hops">[] }).alerts.map((a) => ({ ...a, hops: 0 })), before = warnings.map((w) => w.id + "/" + w.update).join();
          warnings = list.sort((a, b) => b.level - a.level).slice(0, 4);
          if (warnings.map((w) => w.id + "/" + w.update).join() !== before) changed();
        }
      }
      if (down) { down = false; log("Offline SOS: the server answers again."); }
    } catch (error) {
      if (!down) { down = true; log("Offline SOS: the server does not answer, what was heard is kept and sent again. " + (error as Error).message.slice(0, 100)); }
    } finally { busy = false; }
  }
  const beat = setInterval(() => void work(), o.every ?? 2500);
  beat.unref();

  const sos = {
    onChange,
    take(packet: Uint8Array, _way: "bluetooth" | "internet" | "sms", _from = ""): { result: "new" | "updated" | "known" | "refused" } {
      const s = decodeSos(packet, now()), t = now();
      if (!s || t - s.writtenAt > OLD) return { result: "refused" };
      const c = calls.get(s.id);
      if (!c) { calls.set(s.id, { packet, update: s.update, hops: s.hops, heard: t, sent: -1, asked: 0, answer: "none" }); soon(); return { result: "new" }; }
      c.heard = t;
      if (s.update > c.update || (s.update === c.update && s.hops < c.hops)) { const news = s.update > c.update; Object.assign(c, { packet, update: s.update, hops: s.hops }); if (news) soon(); return { result: news ? "updated" : "known" }; }
      return { result: "known" };
    },
    who(packet: Uint8Array): boolean {
      const p = decodeWhoPart(packet);
      if (!p) return false;
      const n = names.get(p.id);
      if (n && n.edition !== p.edition && ((p.edition - n.edition) & 15) > 8) return true; // an old one that is still in the air
      const mine = n && n.edition === p.edition && n.total === p.total ? n : { edition: p.edition, total: p.total, parts: new Map<number, Uint8Array>(), sent: false };
      if (mine !== n) { names.set(p.id, mine); if (names.size > 500) names.delete(names.keys().next().value!); }
      if (!mine.parts.has(p.index)) { mine.parts.set(p.index, packet); if (mine.parts.size === mine.total) soon(); }
      return true;
    },
    piece(bytes: Uint8Array): { id: number; have: number; total: number; done: boolean; first: boolean } | null {
      const p = decodePiece(bytes);
      if (!p) return null;
      const got = whole.get(p.id);
      if (got && got.take >= p.take) { got.at = now(); return { id: p.id, have: p.total, total: p.total, done: true, first: false }; }
      const key = p.id + ":" + p.take + ":" + p.total, c = clips.get(key) ?? { id: p.id, take: p.take, total: p.total, parts: new Map<number, Uint8Array>(), at: 0, tried: 0 }, before = c.parts.size;
      c.parts.set(p.index, p.sound); c.at = now(); clips.set(key, c);
      if (clips.size > 40) clips.delete(clips.keys().next().value!);
      const full = c.parts.size === c.total;
      if (full && before < c.total) soon();
      return { id: p.id, have: c.parts.size, total: c.total, done: false, first: full && before < c.total };
    },
    /** What the laptop says by Bluetooth: which voice messages arrived, and what the server answered to each call. */
    hex(): string[] {
      const t = now(), voices = [...whole].filter(([, w]) => t - w.at < 60_000).slice(-6).map(([id, w]) => ({ id, take: w.take })), list = [...calls].filter(([, c]) => c.answer !== "none").sort((a, b) => b[1].heard - a[1].heard).slice(0, 16).map(([id, c]) => ({ id, answer: c.answer }));
      return [...Array.from({ length: Math.ceil(voices.length / 3) }, (_, i) => encodeHeard(voices.slice(i * 3, i * 3 + 3))), ...Array.from({ length: Math.ceil(list.length / 4) }, (_, i) => encodeAnswers(list.slice(i * 4, i * 4 + 4)))].map(toHex);
    },
  };
  const alerts = {
    onChange,
    hex: () => warnings.filter((w) => w.until > now()).map((w) => toHex(encodeWarning(w))),
    echo: (hex: string) => !!decodeWarning(fromHex(hex), now()),
  };
  /** "Call me" by Bluetooth. The same wish is heard many times and rings once. */
  function callMe(wish: number) {
    if (wishes.has(wish)) return;
    if (wishes.size > 500) wishes.clear();
    wishes.add(wish);
    send("resident/call", json({ wish })).then((r) => log(r.ok ? "The app asks for a call. The server rings." : "The app asks for a call. The server did not take it: " + r.status), () => wishes.delete(wish));
  }
  void work();
  return { sos, alerts, callMe, work, close() { closed = true; clearInterval(beat); clearTimeout(kick); } };
}
