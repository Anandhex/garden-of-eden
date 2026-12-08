[← Plans](README.md) · [Stage 5: N72](../stage-5-power-and-conflict.md#n72-a-director-for-twenty-thousand)

# N72 plan: A director for twenty thousand

**In one line:** the realm director and the nightly chronicle grow with the world: pushes are budgeted **per kingdom and per place** from their people, a place that has been quiet for days is pushed first, a dozen new kinds of push give the world more to do than found gangs and send grain, the chronicle runs for **every kingdom** each night (Claude Haiku through Hermes, one cheap call each), and all three directors (this one, the chronicle and the master from the steering thread) read and write one day's log so they build on each other instead of doubling up.

**Asked for by the user (2026-12-08):** "the realm director and nightly chronicle 3 for 20000 NPC is very less right because the world will be boring."

**Read first:** [plans README](README.md) sections 2, 4, 19, 21, 22, 23, 24. Builds on N13.8 (the realm director), N12 (the chronicle), N19 (call budgets), N20 (liveness, the drama manager), N42 (the job market), N69 (offices). Works beside the **master** (the steering thread of 2026-12-08: a daily Haiku call that nudges named NPCs anywhere in the realm with a goal, whisper, feeling, memory, rumour, feud or friendship, or a call-over). Feeds [N73](n73-members-with-real-jobs.md) (guild heads act on pushes) and [N74](n74-faith-and-laws-that-matter.md) (faith pushes).

## What exists, and why it feels empty

- **Realm director** (`game/realm/director.ts`, `directorDay`, called from `realm/day.ts`). Every morning it scores candidates for every live place, then takes at most `PUSHES_PER_DAY = 3` for the **whole realm**, skips each with chance 0.35, touches a target once, founds at most `FOUNDINGS_PER_DAY = 1` faction, never past `MAX_FACTIONS = 24`, and won't repeat a kind at a place for `COOLDOWN_DAYS = 10` (20 for foundings). All code; the model only renames a new faction (`nameFaction`).
  - With three human kingdoms plus the other peoples' and some 20,000 people, three pushes a day means a given village is pushed about once a season. Most candidates are crises (hunger, raids, taxes, war), so a place that is doing fine is never pushed at all.
  - It has ten kinds: `found_gang`, `found_rebels`, `found_guild` (adventurers, merchants), `found_association` (farmers), `treaty` (defence, trade), `caravan`, `bounty` (pack, dungeon), `tribute`, `service`.
  - **Few adventurers:** the adventurers' guild push needs a town or city, a dungeon at 60+ or a pack at 70% of its cap, no adventurers within 2 days and no failed charter. It scores a flat 5, so caravans (7), gangs (6+), pacts (6) and war service (6) win the three slots first. When it does fire it adds the founder and two members, and N42 parties are formed from **figures** only (`market/day.ts formParties`), so townsfolk with the adventurer job never take a job.
- **Nightly chronicle** (`director/chronicle.ts`, `runChronicle`, run from `town.ts` for the **player's town only**). It takes the day's top `EVENTS_PER_NIGHT = 4` events of importance ≥ 5 in that town, one model call each with four tools (news, lore, quest, trait shift), and accepts at most `config.directorMaxPerNight = 3`. Everything that happens in the rest of the realm becomes realm news (`realmNews`) in code's own words and is never chronicled.
- **Drama manager** (`game/stories/drama.ts`): at the player's place only, once every 3 days at most, speeds up the grudge nearest to revenge. Off unless `DRAMA=on`.
- **The master** (being built in the steering thread): a daily Haiku call that picks NPCs anywhere and nudges them. It works on **people**; the director works on **places and factions**. Neither knows what the other did today.

## Decisions

1. **Budgets come from people, per kingdom.** Each kingdom gets `1 + floor(people / PEOPLE_PER_PUSH)` pushes a day (`PEOPLE_PER_PUSH = 1500`; counted from `s.population` of its live places, rows and counts alike). With about 20,000 people that is about 15–17 a day across the realm instead of 3. A place takes at most one push a day, and a kingdom's budget can't be spent in another kingdom, so one crisis-heavy kingdom no longer takes every slot. The numbers are `config.director.peoplePerPush` and `config.director.perPlaceDaily` (env `DIRECTOR_PEOPLE_PER_PUSH`), so a test realm of 3,000 people still gets 2–3 pushes.
2. **Heavy pushes keep realm-wide caps; light ones don't.** Two classes, by kind:
   - *Heavy* (they can start fights): `found_gang`, `found_rebels`, `tribute`, `service`, and the new `muster` and `rivalry`. They keep a realm cap (`HEAVY_PER_DAY = 2`) and a per-kingdom cap of one a day. This is the N56 lesson (curfew grievances at 4% a day made every place rise and wars follow): more pushes must not mean more bloodshed.
   - *Light* (everything else): only the kingdom budget and the per-place limit.
   - `MAX_FACTIONS` becomes `2 + live towns and cities × 2` (about 24 today at three kingdoms, more as N63 adds places). Foundings: one a day per kingdom.
3. **Quiet places come first.** Every candidate's score gets `+ quiet(place)`: 0 for a place with news of importance ≥ 3 in the last 2 days, rising by 0.5 a day to +4 at 10 quiet days (from N20's `stories/liveness.ts`, per place, not only near the player). The flat 35% skip goes. Instead each place draws once from its candidates by weight, so the same pressure doesn't always win.
4. **Cooldowns by kind.** Crises repeat sooner, foundings later: `caravan` and `alms` 4 days, `bounty` and `post_jobs` 5, treaties 15, foundings 20, `festival` a season. They live in a table beside the kinds, not as one constant.
5. **More kinds of push** (each a rule in code with a reason, a cooldown and its news, like today's). They go in `game/realm/director/`, one file per family, so `director.ts` stops growing:
   - `post_jobs`: a place with a need (`needsOf`) and no open job for it puts one on its board (N42 `post`). Most of the adventurers' work comes from here, not only from bounties.
   - `open_branch`: a guild opens a hall in a town within 2 days that needs its trade (adventurers near danger, merchants on a trade road, healers in an outbreak). The fix for "few adventurers" is mostly this plus N73's rosters.
   - `hire_hands`: someone with coin and work (a merchant before a caravan, a farm at harvest, a head with a building project) takes on idle labourers for wages, through `handsFrom` and the ledger (N73 decision 4).
   - `festival`: a prosperous place that has been quiet holds a feast or contest day (N41), where people meet, court, quarrel and gamble.
   - `match`: two families of standing in a place arrange a marriage (N45's rules decide if it goes ahead).
   - `muster` (heavy): after crime or a raid, the captain of the watch calls up more guards and puts them on the troubled streets (N73 decision 5).
   - `rivalry` (heavy): two guilds of one trade within a day of each other undercut each other, then merge, split or feud (N69's prestige and books).
   - `mission`, `alms`, `pilgrimage`: a faith sends a preacher, feeds the hungry from its coffer, or leads a pilgrimage at its festival ([N74](n74-faith-and-laws-that-matter.md) decision 5).
   - `found_guild` for adventurers is rescored: `4 + danger / 25 + unclaimed jobs on nearby boards`, villages count (the hall goes to the nearest town), and the founding fills a roster, not two members (N73 decision 6).
6. **The chronicle runs per kingdom.** A new call kind `region-chronicle` (§19): once a night, one call per kingdom, over that kingdom's realm news of the day (the top 8 by importance, with their causes from N20). Its tools are the chronicle's, aimed at places: `add_news` (heard in that kingdom's places, through N33 tellers, not everywhere at once), `add_lore` (N68's history), `propose_job` (a job on a named place's board, validated like `validateQuest`: real giver, real target, tier within the place's reach), and `propose_trait_shift` (named figures and rows only). The player's town keeps its own chronicle, now with `EVENTS_PER_NIGHT = 4 + talkers / 8` (at most 12) and an accept cap of three quarters of that. Everything stays N12's rule: code chooses, the model words it and proposes, the validator decides.
7. **Cost.** At Haiku 5.5 prices (input $0.10 and output $0.50 per million tokens under 100K, checked on the Claude pricing page on 2026-12-08), a region call of about 3,600 input tokens (including Hermes's own 1,100) and 400 out costs about $0.0006. Six kingdoms plus up to 12 town calls is about $0.01 a game day, under $0.50 a 48-day year. The limit is time, not money: at about 2 s a call through Hermes, a night is 20–40 s of background work, which is why these calls stay in the background queue and are shed (never retried) when the queue is long. The local model stays the default; with `DIRECTOR=off` no call is made and the code director still runs at full budget.
8. **One day's log for all three directors.** `realm.directorDay` (cleared each morning) holds today's pushes, the master's nudges and the chronicles' accepted proposals, each with its target and why. The order in a day is fixed:
   - morning: the code director pushes places and factions;
   - day: the master reads the morning's pushes and picks the **people** they touch (the founder of the new guild, the hands hired, the town that was raided) and nudges them, so a push gets a human face;
   - night: the chronicles read both and word what came of them.
   The master doesn't make its own place-level pushes and the director doesn't nudge people. A target pushed today is off the master's list for anything but follow-ups. Admin shows all three in one "Directors" table per day (decision 9).
9. **Admin.** The Realm card gets a "Directors" section: today's budget per kingdom, used and left, each push with its kind, place, score parts and why, and the quiet-days list (places longest without news). A `director-busy` bound (N22) checks that over a year at least 80% of live places were pushed at least once a season, and that heavy pushes stay under their caps.

## Data shapes

```ts
// config.ts
director: { on: boolean; maxPerNight: number; peoplePerPush: number; perPlaceDaily: number; heavyPerDay: number }

// realm/types.ts: realm.directorDay (optional, cleared each morning)
interface DirectorDayLog { day: number; pushes: DirectorPush[]; nudges: Array<{ who: string; kind: string; why: string }>; chronicled: Array<{ kingdom: string | null; kind: string; ok: boolean }> }

// game/realm/director/kinds.ts
interface PushKind { id: string; heavy: boolean; cooldown: number; candidates(realm: Realm, s: Settlement, day: number, rng: Rng): Candidate[] }
```

No schema bump: everything is on the realm and optional.

## Steps

### Step 1: budgets, quiet places, cooldown table
- Split `director.ts` into `director/` (kinds, budget, day). Per-kingdom budget, per-place limit, heavy caps, quiet score, cooldown table, scaled `MAX_FACTIONS`.
- Done when: seed 1 over 48 days pushes 12–20 a day; every live place is pushed within 20 days; the n25.5 death rate and war count are within the nightly bounds; `tests/n72.test.ts`.

### Step 2: new light pushes
- `post_jobs`, `open_branch`, `hire_hands`, `festival`, `match`, then the adventurers' founding rescore. Each with its news and a test that it fires where it should and nowhere else.
- Done when: a seed with a dungeon at 70 near a village gets an adventurers' hall in its town within a season, and N42 jobs are claimed there.

### Step 3: heavy pushes
- `muster` and `rivalry`, behind their caps, after N73 step 2 (they need the watch roster and guild books).

### Step 4: chronicles per kingdom
- `region-chronicle` call kind, budget and fallback, validators for `propose_job`, news through N33 tellers. Town chronicle scaled.
- Done when: with a fake provider, every kingdom gets a call a night and bad names are rejected; with `DIRECTOR=off`, no calls and the same realm hash as before.

### Step 5: one log with the master
- `realm.directorDay`; the master reads the morning's pushes (agreed with the steering thread, which owns the master's code); the admin "Directors" table; the `director-busy` bound.

## Done when

| Check | How |
|---|---|
| pushes grow with people, and a place gets at most one a day | n72 test on two realm sizes |
| quiet places are pushed first | n72 test: a place 10 days quiet beats a busier one with the same need |
| more pushes don't spiral | nightly bounds (death rate, wars, risings, `food-band`) unchanged within noise on 10 seeds |
| every kingdom is chronicled each night, within budget | fake-provider test; call log by kind |
| the master, the director and the chronicles don't double up | admin shows one log; test that a pushed target isn't nudged for an unrelated reason the same day |
