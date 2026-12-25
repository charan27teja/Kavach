// Sher-e-Batil Kaman, the western arch: bare weathered masonry, a bracketed ledge and wide parapet openings.
import { mat } from "./kit.mjs";
import { kaman } from "./parts/kaman.mjs";
await kaman("kaman-batil", { body: mat(0xb2a592, "stucco", 1), pier: mat(0xbfb3a1, "stucco", 1), stain: mat(0x8a7f71, "stucco", 1), screen: mat(0xdcd8ce, "stucco", 0.85), inner: mat(0xa39681, "rubble", 0.7), n: 15, gate: [6.75, 7.6, 4.0], eave: true, blind: false });
