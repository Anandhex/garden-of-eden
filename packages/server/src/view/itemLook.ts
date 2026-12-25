/**
 * What a thing in the player's pack is, for clients that draw it (the 3D game's inventory): its bare name, its kind, its tier and how
 * whole it is, read from its key. Only for drawing: the row's text and buttons say what can be done with it.
 */
import type { RowItem } from "@garden-of-eden/shared/view";
import { type ItemDef, parseItem } from "../game/items.js";

const KINDS: Array<[RegExp, RowItem["kind"]]> = [
  [/^(ale|birch sap)$/, "drink"],
  [/salve/, "medicine"],
  [/lantern|lamp oil/, "light"],
  [/bread|stew|eggs|turnips|meat|venison|berries|acorns|nuts|carp|eel|herring|pike|salmon|trout|chanterelles|mushroom|puffball|haws|sloes|root$|kale|samphire/, "food"],
  [/pelt|hide|skin|wool|silk|feather|scale|mane|blubber|horn|antler|tusk/, "hide"],
  [/ ore$|coal|stone|clay|sand|salt|gem|gold/, "ore"],
];

function kindOf(name: string, def: ItemDef | undefined): RowItem["kind"] {
  if (def?.weapon) return "weapon";
  if (def?.armor !== undefined) return "armor";
  if (def?.clothes) return "clothes";
  for (const [re, kind] of KINDS) if (re.test(name)) return kind;
  // What is left of the cheap things that grow is herbs and leaves.
  return def?.heal || (def && /herb|leaf|sage|mint|thyme|moss|bark|nettles|flower|yarrow|comfrey|hemlock|mandrake|garlic|cress|foxglove|chamomile|feverfew|heather|kelp|reeds|sorrel|parsley|dandelion|mistletoe|agaric|death cap/.test(name)) ? "herb" : "other";
}

export function itemOf(key: string, enchant?: string): RowItem {
  const i = parseItem(key);
  if (!i) return { name: key.replace(/\s*[[(#].*$/, "").replace(/_/g, " "), kind: "other", ...(enchant ? { enchant } : {}) };
  return {
    name: i.name,
    kind: kindOf(i.name, i.def),
    tier: i.tier,
    ...(i.def.like ? { like: i.def.like } : {}),
    ...(i.maxDurability && i.durability !== undefined ? { whole: Math.round((i.durability / i.maxDurability) * 100) / 100 } : {}),
    ...(enchant ? { enchant } : {}),
  };
}
