// Salar Jung Museum, Mir Laiq Ali Khan Bhavan (eastern block), with solar racks on the roof.
import { Model } from "./kit.mjs"; import { flank } from "./parts/salarjung.mjs";
const m = new Model("salarjung-east"); flank(m, 1, true); await m.finish({ edge: 2.4 });
