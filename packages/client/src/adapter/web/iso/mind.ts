/**
 * Inner life (N98) in the 2.5D view, from the frame's `locale.mind`: the table at the inn, the bench by the hall and the youths' corner
 * where the same few people meet (D5); the fence between two neighbours' houses they quarrel over (D1); houses left by a family that moved
 * away, shutters across the door (P7); a white banner where an oath was sworn in public (P9). Who meets there, who quarrels, the mad and
 * the drunk are the place's own people.
 */
import { C, Scenery, type Building, type Locale } from "./scenery";

type Mind = NonNullable<Locale["mind"]>;

export class IsoMind extends Scenery {
  draw(mind: Mind | undefined, plan: readonly Building[]): void {
    if (!this.begin(mind, plan) || !mind) return;
    for (const c of mind.circles) {
      if (c.kind === "regulars") {
        const s = this.spot("regulars");
        if (!s) continue;
        this.barrel(s.x, s.y);
        this.cyl(s.x, s.y, 0.42, 0.06, C.paleWood, 0.52, 0.42, 12);
        for (const [dx, dy] of [[-0.15, -0.1], [0.18, 0.05], [0, 0.2]] as const) this.cyl(s.x + dx, s.y + dy, 0.05, 0.13, 0xb08050, 0.58);
      } else if (c.kind === "bench") {
        const s = this.spot("bench");
        if (s) this.bench(s.x, s.y + 0.1, 2.6, 0.35);
      } else if (c.kind !== "well") {
        const s = this.spot("speech");
        if (s) for (const [dx, up] of [[0, 0], [0.45, 0], [0.22, 0.45]] as const) this.barrel(s.x - 0.2 + dx, s.y, up);
      }
    }
    if (mind.quarrel && mind.quarrel.homes.length === 2) {
      // The fence they quarrel over, by the first one's door, a rail torn off it.
      const d = this.doorOf(mind.quarrel.homes[0]);
      if (d) {
        this.fence(d.x + 2, d.y + 0.4, d.x + 2, d.y + 1.7);
        this.box(d.x + 2.3, d.y + 1.5, 0.9, 0.06, 0.06, C.wood, 0, 0.7);
      }
    }
    for (const id of mind.shut) {
      const d = this.doorOf(id);
      if (!d) continue;
      this.box(d.x, d.y - 0.46, 0.6, 0.85, 0.05, 0x3a2e24, 0.1);
      for (const up of [0.3, 0.7]) this.box(d.x, d.y - 0.42, 0.7, 0.08, 0.04, 0x6a563c, up);
    }
    if (mind.oath) {
      const d = this.doorAt(mind.oath === "hall" ? "hall" : "temple", "hall", "temple");
      if (d) this.flag(d.x + 1.2, d.y + 0.4, 0xf6f2ea, 2.4, 1.2);
    }
  }
}
