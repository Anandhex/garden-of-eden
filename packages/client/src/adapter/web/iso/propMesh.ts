/** The things of propKinds.ts (N133) as one coloured shape each, so a whole town's worth is drawn in a few calls. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PROPS, STUFF, type PropId, type PropPart, type Stuff } from "@garden-of-eden/shared/view";

/** The place's own colours, for what is dyed. */
export type Dyes = Partial<Record<"dyeA" | "dyeB" | "dyeC", string>>;

function solid([s, , , , , w, h, d]: PropPart): THREE.BufferGeometry {
  switch (s) {
    case "b": return new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
    case "c": return new THREE.CylinderGeometry(d / 2, w / 2, h, w > 0.6 ? 12 : w > 0.15 ? 9 : 5).translate(0, h / 2, 0);
    case "s": return new THREE.IcosahedronGeometry(0.5, 1).scale(w, h, d).translate(0, h / 2, 0);
    case "r": return new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0.5, 0).scale(w, h / 1.5, d / Math.sqrt(3));
    case "q": return new THREE.BoxGeometry(w, h, 0.012).translate(0, h / 2, 0);
    case "g": return new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2).scale(w, 1, d);
  }
}

export const propGeometry = (id: PropId, dyes: Dyes = {}): THREE.BufferGeometry => shapeOf(PROPS[id].parts, dyes);

/** One shape of many coloured parts. */
export function shapeOf(of: readonly PropPart[], dyes: Dyes = {}): THREE.BufferGeometry {
  const parts = of.map((p) => {
    const [, stuff, x, up, y, , , , turn = 0, tilt = 0] = p as PropPart;
    const made = solid(p as PropPart);
    const g = made.index ? made.toNonIndexed() : made;
    g.deleteAttribute("uv");
    g.rotateZ(tilt).rotateY(turn).translate(x, up, y);
    const c = new THREE.Color((dyes as Partial<Record<Stuff, string>>)[stuff as Stuff] ?? STUFF[stuff as Stuff]);
    const n = g.getAttribute("position").count;
    const colours = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colours.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    // What shines of itself: the mages' light always, a lamp's flame after dark (N135).
    g.setAttribute("lit", new THREE.BufferAttribute(new Float32Array(n).fill(stuff === "glow" ? 1 : stuff === "ember" ? 0.5 : 0), 1));
    return g;
  });
  const all = mergeGeometries(parts)!;
  for (const g of parts) g.dispose();
  return all;
}
