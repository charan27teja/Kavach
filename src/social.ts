// What every social network account of the desk has in common: it reads the posts that tag it, hands them
// to the desk and answers each one once. X and Bluesky both allow a program to answer only who tagged it.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { most } from "./limits.ts";
import { wordsOf, type Post, type TaggedPosts } from "./tagged.ts";

export type Env = Record<string, string | undefined>;
/** What survives a restart. It holds IDs only, never the words of a post. */
type Saved = { since?: string; messages?: string; answered: string[]; stopped: string[] };
type Setup = { network: string; desk: TaggedPosts; file: string; get: typeof fetch; replies?: string; perHour?: string; every: number };
const STOP = /^[^\p{L}]*(stop|unsubscribe|बंद करो|रुको|ఆపండి|ఆపు)[^\p{L}\p{M}]*$/iu;

export abstract class SocialAccount {
  #desk: TaggedPosts;
  #file: string;
  #get: typeof fetch;
  #hour: number[] = [];
  #stop = new AbortController();
  #every: number;
  #perHour: number;
  protected saved: Saved = { answered: [], stopped: [] };
  readonly network: string;
  readonly replies: boolean;
  handle = "";
  state: "wait" | "on" | "down" = "wait";
  note = "";
  /** When the network answered last. */
  seen: number | null = null;

  constructor(s: Setup) {
    this.network = s.network;
    this.#desk = s.desk;
    this.#file = s.file;
    this.#get = s.get;
    this.#every = s.every;
    this.replies = s.replies?.trim().toLowerCase() === "on";
    this.#perHour = Math.max(0, Number(s.perHour || most(60, 1000)) || 0);
    try { this.saved = { ...this.saved, ...JSON.parse(readFileSync(s.file, "utf8")) }; } catch { /* The first start has no file. */ }
  }
  /** Reads what is new and handles it, oldest first. */
  abstract once(): Promise<void>;
  protected abstract publish(target: unknown, text: string): Promise<unknown>;
  protected abstract why(status: number, data: any): string;

  protected save() {
    mkdirSync(dirname(this.#file), { recursive: true });
    this.saved.answered = this.saved.answered.slice(-2000);
    writeFileSync(this.#file + ".new", JSON.stringify(this.saved), { mode: 0o600 });
    renameSync(this.#file + ".new", this.#file);
  }
  /** Errors say what went wrong, never the keys. */
  protected async json(url: string, init: RequestInit): Promise<any> {
    const res = await this.#get(url, { ...init, signal: AbortSignal.any([this.#stop.signal, AbortSignal.timeout(20_000)]) }).catch(() => { throw Error("no connection"); });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw Object.assign(Error(this.why(res.status, data)), { status: res.status, code: data?.error });
    return data;
  }

  start() {
    void (async () => {
      for (let failed = 0; !this.#stop.signal.aborted;) {
        let pause = this.#every;
        try {
          await this.once();
          failed = 0;
          this.seen = Date.now();
          this.#set("on", "reading posts that tag @" + this.handle + ", replies " + (this.replies ? "on" : "off"));
        } catch (error) {
          if (this.#stop.signal.aborted) return;
          this.#set("down", (error as Error).message);
          pause = Math.min(900_000, Math.max(this.#every, 15_000) * 2 ** Math.min(failed++, 6));
        }
        await new Promise<void>((done) => { const t = setTimeout(done, pause); t.unref(); this.#stop.signal.addEventListener("abort", () => { clearTimeout(t); done(); }, { once: true }); });
      }
    })();
  }
  stop() { this.#stop.abort(); }
  #set(state: SocialAccount["state"], note: string) {
    if (state !== this.state || note !== this.note) console.log(this.network + ": " + state + ", " + note);
    Object.assign(this, { state, note });
  }

  /** A few at a time, so that one slow reading does not hold up the rest of a busy hour. `mark` is where to go on after each few. */
  protected async each<T>(list: T[], one: (item: T) => Promise<void>, mark: (item: T) => string, place: "since" | "messages" = "since") {
    for (let i = 0; i < list.length; i += 5) {
      const few = list.slice(i, i + 5);
      await Promise.all(few.map((item) => one(item).catch((error) => console.error(this.network + ": a post was not handled, " + (error as Error).message))));
      this.saved[place] = mark(few.at(-1)!);
      this.save();
    }
  }
  protected async take(post: Omit<Post, "network" | "handle">, target: unknown) {
    if (STOP.test(wordsOf(post.text, this.handle))) {
      if (!this.saved.stopped.includes(post.author)) this.saved.stopped.push(post.author);
      return this.save();
    }
    const { reply } = await this.#desk.receive({ ...post, network: this.network, handle: this.handle }), now = Date.now();
    this.#hour = this.#hour.filter((at) => now - at < 3600_000);
    if (!reply || !target || !this.replies || this.saved.stopped.includes(post.author) || this.saved.answered.includes(post.id)) return;
    if (this.#hour.length >= this.#perHour) return console.warn(this.network + ": a reply was held back, the hourly limit is reached");
    // Written down first: after a crash one missing answer is better than two answers.
    this.#hour.push(now);
    this.saved.answered.push(post.id);
    this.save();
    await this.publish(target, reply).catch((error) => console.error(this.network + ": a reply was not sent, " + (error as Error).message));
  }
}
