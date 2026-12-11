# N81: Asking for help, up the chain of authority

Anand's ask (2026-12-10): ordinary people with real troubles should ask for help. A farmer whose fields are trampled by boar, a herder whose flock is taken by wolves, someone whose close friend lies sick. They go to the elder, the local authority or a guild, which posts a quest or sends help, paid from the coffers, from taxes or from the asker's own purse. An elder called up by their lord should announce a call for fighters. If someone exploring sees a goblin lair, they report it. When a place can't handle something at its own level, its head asks the next level up. This holds for every kind of trouble, down to an elder whose own child is dying.

This should also give adventurers and guilds more work, so more of them join, open halls and grow.

## What there is today

- **Board jobs** (N42, `game/market/`, `game/boardjobs/`) are posted by the realm's troubles: an outbreak posts a cure, a collapse a rescue, a festival a champion, quiet towns errands. Nobody *asks*: a trouble turns straight into a job.
- **Places answer to a liege** (`settlement.liege`), and **heads answer to a superior** (`figure.superior`). This chain is used for taxes and levies, never for help.
- **The director** (N72) pushes bounties, musters and hire-hands from what it sees across the realm, not because someone asked.
- **Losses are tracked** (N79): every herd beast and fish taken has a cause and a taker, and N60 tracks fields and stocks. The "Make NPC memories and traits shape lives" thread is building per-person memory books and choices driven by memories and goals.

## The idea in one line

A trouble belongs to a person. The person *asks*, the one they ask *decides* (help from their own means, post a job, or pass it up), and every step is a tracked record with a why. A trouble climbs the chain only as far as it has to.

## 1. Troubles (who has one, and when)

A **trouble** is a record (`store.records`, kind `plea`) on a person (a row or a figure):

| Trouble | Where it comes from (already tracked) | Who has it |
|---|---|---|
| Beasts at the fields | N60/N79 field and crop losses with a taker | the farmer whose plot it was |
| Stock taken | N79 herd losses with a taker (wolves, a named alpha) | the herder |
| Sickness close to home | N61 illness on a row; N37 relationships | the sick person's kin and close friends (strong affection), not the whole town |
| A dying child or spouse | N61/N25 grave illness | the parent or spouse, whoever they are, elders and lords too |
| A lair or a camp seen | an expedition's find (N63), a hunter's trip, a traveller's road encounter (N26), a ruin a dungeon mouth came from | whoever saw it |
| Raiders, thieves | N26I raids, N47 thefts | the robbed household |
| Fire, flood, collapse | N62 disasters | the burned-out and the trapped miners' kin |

A trouble opens once (keyed by its cause) and weighs on the person. N37 temper and N80 traits set how soon they act: the proud wait, the anxious go at once.

## 2. Who they ask: the ladder

Each step names a **door**, the one the person goes to:

1. **Their own people first:** family, then their guild or association (N73 halls; after PR #51 most townsfolk have one). A hunters' lodge takes a wolf problem, a healers' circle a sickness, the farmers' fellowship a ruined harvest.
2. **The head of their place:** the elder, village head, mayor or lord (`settlement.leader`).
3. **The liege's head:** the town above, then the city, then the crown (`settlement.liege`, `figure.superior`).
4. **Their faith:** a priest of their church (N74/N76), for sickness and for curses.

A person picks the nearest door that fits the trouble and that they trust (N37 regard). Someone with a grudge against their elder goes to the guild instead, or to the priest. The choice and its reasons are kept on the record, the way N59 keeps a runaway's.

## 3. What the one asked does

The one asked weighs it (code, with the parts kept as the why):

- **Can I handle it myself?** A guild sends its own members: hunters cull, healers go on rounds, the fellowship lends grain. A head uses the place's watch or hires hands (N73 `hire_hands`).
- **Post a job.** The trouble becomes a board job, ranked by danger (the board-jobs `rank.ts`). It is paid, in order of who is asked, from the asker's own purse (a well-off farmer pays for their own wolves), the guild's coffer, the place's treasury, or a share of the taxes the place is owed or holds.
- **Pass it up.** When it is past them (a goblin lair rated D or higher, a plague, a dragon) or past the treasury, the head **petitions the liege**. The petition is a new record that names the one below, and it may climb again. The higher it goes, the bigger the answer: a lord may raise a **call to arms**.
- **Refuse or neglect.** A greedy or busy head may sit on it. The asker remembers (an N37 grievance, a memory in the new memory books), may go around them to the guild, the priest or the liege, and the place's mood drops (N36). An answered plea raises the head's support (N69).

## 4. Calls to arms (temporary recruitment)

When a lord or crown decides on force (a lair too big for a party, raiders, a war levy), the call goes down: each elder summoned **announces a call for fighters** in their square (like N74's proclamations). Townsfolk answer by their bravery, need of coin, regard for the lord, and their guild (the adventurers' lodge and the hunters first). Those who answer are tracked rows hired for a term (N73 `hire` records), paid from the lord's coffer, with a share of any loot. When the term ends they go home with their pay, and some stay on as adventurers. This is the "more adventurers" lever: a call to arms is how many first take up arms.

## 5. More guilds from asking

- Where pleas of one kind keep coming and nobody local can answer (wolves every season, no hunters' hall), the place's head or its craftsfolk found one, or the kingdom's body opens a hall (the customary halls of PR #51, now with a reason).
- Adventurers' halls get work they can't do without: the board fills from real people's troubles, at every rank.

## 6. Coordination

- **Memories and choices thread:** asking is a choice (`game/choice`). I'll add the intent `ask_help`, and its intents and memory books decide *when* someone acts. The plea's outcome goes into their memory book (helped, refused, passed over). I'll check with that thread before building, so asking reads their memories rather than duplicating them.
- **Board jobs:** pleas post through the same `post()` with kind `plea`, ranked by `rank.ts`, so the board stays one board.
- **Director:** a plea that reaches a crown becomes a candidate push with the plea as its why, so the director stops inventing bounties nobody asked for where people now ask.

## 7. Steps (each a PR, merged with CI on main)

1. **Troubles and the ladder:** `game/pleas/` with records, doors, the asker's choice and the first answers (own means, post a job). Covers fields, herds and sickness of kin.
2. **Up the chain:** petitions from head to liege to crown, refusal and neglect with grievances and mood, support for heads who answer.
3. **Seen and reported:** lairs, camps and ruins reported by explorers, hunters and travellers. A lair is rated, and handled locally or passed up.
4. **Calls to arms:** summoned elders announce them, townsfolk answer as hired fighters, they go home or stay on as adventurers.
5. **New halls from need,** the admin card (open pleas, who asked whom, where each stopped), and a balance bound (most pleas answered within a season; the ones passed up reach a door that can answer).

## Measures

Pleas a year by kind, the share answered and at what level, jobs posted from pleas, people who answered calls to arms and how many stayed adventurers, and adventurers and halls a year before and after.

## Decisions (Anand, 2026-12-10)

1. Whoever is asked pays from their own means if they can, and a poor asker pays nothing. A well-off asker (merchant, gentry, noble, clergy) pays for their own help when nobody above will.
2. A head may refuse: a greedy head, or one asked too often this season. It costs them the asker's trust and earns a grudge, and the asker goes around them.
3. Those who answer a call to arms leave their work for their term (step 4).

## As built

### Steps 1 and 2 (troubles, doors, answers, petitions up the chain)

Code is in `packages/server/src/game/pleas/`:

- `model.ts`: the records (`plea`, `sick`), the `PLEAS` knobs and the doors.
- `troubles.ts`: a place's own day, run from office/day.ts after the trades' day.
  - Serious illness falls on townsfolk at 0.06 a year and lasts 6 to 12 days. It is grave for small children and the old. Untended, a grave illness kills 12%; tended, 5%.
  - A household whose plots a boar or deer hit twice in 10 days has a trouble.
  - Each day someone with a trouble may go to ask, sooner when it's grave and later when they're proud. They go to the nearest door they haven't tried: a hall of a trade that answers it (healers for the sick; hunters or the farmers' body for beasts), their priest, the head, then over the head's head.
- `answer.ts`: the realm's next morning, in id order, run from `officesDay` after hired hands are paid.
  - A healers' hall or a priest tends the sick themselves.
  - A head or lord helps if the trouble is within what their place handles (hamlet F, village E, town D, city B) and the coffers hold three times the pay. Otherwise it passes up as a petition, one level a morning, up to the crown.
  - A greedy head (greed 0.65 or more), or one who has answered 4 or more this season, may turn the plea away. The asker then holds a grudge and goes around.
  - The help itself is coin on a beast's head (the cull on the board carries it), a board job of kind `plea` (a healer fetched, the deer kept off), or the sick tended at once.
  - Heads whose place a band raided ask the lord above for help against it.
- `job.ts`: NPC parties take plea jobs like any board job. The giver pays: `s:` from the treasury, `f:` from a coffer, `r:` (the asker) from their earnings, which is minted.
- Admin: Society card, "Asking for help (N81)".
- Events `plea`, `plea-answered` and `plea-refused` go into the memory books: answered is good for the asker, refused bad.
- Switch: `PLEAS=off`.

### Step 3 (seen and reported)

- `answer.ts` `reportsDay`, at the start of the morning of answers. An expedition home since yesterday tells the head of its place what it came on. If it found a dungeon's mouth, that becomes a `dungeon` plea. The nearest band that raids, within 3 wild cells and not reported before, becomes a `lair` plea. The asker is the expedition's leader, or the head.
- The head answers like any plea. With the coin, they put it on the band's or the dungeon's head, and the cull or delve goes on the board. Without it, or when it's past them, the plea goes up the chain.
- A band reported to a place keeps that place in `pack.reported`, so that place's board carries its cull even when the band never raided there.

### Step 4 (calls to arms)

- `calls.ts`. A lord or the crown, asked against a lair or raiders of 6 or more, calls for fighters instead of putting coin on the band. This happens at most once a season per band.
  - The heads of the 3 places nearest the band cry the call. These are the asker's place, the lord's seat, and places under the same lord.
  - Townsfolk answer: those who fight or hunt for a living, the poor who need the pay, and the bold. Each place sends up to 6, and the total is the band's size plus 2, as far as the lord can pay twice the wages.
  - Each one who answers is a tracked row hired as `levy` for 5 days, paid from the lord's treasury. They are away with the muster (purpose "war"), so they leave their work for the term.
- Three days later the muster meets the band. Each fighter counts 1, and 2 for armed trades. Each beast counts by its grade.
  - If the muster wins, it kills most of the band. The bounty goes to the lord's treasury, and the raid loot goes back to the places it was taken from.
  - Some fighters fall: 5% when they win, 20% when they lose. The rest go home, and their hires end.
  - After a win, 15% of those who come home stay on as adventurers (35% if they are bold). They are raised to figures and sworn to their place's adventurers' hall if it has one.
- Admin: calls and their outcomes on the N81 card. Event `call-to-arms`.

### Step 5 (new halls from need, the view, the player)

- `halls.ts` `hallsFromNeed`, in the morning of answers. A place of 60 or more people that has had 3 pleas of one kind in a year, with no hall there that could answer them, gets a hall from the kingdom's body of that trade: hunters for beasts, healers for the sick, adventurers for lairs, raids and dungeons. A place gets at most one such hall a season.
- The view: each frame's `map.locale.help` gives the place's people waiting on an answer, the seriously ill, plea jobs on the board, and a call to arms cried there (against what, how many answered, the lord, and the day of the fight). The drawing is a follow-up, as the no-art pause still stands.
- The player can take plea jobs from the board and do them ("See to the sick" or "Keep the beasts off"). The giver pays: a place or guild from its coffers, or an asker from their own earnings.

Not built yet: a formal balance bound (the year test checks that pleas are answered); the player taking plea jobs; family, friends and the guild's own members helping without a board job.
