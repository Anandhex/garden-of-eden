[← Plans](README.md) · [Stage 5: N78](../stage-5-power-and-conflict.md#n78-ties-between-crowns) · [Review 2026-12-09](review-2026-12-09-what-feels-unreal.md)

# N78 plan: Ties between crowns

**In one line:** kingdoms like and hate each other for lasting reasons (a shared or rival faith, a royal marriage, a common culture, a claim on a throne, a border town, the way the other is ruled), houses marry to make alliances and inherit claims, and wars have causes the news can name: a claim, a holy war, a rescue of a restored heir, a border, not only "they hate each other".

**Read first:** [plans README](README.md) sections 14, 22, 25; the [review](review-2026-12-09-what-feels-unreal.md). Needs [N75](n75-who-rules-and-how.md) (houses, claims), [N76](n76-churches-with-power.md) (state faiths, holy wars) and [N77](n77-when-the-order-changes.md) (revolutions and restorations). Builds on N13 (diplomacy, treaties, `opinion`), N45 (marriage), N46 (court plots), N53 (cultures), N55 (armies), N64 (new kingdoms).

## What exists

- `Kingdom.opinion` moves with raids (−15, −35), wars and peace (+20), N64 recognition (+15) and N46 court plots; it drifts back toward 0 and gains +0.4 a day with a trade treaty (`realm/diplomacy.ts`).
- A kingdom goes to war when its opinion of another is −50 or worse and it feels strong enough (3% a day); rebels and broken-away places are fought by their crown.
- Treaties: non-aggression, mutual defence, trade, tribute, service, the revolt pact.

## Decisions

1. **Standing ties** (recomputed each season; `opinion` drifts toward their sum, not toward 0):
   - same state faith +15, rival faiths −10, and −25 between a persecutor and a kingdom of the faith it persecutes (N76);
   - same culture family +5; different peoples by their stance (`stanceOf`, N54);
   - a royal marriage between their houses +20 while both spouses live;
   - a claim one ruler holds on the other's throne −20 (N75);
   - a border town one took from the other in the last generation −15 (who held it is in the war news);
   - the form of rule: crowns −10 toward a kingdom that overthrew its king in the last decade, councils +10 toward each other (N77);
   - the rulers' own traits (proud with proud −5; a loyal ruler keeps a sworn treaty past its term).
   The admin shows each pair's opinion with its parts, so "why do they hate each other" has an answer.
2. **Royal marriages.** A ruler's or heir's marriage (N45's arranged marriages, at the crown's level) is looked for abroad when a ruler wants an ally (an enemy in common, a war going badly): a house of a friendly kingdom with an unmarried heir of age. The match is a **marriage alliance** (a treaty, mutual defence while both live) and gives the children a **claim** on the other throne (N75), which is what makes wars of succession possible a generation later.
3. **Wars with causes** (`declareWars` weighs each, with its own words in the news's why):
   - **a claim:** a ruler with a strong claim on a throne whose ruler has low legitimacy (N75), or to put a restored heir back (N77);
   - **a holy war** (N76);
   - **a border:** to take back a town lost in the last generation;
   - **a revolution abroad:** a crown against a kingdom that overthrew its king, if the deposed house is kin;
   - **hate** (as now, at −50).
   Each cause has its own chance and needs the strength check; a war's aims (the town, the throne, the faith) decide what the peace gives (a throne changes hands only in a war for a claim that is won).
4. **Peace that remembers.** A peace for a claim installs the claimant (N75's `install`, a new reign, the old ruler exiled with a claim); a holy war's peace may change the loser's state faith (N76) or force tolerance; a border war's peace moves the town.
5. **Who knows.** Marriages, claims and the causes of wars are news; a talker of a border town knows who it belonged to; a noble knows the claims on their own throne.

## Steps

### Step 1: standing ties and the admin's why
- Season ties, opinion drift to them; the admin pair view.
- Done when: in 10 seeds the kingdoms sharing a faith end friendlier than those that don't (counted), with no more wars than today (`wars` stat within 20%).

### Step 2: royal marriages and inherited claims
- Marriages between houses, marriage alliances, children's claims.

### Step 3: wars with causes and peaces that remember
- Claims, holy wars, borders, revolutions abroad; aims and what the peace gives.
- Done when: over 10 seeds × 20 years every war's news names its cause, at least one war of succession happens, and `wars-bounded` and N55's bounds still pass.

## Bounds (in `sim:years`)

| Bound | Check |
|---|---|
| `ties-explain-opinion` | each pair's opinion is within 30 of its standing ties' sum at the end (no unexplained hatred) |
| `wars-bounded` | wars a decade within 20% of the run before N78 |
| `succession-wars-rare` | at most one war of succession at a time |

## Later (not planned here)
- **Goods that travel** ([gap 2](../README.md#realism-gaps-review-2026-10-23), still open): grain bought by a hungry place comes out of a neighbour's stores, prices follow supply, merchants follow price gaps. The next phase to plan after N78.
