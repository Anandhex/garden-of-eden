# N113: a body and a purse (2026-12-22)

Gap 8 of the realism review: in a place the player was fed and rested by being there, was never cold, needed no light, and could sell a hundred pelts in a hamlet without the price moving.

- **Where:** `game/body/day.ts` (`bodyHours`, called by the web server for every hour that passes; `bodyRows` and `bodyAct`, the "Food, bed and warmth" rows of the society panel) and `game/body/trade.ts` (`tradeMoves`). Switch: `BODY=off`. Knobs: `body.*`.
- **Meals:** twice a day at the place's own bread and ale prices, out of its market. With no coin: the pack, then the church's soup, then hunger. No bread in the place, no meal.
- **A bed:** waiting through the night is sleeping: at home, else at the inn for coin, else rough (half the rest, and cold). A room bought from the innkeeper still heals.
- **Warmth:** falls out of doors in winter, in snow and on foul nights; half as fast in a warm cloak; back by a fire, a room or a bed. Below 25 it slows the step and spoils checks like hunger does; at nothing it costs blood, never the last of it.
- **A light:** a lantern burns a jar of oil in ten hours of dark. On the road after dark without one a step takes 1.3 times as long.
- **The market:** each item sold or bought is a unit of its good in the place's market (at most a seventh of what the place keeps), so the player's trade moves the price the next buyer sees.
- **Seen:** what is wrong stands beside the hit points; the lantern is in the player's hand and lights the ground round them.

The player is asked for nothing: like the townsfolk, they do what a person would. Not done: the cold on fast travel and coaches; the cloak is not drawn; the CLI passes hours without a body.
