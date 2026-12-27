// A room for `inside=`: tsx roomof.ts <file> <kind> [style] [wealth] [trade] [floor] [seed] [the house's size, 4x3] [the side its door is on, 0 south 1 east 2 north 3 west] [round]
import { writeFileSync } from "node:fs";
import { doorstep, interiorOf, floorTiles, furnitureOn } from "../../../../packages/shared/src/interior/generate.js";
const [out, kind, style, wealth = "1", trade = "", floor = "0", seed = "2", size = "", side = "0", round = ""] = process.argv.slice(2);
const h: any = { kind, wealth: +wealth, ...(style && style !== "-" ? { style, cls: style === "merchant" ? "merchant" : style === "hovel" ? "serf" : "commoner" } : {}), ...(trade ? { trade } : {}) };
if (size) {
  const [w, hh] = size.split("x").map(Number) as [number, number];
  h.plot = { w, h: hh, door: [{ x: w >> 1, y: hh - 1 }, { x: w - 1, y: hh >> 1 }, { x: w >> 1, y: 0 }, { x: 0, y: hh >> 1 }][+side] };
}
if (round) h.round = true;
const a = interiorOf(5, "q", +seed, h), f = +floor, t = floorTiles(a, f);
const art: any = { bed: 13, straw: 13, table: 14, hearth: 15, chest: 16, shelf: 17, anvil: 18, altar: 19, barrel: 20, counter: 21, bench: 22 };
const objects = t.map((k: number) => (k === 1 ? 10 : k === 2 ? 11 : k === 3 ? 23 : 0));
for (const q of furnitureOn(a, f)) objects[q.y * a.w + q.x] = art[q.kind] ?? 14;
const ground = ["temple", "hall", "manor", "palace", "castle", "barracks"].includes(kind!) ? "stone" : style === "hovel" || ["smithy", "granary", "market"].includes(kind!) ? "earth" : "boards";
writeFileSync(out!, JSON.stringify({ w: a.w, h: a.h, door: a.door, step: doorstep(a), round: !!round, objects, room: { ground, house: { kind, style: style === "-" ? undefined : style, trade: trade || undefined, wealth: +wealth, floor: f }, rooms: a.rooms.filter((r: any) => (r.floor ?? 0) === f).map(({ kind, x, y, w, h }: any) => ({ kind, x, y, w, h })), things: furnitureOn(a, f).map(({ kind, x, y }) => ({ kind, x, y })) } }));
for (let y = 0; y < a.h; y++) console.log(objects.slice(y * a.w, y * a.w + a.w).map((k: number) => (k === 10 ? "#" : k === 11 ? "D" : k === 23 ? "^" : k ? "o" : ".")).join(""));
