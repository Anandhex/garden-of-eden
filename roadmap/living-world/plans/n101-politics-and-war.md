# N101 Politics and war (as built)

Items (from the liveness feature list): G5 hostages and wards; G6 plots at court; G7 local custom against crown law; G10 envoys and
embassies; G11 elections and campaigns; G12 lords' private feuds; G13 the ruler on progress; G14 laws from events; G15 village moots; F4
children of affairs and their claims; W1 sieges that take time; W4 free companies; W5 war's footprint; W6 knights errant; W8 after the war;
W10 deserters and scouts; W11 prisoners at work.

Switch: `config.society.statecraft` (`STATECRAFT=off`). State: `realm.society.statecraft` (optional, no save bump). Code:
`game/statecraft/` (the war items in `game/statecraft/war/`). Numbers: every one is a tuning knob `statecraft.*` (`SC` in
`statecraft/state.ts`, read by calling).

## How it runs

- `statecraft/day.ts` `statecraftDay`: called from `society/day.ts` after N100. Once a week (day % 7 === 0) the realm's part
  (`realm.ts`: progresses, lords' feuds begun and settled, free companies hired and moving, knights riding for tourneys, peaces sealed by
  marriage) reads only the realm. Then each lived place on its own weekday (`dueToday`, rows from `homeRows`, worked out to yesterday)
  runs `statecraftWeek`: wards, plots, custom, envoys, campaigns, feud raids, the court on progress, laws from events, moots, likenesses,
  the siege, companies at the place, the war's footprint, knights in the lists, the peace, deserters and scouts, chain gangs. What a
  traveller (envoy, company, knight, the progress) does at a place waits for that place's next week (`arrived < day`). Caps weekly.
- Reuse: N55 armies and camps (sieges, footprint, deserters, prisoners), `realm/diplomacy.ts` `sign` and `front`, N75 councils
  (`rule/council.ts`) and claims, N78 ties (`TIE_SOURCES`), N74 `decidePolicy` (three new laws: `granary_law`, `stone_roofs`,
  `quarantine_law`), N69 offices (the reeve), N46 secrets (plots, the bastard secret), N45 affairs (`claimed_father`), N41 tournaments,
  N62 migration (refugees, a knight's marriage), N61 outbreaks (quarantine), N96 building sites (moot work, forced labour), N91 works,
  N100 roads (an envoy's danger) and outlaws (a dishonest deserter), N97 household purses.
- Money: vote buying and a lord's share for an owned child are holder → purse; a feud's fine and a ransom are treasury → treasury
  (`transfer`); a company's wages, the granary's upkeep, rebuilding and a sack are sunk; plunder moves purse coin into the company's chest.
- Events (`events.ts`): ward-sent, ward-hostage, ward-home, court-plot, courtier-fled, plot-struck, custom-defied, envoy-sent,
  envoy-received, envoy-insulted, campaign-speech, vote-bought, lord-feud, barn-burned, feud-settled, royal-progress, petition-heard,
  edict-cried, moot, reeve-chosen, likeness-seen, child-recognised, child-denied, siege-sally, walls-breached, siege-terms, company-hired,
  company-plunder, fields-burned, refugees, knight-errant, prisoners-exchanged, rebuilt, scouted, chain-gang (and the existing deserted).
  Valences in `people/memories.ts`. Heartbeats in `statecraft/heartbeats.ts` (five groups). News mostly 2–3; 4 only for a breach, a
  murdered envoy and a plot's killing stroke.
- N22: feud raids and sieges kill nobody; a plot's killing stroke is rare and never on the ruler (a forged letter instead); hostages are
  held, not harmed; deserters are at most three a place a week. `road/bounds.ts` counts a ward, envoy, company man or knight errant as away,
  not on a journey.

## Items

- **G5 wards** (`wards.ts`). A capital bound by treaty sends a high-born child (7–13) to the other crown's court (away, purpose `ward`);
  warmer N78 ties. At war the ward is a hostage; at the peace or at 16 they come home. Shown: a small figure in home colours by the
  host's hall, a chain and a guard for a hostage.
- **G6 plots** (`plots.ts`). An ambitious, disloyal courtier plots against the regent or a rival by poison, hunt or letter (an N46 secret).
  It may leak (the plotter flees by night to another crown) or ripen: a rival killed (rarely), a name ruined, or nothing. Shown: two
  courtiers whispering by the hall, a rider fleeing, a black pall at the hall door.
- **G7 custom** (`custom.ts`). Crown law reaches a place slowly (`crown` 0..1, less far off and in the hills); a new crown law forced on a
  stubborn place costs the lord support and the elders grumble. Shown: elders by their stone, the crown's notice torn down; talk line
  "That's not how we do it here".
- **G10 envoys** (`envoys.ts`). A capital sends a gentleman or merchant to a neighbour with greetings, a treaty, a match or peace terms;
  received (ties; a treaty or marriage may be signed), insulted, or murdered on a dangerous road (a heavy grudge). Shown: riders with
  banners on the road, a carpet and banners for a reception.
- **G11 campaigns** (`elections.ts`). Before an elected council's vote (N75) candidates speak in the square with a promise, households take
  colours, a greedy one buys votes; the winner's promise is remembered in talk. Shown: a candidate on a box with a crowd, colours at doors.
- **G12 lords' feuds** (`feuds.ts`). Neighbouring lords of one crown feud (more when the ruler is on progress); retainers burn barns (stores
  lost, grievances); after three raids the crown fines the one who began it. Shown: black smoking barns, retainers riding in colours.
- **G13 progress** (`progress.ts`). A ruler at peace tours the nearest towns, holding court a week in each: petitions heard, support up.
  Shown: a rider under a canopy with guards on the road; the throne and crowd in the square.
- **G14 laws from events** (`edicts.ts`). A famine, a fire or a plague pushes the crown (N74) to a granary law, stone roofs or a quarantine
  law, cried in every town of the crown for a fortnight; the granary feeds a hungry town, quarantine shuts a plague town's gates. Shown:
  the crier on the market steps with a scroll.
- **G15 moots** (`moots.ts`). A village or hamlet meets under the moot tree: chooses a reeve (the N69 office in a village), lets small
  quarrels go, shares out common work (N96 site man-days). Shown: a ring of villagers under a great tree.
- **F4 children of affairs** (`bastards.ts`). A child of an affair takes after the true father's line (N98 likeness reads it); grown, the
  likeness may give it away (scandal); a high-born father owns them (a ruler's child gets a claim, a lord's a share) or denies them
  (a lifelong grudge). Shown: a child with odd-coloured hair, the father beside them if owned.
- **W1 sieges** (`war/sieges.ts`). A besieged place rations with its granary, the miners dig under its walls to a breach, the garrison
  sallies; when the camp goes: surrender, sack, ransom or lifted. Shown: the camp with tents, engine, smoke, mine shafts, rubble of a
  breach; thin townsfolk at an empty granary.
- **W4 free companies** (`war/companies.ts`). In a war a captain raises a named company from idle men; it takes the richest crown's pay,
  turns its coat for twice as much, plunders unpaid or at peace; walled places bar their gates. Shown: the camp and banner, a barred gate.
- **W5 war's footprint** (`war/footprint.ts`). An enemy camp near a place burns its fields (stores down for weeks); some households flee as
  refugees to the nearest safe place of their crown. Shown: black fields with smoke, a refugee column with carts.
- **W6 knights errant** (`war/errant.ts`). A landless knight and a squire take to the road and ride for tourneys; wins bring renown, rarely
  a rich marriage (they settle there). Shown: a mounted knight with lance and pennon, a squire, striped tourney tents.
- **W8 after the war** (`war/peace.ts`). A peace may be sealed with a marriage; a place the war touched rebuilds for some weeks; prisoners
  home in the exchange are greeted; a town that changed hands has mixed loyalties (crown law takes slower). Shown: scaffolding, a
  homecoming crowd, N55's memorial stone, two banners over the gate.
- **W10 deserters and scouts** (`war/deserters.ts`). Soldiers of a hungry or beaten camp slink home (honest to work, dishonest to the
  woods, others to beg); an army with hunters scouts, one without blunders and loses heart. Shown: figures on a back road.
- **W11 prisoners at work** (`war/gangs.ts`). Convicts and (at a capital) prisoners of war work in chains on the place's site, palisade or
  roads (G9's forced labour). Shown: a chained line with tools and a guard.

## Shown

- Place view: `locale.statecraft` (`statecraft/view.ts`, `view/locale.ts`, `shared/view/shapes.ts`, schema regenerated), drawn by
  `client/src/adapter/web/iso/statecraft.ts` (wired into `IsoWorld.ts`) in simple geometry, no new sprites.
- Talk: `statecraftTalkLines` in `npc/depth/facts.ts` (custom, wards, plots, campaigns and remembered promises, feuds, progress, laws cried,
  the reeve, sieges, companies, burned fields, knights, mixed loyalties, rebuilding).
- Admin: `admin/statecraft.ts` (the Society card's section and a place's rows).

## As built

All seventeen items are built as above, with tests in `tests/n101.test.ts` (one per item, driven directly with forced knobs; not run here,
CI runs them). Left for later: the events `plot-leaked`, `envoy-killed` and `peace-marriage` are named in the heartbeats and the event list
but the code tells those through the news and `courtier-fled` instead of writing them; W10's scouts only report or blunder (no scouting
party is drawn); W8's mixed loyalties read N78's lost towns and are not otherwise drawn beyond two banners; G11's promises are remembered
in talk but not yet judged kept or broken.
