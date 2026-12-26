// The desk's account on Bluesky, a network much like X whose API is free. It signs in with an app password,
// which can be taken back at any time and cannot change the account.
import { SocialAccount, type Env } from "./social.ts";
import type { TaggedPosts } from "./tagged.ts";

const API = "https://bsky.social/xrpc/";
type Ref = { uri: string; cid: string };

export class BlueskyAccount extends SocialAccount {
  #login: { identifier: string; password: string };
  #session: { accessJwt: string; did: string; home: string } | null = null;
  #chat = ""; // the last thing said about direct messages
  #open = false; // anybody may write to the bot, and we read it
  #asked = 0;

  /** Returns nothing until both values are in .env. */
  static from(env: Env, desk: TaggedPosts, file: string, get: typeof fetch = fetch): BlueskyAccount | null {
    // People often paste the link to the profile instead of the name.
    const name = env.BLUESKY_HANDLE?.trim().replace(/^.*\/profile\//i, "").replace(/^@|[/?#].*$/g, "").toLowerCase(), password = env.BLUESKY_APP_PASSWORD?.trim();
    return name && password ? new BlueskyAccount({ identifier: name.includes(".") ? name : name + ".bsky.social", password }, env, desk, file, get) : null;
  }
  private constructor(login: { identifier: string; password: string }, env: Env, desk: TaggedPosts, file: string, get: typeof fetch) {
    super({ network: "Bluesky", desk, file, get, replies: env.BLUESKY_REPLIES, perHour: env.BLUESKY_REPLIES_PER_HOUR, every: 5000 });
    this.#login = login;
    this.handle = login.identifier;
  }
  protected why(status: number, data: any) {
    return data?.error === "AuthFactorTokenRequired" ? "use an app password, not the account's own password" : status === 401 ? "the handle or app password was not accepted" : status === 429 ? "asked too often" : status + " " + String(data?.message ?? "").slice(0, 160);
  }

  async #signIn() {
    if (this.#session) return this.#session;
    const s = await this.json(API + "com.atproto.server.createSession", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(this.#login) });
    this.handle = s.handle;
    return (this.#session = { accessJwt: s.accessJwt, did: s.did, home: s.didDoc?.service?.find((x: any) => String(x.id).endsWith("#atproto_pds"))?.serviceEndpoint ?? "https://bsky.social" });
  }
  async #call(name: string, query: [string, string][] = [], body?: object, again = true): Promise<any> {
    const { accessJwt, home } = await this.#signIn(), chat = name.startsWith("chat.");
    try {
      // Direct messages are a service of their own, reached through the server that holds the account.
      return await this.json((chat ? home + "/xrpc/" : API) + name + (query.length ? "?" + new URLSearchParams(query) : ""), { method: body ? "POST" : "GET", body: body && JSON.stringify(body),
        headers: { Authorization: "Bearer " + accessJwt, ...(chat ? { "atproto-proxy": "did:web:api.bsky.chat#bsky_chat" } : {}), ...(body ? { "Content-Type": "application/json" } : {}) } });
    } catch (error) {
      // A session runs out after some hours.
      if (!again || !["ExpiredToken", "InvalidToken"].includes((error as { code?: string }).code ?? "")) throw error;
      if (this.#session?.accessJwt === accessJwt) this.#session = null;
      return this.#call(name, query, body, false);
    }
  }
  protected async publish(target: { chat?: string; request?: boolean }, text: string) {
    if (target.chat) {
      // The first message of a stranger waits as a request.
      if (target.request) await this.#call("chat.bsky.convo.acceptConvo", [], { convoId: target.chat });
      return this.#call("chat.bsky.convo.sendMessage", [], { convoId: target.chat, message: { text } });
    }
    const { did } = await this.#signIn();
    return this.#call("com.atproto.repo.createRecord", [], { repo: did, collection: "app.bsky.feed.post", record: { $type: "app.bsky.feed.post", text, createdAt: new Date().toISOString(), reply: target } });
  }

  async once() {
    await this.#posts();
    // Trouble with direct messages must not stop the public posts.
    const said = await this.#messages().catch((error) => { this.#open = false; this.#asked = 0; return "direct messages are not read, " + (error as Error).message; });
    if (said !== this.#chat) console.log("Bluesky: " + (this.#chat = said));
  }
  async #messages(): Promise<string> {
    const { did } = await this.#signIn(), since = this.saved.messages ?? new Date(Date.now() - 600_000).toISOString(), found: any[] = [];
    const requests: any[] = (await this.#call("chat.bsky.convo.listConvoRequests", [["limit", "100"]])).requests ?? [], waiting = new Set(requests.map((c) => c.id));
    const chats: any[] = [...((await this.#call("chat.bsky.convo.listConvos", [["limit", "100"]])).convos ?? []), ...requests];
    // Two people only: a group chat is not addressed to the desk.
    for (const c of new Map(chats.filter((c) => c.members?.length === 2 && c.lastMessage?.sentAt > since).map((c) => [c.id, c])).values()) {
      const who = c.members.find((m: any) => m.did !== did), { messages } = await this.#call("chat.bsky.convo.getMessages", [["convoId", c.id], ["limit", "100"]]);
      for (const m of messages ?? []) if (m.sentAt > since && m.sender?.did === who?.did && typeof m.text === "string") found.push({ ...m, chat: c.id, name: who.handle });
    }
    found.sort((a, b) => (a.sentAt < b.sentAt ? -1 : 1));
    // Several messages in a row get one answer, to the last of them.
    const last = new Map(found.map((m) => [m.chat, m.id]));
    await this.each(found, (m) => this.take({ id: m.chat + "/" + m.id, author: m.sender.did, name: m.name, thread: "dm:" + m.chat, text: full(m), private: true }, last.get(m.chat) === m.id ? { chat: m.chat, request: waiting.has(m.chat) } : null), (m) => m.sentAt, "messages");
    if (Date.now() - this.#asked > 60_000) {
      const card = await this.#call("com.atproto.repo.getRecord", [["repo", did], ["collection", "chat.bsky.actor.declaration"], ["rkey", "self"]]).catch((error) => { if (error.code === "RecordNotFound") return null; throw error; });
      this.#open = card?.value?.allowIncoming === "all";
      this.#asked = Date.now();
    }
    return this.#open ? "direct messages are read, and answers invite them" : "direct messages are read, but only people the bot follows can write to it";
  }
  async #posts() {
    const { did } = await this.#signIn(), since = this.saved.since ?? new Date(Date.now() - 600_000).toISOString(), found = new Map<string, any>();
    for (let cursor = "", page = 0; page < 10; page++) {
      const got = await this.#call("app.bsky.notification.listNotifications", [["limit", "100"], ["reasons", "mention"], ["reasons", "reply"], ["reasons", "quote"], ...(cursor ? [["cursor", cursor] as [string, string]] : [])]);
      const list: any[] = got.notifications ?? [], fresh = list.filter((n) => n.indexedAt > since);
      for (const n of fresh) if (n.author.did !== did) found.set(n.uri, n);
      if (!got.cursor || !list.length || fresh.length < list.length) break;
      cursor = got.cursor;
    }
    const posts = [...found.values()].sort((a, b) => (a.indexedAt < b.indexedAt ? -1 : 1));
    // The post that was answered or quoted, unless it is our own.
    const under = (n: any): string | undefined => [n.record?.reply?.parent?.uri, n.record?.embed?.record?.uri, n.record?.embed?.record?.record?.uri].find((uri) => uri && !uri.startsWith("at://" + did + "/"));
    const uris = [...new Set(posts.map(under).filter((u) => !!u))] as string[], others = new Map<string, any>();
    for (let i = 0; i < uris.length; i += 25)
      for (const p of (await this.#call("app.bsky.feed.getPosts", uris.slice(i, i + 25).map((u) => ["uris", u] as [string, string]))).posts ?? []) others.set(p.uri, p);
    await this.each(posts, async (n) => {
      const here: Ref = { uri: n.uri, cid: n.cid }, root: Ref = n.record?.reply?.root ?? here, parent = others.get(under(n) ?? "");
      await this.take({ id: n.uri, author: n.author.did, name: n.author.handle, thread: root.uri, text: full(n.record), answers: !!n.record?.reply, dm: this.#open, ...(parent ? { under: full(parent.record) } : {}),
        url: "https://bsky.app/profile/" + n.author.did + "/post/" + n.uri.split("/").at(-1) }, { root, parent: here });
    }, (n) => n.indexedAt);
  }
}

/** The words of a post with its links written out. Bluesky shortens them on screen, which hides the address of a shared map pin. */
function full(record: any): string {
  let bytes = Buffer.from(String(record?.text ?? ""));
  const links = (record?.facets ?? []).map((f: any) => ({ ...f.index, uri: f.features?.find((x: any) => x.$type === "app.bsky.richtext.facet#link")?.uri })).filter((l: any) => typeof l.uri === "string");
  for (const l of links.sort((a: any, b: any) => b.byteStart - a.byteStart)) bytes = Buffer.concat([bytes.subarray(0, l.byteStart), Buffer.from(l.uri), bytes.subarray(l.byteEnd)]);
  return bytes.toString();
}
