// Which crews to send to one report. The server and the page use the same choice.
const MOST = 4;

/** Kilometres in a straight line, the same sum as src/geo.ts, so that every screen shows one distance. */
export function kmBetween(a, b) {
  const rad = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x));
}

/** The fewest crews that can take everybody, and of those the nearest. `list` holds { id, capacity, km }. */
export function pickCrews(list, people) {
  const near = [...list].filter((c) => c.capacity > 0).sort((a, b) => a.km - b.km).slice(0, 12);
  if (!near.length || people === null || people <= 0) return near.slice(0, people === 0 ? 0 : 1);
  let best = null;
  const look = (from, chosen, places, far, all) => {
    if (places >= people) {
      if (!best || far < best.far || (far === best.far && all < best.all)) best = { chosen, far, all };
      return;
    }
    if (chosen.length === size) return;
    for (let n = from; n < near.length; n++) look(n + 1, [...chosen, near[n]], places + near[n].capacity, Math.max(far, near[n].km), all + near[n].km);
  };
  let size = 1;
  for (; size <= MOST && !best; size++) look(0, [], 0, 0, 0);
  // Nobody can take everybody: send the biggest, and say who still waits.
  return best ? best.chosen.sort((a, b) => b.capacity - a.capacity || a.km - b.km) : near.sort((a, b) => b.capacity - a.capacity || a.km - b.km).slice(0, MOST);
}
/** How many people each chosen crew takes, in order. */
export function share(crews, people) {
  let left = people ?? 0;
  return crews.map((c) => { const seats = people === null ? c.capacity : Math.min(c.capacity, left); left -= people === null ? 0 : seats; return { ...c, seats }; });
}
export const listed = (names) => names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names.at(-1);
