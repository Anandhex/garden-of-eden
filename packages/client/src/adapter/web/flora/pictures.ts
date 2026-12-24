/** The plant on a tile as it looks today (N129): its picture, painted once and kept, the same in both web views. */
import { floraKind, floraLook, type FloraKind, type Frame } from "@garden-of-eden/shared/view";
import { FLORA_SHAPES, floraKey, paintFlora, type FloraPicture } from "./paint.js";

const SEASONS = ["spring", "summer", "autumn", "winter"];
/** Where in the year, 0 (the first day of spring) to 1. */
export function yearAt(a: Frame["ambience"]): number {
  const i = Math.max(0, SEASONS.indexOf(a.season));
  return (i + Math.max(0, Math.min(0.999, a.turn ?? 0.5))) / 4;
}

export interface PlantHere {
  kind: FloraKind;
  /** One a picture. */
  key: string;
  pic: FloraPicture;
  /** 0..1, the plant's own: where on its tile it stands, which way it is turned. */
  own: number;
}

/** A plant's own number, 0..1, one of several. */
const own = (x: number, y: number, k: number): number => {
  let h = (Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(k, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const kept = new Map<string, FloraPicture>();

/** What stands on tile (x, y) that the patch says holds kind `n`, on a day of the year; null for nothing (or nothing above ground now). */
export function plantAt(n: number | undefined, x: number, y: number, year: number): PlantHere | null {
  const kind = floraKind(n);
  if (!kind) return null;
  const look = floraLook(kind, year, own(x, y, 1), own(x, y, 2));
  if (!look) return null;
  const shape = Math.floor(own(x, y, 3) * FLORA_SHAPES);
  const key = floraKey(n!, look, shape);
  let pic = kept.get(key);
  if (!pic) kept.set(key, (pic = paintFlora(kind, look, shape)));
  return { kind, key, pic, own: own(x, y, 4) };
}
