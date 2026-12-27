import { hazardName, voiceReport, waterDepth } from "./voice-report.js";
import { callLocations } from "./voice-location.js";
export { voiceLocation } from "./voice-location.js";
import { h, icon, s } from "./dom.js";

const WORDS = {
  en: { name: "English", hello: "Speak in English", connecting: "Connecting", listening: "Listening", speaking: "Speaking", muted: "Microphone off", place: "Place", people: "People", depth: "Water", ankle: "Ankle", knee: "Knee", waist: "Waist", chest: "Chest", send: "Send report", sent: "The desk has your report", track: "Follow my report", end: "End call", mute: "Mute", unmute: "Unmute", over: "Call ended", resume: "Talk again" },
  hi: { name: "हिन्दी", hello: "हिन्दी में बोलें", connecting: "जुड़ रहा है", listening: "सुन रहे हैं", speaking: "बोल रहे हैं", muted: "माइक बंद है", place: "जगह", people: "लोग", depth: "पानी", ankle: "टखने तक", knee: "घुटने तक", waist: "कमर तक", chest: "छाती तक", send: "रिपोर्ट भेजें", sent: "आपकी रिपोर्ट मिल गई", track: "मेरी रिपोर्ट देखें", end: "कॉल खत्म करें", mute: "माइक बंद", unmute: "माइक चालू", over: "कॉल खत्म", resume: "फिर बात करें" },
  te: { name: "తెలుగు", hello: "తెలుగులో మాట్లాడండి", connecting: "కలుపుతోంది", listening: "వింటున్నాం", speaking: "మాట్లాడుతోంది", muted: "మైక్ ఆఫ్", place: "స్థలం", people: "మంది", depth: "నీరు", ankle: "చీలమండ", knee: "మోకాలు", waist: "నడుము", chest: "ఛాతీ", send: "రిపోర్ట్ పంపండి", sent: "మీ రిపోర్ట్ అందింది", track: "నా రిపోర్ట్ చూడండి", end: "కాల్ ముగించండి", mute: "మైక్ ఆఫ్", unmute: "మైక్ ఆన్", over: "కాల్ ముగిసింది", resume: "మళ్లీ మాట్లాడండి" },
};
const LIMIT = 5 * 60_000;
const div = (cls, ...kids) => h("div", { class: cls }, ...kids);
const button = (text, symbol, fn, cls) => h("button", { type: "button", class: cls, onclick: fn }, symbol && icon(symbol, 20), text);
const base64 = (buffer) => { let t = ""; for (const b of new Uint8Array(buffer)) t += String.fromCharCode(b); return btoa(t); };

/** Water that rises and moves with whoever is speaking. */
function tide() {
  const wave = (cls, y) => s("path", { class: cls, d: "M-200 " + y + "q25-14 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0V260H-200Z" });
  const back = wave("tide-back", 0), front = wave("tide-front", 6);
  const svg = s("svg", { class: "tide", viewBox: "0 0 200 200", "aria-hidden": "true" },
    s("clipPath", { id: "tide-cut" }, s("circle", { cx: 100, cy: 100, r: 96 })),
    s("circle", { cx: 100, cy: 100, r: 96, class: "tide-sky" }), s("g", { "clip-path": "url(#tide-cut)" }, back, front), s("circle", { cx: 100, cy: 100, r: 96, class: "tide-rim" }));
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let level = 0;
  svg.draw = (loud, time) => {
    level += (loud - level) * 0.14;
    const y = 140 - Math.min(1, level) * 92;
    back.style.transform = "translate(" + (still ? 0 : (time / 34) % 100) + "px," + (y - 6) + "px)";
    front.style.transform = "translate(" + (still ? 0 : 100 - ((time / 22) % 100)) + "px," + y + "px)";
  };
  svg.draw(0, 0);
  return svg;
}

class Call {
  constructor(events) {
    this.on = events;
    this.sources = new Set();
    this.mic = this.out = 0; // how loud each side is now
    this.next = 0;
    this.muted = false;
  }
  async open(stream, audio, pass) {
    Object.assign(this, { stream, audio });
    await audio.audioWorklet.addModule("/voice-mic.js");
    const input = audio.createMediaStreamSource(stream), node = new AudioWorkletNode(audio, "mic", { numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit" });
    const quiet = audio.createGain();
    quiet.gain.value = 0; // keeps the microphone running without playing it back
    input.connect(node).connect(quiet).connect(audio.destination);
    this.meter = audio.createAnalyser();
    this.meter.fftSize = 512;
    this.meter.connect(audio.destination);
    node.port.onmessage = ({ data }) => {
      if (this.ended) return;
      const pcm = new Int16Array(data);
      let sum = 0;
      for (const x of pcm) sum += x * x;
      this.mic = this.muted ? 0 : Math.min(1, Math.sqrt(sum / pcm.length) / 4200);
      if (this.ready) this.send({ realtimeInput: { audio: { data: base64(this.muted ? new ArrayBuffer(data.byteLength) : data), mimeType: "audio/pcm;rate=16000" } } });
    };
    const ws = (this.ws = new WebSocket(pass.url));
    ws.onopen = () => this.send({ setup: { model: pass.model } });
    ws.onmessage = async (e) => this.read(JSON.parse(typeof e.data === "string" ? e.data : await e.data.text()));
    ws.onclose = () => this.close(!this.ready);
    this.timer = setTimeout(() => this.close(), LIMIT);
    setTimeout(() => { if (!this.ready) this.close(true); }, 10_000); // a silent line makes way for the backup voice
  }
  send(m) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }
  async read(m) {
    if (this.ended) return;
    if (m.setupComplete) {
      this.ready = true;
      this.on.ready();
      this.send({ realtimeInput: { text: "(The caller just connected. Introduce the automated " + this.on.name + " desk and ask what happened in the session language. Do not use a personal or model name.)" } });
    }
    const c = m.serverContent;
    if (c?.interrupted) this.hush();
    for (const part of c?.modelTurn?.parts ?? []) if (part.inlineData) this.play(part.inlineData.data);
    if (c?.inputTranscription?.text) this.on.said("you", c.inputTranscription.text);
    if (c?.outputTranscription?.text) this.on.said("desk", c.outputTranscription.text);
    if (c?.turnComplete) this.on.said("", "");
    if (m.toolCall) {
      const functionResponses = [];
      for (const f of m.toolCall.functionCalls) functionResponses.push({ id: f.id, name: f.name, response: await this.on.tool(f.name, f.args ?? {}) });
      this.send({ toolResponse: { functionResponses } });
    }
  }
  play(data) {
    const raw = atob(data), n = raw.length >> 1, buffer = this.audio.createBuffer(1, n, 24000), to = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) to[i] = (((raw.charCodeAt(2 * i + 1) << 8) | raw.charCodeAt(2 * i)) << 16 >> 16) / 32768;
    const source = this.audio.createBufferSource();
    source.buffer = buffer;
    source.connect(this.meter);
    this.next = Math.max(this.next, this.audio.currentTime + 0.06);
    source.start(this.next);
    this.next += buffer.duration;
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
  }
  /** The caller started talking, so the voice stops at once. */
  hush() {
    for (const x of this.sources) x.stop();
    this.sources.clear();
    this.next = 0;
  }
  get speaking() {
    return !!this.audio && this.next > this.audio.currentTime;
  }
  get loud() {
    if (!this.speaking) return this.mic;
    const wave = new Uint8Array(this.meter.fftSize);
    this.meter.getByteTimeDomainData(wave);
    let sum = 0;
    for (const x of wave) sum += (x - 128) ** 2;
    return Math.min(1, Math.sqrt(sum / wave.length) / 26);
  }
  /** Lets the goodbye finish before hanging up. */
  finish() {
    const left = this.audio ? Math.max(0, this.next - this.audio.currentTime) * 1000 : 0;
    setTimeout(() => (this.speaking ? this.finish() : this.close()), left + 900);
  }
  close(failed = false) {
    if (this.ended) return;
    this.ended = true;
    clearTimeout(this.timer);
    this.hush();
    this.ws?.close();
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.audio?.close();
    this.on.over(failed);
  }
}

/**
 * `where()` gives the phone's position or null. `done(id)` runs when the caller wants to follow the report.
 * `form(facts)` opens the written form with whatever was collected. A line that does not answer leads there too, so the report is never lost.
 */
export function talk(api, { where, city, done, form, notify, demo, submit, name = "Pehara" }) {
  if (document.getElementById("voice")) return;
  let call = null, frame = 0, facts = {}, heard = "", reference = "", asked = false, askedWater = false, byWords = false, told = "", guard = 0, lines = [], language = "en", near = null, starting = false;
  const box = h("dialog", { id: "voice", "aria-labelledby": "voice-title" });
  const close = () => h("button", { type: "button", class: "link voice-close", "aria-label": "Close", onclick: () => box.close() }, icon("close", 22));
  const t = () => WORDS[language];
  const locations = callLocations(facts, { where, city, lookup: body => api.request("place", body) });
  const placed = () => locations.placed(near);
  function choose() {
    box.replaceChildren(close(), div("voice-art", tide()),
      h("h2", { id: "voice-title" }, "Speak to report"),
      div("voice-languages", ...Object.entries(WORDS).map(([k, w]) => h("button", { type: "button", lang: k, onclick: () => begin(k) }, icon("microphone", 22), w.hello))),
      button("Use the written form", "list", openForm, "soft"),
      h("small", {}, "An AI assistant listens and answers, over the internet. In danger, call ", h("a", { href: "tel:112" }, "112"), "."));
  }
  async function begin(k, again = false) {
    if (starting) return;
    starting = true;
    language = k;
    let stream, audio;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Error("Voice needs the secure link (https). Use the form here.");
      // Both must start inside the tap, or phones keep them silent.
      audio = new AudioContext();
      audio.resume().catch(() => {}); // it may be closed again before it has started
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
        .catch(() => { throw Error("Allow the microphone to talk, or use the form."); });
      screen();
      const point = where(), pass = await api.request("voice", { language, ...(point ? { point } : {}), ...(again ? { retry: true } : {}) }).catch(() => null);
      if (!pass) throw null;
      near = pass.near;
      if (!box.open) throw Error("");
      call = new Call({ name, ready: show, said, tool, over: (failed) => {
        cancelAnimationFrame(frame);
        if (!box.open) return;
        if (failed && !again) return void begin(k, true);
        if (failed) return written();
        finished();
      } });
      const mine = call;
      starting = false;
      await mine.open(stream, audio, pass);
      draw();
    } catch (error) {
      stream?.getTracks().forEach((x) => x.stop());
      void audio?.close();
      if (!error) return void written();
      if (box.open) choose();
      if (error.message) notify(error.message);
    } finally {
      starting = false;
    }
  }
  const art = tide(), state = h("strong", { role: "status" }), captions = div("captions"), list = div("facts"), actions = div("voice-actions");
  captions.setAttribute("aria-live", "polite");
  function screen() {
    lines = [];
    box.replaceChildren(close(), div("voice-art", art), h("h2", { id: "voice-title" }, name + " desk · ", state), captions, list, actions);
    show();
  }
  function draw(time = 0) {
    if (!call || call.ended) return;
    art.draw(call.ready ? call.loud : 0.12, time);
    const now = !call.ready ? t().connecting : call.muted && !call.speaking ? t().muted : call.speaking ? t().speaking : t().listening;
    if (state.textContent !== now) state.textContent = now;
    box.classList.toggle("desk-speaks", call.speaking);
    frame = requestAnimationFrame(draw);
  }
  function said(who, text) {
    const last = lines.at(-1);
    if (!who) { if (last) last.full = true; return; }
    if (who === "you") {
      // A short answer such as "up to the chest" belongs to the question before it.
      if (last?.who !== who || last.full) told += (last?.who === "desk" && /water|deep|पानी|गहरा|నీ[రళ]|లోతు/i.test(last.text) ? ". Water: " : ". ");
      told = (told + text).slice(-3000);
    }
    if (who === "you") heard = (heard + (heard && (last?.who !== who || last.full) ? ", " : "") + text).slice(-400);
    if (last?.who === who && !last.full) last.text += text;
    else lines = [...lines, { who, text }].slice(-3);
    captions.replaceChildren(...lines.map((l) => h("p", { class: l.who }, l.text.trim())));
    if (who === "you" && water()) show();
  }
  /** The assistant saves the level. When it misses it, the caller's own words count. Never after sending, because that would show what the desk has not got. */
  function water() {
    if (reference || sending || facts.hazard !== "flood" || (facts.depth && !byWords)) return false;
    const level = waterDepth(told) || waterDepth(facts.what ?? "");
    if (!level || level === facts.depth) return false;
    facts.depth = level;
    return (byWords = true);
  }
  /** Nobody is held up by a question: without an answer the report goes out by itself. */
  function soon() {
    clearTimeout(guard);
    guard = setTimeout(() => { if (box.open && !reference && placed()) void send(); }, 20_000);
  }
  function show() {
    const at = placed(), fact = (symbol, label, value) => div("fact" + (value ? " known" : ""), icon(value ? "check" : symbol, 17), h("small", {}, label), h("strong", {}, value || "…"));
    list.replaceChildren(
      fact("reports", { en: "Hazard", hi: "आपदा", te: "విపత్తు" }[language], facts.hazard && hazardName(facts.hazard, language)),
      fact("pin", t().place, at?.name),
      fact("people", t().people, facts.people > 0 ? String(facts.people) : ""),
      ...(facts.hazard === "flood" ? [fact("water", t().depth, facts.depth ? t()[facts.depth] : "")] : []),
    );
    const live = call && !call.ended;
    actions.replaceChildren(...[
      reference ? live && div("voice-sent", icon("check", 22), t().sent) : (at || !live) && (facts.hazard || facts.what || facts.people) && button(t().send, "send", () => void send(!live).then((r) => r.sent ? (call?.ended ? finished() : call?.send({ realtimeInput: { text: "(The caller pressed Send. The report was sent. Tell them what happens next.)" } })) : notify(r.reason)), "primary"),
      live && div("pair", button(call.muted ? t().unmute : t().mute, "microphone", () => { call.muted = !call.muted; show(); }, "secondary" + (call.muted ? " on" : "")), button(t().end, "call", () => call.close(), "hangup")),
    ].filter(Boolean));
  }
  async function tool(name, args) {
    if (name === "save_details") {
      if (reference) return { already_sent: true };
      const words = heard;
      heard = "";
      const saved = await locations.save(args, words, near);
      if (args.depth && facts.depth === args.depth) byWords = false;
      water();
      show();
      return { ...saved, already_sent: !!reference, ...(facts.hazard === "flood" ? { water_level: facts.depth ?? (askedWater ? "not known" : "Not saved yet. Ask how deep the water is, unless the caller said it.") } : {}) };
    }
    if (name === "send_report") {
      // The number decides how many crews go, so it is asked for once. A caller who cannot say is never held up by it.
      if (!reference && !asked && !facts.people && !facts.unknown && facts.danger !== "standard") {
        asked = true;
        soon();
        return { sent: false, reason: "Ask now how many people need help. Save the answer, or people_unknown=true, and then call send_report again at once." };
      }
      water();
      if (!reference && !askedWater && facts.hazard === "flood" && !facts.depth) {
        askedWater = true;
        soon();
        return { sent: false, reason: "Ask now how deep the water is: ankle, knee, waist or chest. Save the answer as depth, and then call send_report again at once, also if the caller does not know." };
      }
      return send(args.without_place === true);
    }
    if (name === "end_call") { call.finish(); return { ok: true }; }
    return { error: "unknown" };
  }
  let sending = null;
  function send(lost = false) {
    return (sending ??= (async () => {
      if (reference) return { sent: true };
      const at = placed();
      if (!facts.hazard && !facts.what && !facts.people) return { sent: false, reason: "Ask what happened." };
      if (!at && !lost) return { sent: false, reason: "Ask for a place or use without_place if unavailable." };
      try {
        const { id } = await (submit ? submit(facts, at) : api.request("reports", voiceReport(facts, at, city())));
        reference = id;
        show();
        return { sent: true };
      } catch (error) {
        return { sent: false, reason: error.message };
      }
    })().finally(() => { sending = null; }));
  }
  function openForm() {
    box.close();
    form({ ...facts, place: placed()?.name ?? facts.place ?? "" });
  }
  function written() {
    if (!box.open) return;
    openForm();
    notify("Write your report here. In danger, call 112.", true);
  }
  function finished() {
    const any = facts.hazard || facts.what || facts.people || facts.place;
    if (!reference && !any) return choose();
    box.classList.remove("desk-speaks");
    state.textContent = reference ? t().sent : t().over;
    show();
    actions.append(...[reference ? button(t().track, "next", () => box.close(), "primary") : button("Open the form", "list", openForm, "soft"),
      !reference && button(t().resume, "microphone", () => begin(language), "secondary")].filter(Boolean));
  }
  box.addEventListener("close", () => { cancelAnimationFrame(frame); clearTimeout(guard); call?.close(); box.remove(); if (reference) done(reference); });
  document.body.append(box);
  choose();
  box.showModal();
}
