# N128: what people want (2026-12-23)

Anand: the same needs apply to townsfolk. They need food, drink, warmth and rest, so they should have better stocked homes, or go to restaurants, inns, bars or some other place that has what they want.

**The four needs** (`shared/src/needs.ts`). A townsperson has food, water, rest and warmth from 100 to 0, as the player has. Nothing is stored for a person. The needs are worked out from the day they are having and from what their house has in it, so they always fit what the person is seen to do, and are the same on the server and in the view.

**The larder** (`game/table/larder.ts`, `realm.society.larder`, `LARDER=off`). Every household has days of food in the house. It is weighed once a week and eaten down by the day. Careful and well-off households keep more by, and everyone does in autumn, for coin from their purse. The poor and the hungry places run out before the week does. The house also knows whether there is coin to eat out with, and whether there is wood for the hearth (N105).

**What they do about it** (`crowd.ts tend`). The day is lived through once, and where a need is felt they act:

- hungry, with food at home: they eat what they brought with them, where they are, or at home;
- hungry, with an empty larder: they go out to an inn or an eating place; with no coin, to the church's table or a neighbour's door;
- thirsty: they drink at the well, or from a flask when they cannot leave;
- chilled through: home to the fire, or to the inn's or the church's when their own hearth is cold;
- worn out: home for an hour's rest.

Someone with nothing and nowhere to go does without.

**Those who talk** (`game/needs.ts`, `schedule.ts`). They had hunger and energy. Now they also have thirst and warmth, say so when it troubles them, go to the well or a fire, and eat at the inn when there is nothing at home. They know how their own larder stands.

**Seen.** The hover text says how someone is and how much food there is at home. The cold fold their arms and their breath shows, the hungry hold their belly, the worn out stoop. The admin page has a person's larder and a place's bare ones.

**Left on purpose.** A person's hunger does not carry from one day to the next beyond what the larder says, and does not kill: famine deaths stay with N25 and N61.
