/**
 * The kinds of activity in a day and the places in and around a settlement, kept in a module with no imports: schemas built when a module
 * loads (npc/personaSchema.ts) read them even inside an import cycle. game/schedule.ts re-exports them.
 */
export const ACTIVITIES = ["work", "eat", "socialise", "sleep", "travel"] as const;
export type Activity = (typeof ACTIVITIES)[number];

/**
 * Places in and around any settlement. "home" is each NPC's own home: nobody else is there.
 * The first five are in the village; the rest are out in its localities (N15): the
 * road out, the camp of a gang off it, the mouth of a dungeon at its end and the woods
 * to the east. Each locality is its own map (web/sites.ts).
 */
export const PLACES = ["forge", "inn", "square", "gate", "camp", "home", "road", "woods", "mine"] as const;
export type PlaceId = (typeof PLACES)[number];
