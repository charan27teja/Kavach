// Ranges of bus bays at Mahatma Gandhi Bus Station, shared by the building and the example buses parked at it.
// [x0, z0, x1, z1, depth, height of the fascia, options]. The bays open to the left of the way from the first point to the second.
export const RANGES = [
  // Back: the long range, then the one beyond the gate tower, ten metres further in.
  [47.6, -78.1, -107, -78.1, 26.5, 6.3, { seed: 2, full: 0.7 }], // one storey only, seen on the drone picture of 2025
  [115.4, -68.6, 60.4, -68.6, 36, 6.3, { up: 9.0, seed: 3, full: 0.65 }],
  // Left side, right side in two steps, and the bays beside the front.
  [-114.4, -66, -114.4, 46, 22, 5.7, { seed: 4, full: 0.55 }],
  [125.2, -19, 125.2, -50, 22, 5.7, { seed: 5 }],
  [142.4, 60.4, 142.4, -18.6, 25, 5.7, { seed: 6, full: 0.5 }],
  [-106.8, 73, -52.8, 73, 21, 5.3, { seed: 7, full: 0.5 }],
  [-4.9, 73, 28.2, 73, 22, 5.6, { seed: 8, full: 0.5 }],
  [79.8, 60, 118.4, 60, 14.5, 5.3, { seed: 9, hall: 8, full: 0.45 }],
];
/** Number, width and depth of the teeth on a range of length l. */
export const bays = (l) => { const n = Math.max(1, Math.round(l / 6.45)); return { n, b: l / n, t: l / n / 2 }; };
/** Run fn(length) in a frame along the line, with +Z on its open side. */
export const along = (m, x0, z0, x1, z1, fn) => m.at((x0 + x1) / 2, 0, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0), () => fn(Math.hypot(x1 - x0, z1 - z0)));
