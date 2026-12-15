import { peekEcology } from "../ecology/model.js";
import { PROSPECT_AT } from "../ecology/step.js";
import { realmNews } from "../realm/log.js";
import { byIdOrder, someone, type HuCtx } from "./ctx.js";
import { clamp, count, HU, huUnit, note } from "./state.js";

/**
 * X8 mines that run out and are found (N102). N60 already draws a place's mine down, sends prospectors out when it runs low and closes it
 * when it is worked out (its miners move on). Here the prospectors may strike a new vein (the deposit is filled again and the mine opened):
 * a boom, with newcomers' tents by the mine head for some weeks; a mine that goes from working to worked out is a bust (the town grows
 * poorer). Miners also meet bad air below (laid low a while; N62 has the collapses). Shown: a busy mine head and a boom town of tents, or
 * an abandoned mine mouth boarded up.
 */
export function minesWeek(c: HuCtx): void {
  const { realm, s, day, pl } = c;
  if ((s.buildings.mine ?? 0) <= 0) {
    delete pl.mine;
    return;
  }
  const d = peekEcology(realm)?.deposits[s.id];
  if (!d) return;
  const was = pl.mine;
  pl.mine = d.ore <= 0 ? "out" : d.ore < d.start * PROSPECT_AT() ? "failing" : "working";
  if (pl.mine === "out" && was && was !== "out") {
    s.prosperity = clamp(s.prosperity - 3, 0, 100);
    count(realm, "busts");
    note(realm, day, s.id, "the mine is worked out: the town goes quiet");
  }
  // A strike: the prospectors find a new vein once the old one runs low or is gone.
  if (pl.mine !== "working" && huUnit(realm, "strike", s.id, day) < HU.strike()) {
    const finder = someone(c, ["miner", "prospector", "hunter"], "strike");
    const size = Math.max(20, Math.round(d.start * (0.5 + huUnit(realm, "vein", s.id, day) * 0.7)));
    d.ore = Math.round(d.ore + size);
    d.start = d.ore;
    delete d.closed;
    delete d.prospecting;
    delete d.movedOn;
    pl.mine = "working";
    pl.boom = day + HU.boomWeeks() * 7;
    s.prosperity = clamp(s.prosperity + 3, 0, 100);
    if (finder) c.evt("vein-found", finder.id, `vein:${s.id}:${day}`, `${finder.name} struck a new vein in the hills by ${s.name}; the mine is busy again`, 4, { why: "prospecting" });
    realmNews(realm, day, s.id, "mine", `A new vein has been struck at ${s.name}. Miners are coming from all over.`, 3, [s.name, ...(finder ? [finder.name] : [])]);
    count(realm, "strikes");
    note(realm, day, s.id, "a new vein struck: a boom");
  }
  // Bad air below.
  const miners = c.adults.filter((r) => r.job === "miner").sort(byIdOrder);
  if (pl.mine !== "out" && miners.length > 0 && huUnit(realm, "badair", s.id, day) < HU.badAir()) {
    const m = miners[Math.floor(huUnit(realm, "badair-who", s.id, day) * miners.length)]!;
    pl.badAir = day;
    c.evt("bad-air", m.id, `badair:${m.id}:${day}`, `${m.name} was brought up from the mine grey and choking from the bad air below`, 2, { why: "bad air in the mine" });
    count(realm, "bad-air");
  }
}
