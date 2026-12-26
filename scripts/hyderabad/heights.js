// Terrain heights straight from the bytes of a PNG tile.
// Never read them back from a canvas: browsers that guard against tracking (Brave, Firefox with resistFingerprinting)
// change single pixels there, and one step of the red channel is 256 m. That put houses on needles of ground.

/** Undo the row filters of an 8-bit picture without interlacing, which is what terrain.py (RGB) and rise.py (grey) write. */
async function pixels(bytes, depth) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    width = view.getUint32(16),
    height = view.getUint32(20);
  if (view.getUint32(0) !== 0x89504e47 || bytes[24] !== 8 || bytes[25] !== (depth === 3 ? 2 : 0) || bytes[28] !== 0) throw Error("Terrain tile is not a plain " + (depth === 3 ? "RGB" : "grey") + " PNG");
  const parts = [];
  for (let p = 8; p < bytes.length; p += 12 + view.getUint32(p)) if (view.getUint32(p + 4) === 0x49444154) parts.push(bytes.subarray(p + 8, p + 8 + view.getUint32(p)));
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()),
    line = depth * width;
  if (raw.length !== (line + 1) * height) throw Error("Terrain tile is cut short");
  const out = new Uint8Array(line * height);
  let above = new Uint8Array(line + depth), // empty bytes before each row stand for the pixel left of the first
    row = new Uint8Array(line + depth);
  for (let y = 0, k = 0; y < height; y++) {
    const filter = raw[k++];
    for (let i = depth; i < line + depth; i++, k++) {
      const a = row[i - depth],
        b = above[i],
        c = above[i - depth];
      let guess = 0;
      if (filter === 1) guess = a;
      else if (filter === 2) guess = b;
      else if (filter === 3) guess = (a + b) >> 1;
      else if (filter === 4) {
        const pa = Math.abs(b - c),
          pb = Math.abs(a - c),
          pc = Math.abs(a + b - 2 * c);
        guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      row[i] = raw[k] + guess;
    }
    out.set(row.subarray(depth), y * line);
    [above, row] = [row, above];
  }
  return out;
}

/** Metres above the sea, from the tiles of terrain.py. */
export async function heights(bytes) {
  const p = await pixels(bytes, 3),
    out = new Float32Array(p.length / 3);
  for (let i = 0; i < out.length; i++) out[i] = p[3 * i] * 256 + p[3 * i + 1] + p[3 * i + 2] / 256 - 32768;
  return out;
}

/** Metres the river has to rise to reach a spot, from the tiles of rise.py. From DRY on it never gets there. */
export const DRY = 12.65;
export async function rises(bytes) {
  return Float32Array.from(await pixels(bytes, 1), (v) => v / 20);
}
