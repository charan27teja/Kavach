import { profiles } from "./test-meters.js";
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
function title(t) {
  return el("watch-name", s("svg", {width:20, height:20, viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
    "stroke-width":2, "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":"true"}, s("path",{d:paths[t.key]})),
    h("strong",{}, t.name), h("span",{class:"level " + t.level}, t.level));
}
export function watchPanel({ request, say, switchTo, locate, reports, meters, setMeter, moving = () => {} }) {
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
  let city, active, replayBox, version = "";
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

  const collapse = () => { if (root.classList.contains("unfold")) toggle.click(); };
  function meter(profile, state) {
    const {key, name, metric, unit, threshold, step} = profile;
    const limits = {min:0, max:threshold*2, step, value:state.value};
    const slider = h("input",{type:"range", ...limits, "aria-label":name+" test "+metric, "data-focus":key+"-range"});
    const input = h("input",{type:"number", ...limits, "aria-label":name+" test value in "+unit, "data-focus":key+"-number"});
    const note = h("small", {class:"meter-limit"});
    function preview(value) {
      slider.value = String(value);
      input.value = String(value);
      note.textContent = (value >= threshold ? "Alert at " : "Threshold ") + threshold+" "+unit;
      note.classList.toggle("crossed", value >= threshold);
    }
    async function commit(value) {
      if (!Number.isFinite(value) || value < 0 || value > limits.max) {
        say("Enter a test value between 0 and "+limits.max+" "+unit+".",true);
        return preview(state.value);
      }
      const next = Number((Math.round(value/step)*step).toFixed(1));
      preview(next);
      if (!await setMeter(key,next)) preview(state.value);
      else if (next >= threshold && !state.active) collapse();
    }
    slider.oninput = () => { preview(Number(slider.value)); moving(Number(slider.value), key); };
    slider.onchange = () => commit(Number(slider.value));
    input.onchange = () => commit(input.value.trim() === "" ? NaN : Number(input.value));
    input.onkeydown = e => { if (e.key === "Enter") input.blur(); };
    preview(state.value);
    const reset = action("reset-meter", () => commit(0), "Reset");
    reset.setAttribute("aria-label", "Reset "+name+" test");
    return el("meter", el("meter-row", h("b",{},"Test · "+metric),input,h("span",{},unit)),
      el("meter-slider", slider), el("meter-row",note,reset));
  }

  function card(profile, row, state, rows) {
    const {key,name} = profile;
    const level = {fresh:"Fresh",loading:"Loading",unavailable:"Unavailable",cached:"Cached"}[row.feed.status];
    const main = action("feed-select",async () => { if (await switchTo(key)) collapse(); },
      title({key,name,level}),chart(row,true),
      el("reading",h("b",{},row.value),h("span",{},row.label),icon("next",13)),
      h("small",{},key==="cyclone" ? "GDACS · "+row.bulletin :
        key==="landslide" ? "Rain only · No slope feed" : row.source,
        row.feed.received && " · "+time(row.feed.received).slice(0,5)+" IST"));
    main.dataset.focus = key;
    main.setAttribute("aria-current",String(active===key));
    const box = h("section",{class:"watch-card","data-hazard":key,"aria-current":String(active===key),
      style:{"--ink":colors[key]}},main,meter(profile,state));
    if (state.active) {
      box.append(el("watch-alert",
        h("strong",{role:"status"},"Test "+state.level.toLowerCase()+" · "+name),
        state.acknowledged ? h("small",{},"Acknowledged") :
          action("accept-watch",()=>{ meters.acknowledge(city.id,key); version=""; refresh(); },"Acknowledge")));
      if (active===key) {
        box.append(action("see-reports",()=>{collapse();reports();},"Test reports ("+rows.length+")",icon("next",16)));
        const zones = rows.filter(r=>r.point).sort((a,b)=>a.rank-b.rank).slice(0,3);
        for (const r of zones) box.append(action("zone",()=>{collapse();locate(r.point);},
          h("i",{class:r.priority}),h("span",{},r.name),icon("pin",15)));
        if (key==="jal" && city.id==="hyderabad") box.append(replayView());
      }
    } else if (state.level==="Watch") box.append(h("small",{class:"near-limit"},"Test watch · below threshold"));
    return box;
  }
  let currentRows, currentFeeds;
  function refresh() {
    if (!city) return;
    const readings = profiles.map(p=>meters.get(city.id,p.key));
    const next = JSON.stringify([city.id,active,currentFeeds,currentRows,readings]);
    if (version === next) return;
    version = next;
    const focus = document.activeElement?.dataset.focus;
    const fresh = Object.values(currentFeeds).every(row=>row.feed.status==="fresh") && currentFeeds.cyclone.bulletinAt;
    toggle.classList.toggle("hot",readings.some(r=>r.active && !r.acknowledged));
    root.replaceChildren(el("watch-head",h("h2",{},"Monitoring"),h("span",{class:fresh?"pulse":"paused"},
      fresh?"Feeds current":currentFeeds.jal.feed.status==="loading"?"Connecting":"Check feeds")),
      ...profiles.map((p,i)=>card(p,currentFeeds[p.key],readings[i],currentRows)),
      el("watch-foot","Test meters only affect practice reports. No external alerts."));
    if (focus) [...root.querySelectorAll("[data-focus]")].find(el=>el.dataset.focus===focus)?.focus({preventScroll:true});
  }
  return {
    leave() {
      city=replayBox=null;
      version="";
      toggle.classList.remove("hot");
      collapse();
      root.replaceChildren();
    },
    update(next,key,rows,feeds) {
      if (city !== next) this.leave();
      if (active !== key || !meters.get(next.id,key).active) replayBox=null;
      city=next;
      active=key;
      currentRows=rows;
      currentFeeds=feeds;
      refresh();
    },
  };
}
