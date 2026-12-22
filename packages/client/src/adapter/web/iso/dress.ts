/**
 * How a person is told from another (the 2.5D view): what their people, sex, years and trade add to the one body everyone shares: a
 * dwarf's beard, an elf's ears, an orc's green skin and tusks, a woman's skirt and long hair, grey with age, a guard's helmet, a farmer's
 * straw hat, a smith's apron, a crown. It is painted on the sprite in the art's own pixels, once per look and for each way they face,
 * when the look is baked (actors.ts), so a crowd costs no more to draw. `outfitOf` is plain facts, so a test can check it.
 */
import type { Actor } from "@garden-of-eden/shared/view";

/** Rows of room over the head for hats and crowns, in the art's pixels. */
export const HEADROOM = 4;

type Hat = "helmet" | "straw" | "cap" | "coif" | "crown" | "feather" | "hood" | "scarf" | "skullcap" | "tall";
export interface Outfit {
  skin: number;
  /** Over the hair picked for them (grey with age), or null. */
  hair: number | null;
  long: boolean;
  skirt: boolean;
  beard: boolean;
  ears: boolean;
  tusks: boolean;
  hat: Hat | null;
  hatColour: number;
  apron: number | null;
  cape: boolean;
  /** Broader or slighter, taller or shorter than most. */
  broad: number;
  tall: number;
}

const SKIN = [0xffffff, 0xf6e6d6, 0xe8cdb2, 0xd0a888, 0xffffff, 0xf6e6d6];
const CLOTHS = [0x8a2a2a, 0x2a4a7a, 0x3a6a3a, 0x6a3a6a, 0x9a7a2a, 0x4a4a52];

/** What someone wears and is, from their look and a number that is theirs. */
export function outfitOf(look: Actor["look"], id: number): Outfit {
  const people = look.species ?? "human";
  const job = (look.job ?? "").toLowerCase();
  const cls = look.cls ?? "";
  const child = look.age === "child" || job === "child";
  const f = look.sex === "f";
  const old = look.age === "elder" || look.age === "venerable";
  const is = (re: RegExp) => re.test(job);
  const cloth = CLOTHS[(id >>> 5) % CLOTHS.length]!;
  let hat: Hat | null = null;
  let hatColour = cloth;
  if (cls === "royal" || is(/^(king|queen|royal)/)) [hat, hatColour] = ["crown", 0xf0c24e];
  else if (is(/guard|sellsword|knight|soldier|captain|watch|patrol/)) [hat, hatColour] = ["helmet", 0xa4a8b0];
  else if (cls === "noble" || is(/noble|lord|lady/)) hat = f ? "tall" : "feather";
  else if (is(/priest|acolyte|monk|nun|sister|pilgrim/)) [hat, hatColour] = ["hood", is(/pilgrim/) ? 0x8a7a5a : 0x4a3a30];
  else if (is(/farmer|fisher|shepherd|herder/)) [hat, hatColour] = ["straw", 0xe2cc84];
  else if (is(/baker|cook/)) [hat, hatColour] = ["cap", 0xf2ecdc];
  else if (is(/miner|smith|carpenter|mason|labourer|porter/) && id % 3 !== 0) [hat, hatColour] = ["skullcap", is(/miner|smith/) ? 0x5e4030 : 0x8a7a5a];
  else if (is(/merchant|innkeeper|trader|clerk|courtier/)) hat = "cap";
  else if (is(/scholar|wizard|mage|sage/)) [hat, hatColour] = ["cap", 0x2a2a3a];
  else if (is(/hunter|ranger|adventurer/)) [hat, hatColour] = ["hood", 0x4a6a3a];
  else if (is(/herbalist|healer/)) [hat, hatColour] = ["scarf", 0x5a8a4a];
  else if (is(/beggar/)) [hat, hatColour] = ["hood", 0x6a6054];
  if (f && hat === null && !child && cls !== "slave") {
    if (is(/servant/) || id % 3 === 0) [hat, hatColour] = ["coif", 0xf2ecdc];
    else if (id % 3 === 1) hat = "scarf";
  }
  if (child && hat !== "crown") hat = null;
  const size = people === "dwarf" ? [1.22, 0.82] : people === "halfling" ? [1.02, 0.74] : people === "elf" ? [0.92, 1.08] : people === "orc" ? [1.18, 1.06] : [1, 1];
  return {
    skin: people === "orc" ? 0x9cc07c : SKIN[(id >>> 3) % SKIN.length]!,
    hair: look.age === "venerable" ? 0xeeeae2 : old ? 0xb4aea6 : null,
    long: f || people === "elf",
    skirt: f || is(/priest|acolyte|monk|scholar|wizard/) || cls === "royal",
    beard: !f && !child && (people === "dwarf" || (people !== "elf" && people !== "orc" && people !== "halfling" && id % (old ? 2 : 4) === 0)),
    ears: people === "elf",
    tusks: people === "orc",
    hat,
    hatColour,
    apron: child ? null : is(/smith|cobbler|tanner|miner/) ? 0x6b4a2e : is(/baker|innkeeper|cook|servant|butcher/) ? 0xe8e0cc : is(/carpenter|weaver|potter|mason/) ? 0xa89a7a : null,
    cape: cls === "royal" || cls === "noble" || is(/knight|captain/),
    broad: size[0]!,
    tall: size[1]!,
  };
}

/** The outfit in a word, for the baked look's key. */
export const outfitKey = (o: Outfit): string => `${o.skin}|${o.hair}|${+o.long}${+o.skirt}${+o.beard}${+o.ears}${+o.tusks}${+o.cape}|${o.hat}|${o.hatColour}|${o.apron}`;

const OUTLINE = 0x3a3240;
const dark = (c: number, k = 0.72): number => (Math.round(((c >> 16) & 255) * k) << 16) | (Math.round(((c >> 8) & 255) * k) << 8) | Math.round((c & 255) * k);

/**
 * Paint an outfit over a baked body, facing `d`. `px(x, y, w, h, colour)` fills in the art's pixels (16 wide, the head's top at row 1, rows
 * above it negative); west is east mirrored by the caller.
 */
export function paintOutfit(o: Outfit, d: "s" | "n" | "e", cloth: number, hair: number, trim: number, px: (x: number, y: number, w: number, h: number, c: number) => void): void {
  const side = d === "e";
  // ---- below the waist first: a skirt or robe over the legs, the feet showing under it ----
  if (o.skirt) {
    const c = dark(cloth, 0.86);
    if (side) {
      px(3, 14, 9, 4, OUTLINE);
      px(4, 13, 7, 2, c);
      px(4, 14, 7, 3, c);
      px(4, 17, 7, 1, dark(cloth, 0.62));
    } else {
      px(2, 14, 12, 4, OUTLINE);
      px(4, 13, 8, 2, c);
      px(3, 14, 10, 3, c);
      px(3, 17, 10, 1, dark(cloth, 0.62));
      px(6, 14, 1, 3, dark(cloth, 0.72));
      px(10, 14, 1, 3, dark(cloth, 0.72));
    }
  }
  if (o.cape) {
    if (d === "n") {
      px(3, 8, 10, 9, OUTLINE);
      px(4, 8, 8, 8, trim);
      px(7, 9, 1, 7, dark(trim));
    } else if (side) {
      px(3, 9, 3, 8, OUTLINE);
      px(4, 9, 2, 7, trim);
    } else {
      px(3, 8, 10, 1, trim);
      px(2, 9, 1, 7, trim);
      px(13, 9, 1, 7, trim);
    }
  }
  if (o.apron !== null && d !== "n") {
    if (side) px(9, 10, 2, 6, o.apron);
    else {
      px(6, 9, 4, 2, o.apron);
      px(5, 11, 6, 5, o.apron);
      px(5, 12, 6, 1, dark(o.apron));
    }
  }
  // ---- the head ----
  if (o.long) {
    if (d === "n") {
      px(4, 6, 8, 4, hair);
      px(5, 10, 6, 1, dark(hair));
    } else if (side) {
      px(4, 5, 2, 5, hair);
      px(3, 6, 1, 4, dark(hair));
    } else {
      px(3, 4, 1, 6, hair);
      px(12, 4, 1, 6, hair);
      px(4, 7, 1, 3, dark(hair));
      px(11, 7, 1, 3, dark(hair));
    }
  }
  const skin = dark(0xe8b890, 1);
  if (o.ears) {
    if (side) {
      px(6, 4, 1, 2, skin);
      px(5, 3, 1, 2, skin);
    } else if (d === "s") {
      px(2, 3, 1, 1, skin);
      px(3, 4, 1, 2, skin);
      px(13, 3, 1, 1, skin);
      px(12, 4, 1, 2, skin);
    }
  }
  if (o.beard && d !== "n") {
    if (side) {
      px(9, 7, 4, 2, hair);
      px(9, 9, 2, 1, dark(hair));
    } else {
      px(5, 6, 1, 2, hair);
      px(10, 6, 1, 2, hair);
      px(5, 7, 6, 2, hair);
      px(7, 6, 2, 1, dark(hair));
      px(6, 9, 4, 1, dark(hair));
    }
  }
  if (o.tusks && d !== "n") {
    if (side) px(11, 6, 1, 1, 0xf8f2dc);
    else {
      px(6, 6, 1, 1, 0xf8f2dc);
      px(9, 6, 1, 1, 0xf8f2dc);
    }
  }
  const h = o.hatColour;
  switch (o.hat) {
    case "helmet":
      px(4, 0, 8, 1, OUTLINE);
      px(4, 1, 8, 2, h);
      px(3, 2, 1, 3, OUTLINE);
      px(12, 2, 1, 3, OUTLINE);
      px(4, 3, 8, 1, dark(h));
      px(5, 1, 3, 1, 0xd8dce4);
      if (d === "n") px(4, 3, 8, 4, dark(h, 0.85));
      else if (side) px(4, 4, 3, 3, dark(h, 0.85));
      else px(7, 4, 2, 2, dark(h));
      break;
    case "straw":
      px(5, -2, 6, 1, OUTLINE);
      px(4, -1, 8, 3, h);
      px(4, 1, 8, 1, dark(h, 0.6));
      px(1, 2, 14, 1, h);
      px(1, 3, 14, 1, dark(h));
      break;
    case "cap":
      px(4, -1, 8, 1, OUTLINE);
      px(4, 0, 9, 2, h);
      px(3, 1, 9, 2, h);
      px(3, 3, 10, 1, dark(h));
      break;
    case "skullcap":
      px(4, 1, 8, 2, h);
      px(4, 3, 8, 1, dark(h));
      break;
    case "coif":
      px(4, 1, 8, 2, h);
      px(3, 2, 1, 5, h);
      if (d === "n") px(4, 2, 8, 6, dark(h, 0.92));
      else if (side) px(4, 2, 3, 6, dark(h, 0.92));
      else px(12, 2, 1, 5, h);
      px(4, 3, side ? 3 : 8, 1, dark(h, 0.85));
      break;
    case "scarf":
      px(4, 1, 8, 2, h);
      if (d === "n") px(4, 2, 8, 5, dark(h, 0.9));
      else if (side) px(3, 2, 3, 5, dark(h, 0.9));
      px(4, 3, side ? 2 : 8, 1, dark(h));
      break;
    case "hood":
      px(5, 0, 6, 1, OUTLINE);
      px(4, 1, 8, 2, h);
      px(3, 2, 1, 6, h);
      if (d === "n") px(3, 2, 10, 7, dark(h, 0.9));
      else if (side) px(3, 2, 4, 6, dark(h, 0.9));
      else px(12, 2, 1, 6, h);
      break;
    case "crown":
      px(4, 1, 8, 2, h);
      for (const x of side ? [4, 7, 10] : [4, 6, 9, 11]) px(x, -1, 1, 2, h);
      px(4, 3, 8, 1, dark(h));
      px(7, 1, 2, 1, 0xc02040);
      break;
    case "feather":
      px(4, 0, 8, 2, h);
      px(3, 2, 10, 1, dark(h));
      px(side ? 4 : 11, -3, 1, 4, 0xf2ecdc);
      px(side ? 3 : 12, -4, 1, 3, 0xf2ecdc);
      break;
    case "tall":
      // The court's tall hennin, its veil behind.
      px(6, -4, 3, 2, h);
      px(5, -2, 5, 2, h);
      px(4, 0, 8, 2, h);
      px(4, 2, 8, 1, 0xf2ecdc);
      if (d !== "s") px(side ? 3 : 4, -2, 2, 7, 0xe8e0ea);
      break;
    case null:
      break;
  }
}
