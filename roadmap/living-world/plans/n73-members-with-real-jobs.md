[← Plans](README.md) · [Stage 5: N73](../stage-5-power-and-conflict.md#n73-members-with-real-jobs)

# N73 plan: Members with real jobs

**In one line:** belonging to a guild or faction stops being a label on a townsperson whose trade happens to fit; every member holds a **role** with a **duty** their day actually runs (a guard keeps a named street or gate, an adventurer takes jobs at their grade, a guild master takes the hard jobs, recruits, keeps the books and meets people), and the work a guild needs but doesn't want as members (carrying, hauling, harvest hands, caravan guards) is done by **hired hands** on a wage, who are employees, not members.

**Asked for by the user (2026-12-08):** "why each guild has townsfolk as part of them, they should be proper members with proper tasks assigned: a guard needs to guard a particular street, adventurers' guild members need to pick up quests depending on their level, the guild master needs to take difficult quests or get more members and manage finance, meet up people … and same for traders: why do they need townsfolk as part of them, they should hire people to do carrying work."

**Read first:** [plans README](README.md) sections 2, 17, 21, 24. Builds on N69 (posts, recruiting, dues, books), N42 (the job market, grades, parties), N26H (districts and gate posts), N26 (caravans), N47 (the thieves' guild), N51 (mages' guilds), N61 (nursing), N40 (careers). Uses [N72](n72-a-director-for-twenty-thousand.md)'s pushes (`hire_hands`, `open_branch`, `muster`).

**The tracking rule holds throughout** (§21, Anand 2026-12-01): every member and every hand is a real row or figure. A new figure comes from `fromCrowd`; hands and members who stay rows come from `crowdHands` (realm day) or `handsFrom` (place day); never `makeFigure`. With nobody to hire, the work is done short-handed or not at all.

## What exists

- **Membership** (`office/members.ts`, `office/recruit.ts`): a faction's members are figures in `fac.members` plus rows with `people.faction` set, counted into `fac.rows`. Rows are sworn by `recruitRows` when their **job** is on the trade's list (`TRADE_JOBS`: merchants take merchants and stallholders, thieves take beggars, labourers and porters, healers take priests and acolytes). Being sworn changes nothing in the row's day: it pays `ROW_DUES` and counts toward the minimum and prestige. That is the "townsfolk as members" the user sees on the admin page (`admin/person.ts`: "n named, m townsfolk").
- **Faiths** count their whole flock as rows (`office/day.ts`: "a church is as big as its flock"), so an order shows thousands of "townsfolk members".
- **Posts** (`office/posts.ts`): each place and faction has a head and a few officers (treasurer, captain of the watch, warden…), each changing one number. Below the officers nobody has a duty.
- **Guards**: rows with job `guard` work at `zone:gate`. The district gates of N26H are posts with a rota computed from the day and hour (`town/access.ts onDuty`); nobody keeps a street.
- **Adventurers**: N42 parties are formed in the realm day from **figures** only (`formParties`); rows with the adventurer job, sworn or not, never take a job. The guild master is the faction leader and does nothing a member doesn't.
- **Caravans** (`road/trips/caravan.ts`) already take a real merchant, 1–2 porters or labourers and 0–3 guards from the place's rows, but nobody hires or pays them.

## Decisions

1. **Two kinds of tie: member and hired.** A new `roles` table holds every duty anyone has for an institution: `person` (row or figure id), `inst` (`f:<faction>` or `s:<place>`), `role`, `tie` (`member` | `hired`), `beat` (where: a district, a gate post, a road, a job id, a temple), `wage` (copper a day, paid through the ledger), `since`, `until` (null for members; the contract's end for hands), `by` (who appointed or hired them). `people.faction` stays as the row's one sworn faction (so N69 and the old tests keep working), but a faction's **members are those with a member role**; `fac.rows` counts them, not everyone whose job fits.
2. **A roster per faction kind and trade, as data.** `data/roles/rosters.json` says what roles each kind of faction has, how many by its size and wealth, and what each role does. A faction's **openings** are its roster minus its holders. Recruiting (N69's drive) now fills openings: no opening, no recruiting, so a guild stops absorbing every stallholder in town. The N69 "do they accept" scoring (offer, leader regard, what they'd leave) is kept as is.
3. **Migration of today's members** (one-off, in the save loader): a sworn row whose job fits a roster role gets that role (a merchant becomes a `master` of the merchants' guild, an adventurer a `member` at their grade); a sworn row whose job fits nothing (a porter in the merchants' guild) keeps no role and is unsworn, and may be hired back as a hand. Faiths keep the user's ruling of 2026-11-24 (believers count toward a faith's size; no trade minimum for faiths): the flock is still the faith's size and is listed as its flock, while its roles (the clergy) are listed as its members ([N74](n74-faith-and-laws-that-matter.md) decision 3).
4. **Hired hands are employees.** `hire(employer, inst, role, n, days, wage)` picks rows through `handsFrom`/`crowdHands` by job, strength and the employer's past trust in them (a hand who did well is asked first), writes `hired` roles with an `until`, and pays the wage each day from the employer's purse or the faction's coffer with `transfer` (§24: no coin made). Unpaid hands quit and bear a grievance (N37). Hands are not members: they pay no dues, aren't counted for the minimum and don't share the guild's prestige.
5. **The watch keeps named streets.** The place's guards (crown or place, under its captain of the watch post) each get a **beat**: a gate post (N26H's posts), a district patrol (one per district, more in poor, crowded or crime-heavy ones: N47 dens, N71 squalor, recent thefts), the market, the night watch, or the barracks reserve. The captain reassigns weekly and after trouble (N72's `muster` puts the reserve on the troubled streets).
   - The rota at a gate reads the beat (`onDuty` picks among that post's guards by watch), not `(k * 3 + watch + day) % guards`.
   - A guard's day walks their beat (crowd target `beat:<district>`), so the player sees the same guard on the same street, and their name and beat are on their card ("keeps Tanners' Row, the day watch").
   - Effects are one number each, as N69 does: theft and street robbery in a district are cut by its coverage; a beat with nobody on it is where thieves work. The thieves' guild gets beats too (decision 7), so the two meet on the same streets.
   - Short of guards, the captain hires sellswords or labourers as watchmen for a season (decision 4).
6. **Adventurers' guilds work by grade.**
   - Every member, figure or row, has an N42 grade (the grade record already reads rows). Parties form from members **and** rows with the adventurer, hunter or sellsword job, in the place's own day for rows (so lazy places are caught up first, as `recruitRows` does), in the realm day for figures. They claim jobs from their hall's board with today's `scoreJob` (danger against strength, coin, grade, nerve, road).
   - **Roster:** a guild master, a treasurer, a quartermaster (sells and lends gear), a warden (recruits) and members by grade. Openings grow with unclaimed jobs on nearby boards: work that nobody takes is the signal to recruit.
   - **Founding** (N72 decision 5) seats the master and opens the roster, so the warden fills it over the next season from rows with the right jobs and, through N40 careers, from brave young rows who take up the adventurer job when the guild is hiring. A new guild has 6–12 members by the end of its first season, not 3.
7. **Every head has an agenda.** Each day a faction's head picks one thing to do, scored in code from the faction's state (N38 style, with the parts logged):
   - **take the hard job**: the hardest open job no party of theirs could take, alone or with their best party (adventurers, hunters, mages);
   - **recruit**: go after an opening themselves, which is likelier to land than the warden's drive;
   - **books**: set dues and wages, pay out shares, buy or repair a hall, or cut costs when the coffer runs low (N69 books);
   - **meet**: see another head (a place's head, a guild master, a temple's priest, a captain) and agree something: a standing cull contract, escorts for a merchant's caravans, an arms order for the watch, a price; written as N42 jobs or treaties, with an event both sides remember;
   - **discipline**: put out a member who failed or stole (N42 expulsion), or promote one (grades, posts).
   The head's choice is an event of importance 3, so the master and the chronicles (N72) can pick it up and give it words.
8. **Rosters by kind** (first cut; numbers in the data file):

   | Faction | Members (roles) | Hired hands |
   |---|---|---|
   | Watch (place) | captain, sergeants, guards with beats | sellswords, watchmen for a season |
   | Adventurers | master, treasurer, quartermaster, warden, members by grade | porters for delves, guides |
   | Merchants | master, merchants, factors (run a branch) | porters, carters, caravan guards, clerks |
   | Smiths and crafts | master smiths, journeymen, apprentices (the row's `apprentice` job tied to a master) | charcoal burners, ore carriers |
   | Farmers' association | farmers, a granary keeper | harvest hands, threshers |
   | Healers | physicians and priest-healers, each with a district or an outbreak (N61 `nursed`) | nurses in an outbreak |
   | Hunters | hunters, each with a territory (N26F) | beaters, skinners |
   | Thieves | master, fences, cutpurses and lookouts with district beats | (none) |
   | Mages (N51) | ranks as now; teachers, court and hired mages | (none) |
   | Orders and cults ([N74](n74-faith-and-laws-that-matter.md)) | priests with a parish (a temple), preachers, tithe collectors | (none) |
   | Gangs and rebels | chief, lieutenants, lookouts on roads, raiders | sellswords |
   | Crown | courtiers in posts, knights with garrisons | levies (N55) |
9. **Merchants hire, they don't absorb.** A caravan's porters and guards become a `hire` by its merchant for the trip, paid from the merchant's purse. A merchants' guild member who runs caravans past danger posts an escort job (N42) that adventurers claim. The guild head's meetings set fees and push for trade treaties; N72's `treaty` push between friendly crowns gets a reason when a guild asked for it.
10. **Admin and the player.** A faction's card lists its roster: each role, who holds it, their beat and wage, openings, and its hired hands with their contracts, instead of "n townsfolk". A place's card gets "The watch": every beat and who keeps it, by watch. A guard's, hand's or member's card says what they do and for whom. The player sees the same in talk (§26: a talker is told their role and beat) and on the guild hall's board.

## Data shapes

```ts
// SQLite migration (schema bump): roles(person TEXT, inst TEXT, role TEXT, tie TEXT, beat TEXT, wage INTEGER, since INTEGER, until INTEGER, by TEXT)
//   indexes on (inst), (person), (beat)
// data/roles/rosters.json
interface RosterRole { id: string; tie: "member" | "hired"; jobs: string[]; count: { base: number; perSize?: number; perOpenJobs?: number }; wage: number; duty: "beat" | "jobs" | "agenda" | "trade" | "nurse" | "teach" | "carry" }
// game/roles/: model.ts (roles, openings), hire.ts, watch.ts (beats), agenda.ts (heads), adventurers.ts (row parties)
```

## Steps

### Step 1: roles, rosters and the migration
- The table, the data file, `openings`, recruiting by openings, the migration, `fac.rows` from member roles, admin roster cards. Faith flocks out of member counts.
- Done when: no faction lists a member without a role; seed 1's merchants' guild has its masters and factors, not every stallholder; the n69 tests pass with the new counts (minimums re-tuned once if they must be).

### Step 2: the watch
- Beats, the captain's weekly assignment, `onDuty` from beats, crowd targets, theft by coverage, admin "The watch".
- Done when: every guard in a town has a beat; the same guard keeps the same street for the week; a district with no beat has more thefts over a season than one with two (`tests/n73-watch.test.ts`).

### Step 3: hired hands
- `hire`, wages by ledger, quitting when unpaid, caravans as hires, harvest hands, N72's `hire_hands`.
- Done when: a caravan's porters show the merchant as employer and are paid; the ledger balances; no hand is a member.

### Step 4: adventurers
- Row parties, grades on rows, the roster and openings from unclaimed jobs, careers into the adventurer job, the founding roster.
- Done when: in seed 1 over a year, adventurers (figures and rows) are at least 3× today's count (measure today's first with `sim:realm`), and at least half the jobs posted are claimed.

### Step 5: heads' agendas
- `agenda.ts` for every faction kind, the meet outcomes (contracts as jobs and treaties), events for the master and chronicles.
- Done when: each guild head's choice is logged daily with its score parts; meetings make contracts both sides remember.

### Step 6: the other trades

_Built 2026-12-08: `game/roles/apprentices.ts`, `harvest.ts`, `rounds.ts`, `grounds.ts`, `thieves.ts`, `lookouts.ts`, with `posts.ts` and `trades.ts`; `tests/n73-trades.test.ts`._

- Smiths and apprentices, farmers' hands, healers' districts, hunters' territories, thieves' beats, gangs' lookouts. One small file each under `game/roles/`.

## Done when

| Check | How |
|---|---|
| every member has a role and every hand a contract | bound `roles-held` (N22) |
| no one is made up | `tests/nobody-made-up.test.ts` and the admin "Made up" row stay 0 |
| guards keep named streets | n73-watch test; a guard's card shows the beat |
| adventurers pick jobs by grade, rows included | n73 test on row parties and `mayTake` |
| coin moves, never made | ledger check over a year (§24) |
| speed | the realm day and a place's catch-up stay inside §23's budgets with the roles table loaded |
