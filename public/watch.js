// The list of readings beside the monitoring map. One hazard is open at a time: the map, the graph and the test belong to it.
import { profiles } from "./test-meters.js";
import { riverReading } from "./musi-grid.js";
import { h } from "./dom.js";
import { hazardSign, signs } from "./hazard-signs.js";
import { chart, stamp } from "./live-chart.js";
import { groundTrace } from "./live-trace.js";
import { effect, overall, risk } from "./city-maps.js";
import { heightChart, heightLine, lakeBars, riverHeight, when } from "./river-height.js";
import { outlook, outlookLine } from "./outlook.js";
import { plainWords } from "./plain-words.js";
import { move, testTrace } from "./test-trace.js";
import { calm, ease, icon } from "./command-art.js";

const time = at => new Date(at).toLocaleTimeString("en-IN", {hour12:false, timeZone:"Asia/Kolkata"});
const el = (cls, ...kids) => h("div", {class: cls}, ...kids);
const action = (cls, run, ...kids) => h("button", {type:"button", class:cls, onclick:run}, ...kids);
const plain = text => text.replaceAll(" · ", ", ");

const levelOf = row => row.feed.status === "loading" ? "Loading" :
  row.value === "—" ? "Unavailable" : ({ fresh:"Live", cached:"Cached" })[row.feed.status] ?? "Unavailable";

// The preview and the source have different units. Never evaluate the provider
// reading against a slider limit or carry its trend into the test.
function previewText(profile, value, city) {
  const {key, threshold, unit} = profile;
  const distance = +Math.abs(value - threshold).toFixed(1);
  const margin = distance ? distance+" "+unit+(value < threshold ? " below" : " above")+" the limit" : "At the limit";
  if (key !== "jal" || city.id !== "hyderabad") return margin;
  return (riverReading(value).spill ? "Over the banks" : "Within banks") + ", " + margin.toLowerCase();
}

function flowChange(row) {
  const previous = row.values?.[6], today = row.values?.[7];
  if (![previous,today].every(Number.isFinite)) return null;
  const delta = +(today-previous).toFixed(3);
  return delta === 0 ? "Unchanged since yesterday" :
    (delta > 0 ? "Up " : "Down ")+Math.abs(delta)+" m³/s since yesterday";
}
const tries = { jal:"River rise", bhu:"Ground shaking", cyclone:"Storm gust", landslide:"Slope movement" };

export function watchPanel({ after = "", request, say, switchTo, locate, reports, meters, setMeter, endTests, localMaps = false, acknowledged, moving = () => {} }) {
  const root = document.getElementById("watch");
  const end = document.getElementById("liveButton");
  end.remove();
  end.removeAttribute("aria-pressed");
  end.dataset.focus = "end-tests";
  end.textContent = "End all tests";
  end.title = "Archives the test reports of all hazards in this city. Resident reports stay.";
  end.onclick = () => void endTests();
  let city, active, replayBox, version = "", typing = false, shape = "";
  let currentFeeds, currentCounts, forecast;
  const unfolded = new Set(); // hazards whose test somebody has opened
  function replayView() {
    if (replayBox) return replayBox;
    const box = el("replay");
    replayBox = box;
    const launch = action("link-row",async () => {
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
            action("link-row",()=>{ gate = 1-gate; draw(); },gate ? "Remove 850 m³/s release" : "Add 850 m³/s"),
            h("strong",{},"Runs at or above 1 m"),
            ...frame.zones.map(zone => {
              const f = zone.scenarios[gate];
              return action("zone",()=>locate(zone.point),
                el("source",zone.name,h("small",{},f.step+" · "+f.validRuns+" runs")),
                h("b",{},Math.round(f.chanceWaist*100)+"%"));
            }),
            h("small",{},"For officer review only. No warning or dispatch is sent."),
            el("alert-row",action("soft",()=>{index=gate=0;draw();},"Reset replay"),
              action("soft",()=>box.replaceChildren(launch),"Close replay")));
        }
        draw();
      } catch(error) { if (replayBox === box) say(error.message,true); }
      finally { launch.disabled = false; }
    },"Replay the flood of September 2025", icon("next",15));
    box.append(launch);
    return box;
  }

  const sourceOf = row => h("small",{class:"feed-source"},row.source.replace(" · "," and "),
    row.feed.received && ", "+(row.feed.status === "cached" ? "saved "+plain(stamp(row.feed.received)) : time(row.feed.received).slice(0,5)+" IST"));
  /** What the reading means. Missing data is never called calm. */
  function wordsOf(key,row) {
    const height = key==="jal" ? riverHeight(row.musi) : null;
    if (height?.gauge) return { text: height.text, level: height.level ?? "x" };
    const words = plainWords(key,row), level = levelOf(row);
    if (words) return { text: plain(words.text), level: words.level };
    return { text: level === "Loading" ? "Connecting" : key==="jal" ? "Flow unavailable" : "No reading right now", level: "x" };
  }
  /** Up to three facts under the graph: how it changed, what comes next, what this source cannot tell. */
  function factsOf(key,row) {
    const next = outlookLine(key, forecast);
    return [key==="jal" && flowChange(row), key==="cyclone" && effect(key,row,city)+(row.bulletinAt ? " (GDACS)" : ""), next && plain(next),
      key==="bhu" && (row.events?.length ? effect(key,row,city) : row.recent && plain(row.recent)),
      key==="landslide" && "Rain forecast only. No sensor stands on the slopes."].filter(Boolean).map(text=>h("li",{},text));
  }
  const alertOf = ({key,name}, state) => el("watch-alert",
    h("strong",{role:"status"},"Test "+state.level.toLowerCase()+": "+name.toLowerCase()),
    state.acknowledged ? h("small",{},"Acknowledged") :
      action("accept-watch",()=>{ meters.acknowledge(city.id,key); version=""; refresh(); acknowledged?.(); },"Acknowledge"));
  // Reports count whether a resident or a test sent them, and whichever hazard is on screen.
  const reportsOf = (key, count) => action("link-row see-reports",()=>void reports(key),
    count.reports+(count.reports===1?" open report":" open reports")+", "+count.waiting+(count.waiting===1?" person":" people")+" waiting",icon("next",16));

  /** The slider of a test. `follow` hears every value while it moves. */
  function meter(profile, state, follow) {
    const {key, name, metric, unit, threshold, step} = profile;
    const limits = {min:0, max:threshold*2, step, value:state.value};
    const slider = h("input",{type:"range", ...limits, "aria-label":name+" test "+metric, "data-focus":key+"-range"});
    const input = h("input",{type:"number", ...limits, "aria-label":name+" test value in "+unit, "data-focus":key+"-number"});
    const note = h("small", {class:"meter-limit"});
    const row = currentFeeds[key], level = levelOf(row);
    const baseline = level === "Live" ? "Now · "+row.value : level === "Cached" ? "Cached · "+row.value :
      key==="jal" && level==="Unavailable" ? "Flow unavailable" : level;
    const reset = action("reset-meter", () => commit(0), "Reset");
    reset.setAttribute("aria-label", "Reset "+name+" test");
    input.placeholder = "0";
    const box = el("meter", el("meter-row", h("b",{},tries[key]),el("meter-value",input,h("span",{},unit)),reset),
      el("meter-slider", slider, note));
    function preview(value) {
      slider.value = String(value);
      slider.style.setProperty("--p", value/limits.max*100+"%");
      input.value = value ? String(value) : "";
      reset.disabled = !value;
      slider.setAttribute("aria-valuetext", value ? "Test "+value+" "+unit+" · "+previewText(profile,value,city) : baseline+" · "+row.label);
      note.textContent = "Alert at "+threshold+" "+unit;
      box.classList.toggle("on", value > 0);
      box.classList.toggle("over", value >= threshold);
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
    }
    slider.oninput = () => { preview(Number(slider.value)); moving(Number(slider.value), key); };
    slider.onchange = () => commit(Number(slider.value));
    input.oninput = () => { typing = true; };
    input.onblur = () => { typing = false; refresh(); };
    input.onchange = () => { typing = false; void commit(input.value.trim() === "" && !input.validity?.badInput ? 0 : input.value.trim() === "" ? NaN : Number(input.value)); };
    input.onkeydown = e => { if (e.key === "Enter") input.blur(); };
    preview(state.value);
    return box;
  }

  /** The Musi as it was measured: the gauge below the city, the lakes above it, and the flow of the model last. */
  function measured(row, height, plot, facts) {
    const { station } = row.musi, { gauge, lakes } = height;
    return [el("graph",h("small",{class:"graph-name"},"Height of the Musi at the "+station.name+" gauge, metres"),heightChart(row.musi)),
      h("small",{class:"feed-source"},"Measured "+when(gauge.at)+(gauge.old ? " (old)" : "")+", "+station.km+" km downstream, Central Water Commission"),
      lakes ? lakeBars(lakes) : h("small",{},"No report on the lakes right now."),
      h("details",{class:"model-flow"},h("summary",{},"Flow of the river model: "+row.value),plot,h("ul",{class:"facts"},facts),sourceOf(row))];
  }

  /** The page shows what is real. The test waits behind one line, and stays open while it runs. */
  function foldedTest(key, state, controls) {
    const box = h("details",{class:"test-fold", open: state.value > 0 || unfolded.has(key)},h("summary",{},"Test this alert"),controls);
    box.addEventListener("toggle",()=>{ if (box.open) unfolded.add(key); else unfolded.delete(key); });
    return box;
  }

  /** One hazard: a line of the list, and everything about it once it is open. While its slider is above zero the line, the
   *  number and the graph follow the slider, marked as a test, and the real reading steps back to one small line. */
  function reading(profile) {
    const {key,name,unit} = profile, row = currentFeeds[key], state = meters.get(city.id,key), open = active === key, count = currentCounts[key];
    const height = key==="jal" ? riverHeight(row.musi) : null, value0 = height?.value ?? row.value;
    const words = wordsOf(key,row), level = risk(key,row,city,forecast).level ?? "x";
    const about = h("small",{class:"in-words l"+words.level}), number = h("b",{class:"value"});
    const head = action("reading-head",()=>void switchTo(open ? "all" : key),hazardSign(key,24),
      h("span",{class:"about"},h("strong",{},name),about), open ? "" : height?.gauge ? heightLine(row.musi) : chart(row,"line"), number);
    head.setAttribute("aria-expanded",String(open));
    head.dataset.focus = key+"-open";
    const box = h("section",{class:"reading-row"+(open ? " open" : ""),"data-hazard":key,"data-level":String(level),style:{"--ink":signs[key].hue}},head);
    function follow(value) {
      box.classList.toggle("testing",value > 0);
      number.classList.toggle("over",value >= profile.threshold);
      number.textContent = value ? (key==="jal" ? "+" : "")+value+" "+unit : value0;
      about.className = value ? "in-words test" : "in-words l"+words.level;
      about.textContent = value ? "Test: "+previewText(profile,value,city).replace(/^./,c=>c.toLowerCase()) : words.text;
    }
    if (!open) { follow(state.value); return box; }
    const trace = testTrace("wide",city.id+"/"+key,profile), status = levelOf(row), known = status === "Live" || status === "Cached";
    const plot = chart(row,"wide"), facts = factsOf(key,row);
    const controls = meter(profile,state,value=>{
      move(city.id+"/"+key,value);
      follow(value);
      trace.start();
      if (value > 0) requestAnimationFrame(() => trace.start()); // the canvas joins the page only after this list is built
    });
    box.append(el("reading-open",
      el("real-only",height?.gauge ? measured(row,height,plot,facts) : key==="bhu" && !localMaps ? groundTrace("wide",plot) : el("graph",h("small",{class:"graph-name"},row.title+", "+row.unit),plot),
        height?.gauge ? "" : h("ul",{class:"facts"},facts)),
      el("test-only",el("graph",h("small",{class:"graph-name"},"Test line, "+unit+". Not a real reading."),trace.node),
        h("small",{class:"real-now"},known ? (height?.value ? "Real height now: " : status === "Cached" ? "Cached · " : "Real reading now: ")+value0 : "Real reading now: — ("+status.toLowerCase()+")")),
      height?.gauge ? "" : sourceOf(row), foldedTest(key,state,controls),
      state.active ? alertOf(profile,state) : state.level==="Watch" && h("small",{class:"near-limit"},"Close to the test limit"),
      count?.reports ? reportsOf(key,count) : "",
      state.active && key==="jal" && city.id==="hyderabad" ? replayView() : ""));
    return box;
  }

  function refresh() {
    // Never rebuild a control while somebody is using it. Its own change repaints the panel.
    if (!city || typing || root.querySelector("input:active")) return;
    const readings = profiles.map(p=>meters.get(city.id,p.key));
    const next = JSON.stringify([city.id,active,currentFeeds,currentCounts,readings]);
    if (version === next) return;
    version = next;
    const focus = document.activeElement?.dataset.focus, scroll = root.scrollTop;
    forecast = outlook(currentFeeds);
    const all = overall(currentFeeds,city,forecast);
    const current = profiles.filter(p=>levelOf(currentFeeds[p.key])==="Live").length;
    const fresh = current===profiles.length && currentFeeds.cyclone.bulletinAt, testing = readings.some(r=>r.value > 0);
    root.replaceChildren(
      h("header",{class:"watch-head r"+(all.level ?? "x")},
        el("watch-line",h("b",{class:"city-state"},all.text),h("span",{},"in "+city.name),
          h("span",{class:fresh?"pulse":"paused"},localMaps ? "External feeds disabled" :
            !current && currentFeeds.jal.feed.status==="loading" ? "Connecting" :
            current+" of "+profiles.length+" feeds current"+(current===profiles.length && !fresh ? ", GDACS unavailable" : ""))),
        h("h2",{},plain(all.detail)),
        testing ? el("test-line-head",h("span",{},"A test is running. Its values are not real."),end) : ""),
      el("readings",...profiles.map(reading)),
      profiles.some(p=>p.key===active) ? "" : active === "all" ? after :
        el("no-feed",h("strong",{},signs[active].name),h("small",{},"No live feed is connected for this hazard. Reports from residents still arrive here."),currentCounts[active]?.reports ? reportsOf(active,currentCounts[active]) : ""),
      el("watch-foot","Colours follow the rain and wind classes of the India Meteorological Department. They are not official warnings."));
    if (!testing) root.append(end); // hidden by the page while nothing is tested, see monitoring.css
    root.scrollTop = shape === active ? scroll : 0;
    if (shape !== active) {
      const opened = shape && root.querySelector(".reading-open");
      const row = opened?.closest?.(".reading-row"); // on a small screen the test should not start below the edge
      if (row && row.offsetTop + row.offsetHeight > root.clientHeight) root.scrollTop = Math.min(row.offsetTop, row.offsetTop + row.offsetHeight - root.clientHeight);
      if (opened && !calm.matches && opened.animate) opened.animate([{opacity:0,transform:"translateY(-8px)"},{opacity:1,transform:"none"}],{duration:260,easing:ease});
      shape = active;
    }
    if (focus) [...root.querySelectorAll("[data-focus]")].find(el=>el.dataset.focus===focus)?.focus({preventScroll:true});
  }
  return {
    show() { root.scrollTop = 0; },
    leave() {
      unfolded.clear();
      city=replayBox=null;
      version=shape="";
      typing=false;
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
