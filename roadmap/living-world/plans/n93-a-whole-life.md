# N93 A whole life (family and life course): as built

Items: P2 grief and mourning, P6 earned nicknames, P11 lasting wounds, F1 orphans and fostering, F2 wills and disputed estates, F5 remarriage
and stepfamilies, F6 names and family repute, F9 period-real child deaths, F10 care of the old, F11 retirement and handing on, H5 rites of
passage, B11 graveyards that fill, W2 the campaigning season, W3 veterans, E16 charity and the poor, M2 childbirth, M5 ageing bodies.

All in `packages/server/src/game/lifecourse/`, state in `realm.society.lifecourse` (optional part, no save bump), switches
`config.society.lifecourse` (`LIFECOURSE=off`) and `config.society.campaignSeason` (`CAMPAIGN_SEASON=off`), admin in the Society card
(`admin/lifecourse.ts`: a section, a person's rows, a place's rows), heartbeats for N92's board (`lifecourse/heartbeats.ts`, and
`heartbeat(realm, "lifecourse")` from every count). Tests: `packages/server/tests/n93.test.ts` (not run locally, per the project rule).

## Where each lives

| Item | Where | What it does |
| --- | --- | --- |
| P2 | `site.ts` (start), `day.ts` (end), `people/step.ts` (courting) | Kin and close friends (affection 45+) in the place mourn 30–120 days by closeness; a widow or widower may not wed for a year (`mayCourt`, read by the step by the entry's days); the nearest mourner holds a killer to the death (N37 grievance); at its end some turn to the temple (15%), some to drink (8%). Shown: a black armband or widow's veil on the figure, a wreath on the house door, mourners and flowers at the fresh grave, talk lines. |
| H5 | `site.ts` | Funerals (who came; kin who disliked the dead stay away and are remembered for it), namings, wedding feasts, comings of age for the common born, as life events (memories, stories, legends read them). |
| F2 | `elders.ts` (written), `site.ts` (read) | The old with two or more grown children write a will by affection, skill, grudges and who stayed in the place; at the death a will passing over the law's heir is read to a shouting family, and the passed-over bears the named heir a grudge (N45's feuds follow). |
| F1 | `site.ts`, `charity.ts` | A child left with no parent in the place is taken in by grandparents, grown siblings, aunts and uncles, else the priest, else a master as apprentice (9+); else a street child, whom a gang with a hall here takes up (a quarter a season). The child remembers who took them in. |
| F5 | `site.ts`; remarriage via P2's year | A wedding that brings a parent's young children into a new house is a stepfamily; a stepchild of 8+ may bear the stepparent a grudge (25%). |
| F6 | `births.ts` (names), `names.ts` (repute) | Half the time a child is named after a lost sibling of the same sex, a third of the time after a grandparent (from the family's own rows, so the step stays pure). A surname in a place carries a repute from its members' thefts, crimes, sentences and deeds, fading a tenth a week; past ±0.3 it has a word strangers greet its children with (talk sheet, hover text). |
| F9 | `people/step.ts`, `state.ts` LIFE, `births.ts` doc | See the numbers below. |
| M2 | `people/step.ts`, `births.ts` | Stillbirths 3% (4.5% in hunger), twins 1.5%, a mother's death in childbed times 0.7 with a midwife at hand (a herbalist, priest, acolyte or old woman of the place) or 1.35 without, worse with hunger and filth. A newborn's house shows a white ribbon for a week. |
| P11 | `wounds.ts` | An injury event leaves a lasting mark one time in eight (limp, scar, lost eye, lost hand, lost leg, blindness); a maimed poor labourer begs (job `beggar`, so the crowd puts them on the temple steps); a skilled hand loses a step of skill. Shown: crutch, eye patch, a tied-off sleeve, a slower walk. |
| W3 | `wounds.ts` | A soldier discharged home (N55) may carry a wound (12% + 5% a battle, at most 60%) and takes a road by temper: the watch, telling the war at the inn, drink, a gang, or a quiet life. Shown: a worn soldier's scarf, talk lines. |
| P6 | `names.ts` | Bynames from wounds, thieving, deeds, rank, telling the war, an honest old age, a master's hand, great age ("Tom One-Hand", "Honest Mara"); at most one in twelve of a place; given as a life event its neighbours saw so gossip carries it. Shown over the head (label) and in talk. |
| F10 | `elders.ts` | A lone old person moves into a grown child's house; one with no child and no means is among the poor. Villages and hamlets keep a council of their five eldest with their wits. Shown: a tree with a ring of stools; "memory going" past elder age + 20. |
| F11 | `elders.ts` | A master past the elder age hands the shop to a grown child of the trade or an apprentice (about a third a year), becomes an elder, and a hot-tempered one finds fault (affection down, sometimes a grudge). Shown: a bench by the old shop's door. |
| E16 | `charity.ts` | The poor are named (beggars, the maimed, the old alone, street children); a place with a temple keeps an almshouse whose soup is paid from its coffers (`sink`, at most 6 a week, only with 50 in hand); the generous of means give alms on the temple steps (life events, affection). Shown: a pot and a soup line at the temple. |
| B11 | `marks/rules.ts`, `site.ts` | The high-born lie in tombs; plague dead of one day share a pit (one mark); a yard is 48 graves a block, extended to three blocks, then old faded graves are dug over; fresh graves carry flowers for a season and mourners their first week (mark colour). |
| W2 | `season.ts`, `war/armies.ts` | In autumn, levies who have served a season are sent home for the harvest unless their army sits in a siege; a place that has sent its levy is not called again in autumn, and those sent home are owed again in spring. Levies kept through the harvest cost the home place food (at most 8 a week) and turn their families against the crown. |
| M5 | `wounds.ts` (`ageLook`, `ageing`) | Worked out from age: stooped past the elder age, a stick ten years on, eyes and memory going; strength, sight and memory fade at rates seeded per person. |

## The child-death numbers (F9) and the balance

Before: under-5 deaths about 8% (0.035 a year under two, 0.006 two to four). Now, at a commoner's weight (1.1): 0.077 a year under two and
0.022 two to four, about 20% before five; a poor, dirty, hungry place nears 25% (crowding, filth and hunger already scale off the same
background rate, and famine doubles the very young). Nobles 0.5x, merchants 0.75x, serfs 1.25x, slaves 1.3x.

To balance: conception 0.2 → 0.23 a year (x1.15), twins +1.5%, stillbirths -3%, so births rise about 13%. Children living past five:
before 0.92 of births; now 0.80 x 1.13 = 0.90 of the old births, within 2%: the realm grows as before. The birth rate rises from about 30
to about 34 a thousand (N25.5's band is 10–60), deaths by about 4 a thousand (ceiling 60 less war). The N22 population band (±50%,
measured -12%..+4%) is not near. Risk: N25.5's pyramid floor (children > 10%) moves a little down; measured margins are wide.

## Determinism and speed

- The step reads only mourning, written only by the place's own day, by its days (never removed while live).
- The realm's weekly pass runs each place on its weekday after `homeRows` brings it to yesterday (liveness pattern).
- Rolls are `streamFor(seed, "lifecourse", …)` or new named streams in the step (`life-birth`, `life-name`): no existing roll moved.
- Cost: the site day only touches the day's deaths, births and weddings; the weekly pass is a seventh of the realm a day.

## Visible

- Person view data: `look.life` tags (shared `ActorSchema`), the byname as label, words in the hover text, for townsfolk and talkers.
- Talk: `lifeTalkLines` in the facts sheet's feelings (npc/depth/facts.ts).
- Place: `locale.lifecourse` (shared `LocaleSchema`; `locale.life` is N82–N90's): wreaths, newborns, benches, the soup line, the council, street children; drawn by
  `client/.../iso/lifecourse.ts`; figures' extras in `iso/actors.ts`; tombs, flowers and mourners in `iso/marks.ts`.

## Left / partial

- P2 "work less, skip feasts": mourners skip courting; working less and the feasts (N87) are not wired (no per-person work output yet).
- F5 separation or annulment: left to N45 affairs (which already end marriages); stepchildren's inheritance follows the existing law (blood
  children only).
- F6 naming after a saint or a legend's hero: left out of the step, which may not read the realm's legends (determinism).
- E16 hospitals run by orders (H2) and alms on holy days: not built; the almshouse is the temple's.
- W3 nightmares (P1) and drink (P3) are words and life events only until those systems exist.
- M5 levels.ts (player-facing stats) untouched; ageing is for townsfolk.
