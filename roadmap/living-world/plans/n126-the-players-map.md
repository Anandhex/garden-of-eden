# N126: a map that fills in (2026-12-23)

Asked for: the player needs a map of their own, to see what is around and whether they have visited it, and someone on good terms with them should be able to give them a map of the local area to explore by.

**What is kept** (`game/road/chart.ts`, on `player.map` beside N27's places off the road). The country is cut in cells of 32 tiles. Those in sight as the player walks are marked as seen, further by day and on open ground than at night or in the woods; the road beside a coach or a fast journey is seen too. Standing at a place marks it visited, with the day. Inside a settlement, woods, a camp or a mine, its whole ground is seen.

**Four ways of knowing a place.** Visited; seen from a way off, or passed; on a map they hold; heard of. Each is drawn differently and says so in words when pointed at.

**A map from a friend.** A favour, `draw_map`, asked for in talk or by the "Ask for a map" button. A stranger or an acquaintance won't. A friend draws the country within 1,600 tiles, a close friend within 2,600, and one whose work takes them out (a hunter, a carter, a guard) half as far again. It is a sketch and not a survey: the nearest three of each kind of place, six from a close friend, who also puts in the hidden ones and the lairs and ruins. It shows the roads and the settlements too. A friend is owed a favour for it; a close friend wants nothing. A map bought at an inn or a market (N27) goes on the same map.

**Shown** (`view/known/chart.ts`, `client/src/adapter/web/chart.ts`). A small map in the corner of the view, and a full one on **M**, the Map button or a click, with zoom, drag and a legend. Seen country is in full colour, country only on a held map is pale, the rest is bare parchment. Known towns off the edge have an arrow at it. The Map tab lists what is round about and not visited yet, nearest first, then where they have been. A player who has lost their bearings gets a ring and not an arrow. Only what the player knows is sent to the browser.

**Not done.** Notes of the player's own on the map, and giving or selling a map on.
