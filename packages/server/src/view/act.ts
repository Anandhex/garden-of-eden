/**
 * What someone is seen to do (`look.act`), for engines that move a whole body: one word for the move, read from the words the game already
 * has for it ("at the forge", "washing linen"). Nothing for those who only stand about or go somewhere. And which weapon someone who carries
 * one has made their own. Both only change what is drawn.
 */
import type { Actor } from "@garden-of-eden/shared/view";
import { parseItem } from "../game/items.js";

/** The first that fits is the one. Most look at how the words begin, for names of people and inns come after. */
const ACTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(on the way|coming home|going back|heading)\b/, ""],
  [/^(asleep|sleeping|in bed|ill in bed|unconscious)/, "sleep"],
  // Grief, faith and law.
  [/^(at the burying|weeping|remembering|burying|sitting (by|with) .*(bed|body)|at .*grave$|come to a deathbed|at a guild funeral)/, "mourn"],
  [/^tending the temple/, "tend"],
  [/^digging .*grave|^(shovelling|digging)/, "dig"],
  [/^(praying|at the service|keeping the day of|waiting to confess|meeting in secret)/, "pray"],
  [/^(preaching|speaking for votes|crying up wonders)/, "preach"],
  [/^(crying|having the notice|reading the notice|reading the wanted)/, "proclaim"],
  [/^begging/, "beg"],
  [/^(jeering|shouting|standing against|quarrelling|at the boundary)/, "argue"],
  [/^holding the shut gate/, "watch"],
  // Shows and play.
  [/^juggling/, "juggle"],
  [/^(playing for|at .*feast.*playing)/, "lute"],
  [/^(dancing|practising the dances)/, "dance"],
  [/^(pulling on the rope)/, "tug"],
  [/^(playing|running about|at the youths)/, "play"],
  [/^(shooting at the butts|out hunting)/, "shoot"],
  [/^(drilling|practising for the tournament)/, "drill"],
  [/^(watching the (jugglers|tournament)|at the games|out to see)/, "cheer"],
  // Trades.
  [/^(working )?at the forge/, "forge"],
  [/^(sawing|planing)/, "saw"],
  [/^(splitting|felling|clearing burned timber)/, "chop"],
  [/^(mending (the|what|tools|shoes)|building|rebuilding|raising|patching|at the master's bench|making ready)/, "hammer"],
  // Not work at a bench, though a hammer may come into it.
  [/^(closing the shutters|barring the shutters|hanging|putting up)/, "lift"],
  [/^threshing/, "hoe"],
  [/^at the loom/, "weave"],
  [/^(stitching|making garlands|tearing linen|shearing|airing)/, "sew"],
  [/^at the wheel/, "pot"],
  [/^(washing)/, "wash"],
  [/^(sweeping|about the house|making the temple ready|making up beds|toiling)/, "sweep"],
  [/^baking/, "knead"],
  [/^(cooking|ladling)/, "stir"],
  [/^(copying|at their books|counting hearths)/, "write"],
  [/^(collecting|taking the toll|seeing blood money)/, "count"],
  [/^(teaching|at school)/, "read"],
  [/^(cutting ore|at work at the mine|down the mine)/, "mine"],
  // The land.
  [/^(mowing|reaping)/, "mow"],
  [/^(turning|raking|harrowing)/, "rake"],
  [/^(helping turn the hay)/, "rake"],
  [/^(sowing|feeding|scaring the birds)/, "sow"],
  [/^(gathering|binding|picking|digging the roots|searching the fields|helping their mother|helping bring the harvest)/, "gather"],
  [/^(working the fields|ploughing|breaking clods|weeding|hoeing|at work in the field)/, "hoe"],
  [/^(fishing|out fishing)/, "fish"],
  // Buying, selling and carrying.
  [/^(selling|minding the stall|getting their goods)/, "sell"],
  [/^(serving|working at the inn|going round the sick)/, "tray"],
  [/^(eating|at dinner|dining|home for a meal|at the feast|at .* feast)/, "eat"],
  [/^(drinking|with the usual company|at the tables)/, "drink"],
  [/^(loading|unloading|hauling|rolling|stacking|packing|carting dung|filling|at the boats|carrying stones|carrying earth)/, "lift"],
  [/^(seeing to the sick|nursing|in labour)/, "nurse"],
  [/^(minding the baby|out in the air with the baby|at the market with the baby|at home with little)/, "cradle"],
  // Standing guard, sitting and standing about.
  [/^(on watch|on a double watch|on an extra round|guarding|keeping (order|an eye)|standing watch|riding out on patrol|mustering)/, "watch"],
  [/^(sitting|on the old men's bench|a short rest|on a break|resting|taking their ease|at their ease|a breather|spending the evening|cooling off)/, "sit"],
  [/^(hearing|listening|following the preacher|at the moot|watching)/, "listen"],
  [/^(talking|whispering|at the well|calling (on|to)|asking after|buying|paying calls|by the high house|meeting kin)/, "talk"],
];

/** What the thing in the hand says, when the words do not. */
const BY_HOLD: Record<string, string> = { mug: "drink", bowl: "eat", balls: "juggle", lute: "lute", bell: "ring", baby: "cradle", scroll: "read", ledger: "count" };

/** The move for what someone does, or nothing. */
export function actOf(doing: string | null | undefined, hold?: string): string | undefined {
  const words = (doing ?? "").trim();
  const found = ACTS.find(([re]) => re.test(words.toLowerCase()));
  if (found) {
    // A field hand bends to the tool they were given; whoever "watches" with a torch still watches.
    if (found[1] === "fish" && hold === "net") return "net";
    if (found[1] === "tend") return hold === "book" ? "read" : "pray";
    if (found[1] === "hoe" && hold === "basket") return "gather";
    if (found[1] === "sweep" && hold === "hoe") return "hoe";
    return found[1] || undefined;
  }
  return hold ? BY_HOLD[hold] : undefined;
}

const own = (id: string): number => {
  let h = 11;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
  return (Math.imul(h ^ (h >>> 15), 2654435761) >>> 0) / 2 ** 32;
};

/** What each kind of fighter is trained to, and how many of them (the rest have the first). */
const TRAINED: Record<string, ReadonlyArray<readonly [string, number]>> = {
  guard: [["spear", 1], ["sword", 0.5], ["bow", 0.2]],
  soldier: [["spear", 1], ["sword", 0.5], ["bow", 0.2]],
  sellsword: [["sword", 1], ["spear", 0.62], ["axe", 0.47], ["bow", 0.35], ["dagger", 0.12]],
  knight: [["sword", 1]],
  adventurer: [["sword", 1], ["spear", 0.7], ["bow", 0.47], ["axe", 0.27], ["club", 0.17], ["dagger", 0.1]],
};
/** What a free fighter of a people reaches for first: half of them do. */
const FOLKWAYS: Record<string, string> = { dwarf: "axe", elf: "bow", orc: "club" };
/** How well made the arms of each are, when the game keeps no piece of their own for them (items.ts tiers). */
const ISSUED: Record<string, string> = { guard: "E", soldier: "E", sellsword: "D", knight: "C", adventurer: "D" };

const fighter = (job: string | undefined): string | undefined => Object.keys(TRAINED).find((k) => job?.toLowerCase().includes(k));

/** The weapon someone who fights for a living has made their own: the same person always the same one. Null for everyone else. */
export function armOf(id: string, job: string | undefined, species?: string): string | null {
  const kind = fighter(job);
  if (!kind) return null;
  const k = own(id);
  const ways = species && (kind === "adventurer" || kind === "sellsword") ? FOLKWAYS[species] : undefined;
  if (ways && own(`${id}:folk`) < 0.5) return ways;
  return [...TRAINED[kind]!].reverse().find(([, share]) => k < share)![0];
}

/** Words in a weapon's name that say its shape. The first that fits is taken, so "crossbow" and "pickaxe" stand before "bow" and "axe". */
const SHAPES: ReadonlyArray<readonly [RegExp, string]> = [
  [/sword|blade|sabre|saber|falchion|rapier|scimitar|cutlass/i, "sword"],
  [/dagger|knife|dirk|stiletto/i, "dagger"],
  [/lance\b/i, "lance"],
  [/spear|pike\b|halberd|glaive|trident|javelin|partisan/i, "spear"],
  [/bow\b/i, "bow"],
  [/scythe/i, "scythe"],
  [/pick/i, "pick"],
  [/hammer|mace\b|maul/i, "hammer"],
  [/axe\b|hatchet/i, "axe"],
  [/staff/i, "staff"],
  [/whip|flail/i, "whip"],
];
/** The nearest shape for a weapon whose name says nothing, by how it is fought with. */
const BY_SKILL: Record<string, string> = { one_handed: "sword", two_handed: "spear", archery: "bow", blunt: "club" };

/** The shape a weapon or tool is drawn as (N123): by what it was made after, its name, or else the skill it takes, so a kind that is added later is never without one. */
export function shapeOf(item: string): string {
  const def = parseItem(item)?.def;
  const name = def?.like ?? item.replace(/\s*[[(#].*$/, "");
  return SHAPES.find(([re]) => re.test(name))?.[1] ?? BY_SKILL[def?.weapon?.skill ?? ""] ?? "club";
}

/** A weapon or tool of someone's own: its key ("iron sword [B] (12/112) #i12"), its name if it has one, and what is worked into it. */
export interface OwnArm {
  item: string;
  name?: string | null;
  school?: string;
  power?: number;
}

/** How a piece is made (`look.make`): its tier, how worn it is, the magic in it, its name. */
export function makeOf(arm: OwnArm): NonNullable<Actor["look"]["make"]> {
  const tier = /\[(\w+)\]/.exec(arm.item)?.[1];
  const left = /\((\d+)\/(\d+)\)/.exec(arm.item);
  const metal = parseItem(arm.item)?.def.metal;
  const worn = left ? Math.round((1 - Number(left[1]) / Math.max(1, Number(left[2]))) * 4) / 4 : 0;
  return { item: arm.item.replace(/\s*[[(#].*$/, ""), ...(tier ? { tier } : {}), ...(worn > 0 ? { worn } : {}), ...(metal ? { metal } : {}), ...(arm.school ? { school: arm.school, power: arm.power ?? 1 } : {}), ...(arm.name ? { name: arm.name } : {}) };
}

/** Said of what they carry, when there is something to say: a name, or an enchantment. */
function toldOf(arm: OwnArm): string | null {
  const plain = arm.item.replace(/\s*[[(#].*$/, "");
  if (arm.name) return `carries ${arm.name}${arm.school ? `, an enchanted ${plain}` : ""}`;
  return arm.school ? `carries an enchanted ${plain}` : null;
}

/** What the last touches ask of the game: who shows themselves a mage and in which school, and each one's own weapon or tool. */
export interface Arms {
  mage?: ((id: string) => boolean) | undefined;
  school?: ((id: string) => { school: string; power: number } | null) | undefined;
  own?: ((id: string) => OwnArm | null) | undefined;
}

/**
 * The last touches to what everyone has in hand: a plain "spear" becomes the weapon its bearer owns or is trained to, whoever lives by a
 * weapon has it by them when their hands are free, and a mage has a staff. What someone's own piece is like goes with it.
 */
export function armEveryone(actors: Actor[], by: Arms, inside: boolean): void {
  for (const a of actors) {
    const l = a.look;
    if (a.kind === "player" || a.kind === "creature" || l.lying || l.cart || l.sprite !== "people/body" || a.flags.includes("dead")) continue;
    const kind = fighter(l.job);
    const has = kind || l.hold ? (by.own?.(a.id) ?? null) : null;
    const shape = has ? shapeOf(has.item) : null;
    if (!l.hold || l.hold === "spear") {
      const arm = kind && shape ? shape : armOf(a.id, l.job, l.species);
      if (l.hold === "spear") {
        if (arm) l.hold = arm;
      } else if (!inside && (!l.act || l.act === "watch" || l.act === "listen" || l.act === "talk")) {
        if (arm) l.hold = arm;
        else if (l.age !== "child" && by.mage?.(a.id)) {
          l.hold = "magestaff";
          const art = by.school?.(a.id);
          if (art) l.make = { item: "staff", school: art.school, power: art.power };
        }
      }
    }
    if (!l.hold || l.make) continue;
    if (has && shape === l.hold) {
      l.make = makeOf(has);
      const told = toldOf(has);
      if (told) a.tip = `${a.tip} · ${told}`;
    } else if (kind && l.hold === armOf(a.id, l.job, l.species)) l.make = { item: l.hold, tier: ISSUED[kind]! };
  }
}
