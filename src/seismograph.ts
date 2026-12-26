// A live ground sensor for the earthquake card. It shows that the ground is being measured, and nothing more.
// The station stands in Sri Lanka, so its line can never raise a warning for a city here.
// Source: EarthScope SeedLink over WebSocket, https://docs.earthscope.org/service/seedlink (at most 5 connections).
export const station = { id: "II.PALK.00.BHZ", place: "Kandy, Sri Lanka", lat: 7.2728, lng: 80.7022,
  network: "Global Seismograph Network (II)", doi: "10.7914/SN/II" };
const COUNTS_PER_MICROMETRE = 1982.04; // the station lists 1.98204e9 counts for one metre per second
const RATE = 10, KEEP_MS = 240_000, IDLE_MS = 300_000, SILENT_MS = 90_000, OLD_MS = 180_000;

/** One 512-byte miniSEED record with Steim2 compression. Null when anything about it does not add up. */
export function decodeRecord(b: Buffer): { start: number; rate: number; samples: number[] } | null {
  if (b.length < 128 || b[6] !== 0x44 && b[6] !== 0x52 && b[6] !== 0x51 && b[6] !== 0x4d) return null;
  const count = b.readUInt16BE(30), factor = b.readInt16BE(32), times = b.readInt16BE(34), data = b.readUInt16BE(44), extra = b.readUInt16BE(46);
  const rate = (factor > 0 ? factor : -1 / factor) * (times > 0 ? times : -1 / times);
  if (!count || !(rate > 0 && rate <= 200) || data < 48 || data >= b.length || extra + 8 > b.length
    || b.readUInt16BE(extra) !== 1000 || b[extra + 4] !== 11 || b[extra + 5] !== 1) return null;
  const start = Date.UTC(b.readUInt16BE(20), 0, b.readUInt16BE(22), b[24], b[25], b[26]) + b.readUInt16BE(28) / 10;
  const signed = (word: number, shift: number, bits: number) => (word << (32 - bits - shift)) >> (32 - bits);
  const steps: number[] = [];
  let first = 0, last = 0;
  for (let frame = data; frame + 64 <= b.length && steps.length < count; frame += 64) {
    const control = b.readUInt32BE(frame);
    for (let n = 1; n < 16 && steps.length < count; n++) {
      const word = b.readInt32BE(frame + n * 4), code = (control >>> (30 - 2 * n)) & 3, kind = word >>> 30;
      if (frame === data && n === 1) { first = word; continue; }
      if (frame === data && n === 2) { last = word; continue; }
      const parts = code === 1 ? [4, 8] : code === 2 ? [0, 30, 15, 10].map((bits, k) => k === kind ? bits : 0).filter(Boolean).flatMap(bits => [30 / bits, bits])
        : code === 3 ? [[5, 6], [6, 5], [7, 4], []][kind] : [];
      if (code && !parts.length) return null;
      for (let k = (parts[0] ?? 0) - 1; k >= 0; k--) steps.push(signed(word, k * parts[1], parts[1]));
    }
  }
  if (steps.length < count) return null;
  const samples = [first];
  for (let i = 1; i < count; i++) samples.push(samples[i - 1] + steps[i]);
  // The record carries its own last value, so a wrong sum is noticed here.
  return samples[count - 1] === last ? { start, rate, samples } : null;
}

export type Ground = { status: "connecting" | "live" | "unavailable"; station: typeof station; unit: "µm/s"; rate: number; at: number; values: (number | null)[] };

/** Follows the station while somebody looks at it. One connection serves every window. */
export function seismograph(connect: (url: string) => WebSocket = url => new WebSocket(url), clock = Date.now) {
  let socket: WebSocket | null = null, asked = 0, heard = 0, wait = 0, retry = 0;
  let timer: NodeJS.Timeout | undefined;
  // Ten values a second from `at`. Null marks a gap, so missing data is never drawn as a calm line.
  let at = 0, values: (number | null)[] = [], raw: number | null = null, level = 0;
  // Records rarely end on a full tenth of a second. The rest joins the next record.
  let rest: number[] = [], ends = 0;
  function add({ start, rate, samples }: { start: number; rate: number; samples: number[] }) {
    const step = Math.round(rate / RATE);
    if (Math.abs(rate - step * RATE) > 0.01) return;
    if (rest.length && Math.abs(start - ends) < 1000 / rate) { samples = [...rest, ...samples]; start -= rest.length * 1000 / rate; }
    ends = start + samples.length * 1000 / rate;
    rest = samples.slice(samples.length - samples.length % step);
    if (!values.length) at = start;
    let slot = Math.round((start - at) / (1000 / RATE));
    if (slot > values.length + KEEP_MS / 1000 * RATE) { values = []; raw = null; at = start; slot = 0; }
    while (values.length < slot) { values.push(null); raw = null; }
    for (let i = 0; i + step <= samples.length; i += step, slot++) {
      if (slot < values.length) continue; // sent twice
      const mean = samples.slice(i, i + step).reduce((a, b) => a + b, 0) / step;
      // Remove the slow drift of the sensor and keep the shaking.
      level = raw === null ? 0 : 0.997 * (level + mean - raw);
      raw = mean;
      values.push(Math.round(level / COUNTS_PER_MICROMETRE * 1000) / 1000);
    }
    const spare = values.length - KEEP_MS / 1000 * RATE;
    if (spare > 0) { values.splice(0, spare); at += spare * 1000 / RATE; }
    heard = clock();
    retry = 0;
  }
  function close() {
    const old = socket;
    socket = null;
    if (old) { old.onopen = old.onmessage = old.onerror = old.onclose = null; try { old.close(); } catch { /* already gone */ } }
  }
  function lost() {
    close();
    wait = clock() + Math.min(300_000, 15_000 * 2 ** retry++);
  }
  function open() {
    const [y, mo, d, h, mi, s] = new Date(clock() - KEEP_MS / 2).toISOString().split(/\D/).map(Number);
    const say = ["HELLO", "STATION PALK II", "SELECT 00BHZ.D", `TIME ${y},${mo},${d},${h},${mi},${s}`, "END"];
    let sent = 0;
    heard = clock();
    const ws = socket = connect("wss://rtserve.earthscope.org/seedlink");
    ws.binaryType = "arraybuffer";
    ws.onopen = () => ws.send(say[sent++] + "\r\n");
    ws.onmessage = ({ data }) => {
      const b = Buffer.from(data as ArrayBuffer);
      if (b.subarray(0, 2).toString("latin1") === "SL" && b.length >= 520) {
        const record = b.subarray(6, 10).toString("latin1") === "INFO" ? null : decodeRecord(b.subarray(8, 520));
        if (record) add(record);
      } else if (/^ERROR/.test(b.toString("latin1"))) lost();
      else if (sent < say.length) ws.send(say[sent++] + "\r\n");
    };
    ws.onerror = ws.onclose = () => { if (socket === ws) lost(); };
  }
  function tick() {
    const now = clock();
    if (now - asked > IDLE_MS) { stop(); return; }
    if (socket && now - heard > SILENT_MS) lost();
    if (!socket && now >= wait) open();
  }
  function stop() {
    clearInterval(timer);
    timer = undefined;
    close();
  }
  return {
    stop,
    /** The last minutes. Asking keeps the connection open. */
    snapshot(): Ground {
      const now = clock();
      asked = now;
      if (!timer) { timer = setInterval(tick, 5000).unref(); tick(); }
      const newest = at + values.length * 1000 / RATE, fresh = values.length > 0 && now - newest < OLD_MS;
      return { status: fresh ? "live" : retry ? "unavailable" : "connecting", station, unit: "µm/s", rate: RATE, at: fresh ? at : 0, values: fresh ? values : [] };
    },
  };
}
