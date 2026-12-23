// Terrain heights straight from the bytes of a PNG tile.
// Never read them back from a canvas: browsers that guard against tracking (Brave, Firefox with resistFingerprinting)
// change single pixels there, and one step of the red channel is 256 m. That put houses on needles of ground.

/** Undo the row filters of an 8-bit RGB picture without interlacing, which is what terrain.py writes. */
export async function heights(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    width = view.getUint32(16),
    height = view.getUint32(20);
  if (view.getUint32(0) !== 0x89504e47 || bytes[24] !== 8 || bytes[25] !== 2 || bytes[28] !== 0) throw Error("Terrain tile is not a plain RGB PNG");
  const parts = [];
  for (let p = 8; p < bytes.length; p += 12 + view.getUint32(p)) if (view.getUint32(p + 4) === 0x49444154) parts.push(bytes.subarray(p + 8, p + 8 + view.getUint32(p)));
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()),
    line = 3 * width;
  if (raw.length !== (line + 1) * height) throw Error("Terrain tile is cut short");
  const out = new Float32Array(width * height);
  let above = new Uint8Array(line + 3), // three empty bytes before each row stand for the pixel left of the first
    row = new Uint8Array(line + 3);
  for (let y = 0, k = 0; y < height; y++) {
    const filter = raw[k++];
    for (let i = 3; i < line + 3; i++, k++) {
      const a = row[i - 3],
        b = above[i],
        c = above[i - 3];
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
    for (let x = 0; x < width; x++) out[y * width + x] = row[3 * x + 3] * 256 + row[3 * x + 4] + row[3 * x + 5] / 256 - 32768;
    [above, row] = [row, above];
  }
  return out;
}
