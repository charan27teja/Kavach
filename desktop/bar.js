// The bar at the top edge of the full screen: minimise, window, close. Pehara.exe puts it into the control room, a browser never sees it.
(() => {
  const host = window.chrome?.webview;
  if (!host || window.top !== window) return;
  // Tells the program that something is on the screen, so that its own start screen can go.
  // A few frames later, because Windows shows the first picture a moment after the page has drawn it.
  const frames = (n) => requestAnimationFrame(() => (n ? frames(n - 1) : host.postMessage("drawn")));
  const paint = new PerformanceObserver(() => { paint.disconnect(); frames(8); });
  paint.observe({ type: "paint", buffered: true });
  const drawings = {
    min: "M5 12h14", window: "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 9.5h16",
    other: "M3 5h11v8H3zM10 16h11V9h-4M6 16h2", close: "M6 6l12 12M18 6 6 18",
  };
  const looks = `
    :host{all:initial;position:fixed;z-index:2147483647;top:0;left:50%;translate:-50% 0;font:600 14px/1 Archivo,"Segoe UI",sans-serif;color:#102c44;pointer-events:none}
    .bar,.note{pointer-events:auto;box-sizing:border-box;background:#fff;border:1px solid #d5e5e4;border-top:0;border-radius:0 0 16px 16px;box-shadow:0 10px 30px rgb(16 44 68/.22)}
    .bar{display:flex;gap:4px;padding:6px;visibility:hidden;transform:translateY(-110%);transition:transform .2s cubic-bezier(.2,.8,.2,1),visibility 0s .2s}
    .bar.on{visibility:visible;transform:none;transition-delay:0s}
    button{all:unset;box-sizing:border-box;display:grid;place-items:center;width:48px;height:44px;border-radius:11px;cursor:pointer}
    button:hover{background:#e3f1ef}button:active{background:#cfe5e2}
    button.close:hover{background:#c0162c;color:#fff}
    button:focus-visible{outline:3px solid #00776f;outline-offset:-3px}
    svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    .note{position:absolute;top:0;left:50%;translate:-50% 0;padding:14px 20px;white-space:nowrap;display:flex;gap:10px;align-items:center}
    .note[hidden]{display:none}
    .note.new{padding:10px 4px 10px 14px;gap:8px}.note.new::before{display:none}
    .note .later{width:30px;height:34px;margin:-4px 0 -4px -4px}.note .later svg{width:16px;height:16px}
    .note [hidden]{display:none}
    .note .start{width:auto;height:36px;margin:-8px -10px -8px 6px;padding:0 14px;background:#00776f;color:#fff}
    .note .start:hover{background:#005f59}
    .note.new .start{height:34px;margin:-4px 0;padding:0 12px}
    .note::before{content:"";width:10px;height:10px;border-radius:50%;background:#c0162c}
    @media (prefers-reduced-motion:reduce){.bar{transition:none}}`;
  const make = (tag, set = {}, ...inside) => { const e = Object.assign(document.createElement(tag), set); e.append(...inside); return e; };
  const picture = (d) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", d); s.append(p); return s; };
  const key = (what, title, drawing) => make("button", { type: "button", className: what, title, ariaLabel: title, onclick: () => { show(false); host.postMessage(what); } }, picture(drawings[drawing ?? what]));

  const box = document.createElement("pehara-bar"), root = box.attachShadow({ mode: "closed" }), sheet = new CSSStyleSheet();
  sheet.replaceSync(looks);
  root.adoptedStyleSheets = [sheet];
  const other = key("other", "Move Pehara to the other screen");
  other.style.display = "none";
  const bar = make("div", { className: "bar", role: "toolbar", ariaLabel: "Window" }, key("min", "Minimise"), other, key("full", "Leave full screen (F11)", "window"), key("close", "Close Pehara (Alt+F4)"));
  const start = make("button", { type: "button", className: "start", onclick: () => { start.style.display = "none"; host.postMessage("start"); } }, "Start it here");
  start.style.display = "none";
  const note = make("div", { className: "note", role: "status", hidden: true }, "The desk does not answer. Connecting again", start);
  const tell = make("span"), later = make("button", { type: "button", className: "later", title: "Later", ariaLabel: "Later", onclick: () => { offered = false; fresh.hidden = true; host.postMessage("later"); } }, picture(drawings.close));
  const update = make("button", { type: "button", className: "start", onclick: () => { offered = false; fresh.hidden = true; host.postMessage("update"); } }, "Update");
  const fresh = make("div", { className: "note new", role: "status", hidden: true }, tell, update, later);
  root.append(note, fresh, bar);

  /** Waits until the page's opening is over, nothing should slide over the flag. */
  const afterOpening = (then, left = 80) => { const l = document.getElementById("loader"); if (!l || l.hidden || left < 1) then(); else setTimeout(afterOpening, 250, then, left - 1); };
  let offered = false;
  let full = false, hint = false, waiting = false, going = false, timer; // narrow and a little late, because the header below has buttons too
  function show(on, later = 0) { clearTimeout(timer); timer = setTimeout(() => bar.classList.toggle("on", on && full), later); }
  addEventListener("mousemove", (e) => {
    if (e.clientY <= 1) { if (!waiting) { waiting = true; going = false; show(true, 300); } }
    else if (bar.classList.contains("on") && !hint) { const away = e.clientY > 70; if (away && !going) show(false, 250); else if (!away && going) clearTimeout(timer); going = away; }
    else if (!hint) { clearTimeout(timer); going = false; }
    if (e.clientY > 1) waiting = false;
  }, { capture: true, passive: true });
  host.addEventListener("message", ({ data }) => {
    if (data === "full" || data === "window") { full = data === "full"; if (!full) show(false); }
    if (data === "screens" || data === "screen") other.style.display = data === "screens" ? "" : "none";
    if (data === "lost" || data === "back") note.hidden = data === "back";
    if (data === "offer" || data === "back") start.style.display = data === "offer" ? "" : "none";
    if (data === "new-page" || data === "new-desk") {
      tell.textContent = "New version";
      fresh.className = "note new";
      update.title = data === "new-desk" ? "Restarts the desk. Messages and calls wait a few seconds" : "Loads this page again";
      update.hidden = later.hidden = false;
      offered = true;
      afterOpening(() => { if (offered) fresh.hidden = false; });
    }
    if (data === "current") { offered = false; fresh.hidden = true; }
    if (data.startsWith("say:")) { tell.textContent = data.slice(4); fresh.className = "note"; update.hidden = later.hidden = true; fresh.hidden = false; setTimeout(() => { if (later.hidden) fresh.hidden = true; }, 9000); }
    if (data === "hello") afterOpening(() => { hint = true; show(true, 500); setTimeout(() => { hint = false; show(false); }, 5000); }); // shows once where the buttons are
  });
  const add = () => { document.documentElement.append(box); host.postMessage("ready"); };
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", add, { once: true }) : add();
})();
