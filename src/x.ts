// The desk's account on X. X bans programs that read the website instead of the official API,
// and the account needs the "Automated" label. Every read and answer costs money: see docs/social-posts.md.
import { createHmac, randomBytes } from "node:crypto";
import { SocialAccount, type Env } from "./social.ts";
import type { TaggedPosts } from "./tagged.ts";

type Keys = { key: string; secret: string; token: string; tokenSecret: string };
const API = "https://api.x.com/2/";
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
/** OAuth 1.0a. These keys belong to the account itself and do not run out. */
export function sign(method: string, url: string, query: Record<string, string>, k: Keys, nonce = randomBytes(16).toString("hex"), at = Math.floor(Date.now() / 1000)): string {
  const auth: Record<string, string> = { oauth_consumer_key: k.key, oauth_nonce: nonce, oauth_signature_method: "HMAC-SHA1", oauth_timestamp: String(at), oauth_token: k.token, oauth_version: "1.0" };
  const all = Object.entries({ ...query, ...auth }).map(([a, b]) => enc(a) + "=" + enc(b)).sort().join("&");
  auth.oauth_signature = createHmac("sha1", enc(k.secret) + "&" + enc(k.tokenSecret)).update([method, enc(url), enc(all)].join("&")).digest("base64");
  return "OAuth " + Object.entries(auth).map(([a, b]) => enc(a) + '="' + enc(b) + '"').join(", ");
}

export class XAccount extends SocialAccount {
  #keys: Keys;
  #me = "";

  /** Returns nothing until all four keys are in .env. */
  static from(env: Env, desk: TaggedPosts, file: string, get: typeof fetch = fetch): XAccount | null {
    const [key, secret, token, tokenSecret] = [env.X_API_KEY, env.X_API_SECRET, env.X_ACCESS_TOKEN, env.X_ACCESS_SECRET].map((v) => v?.trim());
    return key && secret && token && tokenSecret ? new XAccount({ key, secret, token, tokenSecret }, env, desk, file, get) : null;
  }
  private constructor(keys: Keys, env: Env, desk: TaggedPosts, file: string, get: typeof fetch) {
    super({ network: "X", desk, file, get, replies: env.X_REPLIES, perHour: env.X_REPLIES_PER_HOUR, every: 30_000 });
    this.#keys = keys;
  }
  protected why(status: number, data: any) {
    return status === 401 ? "the keys were not accepted" : status === 402 ? "the account has no credit left" : status === 429 ? "asked too often" : status + " " + String(data?.detail ?? data?.title ?? "").slice(0, 160);
  }
  #call(path: string, query: Record<string, string> = {}, body?: object) {
    const method = body ? "POST" : "GET", tail = Object.entries(query).map(([a, b]) => enc(a) + "=" + enc(b)).join("&");
    return this.json(API + path + (tail ? "?" + tail : ""), { method, body: body && JSON.stringify(body),
      headers: { Authorization: sign(method, API + path, query, this.#keys), ...(body ? { "Content-Type": "application/json" } : {}) } });
  }
  protected publish(id: unknown, text: string) {
    return this.#call("tweets", {}, { text, reply: { in_reply_to_tweet_id: id } });
  }

  async once() {
    if (!this.#me) {
      const { data } = await this.#call("users/me");
      this.#me = String(data.id);
      this.handle = data.username;
    }
    const posts: any[] = [], others = new Map<string, any>();
    for (let next: string | undefined, page = 0; page < 5; page++) {
      const got = await this.#call("users/" + this.#me + "/mentions", { max_results: "100", "tweet.fields": "author_id,conversation_id,created_at,entities,note_tweet,referenced_tweets", expansions: "referenced_tweets.id,author_id",
        ...(this.saved.since ? { since_id: this.saved.since } : { start_time: new Date(Date.now() - 600_000).toISOString().slice(0, 19) + "Z" }), ...(next ? { pagination_token: next } : {}) });
      posts.push(...(got.data ?? []));
      for (const t of got.includes?.tweets ?? []) others.set(t.id, t);
      for (const u of got.includes?.users ?? []) others.set("user:" + u.id, u);
      if (!(next = got.meta?.next_token)) break;
    }
    posts.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
    await this.each(posts, (p) => this.#one(p, others), (p) => p.id);
  }
  async #one(p: any, others: Map<string, any>) {
    const refs: { type: string; id: string }[] = p.referenced_tweets ?? [];
    if (p.author_id === this.#me || refs.some((r) => r.type === "retweeted")) return;
    // Short links hide the address of a shared map pin.
    const full = (t: any) => (t.note_tweet?.entities?.urls ?? t.entities?.urls ?? []).reduce((s: string, u: any) => (u.expanded_url ? s.replaceAll(u.url, u.expanded_url) : s), String(t.note_tweet?.text ?? t.text ?? ""))
      .replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
    const ref = refs.find((r) => r.type === "replied_to") ?? refs.find((r) => r.type === "quoted"), parent = ref && others.get(ref.id);
    await this.take({ id: p.id, author: p.author_id, thread: p.conversation_id ?? p.id, text: full(p), answers: refs.some((r) => r.type === "replied_to"),
      ...(parent && parent.author_id !== this.#me ? { under: full(parent) } : {}), name: others.get("user:" + p.author_id)?.username, url: "https://x.com/i/status/" + p.id }, p.id);
  }
}
