# N102 Land and animals (as built)

Items (from the liveness feature list): X1 animal plagues and pests; X2 domestic animals as tracked beings; X3 clearing and regrowth; X4
tired soil and fallow; X6 long climate swings; X7 wild beasts that learn; X8 mines that run out and are found; X9 hungry beasts at the door;
X10 weather in daily life; X11 night is dangerous; X12 orchards and long plantings. (X5 hunting rights was built in N97 as `forest_law`.)

Switch: `config.society.husbandry` (`HUSBANDRY=off`). State: `realm.society.husbandry` (optional, no save bump). Code: `game/husbandry/`.
Numbers: every one is a tuning knob `husbandry.*` (`HU` in `husbandry/state.ts`, read by calling), tuned to the 48-day year (about seven
weeks a year).

## How it runs

- `husbandry/day.ts` `husbandryDay`: called from `society/day.ts` after N101. Once a week (day % 7 === 0) the realm's part (`realm.ts`: the
  decade's climate, plagues carried along the roads) reads only the realm and this phase's state from before today. Then each lived place
  on its own weekday (`dueToday`, rows from `homeRows`, worked out to yesterday) runs `husbandryWeek`: plagues, beasts, clearing, fallow,
  climate, wary beasts, mines, winter, weather, night, orchards. What the realm's week carries to a place (`caught`) waits for that
  place's next week.
- Reuse: N61 outbreaks (quarantine stops a plague on the road), N60 ecology (timber and deer stocks, `taken` for the no-extinction bound;
  N60's mines, prospectors and closing), N79 soil (`landStateOf`), bands, cells and `timid`, N26G fields (`plotsOf`, the three-field
  `cropFor`), N86 weather and season characters, N97 household purses and E23's `ox`, N100 road danger (`roadsFrom`), N101 W5 burned fields
  (`scorched`), N26F beast rows (`died_by`).
- Money: a horse sale, the tavern in a wet week are purse to purse; young trees are paid out of a purse (as N97's ox). No coin is made.
- Events (`events.ts`): murrain, granary-rats, crop-blight, ox-died, foal-born, horse-sold, horse-stolen, horse-to-war, forest-cleared,
  flooded, scrub-returned, land-forced, beast-wary, beast-bold, vein-found, bad-air, wolves-at-door, beast-bite, sledding, tavern-rain,
  night-scare, planted, orchard-bore, orchard-burned. Valences in `people/memories.ts`. Heartbeats in `husbandry/heartbeats.ts` (seven
  groups). News 1–3 (a poor decade and locusts 3; nothing at 4+).
- N22: no item kills a person (a bite is a hurt; night frights and wolves take stock, dogs and food); food losses are small and capped (a
  pest at most 3 a week for two weeks); herds are not moved; N60 stocks cut by a clearing are booked as `taken`.

## Items

- **X1 plagues and pests** (`plagues.ts`). A place keeps cattle (two head a farming household). A murrain kills a fifth a week and may take
  an ox; rats get into a full granary (a household cat cuts the chance); blight after wet weeks, now and then locusts, take the crop. Two
  weeks each; the realm's week carries a murrain or blight along a road (`caught`). Shown: cattle in the field, dead ones on their sides and
  a carcass fire, rats at the granary, a brown or locust-covered field.
- **X2 domestic animals** (`animals.ts`). Named beasts with ids, by household: an ox where N97's purse bought one, a dog at farm and hunter
  homes, a cat, horses for the high-born and merchants. An ox dies of age or lamed (the purse loses `ox`, income falls: a disaster told as a
  memory); mares foal; horses are sold purse to purse, stolen (a grievance against a known thief), taken for a crown's war. Dogs halve night
  trouble and may be taken instead of stock; cats keep rats down. Shown: oxen at the plough, horses in a railed paddock, a dog at its home's
  gate, a cat on the step.
- **X3 clearing and regrowth** (`clearing.ts`). A place at a new peak clears a piece of forest (timber off N60's stock, the deer follow the
  wood); rain below cleared land upstream floods a low place; a place shrunk below seven tenths of its peak lets fields go to scrub and, over
  decades, woods (timber back). Shown: stumps and new fields at the forest edge, scrub and young birches, flood water.
- **X4 fallow** (`fallow.ts`, hook in `farm/day.ts`). Each year's course: the three fields with a third fallow (soil comes back weekly), or
  forced by a greedy lord or a hungry place (the fallow field is sown: `forcedPlot`), drawing the soil down. Five forced years running give a
  poor decade (news, a little food a week). Shown: fallow strips with sheep, none when forced.
- **X6 climate** (`climate.ts`). Each decade leans cold or warm from the seed (`leanOf`); the shoulders of the growing season lose (cold) or
  gain (warm) a little food; in a cold decade's first week of each year up to three northern warbands are pushed a cell south. Shown: snow
  patches lying into spring and from late autumn.
- **X7 beasts that learn** (`beasts.ts`). A pack that lost two of its own to people in a season grows wary (`timid`, moved a cell off); one
  that wins raids without loss grows bold; a named beast keeps grudges against its killers. Shown: tracks in rings round the traps, eyes in
  the dark for a bold band; talk "that wolf knows our snares".
- **X8 mines** (`mines.ts`). Over N60's mine: working, failing or worked out (a bust: prosperity down); a failing or closed mine's
  prospectors strike a new vein (ore refilled, mine open, a boom of some weeks); bad air lays a miner low. Shown: the mine head with spoil
  and cart, a boom's tents, a boarded-up mouth, a sickly cloud.
- **X9 hungry beasts at the door** (`winter.ts`). Winter with snow (or any winter of a cold decade): hungry wolves or bears, or a bold
  band, come to the edge: a dog or a cow taken, a little food; sometimes someone is bitten (a grudge target first), never killed. Shown:
  wolves at the village edge on snow.
- **X10 weather lived** (`weatherlife.ts`). The week's rain, snow and hot days are kept; a wet week fills the tavern (households' coppers to
  the innkeeper's purse); snow brings sledding (a child's memory, once a winter). Shown (from today's weather): crowds at the tavern door,
  at the water, children sledding round a snowy hill.
- **X11 night** (`night.ts`). A place's night danger from beasts, the dead and its roads (N100), less behind walls and lit lanes; walled
  or dangerous places shut their gates at dusk; by the danger, a night fright (stock taken, a traveller chased). Shown at night: the gate
  shut and barred, a lantern hurrying to the inn.
- **X12 orchards** (`orchards.ts`). A household with spare coin and no debt plants an orchard, vineyard or hedge (bears after six years, a
  hedge two); bearing ones add food in summer and autumn; burned when the enemy burns the fields (N101 W5) or raiders come (a memory for
  life). Shown: young trees in rows growing taller year by year, vines on stakes, a hedge, black stumps.

## Shown

- Place view: `locale.husbandry` (`husbandry/view.ts`, `view/locale.ts`, `shared/view/shapes.ts`, schema regenerated), drawn by
  `client/src/adapter/web/iso/husbandry.ts` (wired into `IsoWorld.ts`) in simple geometry, no new sprites.
- Talk: `husbandryTalkLines` in `npc/depth/facts.ts`.
- Admin: `admin/husbandry.ts` (the Society card's section and a place's rows).

## As built

All eleven items are built as above, with tests in `tests/n102.test.ts` (one or more per item, driven directly with forced knobs; not run
here, CI runs them). Left for later: X1 sets off N81 pleas and famine only through the stores it eats (no plea of its own kind); X3's floods
read road neighbours in the hills or forest as "upstream" (no river graph); X6 pushes peoples' warbands south but not N79 herds (moving a
herd between regions would break the stock books); X10 moves the crowds in the view and the purses, not the townsfolk's own schedules; X11's
empty night roads are the view's (gates and the lone lantern), travellers on the road are not yet made to hurry to an inn.

## The herd by name (2026-12-23)

Anand saw beasts that could not be picked out, that belonged to nobody, and some that looked tripped (a murrain's dead, drawn as a cow
turned on its end), with a carcass fire burning all afternoon.

- **Every beast is tracked** (`husbandry/herd.ts`). Each cow and sheep has an id, a name, an age and a household (`pl.herd`), kept in step
  with the count `pl.cattle`. What takes cattle goes through `loseCattle`, so the one that died is known. `pl.owners` names each
  household's head once a week.
- **Picking one out.** `locale.husbandry.beasts` lists the beasts drawn. Pointing at one says what it is and whose; a click sends
  `select "beast"` and the server answers with its card and a way to its owner.
- **The dead** lie flat on their side (a picture of their own) for two days. They are burned after dark; by day the pit is ashes.
- **Camp fires** (`fireWanted` in `view/frame.ts`, sent as `ambience.fires`) burn in the dark, in winter and snow, and at meal times.
- **Beasts that come with someone** (`husbandry/mounts.ts`, sent as `locale.mounts` and an actor's `look.beasts`): horses ridden, drawing
  carts, at a rail or in the inn's yard, a lord's hounds, and wolves at the edge. The id is made of the owner's, so a rider keeps the
  same horse until it is old. Nothing is stored: such a horse is not yet bought, lost or killed.
