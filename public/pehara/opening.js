// The opening: the flag rises out of the water and unfurls, the name follows, and one wave carries the screen away.
// It draws with nothing but a 2D context, so it runs in a worker and stays smooth while the page loads the map.
const NAVY = "#0C213D", TEAL = "#00A79D", DEEP = "#075273";
const tail = "M86 240C156 179 234 209 305 146C300 212 258 264 173 258C142 256 116 253 86 259Z";
const flag = "M0 338C9 251 21 146 24 45C167 -40 266 106 387 0C299 231 195 135 90 217L87 286ZM93 94L92 167H145C172 167 189 153 189 129C189 107 171 94 145 94Z";
const small = "M9 73C26 59 46 52 72 52C123 52 147 72 147 111V205H98V189Q82 209 53 209C20 209 0 190 0 161C0 130 25 111 67 111Q83 111 98 115C98 99 87 92 67 92C51 92 34 98 20 105ZM98 142Q86 139 75 139Q47 139 47 158C47 168 55 175 69 175C86 175 98 164 98 147Z";
const letters = [ // P e h a r a, each with its place in the word
  [0, "M0 1H90C137 1 167 28 167 71C167 116 137 142 90 142H52V205H0ZM52 43V99H87C105 99 116 89 116 71C116 53 105 43 87 43Z"],
  [170, "M150 143H48C51 161 65 171 84 171Q103 171 117 156L146 173C134 196 111 209 80 209C32 209 0 177 0 130C0 85 33 52 78 52C127 52 156 88 150 143ZM48 114H104C103 99 92 89 77 89C62 89 51 99 48 114Z"],
  [331, "M0 0H49V74C60 60 76 52 94 52C129 52 151 73 151 109V205H101V122C101 104 93 95 77 95C59 95 49 106 49 124V205H0Z"],
  [491, small], [653, "M0 61L49 49V81Q68 49 107 53L95 99Q50 100 50 140V205H0Z"], [762, small],
];
export const WIDTH = 1358, HEIGHT = 378;
const MARK = 440; // the flag fills this much of the drawing's width
const WORD = { x: 429, y: 93, floor: 212 };

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
const between = (t, from, to) => clamp((t - from) / (to - from));
const out = (k) => 1 - (1 - k) ** 4, inOut = (k) => (k < 0.5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2);
/** Comes to rest after going a little too far, the way cloth does when the wind catches it. */
const settle = (k) => (k >= 1 ? 1 : 1 - Math.exp(-6.4 * k) * Math.cos(8.2 * k));

/** When the pieces move, in seconds. The name is complete at `ready`, the last wave needs `leave`. */
export const times = { ready: 1.9, leave: 1.25 };

export function opening(makeCanvas) {
  const path = {}; // built at the first frame, a worker has Path2D too
  let mark = null, pale = null, cloth = null, density = 0;

  function prepare(scale) {
    if (density === scale) return;
    density = scale;
    path.tail ??= new Path2D(tail); path.flag ??= new Path2D(flag); path.letters ??= letters.map(([x, d]) => [x, new Path2D(d)]);
    const sheet = (a, b) => {
      const c = makeCanvas(Math.ceil(MARK * scale), Math.ceil(HEIGHT * scale)), g = c.getContext("2d");
      g.setTransform(scale, 0, 0, scale, 20 * scale, 20 * scale);
      g.fillStyle = a; g.fill(path.tail); g.fillStyle = b; g.fill(path.flag, "evenodd");
      return c;
    };
    mark = sheet(DEEP, TEAL); pale = sheet("#bff4ea", "#ffffff");
    cloth = makeCanvas(mark.width, Math.ceil(mark.height * 1.5));
  }

  /** The flag as cloth: narrow strips that ride on a running wave, still at the pole and widest at the free end. */
  function fly(g, source, x, y, scale, t, wind, open) {
    const c = cloth.getContext("2d"), w = source.width, tall = source.height, lift = (cloth.height - tall) / 2, step = Math.max(1, Math.round(density * 3));
    c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, w, cloth.height);
    const wave = (f) => Math.sin(f * 6.6 - t * 5.4) + 0.35 * Math.sin(f * 11.5 - t * 8.3), reach = (f) => clamp(f * 1.15 - 0.06) ** 1.25;
    for (let sx = 0; sx < w; sx += step) {
      const f = sx / w;
      c.drawImage(source, sx, 0, step, tall, sx, lift + wave(f) * reach(f) * wind * density, step + 0.6, tall);
    }
    // Light runs along the folds.
    c.globalCompositeOperation = "source-atop";
    for (let sx = 0; sx < w; sx += step) {
      const f = sx / w, slope = Math.cos(f * 6.6 - t * 5.4) * reach(f) * clamp(wind / 16);
      c.fillStyle = slope > 0 ? "rgba(255,255,255," + (0.3 * slope).toFixed(3) + ")" : "rgba(3,34,58," + (-0.26 * slope).toFixed(3) + ")";
      c.fillRect(sx, 0, step + 0.6, cloth.height);
    }
    const k = scale / density;
    g.drawImage(cloth, x, y - lift * k, w * k * open, cloth.height * k);
  }

  function word(g, x, y, scale, t, colour) {
    g.save();
    g.translate(x + WORD.x * scale, y + WORD.y * scale); g.scale(scale, scale);
    g.beginPath(); g.rect(-20, -90, 960, WORD.floor + 90); g.clip();
    g.fillStyle = colour;
    path.letters.forEach(([left, d], n) => {
      const k = out(between(t, 0.95 + n * 0.07, 1.6 + n * 0.07));
      if (k <= 0) return;
      g.save(); g.translate(left, (1 - k) * 236); g.fill(d, "evenodd"); g.restore();
    });
    g.restore();
  }

  /** The water line, with a swell where the flag has just come through. */
  function line(w, t, n, stir, cx) {
    const long = Math.max(w, 900), tall = [9, 12, 15][n];
    return (x) => tall * (Math.sin(x / long * [9, 7.4, 6.1][n] + t * [1.1, -0.9, 0.75][n] + n) + 0.45 * Math.sin(x / long * [21, 17, 14][n] - t * [1.7, 1.4, -1.2][n]))
      - stir * [34, 26, 18][n] * Math.exp(-(((x - cx) / 130) ** 2)) * Math.cos((x - cx) / 38);
  }
  function edge(g, w, y, of, back = false) {
    const step = Math.max(8, w / 160);
    if (back) for (let x = w + step; x >= -step; x -= step) g.lineTo(x, y + of(x));
    else for (let x = -step; x <= w + step; x += step) g.lineTo(x, y + of(x));
  }
  function water(g, w, h, top, bottom, t, stir, cx) {
    const fills = ["#8fd9cf", "#17a79e", null];
    for (let n = 0; n < 3; n++) {
      const of = line(w, t, n, stir, cx), y = top + n * 20;
      g.beginPath(); edge(g, w, y, of);
      if (bottom < h) edge(g, w, bottom + (2 - n) * 20, line(w, t * 1.3 + 2, n, 0, cx), true);
      else { g.lineTo(w + 20, h + 20); g.lineTo(-20, h + 20); }
      g.closePath();
      if (n < 2) { g.globalAlpha = n ? 0.72 : 0.55; g.fillStyle = fills[n]; }
      else { const c = g.createLinearGradient(0, y, w * 0.35, y + h * 0.5); c.addColorStop(0, "#00877e"); c.addColorStop(0.45, "#005f68"); c.addColorStop(1, "#064961"); g.globalAlpha = 1; g.fillStyle = c; }
      g.fill();
    }
    g.globalAlpha = 1;
  }
  function drops(g, t, cx, y) {
    const k = t - 0.24;
    if (k < 0 || k > 1.1) return;
    g.fillStyle = "#17a79e";
    for (let n = 0; n < 11; n++) {
      const side = n % 2 ? 1 : -1, vx = side * (46 + (n * 37) % 118), vy = -(230 + (n * 71) % 190), x = cx + side * 22 + vx * k, at = y + vy * k + 640 * k * k, r = (2.2 + (n * 13) % 4) * (1 - k * 0.5);
      if (at < y + 12) { g.beginPath(); g.ellipse(x, at, r * 0.86, r * 1.1, 0, 0, 7); g.fill(); }
    }
  }

  /** One picture. `t` counts from the start, `left` from the moment the page is ready, or is null. `goal` is the logo in the header. */
  return function draw(g, w, h, ratio, t, left, goal) {
    const wide = Math.min(620, w * 0.74), scale = wide / WIDTH, x0 = (w - wide) / 2, y0 = h * 0.43 - (HEIGHT * scale) / 2, level = h * 0.83, cx = x0 + 170 * scale;
    prepare(scale * ratio);
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, h);
    const go = left === null ? 0 : between(left, 0, times.leave), top = mix(level, -h * 0.34, inOut(between(go, 0, 0.8))), bottom = left === null ? h + 60 : mix(h + 60, -h * 0.12, inOut(between(go, 0.16, 1)));
    // The page behind the opening. The wave leaves it open below.
    const ground = g.createLinearGradient(0, 0, 0, h); ground.addColorStop(0, "#f3faf8"); ground.addColorStop(1, "#dcebe9");
    g.fillStyle = ground; g.beginPath(); g.moveTo(-20, -20); g.lineTo(w + 20, -20); edge(g, w, Math.min(top + 72, bottom), line(w, t, 2, 0, cx), true); g.closePath(); g.fill();

    const rise = out(between(t, 0.12, 0.95)), sail = settle(between(t, 0.42, 1.75)), stir = Math.exp(-3.1 * Math.max(0, t - 0.2)) * between(t, 0.12, 0.26);
    const move = goal && left !== null ? inOut(between(go, 0.06, 0.86)) : 0, size = mix(scale, goal ? goal.width / WIDTH : scale, move);
    const x = mix(x0, goal?.x ?? x0, move), y = mix(mix(level + 30, y0, rise), goal?.y ?? y0, move);
    const wind = mix(46, 11, between(t, 0.5, 2.1)) * (1 - move) * between(t, 0.2, 0.6), open = mix(0.1, 1, clamp(sail, 0, 1.16));
    const logo = (sheet, colour) => { fly(g, sheet, x, y, size, t, wind, open); word(g, x, y, size, t, colour); };
    if (left === null) { logo(mark, NAVY); water(g, w, h, level, h + 60, t, stir, cx); drops(g, t, cx, level); return; }
    water(g, w, h, top, bottom, t, 0, cx);
    logo(mark, NAVY);
    // Where the wave is behind it, the logo turns white.
    g.save(); g.beginPath(); edge(g, w, top + 40, line(w, t, 2, 0, cx)); edge(g, w, bottom, line(w, t * 1.3 + 2, 2, 0, cx), true); g.closePath(); g.clip();
    logo(pale, "#ffffff"); g.restore();
  };
}

/** Runs the opening on a canvas until the last wave is gone. Used by the worker, and by the page where workers cannot draw.
 *  Its time counts drawn pictures: it starts with the first one, and a busy computer slows it down instead of skipping a part.
 *  `say` gets "named" when the name is complete and "done" at the end. */
export function play(canvas, makeCanvas, first, say) {
  const g = canvas.getContext("2d"), draw = opening(makeCanvas), next = globalThis.requestAnimationFrame?.bind(globalThis) ?? ((f) => setTimeout(() => f(performance.now()), 16));
  let { width, height, ratio } = first, time = first.quick ? 2.6 : 0, left = null, goal = null, over = false, last = 0, named = false;
  const fit = () => { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); };
  fit();
  next(function frame() {
    if (over) return;
    const now = performance.now(), passed = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now; time += passed;
    if (left !== null) left += passed;
    draw(g, width, height, ratio, time, left, goal);
    if (!named && time >= times.ready) { named = true; say("named"); }
    if (left !== null && left >= times.leave) { over = true; return say("done"); }
    next(frame);
  });
  return (message) => {
    if (message.leave) { goal = message.leave; left = 0; }
    if (message.width) { ({ width, height, ratio } = message); fit(); }
    if (message.stop) over = true;
  };
}
