import { profiles } from "./test-meters.js";
import { riverReading } from "./musi-grid.js";
import { h } from "./dom.js";
import { hazardSign, signs } from "./hazard-signs.js";
import { chart } from "./live-chart.js";
import { groundTrace } from "./live-trace.js";
import { outlook, outlookLine } from "./outlook.js";
import { plainWords } from "./plain-words.js";
import { move, testTrace } from "./test-trace.js";
import { calm, ease, icon } from "./command-art.js";

const time = at => new Date(at).toLocaleTimeString("en-IN", {hour12:false, timeZone:"Asia/Kolkata"});
const el = (cls, ...kids) => h("div", {class: cls}, ...kids);
const action = (cls, run, ...kids) => h("button", {type:"button", class:cls, onclick:run}, ...kids);
function title(t) {
  return el("watch-name", hazardSign(t.key),
    h("strong",{}, t.name), t.level && h("span",{class:"level " + t.level}, t.level));
}
export function watchPanel({ request, say, switchTo, locate, reports, meters, setMeter, endTests, localMaps = false, acknowledged, moving = () => {} }) {
  const root = document.getElementById("watch");
  const end = document.getElementById("liveButton");
  end.remove();
  end.removeAttribute("aria-pressed");
  end.dataset.focus = "end-tests";
  end.textContent = "End all city tests";
  end.title = "Archive practice reports for all hazards in this city. Resident reports stay.";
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
            h("small",{},"Synthetic depths and release. Separate from the live desk. Select an area to zoom."),
            action("see-reports",()=>{ gate = 1-gate; draw(); },gate ? "Remove 850 m³/s release" : "Simulate +850 m³/s"),
            h("strong",{},"Runs at or above 1 m"),
            ...frame.zones.map(zone => {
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
  /** The graph and number of one hazard. While its slider is above zero both follow the slider, marked as a test,
   *  and the real reading steps back to one small line. */
  function reading(size, profile, row, graph, more) {
    const {key, name, metric, unit} = profile, id = city.id+"/"+key, trace = testTrace(size,id,profile);
    const number = h("b"), words = plainWords(key,row);
    const real = [el("graph real-only",graph),el("graph test-only",h("span",{class:"test-mark"},"Test"),trace.node)];
    const test = el("test-only test-reading",el("reading",number,h("span",{},"Test · "+metric.toLowerCase())),
      h("small",{},"Real reading now: "+row.value+(words ? " · "+words.text : "")));
    return { graph: real, number: [el("real-only",...more),test], follow(box, value) {
      move(id,value);
      box.classList.toggle("testing",value > 0);
      number.textContent = value+" "+unit;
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
    const heading = h("b", {}, "Test · "+metric);
    const flood = key === "jal";
    // The first position is the current flow. Only a user-entered rise in
    // metres can move the exercise, even when the flow exceeds 4 m³/s.
    if (flood) {
      input.placeholder = "—";
      slider.setAttribute("aria-label","Flood · test a rise above current conditions");
    }
    function preview(value) {
      slider.value = String(value);
      input.value = flood && !value ? "" : String(value);
      if (flood) {
        const feed = currentFeeds.jal.feed;
        const {flow, cached} = riverReading(0, feed);
        const baseline = flow === null ? (feed.status === "loading" ? "Loading flow…" : "Flow unavailable")
          : (cached ? "Cached" : "Live") + " · " + flow + " m³/s";
        heading.textContent = baseline;
        slider.setAttribute("aria-valuetext", value ? "Test rise +"+value+" m" : baseline);
      }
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
    input.onchange = () => { typing = false; void commit(input.value.trim() === "" ? NaN : Number(input.value)); };
    input.onkeydown = e => { if (e.key === "Enter") input.blur(); };
    preview(state.value);
    const reset = action("reset-meter", () => commit(0), "Reset");
    reset.setAttribute("aria-label", "Reset "+name+" test");
    return el("meter", el("meter-row", heading, flood && h("span",{}, "Test rise"),input,h("span",{},unit)),
      el("meter-slider", slider), el("meter-row",note,reset));
  }

  const levelOf = (row) => ({loading:"Loading",unavailable:"Unavailable",cached:"Cached"})[row.feed.status];
  const sourceOf = (key, row) => h("small",{},(row.feed.received && key!=="jal" && key!=="bhu" ? row.source+" · " : "")+(key==="cyclone" ? "GDACS · "+row.bulletin : key==="landslide" ? "Rain only · No slope feed" : row.source),
    row.feed.received && " · "+time(row.feed.received).slice(0,5)+" IST");
  const wordsOf = (key, row) => { const words = plainWords(key, row); return words && h("small",{class:"in-words l"+words.level},words.text); };
  const nextOf = (key) => { const text = outlookLine(key, outlook(currentFeeds)); return text && h("small",{class:"next-day"},text); };
  const alertOf = ({key,name}, state) => el("watch-alert",
    h("strong",{role:"status"},"Test "+state.level.toLowerCase()+" · "+name),
    state.acknowledged ? h("small",{},"Acknowledged") :
      action("accept-watch",()=>{ meters.acknowledge(city.id,key); version=""; refresh(); acknowledged?.(); },"Acknowledge"));
  // Reports count whether a resident or a test sent them, and whichever hazard is on screen.
  const reportsOf = (key, count) => action("see-reports",()=>{collapse();void reports(key);},
    count.reports+(count.reports===1?" report":" reports")+" · "+count.waiting+" waiting",icon("next",16));
  /** The side bar slides away before one hazard takes the place above the map. */
  async function focusOn(key) {
    if (!calm.matches && root.animate && !root.classList.contains("unfold"))
      await root.animate([{transform:"none",opacity:1},{transform:"translateX(100%)",opacity:.4}],{duration:190,easing:"ease-in"}).finished.catch(()=>{});
    if (await switchTo(key)) collapse();
  }
  function card(profile, row, state, count) {
    const {key,name} = profile, level = levelOf(row);
    const view = reading("mini",profile,row,key==="bhu" && !localMaps ? groundTrace("mini",chart(row,"mini")) : chart(row,"mini"),
      [el("reading",h("b",{},row.value),h("span",{},row.label),icon("next",13)),wordsOf(key,row),nextOf(key),sourceOf(key,row),row.recent && h("small",{},row.recent)]);
    const main = action("feed-select",() => void focusOn(key),title({key,name,level}),view.graph,view.number);
    main.dataset.focus = key;
    const box = h("section",{class:"watch-card","data-hazard":key,style:{"--ink":signs[key].hue}},main);
    box.append(meter(profile,state,value=>view.follow(box,value)));
    if (state.active) box.append(alertOf(profile,state));
    else if (state.level==="Watch") box.append(h("small",{class:"near-limit"},"Test watch · below threshold"));
    if (count?.reports) box.append(reportsOf(key,count));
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
    const extra = row.secondary && row.secondary.value !== "—" ? row.secondary.label+" · "+row.secondary.value : row.recent;
    const box = h("section",{class:"watch-strip","data-hazard":key,style:{"--ink":signs[key].hue}});
    const view = reading("wide",profile,row,key==="bhu" && !localMaps ? groundTrace("wide",chart(row,"wide")) : [h("small",{},row.title+" ("+row.unit+") · "+row.range),chart(row,"wide")],
      [el("reading",h("b",{},row.value)),wordsOf(key,row),nextOf(key),h("small",{class:"strip-label"},row.label),sourceOf(key,row),extra && h("small",{},extra)]);
    box.append(
      el("strip-now",title({key,name:profile.name,level:levelOf(row)}),view.number),
      el("strip-graph",view.graph),
      el("strip-test",meter(profile,state,value=>view.follow(box,value)),state.active ? alertOf(profile,state) : state.level==="Watch" && h("small",{class:"near-limit"},"Test watch · below threshold"),
        count?.reports ? reportsOf(key,count) : ""),
      close);
    if (state.active && key==="jal" && city.id==="hyderabad") box.append(replayView());
    return box;
  }
  let currentFeeds, currentCounts, shape = "";
  function refresh() {
    // Never rebuild a control while somebody is using it. Its own change repaints the panel.
    if (!city || typing || root.querySelector("input:active")) return;
    const readings = profiles.map(p=>meters.get(city.id,p.key));
    const next = JSON.stringify([city.id,active,currentFeeds,currentCounts,readings]);
    if (version === next) return;
    version = next;
    const focus = document.activeElement?.dataset.focus;
    const fresh = Object.values(currentFeeds).every(row=>row.feed.status==="fresh") && currentFeeds.cyclone.bulletinAt;
    toggle.classList.toggle("hot",readings.some(r=>r.active && !r.acknowledged) || Object.values(currentCounts).some(c=>c?.reports));
    if (active!=="all") root.replaceChildren(strip(active,currentFeeds[active],meters.get(city.id,active),currentCounts[active]));
    else root.replaceChildren(el("watch-head",h("h2",{},"Monitoring"),h("span",{class:fresh?"pulse":"paused"},
      localMaps ? "External feeds disabled" : fresh?"Feeds current":currentFeeds.jal.feed.status==="loading"?"Connecting":"Check feeds")),
      ...profiles.map((p,i)=>card(p,currentFeeds[p.key],readings[i],currentCounts[p.key])),
      el("watch-foot","Practice reports stay only while a test is past its limit. Nothing is sent outside."));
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
