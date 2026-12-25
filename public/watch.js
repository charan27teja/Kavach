import { h, s } from "./dom.js";
import { chart, stamp } from "./live-chart.js";
import { icon } from "./command-art.js";

const colors = { jal: "#0872cd", bhu: "#8554ca", cyclone: "#078579", landslide: "#b86920" };
const paths = {
  jal: "M2 8q2.5-3 5 0t5 0t5 0t5 0M2 13q2.5-3 5 0t5 0t5 0t5 0M2 18q2.5-3 5 0t5 0t5 0t5 0",
  bhu: "M1 12h5l2-6 3 14 3-17 3 12 2-3h4",
  cyclone: "M20 4C7 2 3 12 8 16c5 4 12-1 9-6S6 7 6 13s6 9 14 6M12 12h.1",
  landslide: "M2 20 10 4l5 10 3-5 5 11ZM7 10l3 2 2-3",
};
const time = at => new Date(at).toLocaleTimeString("en-IN", {hour12:false, timeZone:"Asia/Kolkata"});
const el = (cls, ...kids) => h("div", {class: cls}, ...kids);
const action = (cls, run, ...kids) => h("button", {type:"button", class:cls, onclick:run}, ...kids);
const style = t => ({"--ink": colors[t.key]});
function title(t) {
  return el("watch-name", s("svg", {width:20, height:20, viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
    "stroke-width":2, "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":"true"}, s("path",{d:paths[t.key]})),
    h("strong",{}, t.name), h("span",{class:"level " + t.level}, t.level));
}
function graph(t, large = false) {
  const quake = t.key === "bhu", height = large ? 126 : 46, width = 260;
  const baseline = quake ? height / 2 : height - 3;
  const scale = (baseline - 3) / (1.42 * t.threshold);
  const line = t.values.map((v,i) => [width*i/60, baseline - scale*v*(quake && i%2 ? -1 : 1)]);
  const dash = y => s("line",{x1:0,x2:width,y1:y,y2:y,stroke:"#d25349","stroke-dasharray":"4 4","stroke-width":1});
  const points = line.map(p => p.join(",")).join(" ");
  const [x,y] = line.at(-1);
  return s("svg",{class:"trace",viewBox:"0 0 260 "+height,preserveAspectRatio:"none",height,role:"img",
    "aria-label":t.name + " simulated trend, five minutes. Latest " + t.value + " " + t.unit + ". Warning at " + t.threshold},
    s("polygon",{points:"0,"+baseline+" "+points+" 260,"+baseline,fill:"currentColor",opacity:0.11}),
    dash(baseline-scale*t.threshold), quake && dash(baseline+scale*t.threshold),
    s("polyline",{points,fill:"none",stroke:"currentColor","stroke-width":1.9,"stroke-linejoin":"round"}),
    s("circle",{cx:x,cy:y,r:3.1,fill:"currentColor"}));
}
function context(t, snapshot, history, storms) {
  const feeds = snapshot?.feeds;
  const note = (key, label, describe) => {
    const row = feeds?.[key];
    return el("source", h("strong",{},label), row?.data
      ? [describe(row.data), h("small",{},row.status + " · as of " + new Date(row.at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}) + " IST")]
      : !feeds ? "No feed for this city" : row?.status === "loading" ? "Connecting…" : "Unavailable");
  };
  const flow = d => {
    const peak = Math.max(0.01, ...d.dischargeM3s.filter(n=>n!==null));
    return el("flow-trend", ...d.dischargeM3s.map((n,i) =>
      el("flow-day", h("small",{},["Today","+1 d","+2 d"][i]),
        h("i",{style:{width:(n===null?0:Math.max(2,100*n/peak))+"%"}}),
        h("b",{},n===null?"—":String(n)))));
  };
  const rain = () => note("weather","Open-Meteo · rain forecast", d => d.forecastMm+" mm over 24 h");
  return el("sources", h("h3",{},"Source readings"),
    t.key === "jal" && [note("river","Open-Meteo · flow (m³/s)",flow),rain()],
    t.key === "bhu" && note("quakes","USGS · last 24 h",d=>d.count+" events within 250 km"+(d.latest?" · latest M"+d.latest.magnitude:"")),
    t.key === "cyclone" && [note("weather","Open-Meteo · local wind",d=>d.windKmh+" km/h"),
      el("source",h("strong",{},"GDACS · India cyclones"), storms?.names ? [storms.names.join(", ") || "No current entries",h("small",{},"Checked "+time(storms.at)+" IST")] : "Unavailable")],
    t.key === "landslide" && [rain(), el("source",h("strong",{},"Historical landslides"), history != null ? history+" catalogued within 100 km" : "No history loaded",
      h("small",{},"NASA GLC · archive only")),h("a",{href:"https://gpm.nasa.gov/data/visualization/precip-apps",target:"_blank",rel:"noopener"},"NASA nowcast viewer ↗")],
    h("small",{},"Context only. Practice warnings use simulated signals."));
}

export function watchPanel({ request, say, switchTo, locate, reports }) {
  const root = document.getElementById("watch");
  const toggle = action("", () => {
    const open = root.classList.toggle("unfold");
    toggle.setAttribute("aria-expanded",String(open));
    toggle.textContent = open ? "Close monitor" : "Monitoring";
  }, "Monitoring");
  toggle.id = "watch-open";
  toggle.setAttribute("aria-controls","watch");
  toggle.setAttribute("aria-expanded","false");
  root.before(toggle);
  let city, active, lists, detail, snapshot, stale = false, version = "", pending, epoch = 0;
  let replayBox, feeds;
  function replayView() {
    if (replayBox) return replayBox;
    const box = el("replay");
    replayBox = box;
    const launch = action("return-watch",async () => {
      launch.disabled = true;
      try {
        const {frames} = await request("command/replay/hyderabad");
        if (replayBox !== box) return;
        let index = 0, gate = 0;
        function draw() {
          const frame = frames[index];
          const step = delta => { index += delta; gate = 0; draw(); };
          const prev = action("soft",()=>step(-1),"Prev");
          const next = action("soft",()=>step(1),"Next");
          prev.disabled = index === 0;
          next.disabled = index === frames.length-1;
          box.replaceChildren(h("h3",{},"Hyderabad replay"),
            el("alert-row",prev,frame.date,next),
            el("source","Open-Meteo archive",frame.rainMm+" mm rain · "+frame.flowM3s+" m³/s modelled flow"),
            h("small",{},"Synthetic depths and release. Separate from the live desk. Select an area to zoom."),
            action("see-reports",()=>{ gate = 1-gate; draw(); },gate ? "Remove 850 m³/s release" : "Simulate +850 m³/s"),
            h("strong",{},"Runs at or above 1 m"),
            frame.zones.map(zone => {
              const f = zone.scenarios[gate];
              return action("zone",()=>{ if (root.classList.contains("unfold")) toggle.click(); locate(zone.point); },
                el("source",zone.name,h("small",{},f.step+" · "+f.validRuns+" practice runs")),
                h("b",{},Math.round(f.chanceWaist*100)+"%"));
            }),
            h("small",{},"For officer review only. No warning or dispatch is sent."),
            action("return-watch",()=>{index=gate=0;draw();},"Reset replay"),
            action("return-watch",()=>box.replaceChildren(launch),"Close replay"));
        }
        draw();
      } catch(error) { if (replayBox === box) say(error.message,true); }
      finally { launch.disabled = false; }
    },"Replay September 2025", icon("next",15));
    box.append(launch);
    return box;
  }
  const announced = new Set();
  async function show(key) {
    const before = city;
    if (!await switchTo(key) || city !== before) return;
    if (feeds) {
      if (root.classList.contains("unfold")) toggle.click();
      return;
    }
    detail = key;
    paint();
    root.scrollTop = 0;
  }
  function back() { detail = null; paint(); root.scrollTop = 0; }
  async function load() {
    if (feeds || !city || pending || document.hidden) return;
    const ticket = ++epoch;
    pending = true;
    try {
      const data = await request("command/watch/" + city.id);
      if (ticket !== epoch) return;
      snapshot = data;
      stale = false;
      for (const t of data.tracks) if (t.alert && !t.acknowledged && !announced.has(t.alert.id)) {
        announced.add(t.alert.id);
        say("Practice warning · " + city.name + " · " + t.name + " threshold crossed", false, () => show(t.key));
      }
    } catch { if (ticket === epoch) stale = true; }
    finally { if (ticket === epoch) { pending = false; paint(); } }
  }
  async function ack(t) {
    const before = city;
    if (!before || feeds) return;
    try {
      await request("command/watch/"+before.id+"/ack",{id:t.alert.id});
    } catch (error) { if (before === city && !feeds) say(error.message,true); }
    if (before === city && !feeds) await load();
  }
  function card(t) {
    const count = lists[t.key].length;
    const b = action("watch-card",()=>show(t.key),title(t),graph(t),
      el("reading",h("b",{},t.value+" "+t.unit), h("span",{}, count+" open ",icon("next",13))));
    b.append(h("small",{},t.metric+" · "+time(t.at)+" IST"));
    b.style.setProperty("--ink",colors[t.key]);
    b.dataset.focus = t.key;
    b.setAttribute("aria-current", String(active === t.key));
    return b;
  }
  function expanded(t) {
    const rows = lists[t.key], zones = rows.filter(r=>r.point)
      .sort((a,b)=>["critical","urgent","standard"].indexOf(a.priority)-["critical","urgent","standard"].indexOf(b.priority));
    return h("section",{class:"watch-detail",style:style(t)},
      action("return-watch",back,icon("prev",15),"All hazards"),title(t),
      el("big-reading",t.value+" "+t.unit),h("small",{},t.metric+" · simulated"),
      graph(t,true),el("ticks","−5 min",h("span",{},time(t.at)+" IST")),
      el("limit","Warning threshold",h("b",{},t.threshold+" "+t.unit)),
      t.key==="bhu" && h("small",{},"Illustrative motion trace. USGS provides event reports."),
      h("h3",{},"Practice zones"),
      zones.length ? zones.slice(0,4).map(r=>action("zone",()=>{ if (root.classList.contains("unfold")) toggle.click(); locate(r.point); },
        h("i",{class:r.priority}),h("span",{},r.name),icon("pin",15))) : h("small",{},"No located reports"),
      h("small",{},"Red marks critical reports. Select a zone to zoom."),
      action("see-reports",()=>{ if (root.classList.contains("unfold")) toggle.click(); reports(); },"Open reports ("+rows.length+")",icon("next",16)),
      t.key === "jal" && city.id === "hyderabad" && replayView(),
      context(t,snapshot.context,snapshot.history,snapshot.context?.storms));
  }
  function liveCard(key, row) {
    const name = {jal:"Flood", bhu:"Earthquake", cyclone:"Cyclone", landslide:"Landslide"}[key];
    const level = {fresh:"Fresh", loading:"Loading", unavailable:"Unavailable", cached:"Cached"}[row.feed.status];
    const b = action("watch-card", () => show(key), title({key, name, level}), chart(row, true),
      el("reading", h("b",{},row.value), icon("next",14)),
      h("small",{},row.label),
      h("small",{},key === "cyclone" ? "GDACS · " + row.bulletin :
        key === "landslide" ? "Rain only · No slope feed" : row.source),
      row.feed.received && h("small",{}, "Received " + stamp(row.feed.received)));
    b.style.setProperty("--ink",colors[key]);
    b.setAttribute("aria-current",String(active === key));
    return b;
  }
  function paint() {
    if (!city) return;
    const next = JSON.stringify([city.id,active,detail,snapshot,lists,stale,feeds]);
    if (next === version) return;
    version = next;
    const focused = root.contains(document.activeElement) ? [...root.querySelectorAll("button")].indexOf(document.activeElement) : -1;
    if (feeds) {
      const rows = Object.entries(feeds);
      const fresh = rows.every(([, row]) => row.feed.status === "fresh") && feeds.cyclone.bulletinAt;
      toggle.classList.remove("hot");
      root.replaceChildren(el("watch-head", h("h2",{},"Monitoring"),
        h("span",{class:fresh?"pulse":"paused"},fresh?"Live":rows.every(([,r])=>r.feed.status==="loading")?"Connecting":"Check feeds")),
        ...rows.map(([key,row]) => liveCard(key,row)), el("watch-foot","Reference only · No automatic warnings"));
      if (focused >= 0) root.querySelectorAll("button")[focused]?.focus({preventScroll:true});
      return;
    }
    const tracks = snapshot?.tracks ?? [], current = tracks.find(t=>t.key===detail);
    const warnings = tracks.filter(t=>t.alert && !t.acknowledged);
    toggle.classList.toggle("hot",warnings.length > 0);
    root.replaceChildren(el("watch-head",h("h2",{},"Monitoring"),
      h("span",{class:stale?"paused":"pulse"},stale?"Paused":"Simulation")),
      stale && el("watch-error","Feed unavailable · last view") || "",
      ...warnings.map(t=>el("watch-alert",h("strong",{role:"alert"},t.name+" · "+t.level+" · duty officer"),
        el("alert-row",time(t.alert.since)+" IST",action("accept-watch",()=>ack(t),"Acknowledge")))),
      ...(current ? [expanded(current)] : tracks.map(card)),
      !tracks.length ? h("small",{},stale?"Reconnecting…":"Connecting…") : el("watch-foot",
        tracks.some(t=>t.acknowledged) ? "Acknowledged · "+tracks.filter(t=>t.acknowledged).map(t=>t.name).join(", ") : "Practice desk · updates every 5 s"));
    if (focused >= 0) root.querySelectorAll("button")[focused]?.focus({preventScroll:true});
  }
  setInterval(load,5000);
  document.addEventListener("visibilitychange",load);
  return {
    leave(){
      epoch++;
      pending=false;
      city=feeds=replayBox=snapshot=detail=null;
      version="";
      toggle.classList.remove("hot");
      if (root.classList.contains("unfold")) toggle.click();
      root.replaceChildren();
    },
    update(next,key,rows,liveFeeds) {
      const moved = city !== next || !!feeds !== !!liveFeeds;
      if (moved) { this.leave(); stale=false; city=next; }
      if (active !== key) detail=null;
      feeds=liveFeeds; active=key; lists=rows; paint();
      if (moved && !feeds) void load();
    }
  };
}
