import { profiles } from "./test-meters.js";
import { riverReading } from "./musi-grid.js";
import { h } from "./dom.js";
import { hazardSign, signs } from "./hazard-signs.js";
import { chart, stamp } from "./live-chart.js";
import { groundTrace } from "./live-trace.js";
import { hazardScene } from "./hazard-scene.js";
import { cityTile, hours, overall, risk } from "./city-maps.js";
import { outlook, outlookLine } from "./outlook.js";
import { plainWords } from "./plain-words.js";
import { move, testTrace } from "./test-trace.js";
import { calm, ease, icon } from "./command-art.js";

const time = at => new Date(at).toLocaleTimeString("en-IN", {hour12:false, timeZone:"Asia/Kolkata"});
const el = (cls, ...kids) => h("div", {class: cls}, ...kids);
const action = (cls, run, ...kids) => h("button", {type:"button", class:cls, onclick:run}, ...kids);
function title(t, overview = false) {
  return el("watch-name", !overview && hazardSign(t.key),
    h("strong",{}, t.name), t.risk ? h("span",{class:"level real-only risk r"+(t.risk.level ?? "x")}, t.risk.text) : t.level && h("span",{class:"level real-only " + t.level}, t.level),
    h("span",{class:"test-only preview-tag"},"Test"));
}

const levelOf = row => row.feed.status === "loading" ? "Loading" :
  row.value === "—" ? "Unavailable" : ({ fresh:"Live", cached:"Cached" })[row.feed.status] ?? "Unavailable";

// The preview and the source have different units. Never evaluate the provider
// reading against a slider limit or carry its trend into the test.
function previewText(profile, value, city) {
  const {key, threshold, unit} = profile;
  const distance = +Math.abs(value - threshold).toFixed(1);
  const margin = distance ? distance+" "+unit+(value < threshold ? " below" : " above")+" threshold" : "At threshold";
  if (key !== "jal" || city.id !== "hyderabad") return margin;
  return (riverReading(value).spill ? "Over the banks" : "Within banks") + " · " + margin;
}

function flowChange(row) {
  const previous = row.values?.[6], today = row.values?.[7];
  if (![previous,today].every(Number.isFinite)) return null;
  const delta = +(today-previous).toFixed(3);
  return delta === 0 ? "Unchanged since yesterday" :
    (delta > 0 ? "Up " : "Down ")+Math.abs(delta)+" m³/s since yesterday";
}
export function watchPanel({ after = "", dive, epicentre, request, say, switchTo, locate, reports, meters, setMeter, endTests, localMaps = false, acknowledged, moving = () => {} }) {
  const root = document.getElementById("watch");
  const end = document.getElementById("liveButton");
  end.remove();
  end.removeAttribute("aria-pressed");
  end.dataset.focus = "end-tests";
  end.textContent = "End all city tests";
  end.title = "Archives the test reports of all hazards in this city. Resident reports stay.";
  end.onclick = () => void endTests();
  const toggle = action("", () => {
    const open = root.classList.toggle("unfold");
    toggle.setAttribute("aria-expanded",String(open));
    toggle.textContent = open ? "Close monitor" : "Monitoring";
  }, "Monitoring");
  toggle.id = "watch-open";
  toggle.setAttribute("aria-controls","watch");
  toggle.setAttribute("aria-expanded","false");
  root.before(toggle);
  let city, active, replayBox, version = "", typing = false;
  const scenes = [];
  function clearScenes() { for (const scene of scenes.splice(0)) scene.dispose(); }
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
            el("source",h("strong",{},"Open-Meteo archive"),frame.rainMm+" mm rain · "+frame.flowM3s+" m³/s modelled flow"),
            h("small",{},"Select an area to zoom."),
            action("see-reports",()=>{ gate = 1-gate; draw(); },gate ? "Remove 850 m³/s release" : "Add 850 m³/s"),
            h("strong",{},"Runs at or above 1 m"),
            ...frame.zones.map(zone => {
              const f = zone.scenarios[gate];
              return action("zone",()=>{ if (root.classList.contains("unfold")) toggle.click(); locate(zone.point); },
                el("source",zone.name,h("small",{},f.step+" · "+f.validRuns+" runs")),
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
  /** The graph and number of one hazard. While its slider is above zero both follow the slider, marked as a test,
   *  and the real reading steps back to one small line. */
  function reading(size, profile, row, graph, more) {
    const {key, metric, unit} = profile, id = city.id+"/"+key, trace = testTrace(size,id,profile);
    const number = h("b"), condition = h("small",{class:"preview-condition"});
    const level = levelOf(row), available = level === "Live" || level === "Cached";
    const real = [el("graph real-only",graph),el("graph test-only",h("span",{class:"test-mark"},"Test · "+metric),trace.node)];
    const test = el("test-only test-reading",el("reading",number,h("span",{},"Test · "+metric.toLowerCase())),
      condition, h("small",{},available ? (level === "Cached" ? "Cached · " : "Real reading now: ")+row.value : "Real reading now: — · "+level),sourceOf(row));
    return { graph: real, number: [el("real-only",...more),test], follow(box, value) {
      move(id,value);
      box.classList.toggle("testing",value > 0);
      number.textContent = (key==="jal" ? "+" : "")+value+" "+unit;
      condition.textContent = value ? previewText(profile,value,city) : "";
      number.classList.toggle("over",value >= profile.threshold);
      trace.start();
      // The canvas joins the page only after this card is built.
      if (value > 0) requestAnimationFrame(() => trace.start());
    } };
  }
  function meter(profile, state, follow) {
    const {key, name, metric, unit, threshold, step} = profile;
    const limits = {min:0, max:threshold*2, step, value:state.value};
    const slider = h("input",{type:"range", ...limits, "aria-label":name+" test "+metric, "data-focus":key+"-range"});
    const input = h("input",{type:"number", ...limits, "aria-label":name+" test value in "+unit, "data-focus":key+"-number"});
    const note = h("small", {class:"meter-limit"});
    const heading = h("b");
    const row = currentFeeds[key], level = levelOf(row);
    const baseline = level === "Live" ? "Now · "+row.value : level === "Cached" ? "Cached · "+row.value :
      key==="jal" && level==="Unavailable" ? "Flow unavailable" : level;
    const reset = action("reset-meter", () => commit(0), "Reset");
    reset.setAttribute("aria-label", "Reset "+name+" test");
    input.placeholder = "—";
    function preview(value) {
      slider.value = String(value);
      input.value = value ? String(value) : "";
      reset.disabled = !value;
      heading.textContent = (value ? "Test · " : "Preview ")+metric.toLowerCase();
      slider.setAttribute("aria-valuetext", value ? "Test "+value+" "+unit+" · "+previewText(profile,value,city) : baseline+" · "+row.label);
      note.textContent = (value >= threshold ? "Alert at " : "Threshold ") + threshold+" "+unit;
      note.classList.toggle("crossed", value >= threshold);
      follow(value);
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
    input.oninput = () => { typing = true; };
    input.onblur = () => { typing = false; refresh(); };
    input.onchange = () => { typing = false; void commit(input.value.trim() === "" && !input.validity?.badInput ? 0 : input.value.trim() === "" ? NaN : Number(input.value)); };
    input.onkeydown = e => { if (e.key === "Enter") input.blur(); };
    preview(state.value);
    return el("meter", el("meter-row", heading,input,h("span",{},unit)),
      el("meter-slider", slider), el("meter-row",note),reset);
  }

  const sourceOf = row => h("small",{class:"feed-source"},row.source,
    row.feed.received && " · "+(row.feed.status === "cached" ? stamp(row.feed.received) : time(row.feed.received).slice(0,5)+" IST"));
  function wordsOf(key,row) {
    const words = plainWords(key,row);
    if (!words) return key==="jal" && levelOf(row)==="Unavailable" && h("small",{},"Flow unavailable");
    // The meaning always comes first. How it changed is a second line and never takes its place.
    const change = key==="jal" ? flowChange(row) : key==="bhu" && row.events?.length > 1 ? row.recent : null;
    return [h("small",{class:"in-words l"+words.level},words.text), change && h("small",{},change)];
  }
  function nextOf(key,row) {
    const text = outlookLine(key, forecast);
    return [
      text && h("small",{class:"next-day"},text),
      key==="cyclone" && h("small",{},"GDACS · "+row.bulletin),
      key==="landslide" && h("small",{},"Rain only · No slope sensor"),
    ];
  }
  const alertOf = ({key,name}, state) => el("watch-alert",
    h("strong",{role:"status"},"Test "+state.level.toLowerCase()+" · "+name),
    state.acknowledged ? h("small",{},"Acknowledged") :
      action("accept-watch",()=>{ meters.acknowledge(city.id,key); version=""; refresh(); acknowledged?.(); },"Acknowledge"));
  // Reports count whether a resident or a test sent them, and whichever hazard is on screen.
  const reportsOf = (key, count) => action("see-reports",()=>{collapse();void reports(key);},
    count.reports+(count.reports===1?" report":" reports")+" · "+count.waiting+" waiting",icon("next",16));
  /** Keep the selected hazard and its controls together above the map. */
  async function focusOn(key, inside = false) {
    if (!calm.matches && root.animate && !root.classList.contains("unfold"))
      await root.animate([{transform:"none",opacity:1},{transform:"translateX(100%)",opacity:.4}],{duration:190,easing:"ease-in"}).finished.catch(()=>{});
    if (await switchTo(key)) { collapse(); if (inside) setTimeout(() => dive?.(), 1300); } // first the wide picture, then the way down
  }
  function card(profile, row, state, count) {
    const {key,name} = profile, level = levelOf(row);
    const scene = hazardScene(profile,row);
    scenes.push(scene);
    const plot = chart(row,"mini");
    const graph = key==="bhu" && !localMaps ? groundTrace("mini",plot) : plot;
    const blocks = hours(key,row);
    const strip = blocks && el("risk-hours",...blocks.map(b=>h("i",{class:"r"+b.level,title:stamp(b.at)+" · "+b.amount+" "+(key==="landslide" ? "mm so far" : "km/h")})));
    const view = reading("mini",profile,row,[graph,strip,nextOf(key,row)],
      [el("reading",h("b",{},row.value),h("span",{},row.label)),wordsOf(key,row),sourceOf(row)]);
    const tile = cityTile(profile,row,city,scene,inside => void focusOn(key,inside), epicentre);
    const main = el("feed-select",tile.node,
      el("watch-summary",title({key,name,level,risk:risk(key,row,city,forecast)},true),view.number),view.graph);
    const box = h("section",{class:"watch-card","data-hazard":key,style:{"--ink":signs[key].hue}},main);
    const controls = el("preview-controls",meter(profile,state,value=>{ scene.update(value); tile.update(value); view.follow(box,value); }));
    box.append(controls);
    if (state.active) controls.append(alertOf(profile,state));
    else if (state.level==="Watch") controls.append(h("small",{class:"near-limit"},"Test watch · below threshold"));
    if (count?.reports) controls.append(reportsOf(key,count));
    if (state.active && key==="jal" && city.id==="hyderabad") box.append(replayView());
    return box;
  }
  /** One hazard, across the top of the map: what it reads now, how it moved, and its test. */
  function strip(key, row, state, count) {
    const profile = profiles.find(p=>p.key===key);
    const close = action("strip-close",()=>void switchTo("all"),h("span",{},"All disasters"),icon("close",15));
    close.dataset.focus = "close";
    if (!profile) return h("section",{class:"watch-strip bare",style:{"--ink":signs[key].hue}},
      el("strip-now",title({key,name:signs[key].name,level:"Reports"}),h("small",{},"No live feed is connected for this hazard. Reports from residents still arrive here.")),
      count?.reports ? reportsOf(key,count) : "",close);
    close.setAttribute("aria-label","All disasters");
    const box = h("section",{class:"watch-strip","data-hazard":key,style:{"--ink":signs[key].hue}});
    const view = reading("wide",profile,row,key==="bhu" && !localMaps ? groundTrace("wide",chart(row,"wide")) : [h("small",{},row.title+" ("+row.unit+") · "+row.range),chart(row,"wide")],
      [el("reading",h("b",{},row.value)),wordsOf(key,row),nextOf(key,row),h("small",{class:"strip-label"},row.label),sourceOf(row)]);
    box.append(
      el("strip-now",title({key,name:profile.name,level:levelOf(row),risk:risk(key,row,city,forecast)}),view.number),
      el("strip-graph",view.graph),
      el("strip-test",meter(profile,state,value=>view.follow(box,value)),state.active ? alertOf(profile,state) : state.level==="Watch" && h("small",{class:"near-limit"},"Test watch · below threshold"),
        count?.reports ? reportsOf(key,count) : ""),
      close);
    if (state.active && key==="jal" && city.id==="hyderabad") box.append(replayView());
    return box;
  }
  let currentFeeds, currentCounts, forecast, shape = "";
  function refresh() {
    // Never rebuild a control while somebody is using it. Its own change repaints the panel.
    if (!city || typing || root.querySelector("input:active")) return;
    const readings = profiles.map(p=>meters.get(city.id,p.key));
    const next = JSON.stringify([city.id,active,currentFeeds,currentCounts,readings]);
    if (version === next) return;
    version = next;
    clearScenes();
    const focus = document.activeElement?.dataset.focus;
    forecast = outlook(currentFeeds);
    const all = overall(currentFeeds,city,forecast);
    const current = profiles.filter(p=>levelOf(currentFeeds[p.key])==="Live").length;
    const fresh = current===profiles.length && currentFeeds.cyclone.bulletinAt;
    toggle.classList.toggle("hot",readings.some(r=>r.active && !r.acknowledged) || Object.values(currentCounts).some(c=>c?.reports));
    if (active!=="all") root.replaceChildren(strip(active,currentFeeds[active],meters.get(city.id,active),currentCounts[active]));
    else root.replaceChildren(el("watch-head",h("h2",{},"Monitoring"),h("span",{class:"watch-city"},city.name),
      h("span",{class:"city-state r"+(all.level ?? "x")},h("b",{},all.text),h("span",{},all.detail)),
      h("span",{class:fresh?"pulse":"paused"},localMaps ? "External feeds disabled" :
        !current && currentFeeds.jal.feed.status==="loading" ? "Connecting" :
        current+" of "+profiles.length+" feeds current"+(current===profiles.length && !fresh ? " · GDACS unavailable" : ""))),
      ...profiles.map((p,i)=>card(p,currentFeeds[p.key],readings[i],currentCounts[p.key])),
      after, el("watch-foot","Colours follow the rain and wind classes of the India Meteorological Department. They are not official warnings. Move a slider to try a test. Crossing its threshold creates test reports on this desk only."));
    (root.querySelector(".strip-test") ?? root).append(end);
    if (shape !== active) {
      root.scrollTop = 0;
      if (shape && !calm.matches && root.animate) root.animate(active==="all" ? [{transform:"translateX(60px)",opacity:0},{transform:"none",opacity:1}]
        : [{transform:"translateY(-26px)",opacity:0},{transform:"none",opacity:1}],{duration:280,easing:ease});
      shape = active;
    }
    if (focus) [...root.querySelectorAll("[data-focus]")].find(el=>el.dataset.focus===focus)?.focus({preventScroll:true});
  }
  return {
    /** Brings the live cards into view. On a narrow screen they are behind a button. */
    show() {
      root.scrollTop = 0;
      if (active==="all" && toggle.offsetParent && !root.classList.contains("unfold")) toggle.click();
    },
    leave() {
      clearScenes();
      city=replayBox=null;
      version=shape="";
      typing=false;
      toggle.classList.remove("hot");
      collapse();
      root.replaceChildren();
    },
    update(next,key,feeds,counts={}) {
      if (city !== next) this.leave();
      if (active !== key || !meters.get(next.id,"jal").active) replayBox=null;
      city=next;
      active=key;
      currentFeeds=feeds;
      currentCounts=counts;
      refresh();
    },
  };
}
