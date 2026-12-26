// Plays a second phone on this computer: node scripts/sos-phone.ts [people] [roof|upstairs|ground|street|vehicle|tree] [ankle|knee|waist|chest]
// It calls for help by Bluetooth and lists who repeats the call and what the desk answers. Practice only. Stop it with Ctrl+C.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { codeOf, decodeAnswers, decodeSos, depthsOf, encodeSos, fromHex, type Sos, toHex, wheresOf } from "../src/sos-packet.ts";
import { buildRadio } from "../src/sos-radio.ts";

const [people = "5", where = "roof", depth = "waist"] = process.argv.slice(2);
if (!(wheresOf as readonly string[]).includes(where) || !(depthsOf as readonly string[]).includes(depth) || !(Number(people) > 0)) throw Error("Use for example: node scripts/sos-phone.ts 5 roof waist");
const id = randomBytes(4).readUInt32BE() || 1;
const packet = encodeSos({ id, writtenAt: Date.now(), point: { lat: 17.3786, lng: 78.4962 }, accuracy: 8, people: Number(people), vulnerable: false, hazard: "flood", depth: depth as Sos["depth"], where: where as Sos["where"], safe: false, update: 1, hops: 0 });
const radio = spawn(await buildRadio(), [], { stdio: ["pipe", "pipe", "inherit"], windowsHide: true }), seen = new Set<string>();
const from = Date.now(), at = () => ((Date.now() - from) / 1000).toFixed(1).padStart(5) + " s  ";
radio.stdin.write("S " + toHex(packet) + "\n");
console.log(at() + "Calling for help with the code " + codeOf(id));
createInterface({ input: radio.stdout }).on("line", (line) => {
  const [kind, signal, phone, hex] = line.split(" ");
  if (kind === "E") return console.log(at() + line.slice(2));
  if (kind !== "R") return;
  const s = decodeSos(fromHex(hex)), answers = decodeAnswers(fromHex(hex));
  const news = s?.id === id && s.hops ? "Repeated by phone " + phone + " (" + signal + " dBm), it passed " + s.hops + (s.hops === 1 ? " phone" : " phones") : answers?.filter((a) => a.id === id).map((a) => "Answer from " + phone + ": " + a.answer).join(", ");
  if (news && !seen.has(news.replace(/\(.*?\)/, ""))) { seen.add(news.replace(/\(.*?\)/, "")); console.log(at() + news); }
});
