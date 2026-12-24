/**
 * What someone is seen to do (`look.act`), for engines that move a whole body: one word for the move, read from the words the game already
 * has for it ("at the forge", "washing linen"). Nothing for those who only stand about or go somewhere. And which weapon someone who carries
 * one has made their own. Both only change what is drawn.
 */
import type { Actor } from "@garden-of-eden/shared/view";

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
  [/^(mending (the|what|tools|shoes)|building|rebuilding|raising|patching|threshing|closing the shutters|barring the shutters|hanging|putting up|at the master's bench|making ready)/, "hammer"],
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
  [/^(selling|minding the stall|getting their goods|buying all)/, "sell"],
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
  sellsword: [["sword", 1], ["bow", 0.35], ["dagger", 0.12]],
  knight: [["sword", 1]],
  adventurer: [["sword", 1], ["bow", 0.35], ["dagger", 0.12]],
};

/** The weapon someone who fights for a living has made their own: the same person always the same one. Null for everyone else. */
export function armOf(id: string, job: string | undefined): string | null {
  const kind = Object.keys(TRAINED).find((k) => job?.toLowerCase().includes(k));
  if (!kind) return null;
  const k = own(id);
  return [...TRAINED[kind]!].reverse().find(([, share]) => k < share)![0];
}

/**
 * The last touches to what everyone has in hand: a plain "spear" becomes the weapon its bearer is trained to, whoever lives by a weapon has
 * it by them when their hands are free, and a mage has a staff.
 */
export function armEveryone(actors: Actor[], mage: ((id: string) => boolean) | undefined, inside: boolean): void {
  for (const a of actors) {
    const l = a.look;
    if (a.kind === "player" || a.kind === "creature" || l.lying || l.cart || l.sprite !== "people/body" || a.flags.includes("dead")) continue;
    if (l.hold && l.hold !== "spear") continue;
    const arm = armOf(a.id, l.job);
    if (l.hold === "spear") {
      if (arm) l.hold = arm;
    } else if (!inside && (!l.act || l.act === "watch" || l.act === "listen" || l.act === "talk")) {
      if (arm) l.hold = arm;
      else if (l.age !== "child" && mage?.(a.id)) l.hold = "magestaff";
    }
  }
}
