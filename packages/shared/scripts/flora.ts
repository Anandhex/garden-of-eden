/** Copies the catalog of plants (N129) to the Unity client, which reads it as data. Run after changing floraKinds.ts; a test fails while they differ. */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FLORA } from "../src/nature/floraKinds.js";
import { LAND_LOOKS } from "../src/nature/landLooks.js";

/** What the 3D view needs of a kind: where it grows is the server's business. */
export const floraText = (): string => `[\n${FLORA.map(({ land: _l, warm: _w, folk: _f, ...k }) => JSON.stringify(k)).join(",\n")}\n]\n`;
export const FLORA_COPY = fileURLToPath(new URL("../../../unity/Eden3D/Assets/Eden/Resources/Eden/Models/flora.bytes", import.meta.url));

/** How each land looks (landLooks.ts), copied the same way. */
export const landsText = (): string => `{\n${Object.entries(LAND_LOOKS).map(([id, l]) => `${JSON.stringify(id)}:${JSON.stringify(l)}`).join(",\n")}\n}\n`;
export const LANDS_COPY = fileURLToPath(new URL("../../../unity/Eden3D/Assets/Eden/Resources/Eden/Models/lands.bytes", import.meta.url));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(FLORA_COPY, floraText());
  writeFileSync(LANDS_COPY, landsText());
  console.log(`${FLORA.length} kinds of plant written to ${FLORA_COPY}`);
}
