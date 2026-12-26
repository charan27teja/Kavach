import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { replay } from "../src/forecast.ts";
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

test("each card shows a source before its preview and immediately describes a dragged value", async t => {
  const {root,watchPanel}=await watchFixture(t);
  const city={id:"hyderabad",name:"Hyderabad", center: { lat: 17.385, lng: 78.4867 }}, meters=testMeters(), feeds=series(null);
  const panel=watchPanel({meters});
  const labels: Record<string,string>={jal:"0.05 m³/s",bhu:"0 events",cyclone:"12 km/h",landslide:"6 mm"};
  for(const {key} of profiles) {
    Object.assign(feeds[key],{feed:{status:"fresh"},value:labels[key]});
  }
  panel.update(city,"all",feeds);
  assert.equal(root.all().filter(n=>n.className==="relief").length,4);
  for(const {key,threshold,unit} of profiles) {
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
      assert.match(drag(3.9),/Within banks · 0.1 m below threshold/);
      assert.match(drag(4),/Over the banks · At threshold/);
      assert.match(drag(4.2),/Over the banks · 0.2 m above threshold/);
    }
    assert.ok(drag(threshold).includes("Test "+threshold+" "+unit));
    assert.equal(drag(0),live);
    assert.equal(meters.idle(city.id),true);
  }
  panel.leave();
});

test("relief motion uses only current signals or a deliberate preview", async t => {
  await watchFixture(t);
  const {sceneState}=await import(new URL("../public/hazard-scene.js",import.meta.url).href);
  const feeds=series(null);
  for (const profile of profiles) {
    const row=feeds[profile.key];
    Object.assign(row,{amount:120,events:[{}],feed:{status:"fresh",data:{dischargeM3s:[9000]}}});
    const live=sceneState(profile,row,0);
    assert.equal(live.motion,true);
    assert.equal(live.intensity,0,"a source cannot raise water, shake buildings, start a vortex or move a slope");
    assert.equal(sceneState(profile,row,profile.threshold).intensity,1);
    row.feed.status="cached";
    assert.equal(sceneState(profile,row,0).motion,false);
    row.feed.status="unavailable";
    assert.equal(sceneState(profile,row,0).signal,null);
    assert.equal(sceneState(profile,row,0).motion,false);
    assert.equal(sceneState(profile,row,profile.threshold).motion,true);
  }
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
  assert.match(root.textContent, /4\.1 m\s+Test · river rise/);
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

test("the flood replay lists each area as a working button and marks the peak", async t => {
  const { root, watchPanel } = await watchFixture(t);
  const frames = JSON.parse(JSON.stringify(replay())), visited: object[] = [], meters = testMeters();
  meters.set("hyderabad", "jal", 5);
  const panel = watchPanel({ meters, request: async () => ({ frames }), locate: (p: object) => visited.push(p),
    say: (text: string) => assert.fail(text), switchTo: async () => true, reports() {}, setMeter: async () => true });
  panel.update({ id: "hyderabad", name: "Hyderabad", center: { lat: 17.385, lng: 78.4867 } }, "jal", series(null));
  const press = async (label: RegExp) => {
    const button = root.buttons().find(b => label.test(b.textContent));
    assert.ok(button, "No button " + label);
    await button.events.click();
  };
  assert.match(root.textContent, /5 m\s+Test · river rise/, "the number follows the slider");
  assert.match(root.textContent, /Real reading now: —/);
  await press(/Replay September 2025/);
  assert.doesNotMatch(root.textContent, /\[object|undefined|NaN/);
  for (const zone of frames[0].zones) {
    await press(new RegExp(zone.name));
    assert.deepEqual(visited.at(-1), zone.point);
  }
  await press(/^Next$/);
  await press(/^Next$/);
  assert.match(root.textContent, /2025-09-27.*10\.5 mm rain · 164\.96 m³\/s/);
  await press(/Add 850/);
  assert.match(root.textContent, /evacuate/);
  assert.doesNotMatch(root.textContent, /\[object|undefined|NaN/);
});
