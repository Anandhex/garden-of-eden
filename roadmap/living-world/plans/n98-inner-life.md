# N98 Inner life (as built)

Items: P1 strain and coping; P3 vices and habits; P4 madness and melancholy; P5 friendships with a history; P7 moving for a reason (the
N80 leftover); P9 oaths and honour; P10 faith that changes with life; D1 everyday trouble; D2 envy; D3 love against the family; D5
circles and regulars; M1 looks and gifts that run in families. Also: N93's grief that turns to drink or to the faith now does so for real.

Switch: `config.society.mind` (`MIND=off`). State: `realm.society.mind` (optional, no save bump). Code: `game/mind/`.

## How it runs

- `mind/day.ts` `mindDay`: called from `society/day.ts` after N97. Each lived place on its own weekday (`liveness/common.ts` `dueToday`),
  read with `homeRows` (worked out to yesterday), then `mind/week.ts` `mindWeek` and `mind/moves.ts` `mindMoves`. Weekly caps on every map.
- Determinism (N25.9): only the weekly pass writes a place's entries, and it runs in the realm's day, before the places step. What a
  place's own day reads (the choice menu's pulls `mindPulls`, the review's `strainMood`) is only its own people's entries and only those
  weighed before today (`Inner.w < day`). The week reads memories of the days before today (`book.wronged(day-7, day)`,
  `book.shockedOn(d, 9)` for past days), grievances only from people of the same place made before today, and kin in the same place.
  Destinations of a move are brought up to yesterday first (`ready`), as the realm's migration does.
- Money: a habit's cost moves coin from the drinker's household purse to the innkeeper's (N97 purses), short of it as a debt to the inn;
  a friend's loan moves coin between two households' purses. Nothing is minted.
- Events (`events.ts`): strain, habit, habit-beaten, madness, mad-act, friendship, friendship-broken, moved-for-reason, oath, oath-kept,
  oath-broken, faith-changed, quarrel, envy, secret-love, elopement, disowned. Valences and trait marks in `people/memories.ts`, so they
  become memories (N80) and move traits (drift). Heartbeats in `mind/heartbeats.ts`.

## Items

- **P1 strain.** `Inner.s` 0..1 per adult, weekly: 0.7 of last week's plus hunger (the place's famine, more for the poor), debt and
  missed payments (N97 purse), grief (N93 mourning), overwork (labourers, serfs, miners), fear (raids, sieges, war, beasts, plague),
  humiliation (a bad memory done to them this week), envy; less friends, devotion, a circle, age. Past 0.7 they cope by temperament
  (drink, pray, fight, work, run, break), an event and a memory. Hooks: the choice menu (`choice/day.ts`, pulls toward rest, the inn,
  fights or work by the coping), the review (`people/outlook.ts`, up to one point off the mood, nothing below 0.4). Shown: a slumped figure and a darker tint
  (`look.mind.strain`, iso/actors.ts), "worn down by debt" in the hover, "You've not slept in a week" in the talk sheet, a strain bar on
  the admin person rows.
- **P3 habits.** Drink, dice (N41's evening game at the inn: the `play` pull) and dream-herbs, strength 0..1: started by coping (drink or
  dice by greed; herbs after a breakdown) and by N93 grief, grown under strain, fading without it, costing coin each week. Strong (0.6+):
  less work, more insults, and after 12 weeks a spouse's grievance (a marriage gone sour). Beaten by faith (devotion 0.7+), family or a
  shock. Shown: `red_nose`, `drunk` at night (a staggering sway in iso), drunks about the inn after dark (`locale.mind.drunks`), slurred
  talk lines.
- **P4 madness.** After a shock memory of 9+ (`book.shockedOn`), a small chance (more under strain): withdrawn, raving or holy-mad. The
  odd act is a weekly event (preaching in the square, wandering raving), and the place fears, pities or worships them (`madSeen`). Shown:
  `mad`/`holy_mad` tags (a white smock, a sway), the figure stepping off its path in the frame, and in iso a crowd gathered or kept off.
- **P5 friends.** Two adults of a place with affection 55+ (N37 rels) become named friends (up to three new pairs a place-week); sworn
  companions after half a year. Friends ease strain, lend coin to one in debt, appear in each other's hover, talk and admin rows, and
  walk together (`look.mind.with`: the frame steps one beside the other). A grievance between them breaks it, with a bitter event.
- **P7 moving for a reason.** Up to one household a place-week acts on a reason: debts it cannot pay after three missed weeks (N97: it
  flees, leaving the debt), a feud (two or more grievances against them), coping by running, a labourer's pay elsewhere 35% better (N94
  `wageAt`), or the N80/N25b want to move. They go as tracked travellers with the reason as the journey's purpose; the house shows shut
  for a month (`locale.mind.shut`, dark boards across the door in iso).
- **P9 oaths.** Records in `mind.oaths`: a vow of revenge (from the review's avenge goal), a promise to marry (D3), a vow at the shrine to
  give up a habit. Kept: honour up and an event. Broken when due: honour down, "oathbreaker" in the hover and talk, a grievance from the
  one wronged (which can grow into a feud through N37/N45). An oath sworn shows as a white banner at the temple that week.
- **P10 faith.** Devotion on the row moves: a child dead for all the prayers (down a quarter), coping by prayer (up), N93 grief to the
  faith (up a fifth); a spouse of a more devout other faith may bring them over (a conversion after a marriage). Shown: a holy symbol worn,
  a pale mark where a lapsed one hung, talk lines.
- **D1 quarrels.** About one a week per hundred people (at most three), between next-door households: a borrowed tool, a goat in the
  garden, a fence moved, a few coppers. Each is an event, a memory and a small grievance; the third between the same two is a grudge.
  Shown: a fence between two houses with the two at it and a red flag (`locale.mind.quarrel`).
- **D2 envy.** The poorest sixth of each class envies the richest household of it (its new roof, ox, shop or larder). It strains them a
  little and pulls them to harder work, theft and slander. Shown: "eyes the miller's new roof" and a talk line.
- **D3 love against the family.** Strong affection between an unmarried woman and man whose families stand apart (two ranks, two faiths,
  or fathers at odds): secret meetings at night (figures at the edge of the place after dark), a promise to marry; after six weeks they
  may elope (wed, and off down the road as travellers, a parent riding after: a grievance), the family may give in (a wedding), or one is
  disowned.
- **D5 circles.** Each week: the inn's regulars, women at the well, old men's bench, the youths' corner, six steady faces each (the same
  faces week to week, by each person's own hash). Members ease strain. `locale.mind.circles` with first names; drawn as rings of stools.
- **M1 likeness and gifts.** `look.kin` (hair, build, nose) from the family name with a one-in-four own touch, so families look alike in
  iso (the hair colour baked, a nose, a broader or slighter figure). A child takes its parents' gifts (music, strength, a weak chest...)
  by half, or one of its own one time in five; shown in the hover and talk.

## Left / cut

- P9 `commitments.ts` is the player's and talkers' promises; townsfolk oaths are kept in `mind.oaths` instead of a new CommitmentKind.
- P5 friends vouching at trials (N48) and joining dreams (N82), and avenging a friend, are not wired; D5 circles do not yet speed gossip.
- P1 feasts ease strain only through mood (no feast read yet). Talkers' menus (choice/talker.ts) do not take the mind pulls.
- M1 gifts do not yet steer the jobs children take.
