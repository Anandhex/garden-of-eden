[← Plans](README.md) · [Stage 5: N74](../stage-5-power-and-conflict.md#n74-faith-and-laws-that-matter)

# N74 plan: Faith and laws that matter, and that you can see

**In one line:** every kingdom's laws and every faith get listed where the admin and the player can read them, and faith gets a visible hand in daily life: weekly services at the temple, tithes and alms that move real coin and grain, priests with parishes, faith-driven pushes in the director, and laws and the state faith leaning on each other.

**Asked for by the user (2026-12-08):** "there is also no religion influence, and domain laws and religion are not listed."

**Read first:** [plans README](README.md) sections 3, 14, 24, 26. Builds on N50 (belief), N45/N48/N55/N58/N59 (the laws in `realm/policy.ts`), N65 (the player's pages), N41 (festivals). Uses [N72](n72-a-director-for-twenty-thousand.md) (faith pushes) and [N73](n73-members-with-real-jobs.md) (clergy as roles).

## What exists

- **Laws** (`realm/policy.ts`): one mechanism for every law a ruler picks: `POLICY_KEYS` (inheritance, divorce, marriage, punishments, class weight, heresy, peoples, levy, war pensions, unrest, curfew, crackdown, tax relief), plus magic by school, the state faith, runaways per neighbour and each living people. `policyKeysOf` says it is "what the admin table lists", but **no such table was built**: the admin shows only "Laws on other peoples, by kingdom" (`admin/society.ts`). The player's pages (`view/known/`) show no laws at all; only the player's own crown has a court panel (`kingdoms/player.ts COURT_KEYS`).
- **Faith** (`faith/model.ts`, `faith/day.ts`): every row has a faith and a devotion; tenets add at most ±0.3 × devotion to the N38 actions they speak to; preachers convert now and then; where heresy is hunted the zealous denounce; omens are read by court seers and press the ruler's laws; festival pilgrims go to the holy site. The admin shows a person's and a place's faith and the last omens, but **no list of faiths**: no deity, tenets, holy site, flock or clergy anywhere. The player sees none of it.
- So faith does work, but quietly: a small weight on choices nobody can see, and a pressure on laws nobody can read. That's why it reads as "no influence".

## Decisions

1. **The laws table** (admin, step 1). A "Laws of the realm" section on the Realm card: one row per kingdom, one column per key from `policyKeysOf`, in words (`PolicyDef.words`), each cell with since, why and until (for a curfew or crackdown). A law changed in the last season is marked. Clicking a kingdom opens its laws in full with the history of changes (the `policy` news already holds them).
2. **The faiths list** (admin, step 1). A "Faiths" section: each faith with its kind (church or cult), deity, tenets in words, holy site, which kingdoms hold it as the state faith, its flock by kingdom and place (counted from `people.faith`), its clergy (N73 roles), its coffer, conversions and heresy cases last season, and its next festival.
3. **Flock and clergy are different.** Believers aren't members (N73 decision 3). A faith's members are its clergy: a priest per temple (a **parish**: the place, or a district in a city), preachers, tithe collectors, a head at the holy site. Its size for prestige and the admin is the flock; its officers are the clergy.
4. **Faith in daily life.**
   - **Services:** one day in seven is the faith's holy day (the calendar's week, as the market day is, `events-calendar.ts`). The devout of a place go to its temple at the hour of service (the crowd sim walks them there), so the player sees the temple fill. Going lifts mood a little (N36), and it is where gossip and meetings happen (N33, N37).
   - **Tithes:** the devout give a share of their day's wage to the faith's coffer (`transfer`, §24), more the more devout. The coffer pays the clergy (N73 wages) and the temple's upkeep (N71's care for the temple).
   - **Alms:** when a place goes hungry (food under 30), its temple spends its coffer on grain from a neighbour, a caravan in the faith's name (N72 `alms`), and the fed remember it (devotion up, a debt of gratitude, N37).
   - **Devotion moves:** a disaster, plague or war raises devotion in the place; prayers that go unanswered (a long famine with no alms) lower it; a priest who is caught in a crime (N48) costs the faith its flock's trust there.
   - **The choice weight** stays at ±0.3 × devotion, but N38 gets faith actions that make it visible: `pray`, `attend`, `tithe`, `preach`, `go on pilgrimage`, `confess` (a secret shared with a priest, N46).
5. **Faith in the director** (N72 decision 5): `mission` (a faith with a coffer sends a preacher to a place where few share it; conversions follow by N50's rules), `alms` (above), `pilgrimage` (at its festival, a led pilgrimage on the road, N26 trips), and, as heavy pushes behind N72's caps, `denounce` (a state faith's head speaks against a cult or a ruler who broke a tenet: grievances, N56) and `bless` (a church blesses a war or a crowning: legitimacy and support for the ruler, N58).
6. **Laws and faith lean on each other.** A ruler's lean for laws (`rulerLean`) gets the state faith's tenets as a part: a faith of mercy leans punishments softer, a faith of purity leans heresy harsher, a faith of the poor leans tax relief. A ruler who goes against their church's tenets loses the clergy's support and the devout's (N58). This keeps N50's omens as they are.
7. **Laws people feel.** Each law already changes its own rules (inheritance, trials, levies, curfews). What's missing is people knowing them:
   - a new or changed law is **proclaimed**: read out in each place's square on the next market day (an N33 telling by the herald or the head), so rows and the player learn it there;
   - talkers are told the laws that touch them (§26): the runaway law to a serf, the heresy law to a cult's faithful, the curfew to everyone, so they bring them up;
   - the player's pages (N65): a **kingdom page** lists its laws as the player knows them (heard or read, §3), with "you heard this on day 40 in Ashwold"; a **place page** shows its faith, its temple and priest, and its next service and festival.
8. **Bounds.** `faiths-persist` (N50) still holds; a new `tithes-band` checks that no faith's coffer grows without end or empties every place's poor; alms are counted in the `food-band` bound so they don't make famine impossible.

## Steps

### Step 1: list them (small, do first)
- Admin "Laws of the realm" and "Faiths" sections; the player's kingdom and place pages with laws and faith as known.
- Done when: every kingdom shows every key of `policyKeysOf` in words; every faith shows deity, tenets, holy site, flock and state-faith kingdoms; tests in `tests/n74.test.ts` that the tables are complete.

### Step 2: proclaimed laws and told talkers
- Proclamations on market day, the talker context, "heard on day N" on the player's page.

### Step 3: clergy, services, tithes and alms
- After N73 step 1 (roles). Parishes, holy-day services in the crowd sim, tithes and clergy wages by ledger, alms.

### Step 4: faith actions and the director's faith pushes
- N38's faith actions, devotion moves, N72's `mission`, `alms`, `pilgrimage`, then `denounce` and `bless` behind the heavy caps.

### Step 5: laws and faith leaning on each other
- Tenets in `rulerLean`, support lost for breaking them; bounds.

## Done when

| Check | How |
|---|---|
| every law and every faith is listed | n74 test on the admin tables; the player's kingdom page lists the laws they've heard |
| faith visibly does things | over a year in seed 1: services each holy day in every place with a temple, tithes and alms in the ledger, at least one mission and one pilgrimage |
| coin and grain are moved, never made | ledger check (§24) |
| no spiral | `faiths-persist`, `tithes-band`, `food-band` on 10 seeds |
