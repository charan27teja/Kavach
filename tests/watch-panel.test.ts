import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Shared browser model.
import { series } from "../public/live-series.js";
// @ts-expect-error Shared browser model.
import { profiles, testMeters } from "../public/test-meters.js";

// Just enough of the browser to build the panel. Like a real page, any child that
// is not a node becomes text, so a stray array or object shows up in the output.
class Node {
  tag: string; children: (Node | string)[] = []; events: Record<string, () => unknown> = {};
  className = ""; dataset: Record<string, string> = {}; disabled = false; value = "";
  style = { setProperty() {} };
  classList = { toggle: () => false, contains: () => false, remove() {} };
  constructor(tag: string) { this.tag = tag; }
  append(...kids: unknown[]) { this.children.push(...kids.map(k => k instanceof Node ? k : String(k))); }
  replaceChildren(...kids: unknown[]) { this.children = []; this.append(...kids); }
  before() {}
  removed = false;
  remove() { this.removed = true; }
  attrs: Record<string, string> = {};
  removeAttribute(key: string) { delete this.attrs[key]; }
  setAttribute(key: string, value: string) { this.attrs[key] = value; }
  addEventListener(name: string, run: () => unknown) { this.events[name] = run; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  set textContent(text: string) { this.children = [text]; }
  get textContent(): string { return this.children.map(c => typeof c === "string" ? c : c.textContent).join(" "); }
  buttons(): Node[] { return this.children.flatMap(c => typeof c === "string" ? [] : [...(c.tag === "button" ? [c] : []), ...c.buttons()]); }
  all(): Node[] { return [this,...this.children.flatMap(c => c instanceof Node ? c.all() : [])]; }
}

async function watchFixture(t: TestContext) {
  const root = new Node("aside"), end = new Node("button");
  end.setAttribute("aria-pressed","false");
  Object.assign(globalThis, { matchMedia: () => ({ matches: false }), requestAnimationFrame: () => 0, document: { activeElement: null,
    getElementById: (id:string) => id==="watch" ? root : id==="liveButton" ? end : null,
    createElement: (tag: string) => new Node(tag), createElementNS: (_: string, tag: string) => new Node(tag) } });
  t.after(() => { for (const name of ["document", "matchMedia", "requestAnimationFrame"]) Reflect.deleteProperty(globalThis, name); });
  const { watchPanel } = await import(new URL("../public/watch.js", import.meta.url).href);
  return { root, watchPanel, end };
}

test("an opened hazard shows its source beside the test and immediately describes a dragged value", async t => {
  const {root,watchPanel}=await watchFixture(t);
  const city={id:"hyderabad",name:"Hyderabad", center: { lat: 17.385, lng: 78.4867 }}, meters=testMeters(), feeds=series(null);
  const panel=watchPanel({meters});
  const labels: Record<string,string>={jal:"0.05 m³/s",bhu:"0 events",cyclone:"12 km/h",landslide:"6 mm"};
  for(const {key} of profiles) {
    Object.assign(feeds[key],{feed:{status:"fresh"},value:labels[key]});
  }
  panel.update(city,"all",feeds);
  assert.equal(root.all().filter(n=>n.className==="reading-head").length,4,"every hazard is one line of the list");
  assert.equal(root.all().filter(n=>/-range$/.test(n.attrs["data-focus"] ?? "")).length,0,"a test belongs to the hazard that is open");
  for(const {key,threshold,unit} of profiles) {
    panel.update(city,key,feeds);
    const slider=root.all().find(n=>n.attrs["data-focus"]===key+"-range");
    assert.ok(slider);
    const live=slider.attrs["aria-valuetext"];
    assert.ok(live.startsWith("Now · "+labels[key]));
    const drag=(value:number)=>{
      slider.value=String(value);
      (slider as Node & {oninput:()=>void}).oninput();
      return slider.attrs["aria-valuetext"];
    };
    if(key==="jal") {
      assert.match(drag(3.9),/Within banks, 0.1 m below the limit/);
      assert.match(drag(4),/Over the banks, at the limit/);
      assert.match(drag(4.2),/Over the banks, 0.2 m above the limit/);
    }
    assert.ok(drag(threshold).includes("Test "+threshold+" "+unit));
    assert.equal(drag(0),live);
    assert.equal(meters.idle(city.id),true);
  }
  panel.leave();
});

test("the flood slider tracks the latest flow without treating discharge as a test rise", async t => {
  const { root, watchPanel, end } = await watchFixture(t);
  const meters = testMeters(), city = { id: "hyderabad", name: "Hyderabad", center: { lat: 17.385, lng: 78.4867 } };
  const panel = watchPanel({ meters, setMeter: async (key: string, rise: number) => {
    meters.set(city.id, key, rise);
    return true;
  } });
  const display = (flow: number, status = "fresh", key = "jal") => {
    const feeds = series(null);
    feeds.jal.feed = { status, data: { dischargeM3s: [flow] } };
    feeds.jal.value = flow + " m³/s";
    panel.update(city, key, feeds);
  };
  display(0.05, "fresh", "all");
  assert.ok(end.removed);
  assert.equal(end.attrs["aria-pressed"],undefined);
  assert.deepEqual(root.buttons().filter(b=>b===end),[end]);
  assert.match(root.textContent, /0\.05 m³\/s/);
  display(15);
  assert.match(root.textContent, /15 m³\/s/);
  assert.equal(meters.idle(city.id), true);
  meters.set(city.id, "jal", 4.1);
  display(27);
  assert.equal(meters.get(city.id, "jal").value, 4.1);
  assert.match(root.textContent, /Test: over the banks, 0\.1 m above the limit\s+\+4\.1 m/);
  assert.match(root.textContent, /Real reading now: 27 m³\/s/);
  const reset = root.buttons().find(b => b.attrs["aria-label"] === "Reset Flood test");
  assert.ok(reset);
  await reset.events.click();
  assert.equal(meters.idle(city.id), true);
  assert.match(root.textContent, /27 m³\/s/);
  display(0, "cached");
  assert.match(root.textContent, /Cached · 0 m³\/s/);
  display(17, "unavailable");
  assert.match(root.textContent, /Flow unavailable/);
  assert.doesNotMatch(root.textContent, /Now · 17 m³\/s/);
});

test("the slider is there as soon as a hazard is open, and nothing is replayed", async t => {
  const { root, watchPanel } = await watchFixture(t), meters = testMeters(), city = { id: "hyderabad", name: "Hyderabad", center: { lat: 17.385, lng: 78.4867 } };
  const panel = watchPanel({ meters, say: (text: string) => assert.fail(text), switchTo: async () => true, reports() {}, setMeter: async () => true });
  for (const [key, words] of [["jal", "What if the river rises"], ["bhu", "What if the ground shakes"], ["cyclone", "What if a storm comes"], ["landslide", "What if it rains all day"]]) {
    panel.update(city, key, series(null));
    assert.ok(root.textContent.includes(words), words);
    assert.doesNotMatch(root.textContent, /Test this alert|replay/i);
  }
  meters.set("hyderabad", "jal", 5);
  panel.update(city, "jal", series(null));
  assert.match(root.textContent, /Test: over the banks, 1 m above the limit\s+\+5 m/, "the number follows the slider");
  assert.match(root.textContent, /Real reading now: —/, "and the real reading stays in view");
  assert.doesNotMatch(root.textContent, /replay|\[object|undefined|NaN/i);
});
