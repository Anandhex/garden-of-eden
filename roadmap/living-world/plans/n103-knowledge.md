# N103 Knowledge and the wider world (as built)

Items (from the liveness feature list): K1 reading and schools; K2 books and libraries; K3 know-how that spreads; K4 guild secrets; K5
dialects and customs that drift; K6 days of remembrance; K7 patrons and their art; K8 healing knowledge; K9 games and pastimes that change;
K10 lucky and unlucky days; K11 learning tongues; F8 childhood; E8 apprentices, journeymen and masterpieces; R5 rivers and boats; R6
messengers and letters; R8 what people know of the world; R9 criers and notices.

Switch: `config.society.learning` (`LEARNING=off`). State: `realm.society.learning` (optional, no save bump). Code: `game/learning/`.
Numbers: every one is a tuning knob `learning.*` (`LEARN` in `learning/state.ts`; K10's two in `learning/luck.ts`), read by calling.
A person's reading (K1) and tongues (K11) are on their row's traits (`letters`, `tongues`: `people/traits.ts` `lettersOf`, `tonguesOf`;
kept through `fullTraitsOf` rewrites in `people/drift.ts`).

## How it runs

- `learning/day.ts` `learningDay`: called from `society/day.ts` after N102. Once a week (day % 7 === 0) the realm's part (`realm.ts`:
  know-how and crazes carried along the roads as `caught` / `caughtCraze` on the neighbour) reads only the realm and this phase's state.
  Then each lived place on its own weekday (`dueToday`, rows from `homeRows`) runs `learningWeek`: schools, books, ways, secrets, customs,
  remembrance, patrons, healers, crazes, tongues, childhood, apprentices, letters, the world known, notices, boats. What another place
  carries to a place (a stolen secret, a journeyman's way) is written as `caught` with today's day and taken up only on a later week.
- K10 is asked by `road/journeys.ts` `launch` (`staysForOmen`), kept apart from the rest so the road imports only the culture and dice.
- Money: book sales, patrons' works, healers' and quacks' fees, a map bought by the player are purse to purse (N97 household purses, a
  religious house's coin); a lord's patronage is sunk from their purse (`sink`). No coin is made.
- Events (`events.ts`): left-school, book-copied, book-bought, books-burned, new-way, way-taken-up, way-scorned, secret-caught,
  secret-stolen, ways-mocked, remembrance, patron-work, healer-sought, quack-harm, craze, tongue-learned, childhood-friends,
  childhood-enemies, apprentice-beaten, journeyman, masterpiece, masterpiece-failed, letter-written, letter-opened, letter-read-aloud,
  map-drawn, notice-cried, notice-read, boat-sunk, boat-robbed. Valences in `people/memories.ts`. Heartbeats in `learning/heartbeats.ts`
  (one group per item; K10 reads the `omen_stayed` stat). News 1–2 only.
- N22: nothing kills (a quack lays a patient low, a sunk boat's crew swim ashore); good healers only nurse (N61 `nursed`: fewer deaths);
  no N46 secret is made (an opened letter is only read; a guild secret is a way, not a secret record); grievances only from a caught
  apprentice and a hard master's beating (weight 0.2, rare); rivalries only from two patrons in a year.

## Items

- **K1 reading and schools** (`schools.ts`). Reading by class (worked out from the id, stored once schooled). A religious house (N99 H2
  `pupils`), a temple or a guild hall keeps a school: the high-born, clergy and merchants' children go, commons as far as there is room;
  leaving at twelve they read (and the better-born write). Readers now and then rise in skill (accounts). Shown: a schoolroom with
  children at benches and the master; a reader reading the notice aloud to a ring of listeners.
- **K2 books and libraries** (`books.ts`). The house's reading members copy books (at least the house's own count), carrying the place's
  legends; a forbidden book now and then (burned where its school is banned, N51); sold to reading households; half lost in a sack or a
  fire. Shown: shelves of chained books, monks at desks; blackened shelves after a burning.
- **K3 know-how** (`ways.ts`). Six ways (heavy plough, treadle loom, crossbow, medicine, overshot wheel, hot kiln) hit on by the best hand's
  skill; carried along roads and by journeymen; taken up or scorned. Plough and mill add food in the growing season, loom and kiln to
  prosperity, medicine to healers. Shown: the new plough in the field, a loom at the market, a mill wheel, a kiln; folk gathered round
  (or turned away); NPCs boast or scorn.
- **K4 guild secrets** (`secrets.ts`). A way found where a guild has a hall is kept secret (no road spread). An apprentice or spy tries to
  slip off: caught (grievance with the master) or away (the neighbour gets it, the place loses a point of prosperity). Shown: a barred
  workshop door, an apprentice with a lantern slipping out at night (and the one who catches them).
- **K5 customs** (`customs.ts`). Drift grows with distance from the crown's seat, eased by incomers; dress colour shifts by drift; places
  mock neighbours of other ways ("those hill folk"). Shown: the place's own dress colour on its folk in the view; NPC jokes.
- **K6 remembrance** (`remembrance.ts`). The founding and the biggest legends of the place (N68) are its great days; on the week of one,
  candles at the memorial stone and the eldest retells it. Shown: a stone ringed with candles and a gathering.
- **K7 patrons** (`patrons.ts`). The lord (sunk) or a rich household (to the maker's purse) pays for a statue, painted wall, song or book;
  renown (N69); two patrons in a year become rivals (N90). Shown: a statue on a plinth, a painted wall, a bard with a lute.
- **K8 healers** (`healers.ts`). Method by trade and hand (herbs, prayer, surgery, quackery); the best nurses an outbreak (N61); a good
  name draws a queue from worse neighbours; fees; quacks harm (never kill). Shown: a healer's sign, a queue, herb beds.
- **K9 crazes** (`crazes.ts`). A game (N41 catalog), song or dance becomes the craze at a feast (N87), spreads by road, fades. Shown: a ring
  round two players at the fair, or a ring of dancers.
- **K10 unlucky days** (`luck.ts`). Each culture's black day; ordinary parties mostly will not set out (`launch` returns none). Shown: folk
  sitting at the gate with their bundles under a crow; "I'm not setting foot on the road today".
- **K11 tongues** (`tongues.ts`). Traders, priests, clerks learn the tongue of a neighbouring people (on the row); interpreters; no one to
  speak it slows trade (prosperity). Shown: an interpreter between a foreign trader and a stallholder.
- **F8 childhood** (`childhood.ts`). Play by class, chores (water, geese) for common children, school, apprenticed; playmates' feelings
  (N37 `adjustRel`) kept into grown life (P5 friendships come from them). Shown: children playing with a ball, carrying buckets from the
  well, minding geese.
- **E8 apprentices** (`apprentices.ts`). Pairs from `master_id` tracked with a 5–7 year term; good masters teach (skill), hard ones beat
  (grievance); journeymen carry their master's way to a neighbour; masterpiece judged by the guild (skill, renown) or failed (a year more).
  Shown: apprentices at the master's bench; a golden masterpiece on a stand by the hall.
- **R6 letters** (`letters.ts`). Crown riders on a law or war; writers send letters to kin elsewhere through follow/letters.ts's post (real
  carriers); a waiting letter may be opened by a spy (read only); a letter for someone who can't read is read aloud. Letters for NPCs are
  marked read so the post is pruned. Shown: a rider galloping in; a letter read aloud on a doorstep.
- **R8 the world known** (`world.ts`). Known places: neighbours, places news came from (`realm.heard`), journeys' paths; capped. Mapmakers
  in towns (a clerk or scholar) with a map that may be wrong; `buyMap` teaches the player the map's places (`place:<id>`, "read"). Shown:
  the mapmaker's stall with a map; NPCs who never heard of a far town.
- **R9 notices** (`notices.ts`). The board: crown laws (N101 `criedAt`), wanted outlaws (N100), feast days, the place's big news; the crier
  rings his bell; readers read it out. Shown: the crier with a bell; the notice board with papers and a crowd round a reader.
- **R5 boats** (`boats.ts`). Coast, marsh or river places (a ford or ferry on their roads) run fishing boats (food), trading boats at a
  town's quay (prosperity), a ferry where unbridged; a storm may sink a boat (crew safe); river pirates rob one (more with outlaws near).
  Shown: fishing boats with sails out on the water by day and drawn up by night, trading boats with cargo at the quay, a ferry on its rope.

## Shown

`locale.learning` (`learning/view.ts`, `shared/view/shapes.ts`, schema regenerated) drawn by `client/.../iso/learning.ts` (simple boxes,
cylinders and spheres, no new sprites); NPC talk lines (`learningTalkLines` in `npc/depth/facts.ts`); admin section `admin/learning.ts`.

## As built

All seventeen items are built. Not wired: `buyMap` (R8) has no player command yet (it is a tested function ready for a shop or talk
action); K10 delays journeys only (weddings and battles do not yet ask `blackDay`); R6's riders are shown and counted but are not
journeys of their own. Tests: `tests/n103.test.ts` (not run here; CI runs them).
