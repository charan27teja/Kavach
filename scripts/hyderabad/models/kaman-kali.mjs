// Kali Kaman, the eastern arch: buff centre between whitewashed piers, with a narrow passage behind the front arch.
import { mat } from "./kit.mjs";
import { kaman } from "./parts/kaman.mjs";
await kaman("kaman-kali", { body: mat(0xd9cbb0, "stucco", 0.95), pier: mat(0xe2ded4, "stucco", 0.9), stain: mat(0xaaa294, "stucco", 1), screen: mat(0xd9d5ca, "stucco", 1), inner: mat(0xcfbd9c, "stucco", 0.8), n: 25, gate: [6.8, 8.3, 4.2], blind: false });
