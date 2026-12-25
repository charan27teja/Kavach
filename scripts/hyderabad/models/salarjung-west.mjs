// Salar Jung Museum, Mir Turab Ali Khan Bhavan (western block).
import { Model } from "./kit.mjs"; import { flank } from "./parts/salarjung.mjs";
const m = new Model("salarjung-west"); flank(m, -1, false); await m.finish({ edge: 2.4 });
