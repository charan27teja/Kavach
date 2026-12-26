import {h,mount} from "./dom.js";
import {priorities} from "./hazards.js";
import {arrivalLog} from "./desk-tools.js";
import {glyph} from "./pehara.js";
import {clay} from "./pehara/clay.js";
import {signs} from "./hazard-signs.js";

export function arrivalsPanel({open, place, waiting, keyOf, simulated, ago, available, popup = true}) {
  const changes = arrivalLog();
  const count = h("b",{hidden:true});
  const trigger = h("button", {type:"button",class:"arrival-bell",title:"New reports",
    "aria-controls":"arrivals","aria-expanded":"false",onclick:()=>toggle(panel.hidden,true)},clay("bell",23),count);
  const heading = h("strong"), body = h("div",{class:"arrival-body"});
  const panel = h("section",{id:"arrivals",hidden:true,"aria-label":"Incoming reports"},
    h("div",{class:"arrival-head"},clay("bell",27),heading,
      h("button",{type:"button","aria-label":"Close notifications",onclick:()=>toggle(false,true)},glyph("close",17))),
    body,h("small",{class:"arrival-help"},"Dismissing a notice leaves the report in the queue."));
  const announce = h("span",{class:"queue-announcement",role:"status","aria-atomic":"true"});
  const urgent = h("span",{class:"queue-announcement",role:"alert","aria-atomic":"true"});
  document.body.append(panel,announce,urgent);
  document.querySelector("#top .end").prepend(trigger);
  let active, previous, deferred = false;
  function toggle(show, focus) {
    panel.hidden = !show;
    trigger.setAttribute("aria-expanded",String(show));
    if (focus) (show ? panel.querySelector("button") : trigger).focus({preventScroll:true});
  }
  function read(id) {
    if (!active?.rows.some(i=>i.id===id)) return;
    active.read(id);
    active.rows = active.rows.filter(i=>i.id!==id);
    paint();
  }
  function dismiss(id) {
    read(id);
    if (!active.rows.length) toggle(false,true);
    else body.querySelector("button")?.focus({preventScroll:true});
  }
  function paint() {
    const rows = active.rows;
    count.hidden = !rows.length;
    count.textContent = rows.length > 99 ? "99+" : String(rows.length);
    trigger.setAttribute("aria-label","New reports, " + rows.length + " unread");
    heading.textContent = rows.length ? (rows.length === 1 ? "New report" : rows.length+" new reports") : "Report notifications";
    mount(body,JSON.stringify(rows.map(i=>[i.id,i.revision,i.status,i.outstanding,place(i),i.report.priority])),()=>
      rows.length ? rows.map(i=>{
        const key = keyOf(i), label = priorities[i.report.priority].label;
        const onOpen = async () => {
          if (!available()) return;
          if (await open(i.id,key)) toggle(false,false);
        };
        return h("article",{"data-level":i.report.priority},
          h("div",{class:"arrival-meta"},h("b",{},clay(i.report.priority,18),label),simulated(i) ? "Practice report" : "Resident report",ago(i.receivedAt)),
          h("strong",{},place(i)),
          h("div",{class:"arrival-info"},glyph(key,18),signs[key].name," · ",waiting(i)),
          h("div",{class:"arrival-actions"},
            h("button",{type:"button","data-k":"open-"+i.id,onclick:onOpen},"Open report",glyph("arrow",15)),
            h("button",{type:"button","data-k":"hide-"+i.id,onclick:()=>dismiss(i.id)},"Dismiss")));
      }) : h("p",{},"No unread arrivals in this city since you opened the desk."));
  }
  document.addEventListener("keydown",e=>{
    if (e.key==="Escape" && !panel.hidden && !document.querySelector("dialog[open]")) {
      e.preventDefault();
      toggle(false,true);
    }
  },true);
  document.addEventListener("pointerdown",e=>{
    if (!panel.hidden && !panel.contains(e.target) && !trigger.contains(e.target)) toggle(false,false);
  });
  function ring() {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      trigger.querySelector("svg").animate([{transform:"rotate(-14deg)"},{transform:"rotate(14deg)"},{transform:"rotate(-8deg)"},{transform:"none"}],{duration:520});
  }
  function reveal() {
    if (!deferred || document.hidden || document.querySelector("dialog[open]") || !active?.rows.length) return;
    deferred = false;
    toggle(true,false);
    body.scrollTop = 0;
  }
  document.addEventListener("close",reveal,true);
  document.addEventListener("visibilitychange",reveal);
  return {
    read,
    show:()=>toggle(true,true),
    close:()=>{deferred=false;toggle(false,false);},
    update(city,incidents) {
      if (city!==previous) {
        toggle(false,false);
        deferred=false;
        previous=city;
      }
      active=changes(city,incidents,simulated);
      paint();
      if (!active.rows.length && !panel.hidden && !panel.contains(document.activeElement)) toggle(false,false);
      if (!active.fresh.length) return 0;
      ring();
      if (!popup) return active.fresh.length; // the page announces each report itself, the bell only keeps the unread ones
      const first=active.rows.find(i=>active.fresh.includes(i.id));
      const region=first.report.priority==="critical" ? urgent : announce;
      region.textContent=active.fresh.length+" new. "+priorities[first.report.priority].label+" · "+
        (simulated(first) ? "Practice report" : "Resident report")+" · "+place(first)+" · "+waiting(first);
      deferred=true;
      if (!panel.contains(document.activeElement)) reveal();
      return active.fresh.length;
    },
  };
}
