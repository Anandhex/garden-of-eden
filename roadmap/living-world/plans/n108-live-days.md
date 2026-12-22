# N108: a day lived by the clock (2026-12-22)

Anand, 2026-12-22: "After finding the gaps please implement everything." The first gap: a day's quarrels, thefts and fires were settled at
midnight and only read about.

> **Where you are, things happen when they happen, in front of you, and you can step in before they are over.**

- **Held days** (`game/live/`). In the place the player is in and its three nearest neighbours, midnight no longer settles the day's choices
  or fires. It decides who will make up their mind at which hour (`hold.ts`). Everywhere else, and every catch-up, is as before. What is
  left when the day ends has happened by then (`settleLive`), so no day ends half done. State: `realm.society.live`.
- **A scene** (`tick.ts`, `stage.ts`): someone makes up their mind from the world as it stands at that hour, walks to where the other one is,
  and stands with them for some minutes. People near a quarrel stop and look. What they say goes over their heads. The deed is recorded
  only when it is over, at that hour.
- **The player** (`player.ts`): within reach of one, buttons on the bar: step between them, stand by either, shout "Thief!". A quarrel parted is a
  quarrel that did not happen; both remember who did it, and people met for the first time already feel that way about you.
- **Fires** burn by the hour from building to building, drawn burning. The place's own people carry the water. The player can join the line
  (more hands put it out sooner) or go in for someone trapped. Setting one yourself works the same way.
- Also mended on the way: someone who chose to leave had the wish wiped the same minute (`choice/day.ts`), and a walker whose next errand
  came before they had arrived started again from where they had set out.
