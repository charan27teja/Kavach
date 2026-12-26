// What Pehara.exe adds to the control room: the window buttons at the top edge, the card that offers a new version, and the
// screen that shows how it comes in. A browser never sees any of it.
(() => {
  const host = window.chrome?.webview;
  if (!host || window.top !== window) return;
  // Tells the program that something is on the screen, so that its own start screen can go.
  // A few frames later, because Windows shows the first picture a moment after the page has drawn it.
  const frames = (n) => requestAnimationFrame(() => (n ? frames(n - 1) : host.postMessage("drawn")));
  const paint = new PerformanceObserver(() => { paint.disconnect(); frames(8); });
  paint.observe({ type: "paint", buffered: true });
  // The start screen stands on a page of its own. It stays in front until the control room behind it is ready for its last wave.
  const starting = location.hostname === "pehara.example", covered = location.hash === "#standing";
  let lift = null;
  if (covered) {
    try { sessionStorage.peharaStanding = "1"; } catch { /* then the flag is raised once more */ }
    history.replaceState(null, "", location.pathname + location.search);
    window.peharaCover = () => new Promise((r) => { lift = r; host.postMessage("standing"); setTimeout(r, 7000); });
  }
  const still = matchMedia("(prefers-reduced-motion:reduce)");
  const drawings = {
    min: "M5 12h14", window: "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 9.5h16",
    other: "M3 5h11v8H3zM10 16h11V9h-4M6 16h2", close: "M6 6l12 12M18 6 6 18", check: "M5 12.5l4.5 4.5L19 7.5",
  };
  const looks = `
    :host{all:initial;position:fixed;z-index:2147483647;inset:0 0 auto;height:0;font:560 14px/1.25 Archivo,"Segoe UI",sans-serif;color:#102c44;
      --paper:#f6fcfa;--raise:inset 1px 2px 2px #fff,inset -1px -3px 5px #accbc940,0 10px 28px #133f5038,0 2px 5px #10385430;--ocean:linear-gradient(135deg,#138b85,#006c72);--out:cubic-bezier(.22,1,.36,1)}
    *{box-sizing:border-box}[hidden]{display:none!important}
    button{all:unset;box-sizing:border-box;cursor:pointer}
    button:focus-visible{outline:3px solid #107c99;outline-offset:2px}
    svg.line{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}

    .bar{position:absolute;top:8px;left:50%;display:flex;gap:3px;padding:5px;border-radius:19px;background:var(--paper);box-shadow:var(--raise);visibility:hidden;translate:-50% calc(-100% - 26px);transition:translate .42s var(--out),visibility 0s .42s}
    .bar.on{visibility:visible;translate:-50% 0;transition-delay:0s}
    .bar button{display:grid;place-items:center;width:50px;height:42px;border-radius:14px;color:#2b5061;transition:background .16s,color .16s}
    .bar button:hover{background:#def1ed;color:#00635f}.bar button:active{background:#c9e6e0}
    .bar button.close:hover{background:#b31e3e;color:#fff}

    .card{position:absolute;top:0;left:0;display:flex;align-items:center;gap:9px;height:56px;padding:0 6px 0 12px;border-radius:19px;background:var(--paper);box-shadow:var(--raise);white-space:nowrap;overflow:hidden;animation:drop .6s var(--out) both}
    .card.gone{animation:lift .24s ease-in both}
    @keyframes drop{from{opacity:0;transform:translateY(-84px) scale(.94)}}
    @keyframes lift{to{opacity:0;transform:translateY(-70px)}}
    .card .flag{flex:none;width:31px;height:28px;overflow:visible}
    .card .words{display:grid;gap:1px;min-width:0}
    .card strong{font-size:14.5px;font-weight:680;letter-spacing:-.015em}
    .card small{font-size:12px;color:#496574;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis}
    .card .go{height:38px;padding:0 13px;border-radius:13px;display:grid;place-items:center;font-size:14px;font-weight:660;color:#fff;background:var(--ocean);box-shadow:inset 1px 2px 2px #8ff9d963,inset -1px -2px 4px #04463f66,0 3px 6px #005a5733;transition:filter .16s,transform .16s}
    .card .go:hover{filter:brightness(1.1)}.card .go:active{transform:scale(.96)}
    .card .later{flex:none;width:30px;height:38px;border-radius:11px;display:grid;place-items:center;color:#5b7683;margin-left:-5px}
    .card .later:hover{background:#e0f0ed;color:#0c213d}.card .later svg{width:16px;height:16px}
    .card .drip{position:absolute;inset:auto 13px 5px;height:4px;border-radius:2px;background:#d3e5e2;overflow:hidden}
    .card .drip i{display:block;height:100%;border-radius:2px;background:linear-gradient(90deg,#12a89c,#075273);transform-origin:left;transform:scaleX(var(--part,0));transition:transform .35s var(--out)}
    .card.coming{padding:0 20px 7px 13px}
    .card.lost .dot{flex:none;width:11px;height:11px;margin:0 2px;border-radius:50%;background:#b31e3e;animation:beat 1.4s ease-in-out infinite}
    @keyframes beat{50%{opacity:.35;transform:scale(.8)}}
    .flag .cloth{transform-box:fill-box;transform-origin:0 60%;animation:wind 2.6s ease-in-out infinite}
    @keyframes wind{0%,100%{transform:skewY(0) scaleX(1)}30%{transform:skewY(-5deg) scaleX(.97)}70%{transform:skewY(3.5deg) scaleX(.985)}}

    .screen{position:fixed;inset:0;overflow:hidden;cursor:default;background:linear-gradient(#f3faf8,#dcebe9);outline:none}
    .screen canvas,.screen img{position:absolute;inset:0;width:100%;height:100%}
    .screen img{inset:calc(43% - 86px) auto auto 50%;width:min(620px,74vw);height:auto;translate:-50% 0}
    .now{position:absolute;top:calc(43% + min(620px,74vw)*.139 + clamp(20px,3.6vh,44px));left:50%;translate:-50% 0;width:min(560px,88vw);display:grid;justify-items:center;gap:7px;text-align:center}
    .now h2{margin:0;font-size:25px;font-weight:690;letter-spacing:-.03em;line-height:1.2;color:#0c213d}
    .now p{margin:0;min-height:21px;font:500 13.5px/1.5 "Cascadia Mono",Consolas,monospace;letter-spacing:-.01em;white-space:nowrap;color:#45616b;font-variant-numeric:tabular-nums;max-width:100%;overflow:hidden;text-overflow:ellipsis}
    .now h2.turn,.now p.turn{animation:turn .42s var(--out)}
    @keyframes turn{from{opacity:0;transform:translateY(10px)}}
    .track{position:relative;width:min(440px,80vw);height:14px;margin:13px 0 4px;border-radius:7px;background:#cfe2df;box-shadow:inset 1px 2px 4px #2b635640,inset -1px -1px 2px #fff}
    .track i{position:absolute;inset:0 auto 0 0;min-width:14px;border-radius:7px;overflow:hidden;background:linear-gradient(90deg,#14b0a3,#00837f 55%,#075273);box-shadow:inset 0 2px 3px #a9ffeb8a,inset 0 -2px 3px #05344f66}
    .track i::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 20%,#ffffff8c 50%,transparent 80%) 0 0/170px 100% no-repeat;animation:sheen 1.5s linear infinite}
    @keyframes sheen{from{background-position:-170px 0}to{background-position:460px 0}}
    .now output{font-size:17px;font-weight:700;letter-spacing:-.02em;color:#0c213d;font-variant-numeric:tabular-nums}
    .parts{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:10px 0 0;padding:0;list-style:none;max-width:min(680px,90vw)}
    .parts li{display:flex;align-items:center;gap:8px;height:34px;padding:0 13px 0 9px;border-radius:12px;font-size:13.5px;font-weight:600;color:#3f5f6c;background:#ffffff8f;animation:turn .5s var(--out) backwards;animation-delay:calc(var(--n)*55ms);transition:background .3s,color .3s,box-shadow .3s}
    .parts li b{display:grid;place-items:center;width:19px;height:19px;border-radius:7px;background:#cfe2df;color:#fff;transition:background .3s}
    .parts svg{width:13px;height:13px;stroke-width:3.4;stroke-dasharray:24;stroke-dashoffset:24;transition:stroke-dashoffset .38s .06s var(--out)}
    .parts li.in{color:#0c3b45;background:#fff;box-shadow:0 2px 6px #17465c21}
    .parts li.in b{background:#00837f}.parts li.in svg{stroke-dashoffset:0}
    .now .go{margin-top:14px;height:46px;padding:0 24px;border-radius:15px;display:grid;place-items:center;font-size:15px;font-weight:660;color:#fff;background:var(--ocean);box-shadow:inset 1px 2px 2px #8ff9d963,0 4px 10px #005a5733}
    .now .go:hover{filter:brightness(1.1)}
    .screen.leaving .now{opacity:0;transition:opacity .25s}
    @media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}`;
  const make = (tag, set = {}, ...inside) => { const e = Object.assign(document.createElement(tag), set); e.append(...inside); return e; };
  const NS = "http://www.w3.org/2000/svg", draw = (tag, set, ...inside) => { const e = document.createElementNS(NS, tag); for (const k in set) e.setAttribute(k, set[k]); e.append(...inside); return e; };
  const picture = (d) => draw("svg", { class: "line", viewBox: "0 0 24 24", "aria-hidden": "true" }, draw("path", { d }));
  const flag = () => draw("svg", { class: "flag", viewBox: "0 0 419 370", "aria-hidden": "true" }, draw("g", { class: "cloth" }, draw("g", { transform: "translate(16 16)" },
    draw("path", { fill: "#075273", d: "M86 240C156 179 234 209 305 146C300 212 258 264 173 258C142 256 116 253 86 259Z" }),
    draw("path", { fill: "#00A79D", "fill-rule": "evenodd", d: "M0 338C9 251 21 146 24 45C167 -40 266 106 387 0C299 231 195 135 90 217L87 286ZM93 94L92 167H145C172 167 189 153 189 129C189 107 171 94 145 94Z" }))));
  const key = (what, title, drawing) => make("button", { type: "button", className: what, title, ariaLabel: title, onclick: () => { show(false); host.postMessage(what); } }, picture(drawings[drawing ?? what]));

  const box = document.createElement("pehara-bar"), root = box.attachShadow({ mode: "closed" }), sheet = new CSSStyleSheet();
  sheet.replaceSync(looks);
  root.adoptedStyleSheets = [sheet];
  const other = key("other", "Move Pehara to the other screen");
  other.style.display = "none";
  const bar = make("div", { className: "bar", role: "toolbar", ariaLabel: "Window" }, key("min", "Minimise"), other, key("full", "Leave full screen (F11)", "window"), key("close", "Close Pehara (Alt+F4)"));

  // ---------- The card in the header ----------
  const go = (text, act) => make("button", { type: "button", className: "go", onclick: act }, text);
  const start = go("Start it here", () => { start.style.display = "none"; host.postMessage("start"); });
  start.style.display = "none";
  const note = make("div", { className: "card lost", role: "status", hidden: true }, make("span", { className: "dot" }), make("span", { className: "words" }, make("strong", {}, "The desk does not answer"), make("small", {}, "Connecting again")), start);
  const title = make("strong"), under = make("small"), drip = make("span", { className: "drip" }, make("i"));
  const later = make("button", { type: "button", className: "later", title: "Later", ariaLabel: "Later", onclick: () => { offered = false; away(card); host.postMessage("later"); } }, picture(drawings.close));
  const update = go("Update", () => { offered = false; begin(card.getBoundingClientRect()); host.postMessage("update"); });
  const card = make("div", { className: "card", role: "status", hidden: true }, flag(), make("span", { className: "words" }, title, under), update, later, drip);
  root.append(note, card, bar);

  /** The free place in the header, between the tabs and the city. Without one the card hangs below the header. */
  function put(it) {
    const tabs = document.querySelector("#top .workspaces")?.getBoundingClientRect(), city = document.querySelector("#top #region")?.getBoundingClientRect(), head = document.querySelector("#top")?.getBoundingClientRect();
    const need = it.offsetWidth, left = tabs?.width ? tabs.right : 0, right = city?.width ? city.left : 0, room = right - left >= need + 6;
    it.style.left = Math.max(8, Math.round(room ? (left + right - need) / 2 : (innerWidth - need) / 2)) + "px";
    it.style.top = Math.round(room ? head.top + (head.height - it.offsetHeight) / 2 : (head?.bottom ?? 0) + 10) + "px";
  }
  /** The window buttons hang over the same free place. */
  function hang() { const tabs = document.querySelector("#top .workspaces")?.getBoundingClientRect(), city = document.querySelector("#top #region")?.getBoundingClientRect(); bar.style.left = tabs?.width && city?.width && city.left - tabs.right > 230 ? Math.round((tabs.right + city.left) / 2) + "px" : ""; }
  function bring(it) { it.classList.remove("gone"); it.hidden = false; put(it); }
  function away(it) { if (it.hidden) return; it.classList.add("gone"); setTimeout(() => { if (it.classList.contains("gone")) { it.hidden = true; it.classList.remove("gone"); } }, still.matches ? 0 : 230); }
  addEventListener("resize", () => { for (const it of [note, card]) if (!it.hidden) put(it); });
  /** Waits until the page's opening is over, nothing should slide over the flag. */
  const afterOpening = (then, left = 80) => { const l = document.getElementById("loader"); if (!l || l.hidden || left < 1) then(); else setTimeout(afterOpening, 250, then, left - 1); };

  // ---------- The screen while a new version comes in ----------
  /** What a file belongs to, in words that everybody knows. Guides and checks are left out. */
  const belongs = [
    [/^(docs|tests|integration)\/|\.(md|pdf)$|^\./, null], [/^desktop\//, "This program"], [/^android/, "Android app"],
    [/^(public\/(atlas|geo)|scripts\/hyderabad)\/|^data\/hyderabad/, "3D map"], [/^public\/(pehara\/(opening|curtain)|command-loader)/, "Opening"],
    [/^public\/(resident|voice|mobile|practice-|vessel)/, "Residents' page"], [/^public\/(support|coordination|crew|regional|drive)/, "Support and crew pages"],
    [/^(public\/(tagged|command-talk)|src\/(phone|messages?|message-lines|calls?|voice|speech|spoken|channels|replies|sos|social|bluesky|x|tagged|tunnel|cable)|data\/phone)/, "Messages and calls"],
    [/^(models|src\/ai|src\/matching)\//, "Reading of reports"], [/^public\/(watch|live|outlook|musi|water)|^src\/(environment|cyclones|seismograph|watch|forecast)/, "Monitoring"],
    [/^public\//, "Control room"], [/^(src|data|package)/, "Desk"], [/./, "Tools"],
  ];
  const partOf = (file) => belongs.find(([like]) => like.test(file))[1];
  const partsOf = (files) => [...new Set(files.map(partOf).filter(Boolean))];

  let screen = null;
  function begin(from) {
    if (screen) return;
    card.hidden = true;
    const head = make("h2", {}, starting ? "Opening Pehara" : "Looking for the newest version"), words = make("p"), fill = make("i"), number = make("output", {}, "0 %"), list = make("ul", { className: "parts" });
    const now = make("div", { className: "now" }, head, words, make("div", { className: "track", role: "progressbar", ariaLabel: "Update", ariaValueMin: "0", ariaValueMax: "100" }, fill), number, list);
    const node = make("div", { className: "screen", role: "dialog", ariaLabel: "New version", tabIndex: -1 }, now);
    root.append(node);
    node.focus();
    if (from && !still.matches) node.animate([{ clipPath: `inset(${from.top}px ${innerWidth - from.right}px ${innerHeight - from.bottom}px ${from.left}px round 19px)` }, { clipPath: "inset(0 0 0 0 round 0)" }], { duration: 720, easing: "cubic-bezier(.22,1,.36,1)" });
    const stop = scene(node);
    // Every step stays readable for a moment, however fast the computer is. The bar never runs ahead of the work.
    const steps = [], state = {}, begun = performance.now();
    let at = "", since = begun, shown = 0, files = [], parts = [], asked = false, over = false;
    // Which part of the bar belongs to which step, from 0 to 1.
    const share = () => starting ? { look: [0, 0.14], download: [0.14, 0.38], files: [0.38, 0.48], install: [0.44, 0.48], desk: state.files ? [0.48, 0.7] : [0.14, 0.55], page: state.desk ? [0.7, 0.97] : state.files ? [0.48, 0.97] : [0.14, 0.97], open: [1, 1] }
      : state.desk ? { look: [0, 0.08], download: [0.08, 0.45], files: [0.45, 0.7], install: [0.6, 0.7], desk: [0.7, 0.95], open: [1, 1] } : { look: [0, 0.1], download: [0.1, 0.6], files: [0.6, 0.95], install: [0.8, 0.95], open: [1, 1] };
    const say = (a, b) => { for (const [e, t] of [[head, a], [words, b]]) if (e.textContent !== t) { if (e === head) { e.classList.remove("turn"); void e.offsetWidth; e.classList.add("turn"); } e.textContent = t; } };
    const least = { look: 550, download: 800, files: 1000, install: 600, desk: 700, page: 450, open: starting ? 260 : 450 }, waits = { look: 1300, install: 3200, desk: 2400, page: 2200 };
    function look(time) {
      if (over) return;
      const s = state[at];
      if ((!at || time - since > least[at] && (at === "download" ? s.part >= 1 : true)) && steps.length) { at = steps.shift(); since = time; }
      if (at) {
        const [a, b] = share()[at] ?? [0, 0], here = state[at], age = time - since, live = here.words || (here.part > 0 && here.part < 1);
        const part = at === "files" ? Math.min(age / least.files, 1) : waits[at] ? 1 - Math.exp(-age / waits[at]) : here.part; // nobody can say how long these take, so the bar gets slower and never arrives early
        shown += Math.max(0, a + (b - a) * part - shown) * 0.13;
        if (at === "look") say("Looking for the newest version", here.words);
        if (at === "download") say(live ? "Downloading the new version" : here.part >= 1 ? "The new version is here" : "Downloading the new version", here.words || (files.length ? files.length + " files" : here.part < 1 ? "Connecting to github.com" : ""));
        if (at === "files") { const n = Math.min(files.length, Math.ceil(part * files.length)); say("Putting in the new version", files.length ? n + "/" + files.length + "  " + files[Math.max(0, n - 1)] : ""); [...list.children].forEach((e, i) => e.classList.toggle("in", part * list.children.length > i)); }
        if (at === "install") say("Installing a new part", "This needs internet");
        if (at === "desk") say(starting ? "Starting the desk" : "Restarting the desk", starting ? here.words : "Messages and calls wait for a few seconds");
        if (at === "page") say("Opening the control room", here.words);
        if (at === "open") { say(starting ? "Ready" : "Pehara is up to date", starting ? "" : "Opening the control room"); for (const e of list.children) e.classList.add("in"); }
      }
      fill.style.width = (shown * 100).toFixed(2) + "%";
      const n = Math.round(shown * 100);
      number.textContent = n + " %"; fill.parentNode.ariaValueNow = n;
      if (at === "open" && shown > 0.992 && !asked && time - since > least.open) {
        asked = true;
        if (!starting) try { sessionStorage.peharaStanding = "1"; } catch { /* then the flag is raised once more */ }
        node.classList.add("leaving");
        setTimeout(() => host.postMessage("seen"), 260);
      }
      requestAnimationFrame(look);
    }
    requestAnimationFrame(look);
    screen = { hear(m) {
      if (m.files) { files = m.files.filter((f) => partOf(f)); parts = partsOf(files); list.replaceChildren(...(parts.length > 6 ? [...parts.slice(0, 5), parts.length - 5 + " more"] : parts).map((p, n) => { const li = make("li", {}, make("b", {}, picture(drawings.check)), p); li.style.setProperty("--n", n); return li; })); }
      if (m.at === "stopped") {
        over = true;
        say("The update has to wait", m.words); fill.parentNode.hidden = number.hidden = list.hidden = true;
        const back = go("Back to the desk", () => { stop(); screen = null; const end = () => node.remove(); if (still.matches) end(); else node.animate([{ opacity: 1 }, { opacity: 0 }], 240).finished.then(end, end); });
        now.append(back); back.focus();
        return;
      }
      if (!state[m.at]) { state[m.at] = { part: 0, words: "" }; steps.push(m.at); }
      state[m.at].part = Math.max(state[m.at].part, m.part); if (m.words) state[m.at].words = m.words;
    } };
  }
  /** The same flag over the same water as when Pehara opens. The new page goes on from exactly this picture. */
  function scene(node) {
    let on = true;
    const plain = () => node.prepend(make("img", { src: "/pehara/wordmark.svg", alt: "" }));
    if (still.matches) { plain(); return () => {}; }
    import("/pehara/opening.js").then(({ opening }) => {
      const canvas = make("canvas"), g = canvas.getContext("2d"), paint = opening((w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }));
      node.prepend(canvas);
      let time = 0, last = 0;
      requestAnimationFrame(function next(now) {
        if (!on) return;
        const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.4e6 / (w * h)));
        if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
        time += last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
        paint(g, w, h, ratio, time, null, null);
        requestAnimationFrame(next);
      });
    }).catch(plain);
    return () => { on = false; };
  }

  // ---------- What the program says ----------
  let offered = false, full = false, hint = false, waiting = false, going = false, timer, coming = 0, came = [];
  // Narrow and a little late, because the header below has buttons too.
  function show(on, later = 0) { if (on) hang(); clearTimeout(timer); timer = setTimeout(() => bar.classList.toggle("on", on && full && !screen), later); }
  addEventListener("mousemove", (e) => {
    if (e.clientY <= 1) { if (!waiting) { waiting = true; going = false; show(true, 300); } }
    else if (bar.classList.contains("on") && !hint) { const away = e.clientY > 76; if (away && !going) show(false, 250); else if (!away && going) clearTimeout(timer); going = away; }
    else if (!hint) { clearTimeout(timer); going = false; }
    if (e.clientY > 1) waiting = false;
  }, { capture: true, passive: true });
  function offer(desk) {
    const parts = partsOf(came), names = parts.length > 2 ? parts.slice(0, 2).join(", ") + " and " + (parts.length - 2) + " more" : parts.join(" and ");
    card.className = "card";
    title.textContent = "New version";
    under.textContent = desk ? "Restarts the desk briefly" : names || "Loads this page again";
    card.title = (names ? "New: " + parts.join(", ") + ". " : "") + (desk ? "Restarts the desk. Messages and calls wait a few seconds." : "Loads this page again.");
    update.hidden = later.hidden = false; drip.hidden = true;
    offered = true;
    afterOpening(() => { if (offered && !screen) bring(card); });
  }
  host.addEventListener("message", ({ data }) => {
    if (data.startsWith("update:")) {
      const m = JSON.parse(data.slice(7));
      if (m.at === "news") came = m.files ?? [];
      else if (m.at === "coming") {
        // Most versions are here in a moment. Only a larger one is worth a card of its own.
        if (screen || offered) return;
        coming ||= performance.now();
        drip.firstChild.style.setProperty("--part", m.part);
        title.textContent = "Downloading a new version"; under.textContent = Math.round(m.part * 100) + " %" + (m.words ? ", " + m.words : "");
        if (card.hidden && m.part < 0.95 && performance.now() - coming > 700) { card.className = "card coming"; update.hidden = later.hidden = true; drip.hidden = false; afterOpening(() => { if (!offered && !screen) bring(card); }); }
        if (m.part >= 1) { coming = 0; setTimeout(() => { if (!offered && card.classList.contains("coming")) away(card); }, 1500); }
      } else { if (!screen && m.at !== "stopped" && m.at !== "open") begin(null); screen?.hear(m); }
      return;
    }
    if (data === "go") return lift?.();
    if (data === "full" || data === "window") { full = data === "full"; if (!full) show(false); }
    if (data === "screens" || data === "screen") other.style.display = data === "screens" ? "" : "none";
    if (data === "lost") bring(note);
    if (data === "back") away(note);
    if (data === "offer" || data === "back") { start.style.display = data === "offer" ? "" : "none"; if (!note.hidden) put(note); }
    if (data === "new-page" || data === "new-desk") offer(data === "new-desk");
    if (data === "current") { offered = false; if (!screen) away(card); }
    if (data === "hello") afterOpening(() => { hint = true; show(true, 500); setTimeout(() => { hint = false; show(false); }, 5000); }); // shows once where the buttons are
  });
  // The program hands the keyboard to the page, which would put a frame around the logo before anybody has pressed a key.
  let typed = false;
  addEventListener("keydown", () => { typed = true; }, { capture: true, once: true });
  addEventListener("focusin", (e) => { if (!typed && e.target.closest?.("#top .brand")) e.target.blur(); }, true);
  const add = () => {
    document.documentElement.append(box);
    if (starting) { begin(null); return host.postMessage("ready"); }
    if (covered) {
      // What the page is doing stands on the start screen in front of it.
      document.documentElement.classList.add("covered");
      const loader = document.getElementById("loader"), hear = () => { const t = loader.querySelector("p")?.textContent; if (t) host.postMessage("loading:" + t); };
      if (loader) { const o = new MutationObserver(() => (loader.hidden ? o.disconnect() : hear())); o.observe(loader, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden"] }); hear(); }
    }
    host.postMessage("ready");
  };
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", add, { once: true }) : add();
})();
