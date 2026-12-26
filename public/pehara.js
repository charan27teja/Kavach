import { h, s, mount } from "./dom.js";
import { clay } from "./pehara/clay.js";
import { priorities } from "./hazards.js";
import { hazardSign, signs } from "./hazard-signs.js";
import { ageBands, commands, navigationMatches, offsetToPin, totals } from "./desk-tools.js";

const paths = {
  pin:"M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13ZM9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  external:"M13 4h7v7M20 4l-9 9M9 5H4v15h15v-5",
  enter:"M20 5v10H4m5-5-5 5 5 5",
  console: "M4 5l7 7-7 7m9-1h7",
  plan: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16M15 5v16",
  "3d": "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10",
  network: "M3 3h6v6H3zM15 15h6v6h-6zM6 9v9h9M9 6h9v9m0-9-9 9",
  layers: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  search: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 5.3 5.3",
  arrow: "M5 12h14m-6-6 6 6-6 6", down: "m6 9 6 6 6-6", close: "M6 6l12 12M6 18 18 6",
  target: "M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0m8-10v5m0 10v5M2 12h5m10 0h5",
};
export const glyph = (name, size = 19) => clay(name,size) ?? (signs[name] ? hazardSign(name,size) :
  s("svg", { class:"desk-symbol", width:size, height:size, viewBox:"0 0 24 24",
  stroke:"currentColor", "stroke-width":1.75, "stroke-linejoin":"round", "stroke-linecap":"round", fill:"none",
  "aria-hidden":"true" }, s("path", { d:paths[name] })));
const el = (cls, ...kids) => h("div", {class:cls}, ...kids);
const action = (attrs, ...kids) => h("button", {type:"button", ...attrs}, ...kids);
const get = id => document.getElementById(id);
const number = n => n.toLocaleString("en-IN");
const modes = { plan:"Street plan", "3d":"3D Terrain", network:"Network" };

export function ageChart() {
  const graph = el("age-chart");
  return { node:h("section", { class:"age-analysis" }, h("h2", {}, "Time since report"),
    h("p", {}, "Open incidents by age and priority"), graph),
    update(rows) {
      const bands = ageBands(rows, Date.now());
      const max = Math.max(1, ...bands.map(b => b.count));
      mount(graph, JSON.stringify(bands), () => [
        ...bands.map(({label,count,byLevel}) => el("age-row", h("span", {}, label),
          h("div", { class:"age-track", role:"img", "aria-label":Object.keys(byLevel).map(k => priorities[k].label + " " + byLevel[k]).join(", ") },
            Object.entries(byLevel).map(([level,n]) => h("i", { "data-level":level, title:priorities[level].label + " · " + n, style:{width: n * 100 / max + "%"} }))),
          h("b", {}, number(count)))),
        el("age-key", ...Object.entries(priorities).map(([key,p]) => h("span", {"data-level":key}, p.label))),
      ]);
    } };
}

export function incidentQueue({ rows, filters, refresh, place, caller = () => null, came = () => "", status, open, ago, waiting, monitor, offline, preview }) {
  const stats = el("queue-stats"), options = el("queue-options"), list = el("queue-items");
  list.tabIndex = -1;
  const search = h("input", { type:"search", "aria-label":"Search open incidents", placeholder:"Search location, ID or report",
    value:filters.query, oninput(e) { filters.query = e.target.value; list.scrollTop = 0; refresh(); } });
  const node = el("incident-queue", stats, h("label", {class:"queue-search"}, glyph("search",17), search), options, list);
  return {node, update() {
    const { all, matches } = rows();
    const { people, unknown, byLevel, unassigned } = totals(all);
    mount(stats, JSON.stringify([people,unknown,all.length]), () => [
      h("h1", {}, "Incident queue", h("span", {}, number(all.length))),
      h("p", {}, h("strong", {}, number(people)), people === 1 ? " person waiting" : " people waiting",
        unknown > 0 && h("small", {}, " · " + unknown + " uncounted " + (unknown === 1 ? "report" : "reports"))),
    ]);
    mount(options, JSON.stringify([filters.scope,all.length,unassigned,byLevel.critical]), () =>
      [["open","Open",all.length],["critical","Critical",byLevel.critical],["alone","No crew",unassigned]].map(([scope,name,n]) =>
        action({ "aria-pressed":String(filters.scope === scope), "data-k":scope, onclick() {
          filters.scope = scope; list.scrollTop = 0; refresh();
        } }, name, h("b", {}, number(n)))));
    mount(list, JSON.stringify([offline(),matches.map(i=>[i.id,i.revision,i.outstanding,status(i),i.report.priority,place(i),caller(i),came(i)])]), () => {
      if (!matches.length) {
        if (all.length) return el("queue-empty", h("strong", {}, "No matching incidents"),
          action({onclick() {filters.scope="open"; filters.query=search.value=""; refresh(); search.focus();}}, "Clear filters"));
        return el("queue-empty", offline() ? glyph("activity",32) : h("img",{src:"/pehara/flag.svg",width:39,height:35,alt:""}),
          h("strong", {}, offline() ? "Reports unavailable" : "No open incidents"),
          h("p", {}, offline() ? "Trying to reconnect to the desk." : "New reports will appear here in rescue order."),
          action({onclick:monitor}, "View monitoring", glyph("arrow",16)));
      }
      return matches.map(i => {
        const {priority,hazard} = i.report;
        return action({class:"incident-line", "data-k":i.id, "data-id":i.id, "data-level":priority, onclick:()=>open(i.id),
          onpointerenter:()=>preview(i.id), onpointerleave:()=>preview(), onfocus:()=>preview(i.id), onblur:()=>preview()},
          el("incident-meta", h("b", {}, clay(priority,18), priorities[priority].label),
            h("span", {}, glyph(({flood:"jal",earthquake:"bhu"})[hazard] ?? (signs[hazard] ? hazard : "other"),18),hazard), came(i) && h("span", {class:"incident-came"}, came(i)), ago(i.receivedAt)),
          el("incident-place", h("strong", {}, caller(i) ?? place(i)), glyph("arrow",16)),
          caller(i) && h("small", {class:"incident-where"}, place(i)),
          el("incident-status", glyph("fleet",16), h("span", {}, waiting(i)), h("span", {}, status(i))));
      });
    });
  }};
}

function consoleDialog(context) {
  const input = h("input", { type:"text", autocomplete:"off", spellcheck:"false", placeholder:"Search desks, incidents, crews or places",
    "aria-label":"Command", "aria-controls":"commands", role:"combobox", "aria-expanded":"true", "aria-autocomplete":"list" });
  const list = h("div", { id:"commands", role:"listbox", "aria-label":"Commands" });
  let group = "All";
  const groups = el("command-groups", ...["All","Desks","Reports","Map","Crews","Places"].map(name =>
    action({onclick:()=>{ group=name;input.value="";update();input.focus(); }},name)));
  const dialog = h("dialog", {class:"desk-console", "aria-label":"Operator console"},
    el("console-title", glyph("console",20),h("strong",{},"Operator console"),action({"aria-label":"Close console", onclick:()=>dialog.close()},glyph("close"))),
    el("console-line", glyph("search",21), input), groups,
    list, el("console-hints", "↑ ↓ Select · Enter Run · Esc Close", h("span", {}, "case <ID>  ·  go <lat>, <lng>")));
  document.body.append(dialog);
  let results = [], index = 0;
  function run(item) {
    if (!item) return;
    if (item.type === "prompt") { group="All";input.value = "go "; input.focus(); update(); return; }
    dialog.close();
    if (item.type==="case") {
      const current = context.reports().find(i=>i.id===item.value);
      if (current && context.available()) void context.openReport(current.id,current.key);
      return;
    }
    context.execute(item);
  }
  function select(n) {
    if (!results.length) return;
    list.children[index]?.setAttribute("aria-selected","false");
    index = (n + results.length) % results.length;
    const row = list.children[index];
    row.setAttribute("aria-selected","true");
    row.scrollIntoView({block:"nearest"});
    input.setAttribute("aria-activedescendant",row.id);
  }
  function update() {
    for (const b of groups.children) b.setAttribute("aria-pressed",String(b.textContent===group));
    const base = commands("",context.reports(),context.map()?.hasDepth).map(item=>{
      const page = item.type==="page";
      const section = page ? "Desks" : item.type==="case" ? "Reports" : item.type==="hazard" ? "Desks" : "Map";
      const aliases = ({dashboard:"admin operations dashboard",emergencies:"incidents emergencies",fleet:"fleet units boats",
        monitoring:"monitoring sensors feeds",analysis:"graphs charts statistics",messages:"inbox",relief:"shelters"})[item.value] || "";
      return {...item,group:section,aliases,icon:page ? item.value : item.type==="case" ? "pin" : item.type==="map" ? item.value : item.type==="hazard" ? item.value : "target"};
    });
    const items = [...base.filter(i=>i.type==="page"), ...context.shortcuts(), ...base.filter(i=>i.type!=="page")];
    const query = input.value.trim().toLowerCase();
    results = /^go\s/.test(input.value.trimStart().toLowerCase()) ? commands(input.value,[],false) :
      navigationMatches(query,items.filter(i=>group==="All" || i.group===group))
        .sort((a,b)=>Number(b.label.toLowerCase()===query)-Number(a.label.toLowerCase()===query));
    input.removeAttribute("aria-activedescendant");
    list.replaceChildren(...results.map((item,n) => action({ role:"option", tabindex:"-1", id:"command-" + n,
      "aria-selected":"false", onclick:()=>run(item) }, glyph(item.icon||"target",20),
      el("command-target",h("strong",{},item.type==="case"?item.caption:item.label),
        h("small",{},item.type==="case"?item.label:item.caption)),h("small",{},item.group||"Map"),glyph("enter",15))));
    if (!results.length) list.append(h("p",{role:"status"},"No matching commands or incidents."));
    select(0);
  }
  input.oninput = update;
  input.onkeydown = e => {
    if (e.isComposing) return;
    if (e.key === "Enter") { e.preventDefault(); run(results[index]); }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); select(index + (e.key === "ArrowUp" ? -1 : 1)); }
  };
  function open() {
    if (!context.available() || document.querySelector("dialog[open]")) return;
    group="All";
    input.value = "";
    dialog.showModal();
    input.focus();
    update();
  }
  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && document.body.dataset.view === "desk") {
      e.preventDefault();
      if (dialog.open) dialog.close(); else open();
    }
  });
  return action({id:"consoleButton",class:"console-open", onclick:open, "aria-label":"Open operator console", "aria-keyshortcuts":"Control+k Meta+k"},
    glyph("console"),h("span", {}, "Console"),h("kbd", {}, "Ctrl K"));
}

/** The choice of a hazard: a button that opens a list with sign, name and open reports. Arrow keys, Home, End and Escape work. */
function hazardMenu(choose) {
  const sign = h("span"), name = h("b"), list = h("div",{class:"hazard-menu",role:"menu","aria-label":"Disaster"});
  const face = h("summary",{"aria-haspopup":"menu"},sign,name,glyph("down",15));
  const node = h("details",{class:"hazard-select"},face,list), rows = () => [...list.children];
  const close = back => { node.open = false; if (back) face.focus(); };
  let free = true;
  face.addEventListener("click",e=>{ if (!free) e.preventDefault(); });
  node.addEventListener("toggle",()=>face.setAttribute("aria-expanded",String(node.open)));
  node.addEventListener("focusout",e=>{ if (e.relatedTarget && !node.contains(e.relatedTarget)) close(); });
  document.addEventListener("pointerdown",e=>{ if (!node.contains(e.target)) close(); });
  node.addEventListener("keydown",e=>{
    if (e.key === "Escape" && node.open) { e.preventDefault(); return close(true); }
    if (!free || !["ArrowDown","ArrowUp","Home","End"].includes(e.key)) return;
    e.preventDefault();
    const all = rows(), at = all.indexOf(document.activeElement);
    if (!node.open || at < 0) { node.open = true; return (all.find(b=>b.getAttribute("aria-checked") === "true") ?? all[0])?.focus(); }
    all[e.key === "Home" ? 0 : e.key === "End" ? all.length-1 : (at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length].focus();
  });
  return {node, update(choices, chosen, count, available) {
    free = available;
    face.setAttribute("aria-disabled",String(!available));
    if (!available) close();
    const title = key => key === "all" ? "All hazards" : signs[key].name;
    mount(list,choices.join(),()=>choices.map(key=>action({"data-choice":key,role:"menuitemradio",style:{"--sign":signs[key].hue},onclick:()=>{ close(true); choose(key); }},
      h("i",{},glyph(key,21)),h("span",{},title(key),h("small")),s("svg",{class:"tick",width:15,height:15,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":3.2,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"},s("path",{d:"m5 12.500 4.500 4.500L19 7.500"})))));
    for (const b of rows()) {
      const n = count(b.dataset.choice), text = n ? n.toLocaleString("en-IN") + (n === 1 ? " open report" : " open reports") : "No open reports", small = b.querySelector("small");
      if (small.textContent !== text) small.textContent = text;
      b.setAttribute("aria-checked",String(b.dataset.choice === chosen));
    }
    mount(sign,chosen,()=>glyph(chosen,20));
    name.textContent = title(chosen);
    face.setAttribute("aria-label","Disaster: " + title(chosen));
  }};
}

export function operatorShell(context) {
  const { navigate, execute, map } = context;
  const nav = h("nav",{class:"workspaces","aria-label":"Workspace"},
    ...[["analysis","Analysis"],["dashboard","Operations"],["monitoring","Monitoring"]].map(([page,label]) =>
      action({"data-page":page, onclick:()=>navigate(page)},glyph(page,18),label)));
  const toolbar = h("div", { class:"map-switch", role:"group", "aria-label":"Map view", hidden:true },
    Object.entries(modes).map(([mode,name]) => action({ "data-view-mode":mode, "aria-label":name,
      onclick:()=>execute({type:"map", value:mode}) }, clay("map-"+mode,19),h("span",{},name))));
  const hazard = hazardMenu(value=>execute({type:"hazard",value}));
  const consoleButton = consoleDialog(context);
  get("top").querySelector(".brand").after(nav);
  get("top").querySelector(".end").prepend(consoleButton);
  const time = h("time"), mode = h("strong"), position = h("span",{class:"map-position"});
  const format = new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",second:"2-digit",timeZone:"Asia/Kolkata"});
  const tick = () => time.textContent = format.format(new Date()) + " IST";
  tick();
  setInterval(tick,1000);
  const alerts = action({class:"test-alert",hidden:true});
  const footer = h("footer",{class:"desk-status"}, mode, alerts, get("workspace"),get("syncStatus"),get("link"),position,time);
  get("stage").after(footer);
  const note = el("map-note");
  const reticle = el("map-reticle",glyph("target",28));
  const distance = h("b"), bearing = h("span");
  const offset = el("map-offset",distance,bearing);
  let measuring = false;
  function measure(active) {
    measuring = active;
    offset.hidden = reticle.hidden = !active;
    document.body.classList.toggle("measuring", active);
    positionChanged();
  }
  measure(false);
  get("atlas").append(toolbar,note,reticle,offset);
  function positionChanged() {
    const current = map();
    if (!current) return;
    const center = current.center();
    position.textContent = "Centre  " + center.lat.toFixed(5) + ", " + center.lng.toFixed(5) + "   /   Z" + current.zoomLevel().toFixed(1);
    if (!measuring) return;
    const target = context.goal();
    if (!target) return measure(false);
    const delta = offsetToPin(center,target);
    distance.textContent = (delta.metres >= 1000 ? (delta.metres/1000).toFixed(2) + " km" : delta.metres + " m") +
      (delta.bearing === null ? "" : " · " + String(delta.bearing).padStart(3,"0") + "° true");
    bearing.textContent = "Centre to pin · Straight line only";
  }
  get("top").querySelector(".end").before(get("region"),hazard.node);
  function mapChanged() {
    const current = map();
    toolbar.hidden = !current;
    if (!current) return;
    const view = current.viewMode();
    positionChanged();
    for (const b of toolbar.children) {
      const key = b.dataset.viewMode;
      b.setAttribute("aria-pressed",String(view === key));
      const unavailable = !current.hasDepth && key !== "plan";
      b.disabled = unavailable || !context.available();
      b.title = unavailable ? "Requires WebGL" : modes[key];
    }
    get("atlas").dataset.viewMode = view;
    note.textContent = !current.hasDepth ? "2D only · WebGL unavailable" :
      view === "plan" ? "" : current.zoomLevel() < 14.5 ? "Zoom in for building detail" :
      view === "network" ? "Est. heights · Access unverified" : "Approximate building heights";
    if (view === "network" && current.zoomLevel() >= 14.5) {
      note.prepend(el("network-key", h("span",{},"Road"), h("span",{},"Footway"), h("span",{},"Bridge")));
      note.append(h("span",{class:"range-key"},"Rings show distance from report pin"));
    }
    note.hidden = !note.textContent;
  }
  return {mapChanged, positionChanged, measure,
    ruler(goal) {
      const label = measuring ? "Stop measuring" : "Measure to pin";
      return el("pin-coordinate", h("code", {}, goal.lat.toFixed(5) + ", " + goal.lng.toFixed(5)),
        action({ "data-k":"measure", "aria-pressed":String(measuring), onclick:e=>{
          measure(!measuring);
          e.currentTarget.setAttribute("aria-pressed",String(measuring));
          e.currentTarget.lastChild.textContent = measuring ? "Stop measuring" : "Measure to pin";
        } }, glyph("target",16), label),
        h("small", {}, "Pan to measure from the map centre. Road access is unverified."));
    },
    update(tab, shield, choices, practice, drill, pending, count) {
    if (measuring && !context.goal()) measure(false);
    for (const b of nav.children) {
      if (b.dataset.page === (["monitoring","analysis"].includes(tab) ? tab : "dashboard")) b.setAttribute("aria-current","page");
      else b.removeAttribute("aria-current");
    }
    hazard.update(choices,shield,count,context.available());
    mode.textContent = pending.length ? "Test alert" : drill ? "Test running" : "Desk open";
    alerts.hidden = !pending.length;
    if (pending.length) {
      alerts.textContent = pending.length === 1 ? pending[0].name + " test alert" : pending.length + " test alerts";
      alerts.onclick = () => execute({type:"alert",value:pending.length === 1 ? pending[0].key : "all"});
    }
    consoleButton.disabled = !context.available();
    mapChanged();
  }};
}
/* Pehara, jury build of 26 December 2026. */
