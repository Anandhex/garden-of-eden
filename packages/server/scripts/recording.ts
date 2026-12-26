/**
 * Puts today's plants into the recorded minute of Marlmere that the Unity client plays when there is no server (`npm run recording`): the recording
 * was taken before the server sent them. Only what the shared rules say grows there is added; the people, beasts and houses stay as recorded.
 * To see another land in the check pictures: `tsx recording.ts <land> <out file> [ground:ground,...] [turn]` writes a copy as if Marlmere lay there.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { floraTile, patchFlora, seatGround } from "../src/view/flora.js";

const file = fileURLToPath(new URL("../../../unity/Eden3D/Assets/Eden/Resources/Eden/Models/recording_marlmere.bytes", import.meta.url));
const lines = gunzipSync(readFileSync(file)).toString("utf8").split("\n");
const first = JSON.parse(lines[0]!);
const f = first[1].frame;
const [as, out = file, swap = "", turn = "0.6"] = process.argv.slice(2);
if (as) f.map.locale.terrain = as;
const other = new Map(swap.split(",").filter(Boolean).map((q) => q.split(":").map(Number) as [number, number]));
// Late spring rather than its first morning, when hardly anything is out.
f.ambience.turn = Number(turn);
const plan: Array<{ x: number; y: number; w: number; h: number }> = f.plan;
const x0 = Math.min(...plan.map((b) => b.x)) - 6, y0 = Math.min(...plan.map((b) => b.y)) - 6;
const x1 = Math.max(...plan.map((b) => b.x + b.w)) + 6, y1 = Math.max(...plan.map((b) => b.y + b.h)) + 6;
const country = { seed: 7, land: f.map.locale.terrain, warm: 0.5, folk: f.map.locale.culture };
let plants = 0;
for (const p of f.patches) {
  p.ground = (p.ground as number[]).map((g) => other.get(g) ?? g);
  if (as) seatGround(p.ground, p.objects, p.w);
  const tiles = (p.ground as number[]).map((g, i) => {
    const x = p.x0 + (i % p.w), y = p.y0 + Math.floor(i / p.w);
    return floraTile(g, p.objects[i], x >= x0 && x < x1 && y >= y0 && y < y1, plan.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h));
  });
  Object.assign(p, patchFlora({ country: () => country }, p, tiles));
  plants += [...(p.flora ?? []), ...(p.under ?? [])].filter(Boolean).length;
}
lines[0] = JSON.stringify(first);
writeFileSync(out, gzipSync(lines.join("\n"), { level: 9 }));
console.log(`${plants} plants set in ${f.patches.length} patches of the recording`);
