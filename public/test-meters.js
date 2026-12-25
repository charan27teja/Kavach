// Illustrative drill settings. Never evaluate a public feed against these limits.
export const profiles = [
  { key: "jal", name: "Flood", metric: "River rise", unit: "m", threshold: 4, step: 0.1 },
  { key: "bhu", name: "Earthquake", metric: "Ground motion", unit: "mg", threshold: 80, step: 1 },
  { key: "cyclone", name: "Cyclone", metric: "Wind gust", unit: "km/h", threshold: 90, step: 1 },
  { key: "landslide", name: "Landslide", metric: "Slope movement", unit: "mm/h", threshold: 8, step: 0.1 },
];

export function testMeters() {
  const readings = new Map();
  const id = (city, key) => city + "/" + key;
  function get(city, key) {
    return readings.get(id(city,key)) ?? { value: 0, level: "Normal", active: false, acknowledged: false };
  }
  function set(city, key, value) {
    const profile = profiles.find(p => p.key === key);
    if (!profile || !Number.isFinite(value) || value < 0 || value > profile.threshold * 2)
      throw RangeError("Invalid test reading");
    const previous = get(city,key);
    const { threshold } = profile;
    const active = value >= threshold;
    const level = value >= 1.2 * threshold ? "Emergency" : active ? "Alert" :
      value >= 0.75 * threshold ? "Watch" : "Normal";
    const next = { value, level, active, acknowledged: active && previous.acknowledged };
    if (value === 0) readings.delete(id(city,key));
    else readings.set(id(city,key), next);
    return next;
  }
  return {
    get, set,
    acknowledge(city,key) {
      const row = get(city,key);
      if (row.active) readings.set(id(city,key), { ...row, acknowledged: true });
    },
  };
}

// Shared crews can already be occupied in another exercise. Do not offer those
// crews or show another hazard's reports on this desk.
export function exerciseDesk(snapshot, region, hazard) {
  const matches = i => i.report.region === region && i.report.hazard === hazard;
  const incidents = snapshot.incidents.filter(matches);
  const ids = new Set(incidents.map(i => i.id));
  const away = new Set(snapshot.incidents.filter(i => !matches(i) && i.unitId && i.status !== "rescued").map(i => i.unitId));
  return { ...snapshot, incidents, links: snapshot.links.filter(l => ids.has(l.witness) && ids.has(l.parent)),
    units: snapshot.units.filter(u => u.region === region && !away.has(u.id)) };
}
