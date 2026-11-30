[← Plans](README.md) · [Stage 5: N71](../stage-5-power-and-conflict.md#n71-upkeep-and-neglect)

# N71 plan: Upkeep and neglect

**In one line:** every place has a **care** number (0..100: swept streets, mended roofs, clear drains, lit lanes) that its **head pays to keep up** from the treasury (a greedy head pays less), its **well-off residents** now and then pay for a street, and its **people** keep up their own doorsteps; crowding, winter, raids and war wear it down. A place let go grows **dirty**, and dirt brings **robbery and theft**, **sickness**, **unease**, a **falling prosperity** and **grievances against the head** who let it go.

**Asked for by the user (2026-11-30):** "the mayor or people of the place invest in the place where they stay; if not, the streets might get dirtier and then there might be robbery and other things."

**Read first:** [plans README](README.md) sections 2, 17, 22, 24, 26. Builds on N69 (heads, the works post, treasuries and the ledger), N36 (a place's mood), N47 (the thieves' guild), N56 (grievances counted into bands). Feeds N61 (outbreaks read `squalorOf`) and N62 (neglect after a disaster).

## What existed

- `upkeep(s)` in `realm/economy.ts`: the coin a place's buildings and watch cost a day, a sink. Nothing about the streets themselves, and nothing that gets worse when it isn't paid.
- `unrun(s)`: a place with most posts empty drifts 5 lower in prosperity (N69). `worksMod` makes a skilled steward or clerk build for less.
- Crime came from the thieves' guild alone (N47: cities and big towns), at a rate from its members, the watch and a crackdown.

## Decisions

1. **One number on the settlement**, `care` (absent: 65), so every place is kept or worn the same way whether its people are rows or a count. `careLow` marks the day it fell filthy (news and the bound).
2. **The head pays, by their greed.** Each day the place's works cost `CARE_COST (3) × KIND_SCALE × worksMod` copper in full. The head spends `will = clamp(1.15 − greed, 0.15, 1)` of it (nobody at the head: 0.35), out of what the treasury holds over a small reserve (half a copper a head), through the ledger (`sink`, "street upkeep": plans README §24). What is spent buys up to `PUBLIC_CARE` (0.6) points a day.
3. **The people keep their own doorsteps:** `RESIDENT_CARE` (0.25) points a day at prosperity 50, scaled by prosperity (0.3×..1.5×). So a poor place can't keep up without its head, and a thriving one wears slowly even under a miser.
4. **Residents invest.** Twice a year (every 24 days), in a place that has gone dirty (under 45), the resident figure with the most coin and least greed (wealth ≥ 200, greed < 0.55, not the head) pays a tenth of their purse (at most 8 days of full works) for a street or a drain, enough to keep the place from the worst but not to undo a greedy head: coin out through the ledger, care bought at the head's rate, a deed, a point of renown and a line of news.
5. **Wear:** `WEAR` (0.6) a day, up to 2.5× as crowding passes 1; ×1.25 in winter; 6 points on a raid day; a little more at war.
6. **What dirt does** (`squalorOf`: 0 above 50, rising to 1 at 0):
   - prosperity target down by up to 8 (`SQUALOR_PROSPERITY`);
   - mood baseline unease up by up to 20;
   - illness deaths up by up to 30% of the background rate (`SQUALOR_ILLNESS`), until N61 gives it outbreaks; `SiteDay.squalor` carries it to the people's day;
   - the thieves' guild steals up to twice as often and the watch sees up to 40% less;
   - **street robbery** under 40 care, where there is no guild too: a poor, not over-honest commoner or serf robs a better-off neighbour in a dark lane (`ROBBERIES_A_YEAR` 3 at full squalor, 3 a day at most per place); the watch sees some (`theft-caught`, for the law as N47's are); the rest is a `theft` and a grievance;
   - **neglect grievances** every 4 days: a grown commoner holds it against the head with chance 2% × squalor (weight 0.12, cause `neglect:<site>:<day>`), which N56 counts toward bands and risings.
7. **Who knows:** the state of the streets is plain to anyone in the place: its talkers get a line when it has gone dirty (plans README §26; nothing when it is kept, to save the prompt). Falling filthy and cleaning up again are realm news with the why (a greedy head, bare coffers, too many people).
8. **Switch:** `UPKEEP=off` (`config.society.upkeep`) stops the day; `care` stays as it is and every effect reads 0 at the start value.

## Steps

### Step 1 (built 2026-11-30): care, investment and wear
- `game/upkeep/model.ts` (care, squalor, words, talker line) and `game/upkeep/day.ts` (`careRealmDay` after the economy; donors; news).
### Step 2 (built 2026-11-30): what dirt does
- Prosperity, mood, illness, the guild, street robbery and neglect grievances (`upkeepSiteDay`, run in `societySiteDay` before the bands count).
### Step 3 (built 2026-11-30): tests, bound, roadmap
- `tests/n71.test.ts`: a greedy head's place goes filthy while a generous one's stays kept; filth brings robberies and grievances against the head; a donor pays; a seed replays the same.
- Bound `care-band` (N22): after year 1, no more than a third of lived-in places filthy at once.
### Step 4 (not built): the player's side
- The player can pay for the streets (a donation at the hall: renown and standing), petition the head, or take a job cleaning up (N42 quests). Admin: a chart of care over time (the place card shows it now). Sprites (G6): refuse heaps, broken shutters, unlit lanes for N31's computed marks.
### Step 5 (N61 built 2026-11-30 with Stage 6; N62 not yet): N61 and N62
- N61 reads `squalorOf` in its β and outbreak starts (rats and water kinds most). N62's aftermath: a place that doesn't rebuild loses care.

## Balance bounds

- `care-band`: after year 1, at most a third of lived-in places are filthy (under 30) at once.

## Traps

- **A spiral:** dirt lowers prosperity, which lowers what the people keep up, which makes more dirt. Kept in check by the head's spending (which doesn't depend on prosperity, only the treasury) and the donors; the bound catches it if it runs away.
- **Coin:** street upkeep and donations are sinks through the ledger, so `coin-conserved` holds. They are small beside the buildings' upkeep.
- **Speed:** the realm step is a few sums a place; the site step loads rows only where a place is dirty and only on its robbery or grievance days.
