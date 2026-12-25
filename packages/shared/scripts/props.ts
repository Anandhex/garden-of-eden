/** Copies the things that stand about in a place (N133) to the Unity client, which reads them as data. Run after changing propKinds.ts; a test fails while they differ. */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PROPS, PROP_IDS, PROP_LIES, STUFF } from "../src/view/propKinds.js";

const short = (v: unknown): unknown => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v);
export const propsText = (): string =>
  `{"stuff":${JSON.stringify(Object.fromEntries(Object.entries(STUFF).map(([k, v]) => [k, `#${v.toString(16).padStart(6, "0")}`])))},\n"kinds":{\n${PROP_IDS.map((k) => `${JSON.stringify(k)}:${JSON.stringify({ round: PROPS[k].round, ...(PROP_LIES.has(k) ? { lies: true } : {}), parts: PROPS[k].parts.map((p) => p.map(short)) })}`).join(",\n")}\n}}\n`;
export const PROPS_COPY = fileURLToPath(new URL("../../../unity/Eden3D/Assets/Eden/Resources/Eden/Models/props.bytes", import.meta.url));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(PROPS_COPY, propsText());
  console.log(`${PROP_IDS.length} things written to ${PROPS_COPY}`);
}
