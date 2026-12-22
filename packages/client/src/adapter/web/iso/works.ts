/**
 * What a place has built and is building (N96) in the 2.5D view, from the frame's `locale.built`: building sites as scaffolding round
 * walls rising stage by stage; its well, bath, cistern, watchtower with its beacon (a fire when lit), archery butts, manor or keep, town
 * hall and bell tower; charred ruins, shacks outside the gate and fallen houses; stalls on market day; the inn's yard with horses (or a
 * sagging sign when it is shut); a toll bar by the gate. How the roads are kept and which bridge is down shows on the roads themselves.
 */
import * as THREE from "three";
import { C, Scenery, type Building, type Locale } from "./scenery";

type Built = NonNullable<Locale["built"]>;
const CLOTH = [0xc0392b, 0x2e6b9e, 0xc8a020, 0x3a7a4a, 0x8a3a7a];

export class IsoWorks extends Scenery {
  /** `well`: people meet or draw water here, so there is a well whether or not the place dug a new one. */
  draw(built: Built | undefined, well: boolean, plan: readonly Building[]): void {
    if (!this.begin(built || well ? [built ?? null, well] : null, plan)) return;
    if (well || built?.works.includes("well")) this.well(!!built?.fouled, !!built?.works.includes("drain"));
    if (!built) return;
    built.sites.forEach((s, k) => this.site(s, k));
    for (const t of built.works) this.work(t, built);
    this.houses(built);

    // Stalls on market day (B6), more of them for a fair.
    const m = this.spot("stalls");
    if (built.market?.today && m) {
      for (let k = 0; k < 4; k++) this.stall(m.x + (k - 1.5) * 1.8, m.y - 1.3, CLOTH[k % CLOTH.length]!, k % 2 ? 0xc87a3a : 0xb03a2a, 1.35);
      if (built.market.fair) for (const s of [-1, 1]) this.flag(m.x + s * 3.6, m.y - 1.6, CLOTH[s > 0 ? 0 : 1]!, 2.8);
    }

    // The inn's yard: horses when busy, a crooked sign when shut (R4).
    if (built.inn) {
      const yard = this.spot("innyard");
      const n = built.inn.shut ? 0 : Math.min(4, Math.round(built.inn.busy * 4));
      if (yard && n > 0) {
        this.horses(yard.x - 0.4, yard.y, n, 0x5a3a22);
        this.box(yard.x + 2.4, yard.y, 0.9, 0.3, 0.4, C.wood);
      }
      const d = this.doorAt("inn");
      if (built.inn.shut && d) this.box(d.x + 0.7, d.y - 0.4, 0.6, 0.35, 0.05, 0x5a5048, 1.1).rotation.z = 0.5;
    }

    // A toll bar by the gate (R1).
    const g = this.spot("waiting");
    if (g && built.roads.some((r) => r.toll)) {
      this.post(g.x + 1.4, g.y - 0.8, 1.1, C.darkWood, 0.09);
      for (let k = 0; k < 5; k++) this.box(g.x + 1.1 - k * 0.5, g.y - 0.8, 0.5, 0.12, 0.12, k % 2 ? C.linen : 0xb8322a, 0.9);
      this.box(g.x - 1.4, g.y - 0.8, 0.12, 0.95, 0.12, C.darkWood);
    }
  }

  private well(fouled: boolean, drain: boolean): void {
    const s = this.spot("well");
    if (!s) return;
    this.cyl(s.x, s.y, 0.5, 0.55, C.stone, 0, 0.5, 12);
    this.cyl(s.x, s.y, 0.4, 0.02, fouled ? 0x4e5a2a : 0x2a4658, 0.55, 0.4, 12);
    for (const dx of [-0.5, 0.5]) this.post(s.x + dx, s.y, 1.45, C.darkWood, 0.05);
    this.put(new THREE.CylinderGeometry(0.07, 0.07, 1, 8).rotateZ(Math.PI / 2), C.wood, s.x, s.y, 1.1);
    this.roof(s.x, s.y, 1.4, 1, 0.45, C.thatch, 1.45);
    if (drain) for (let k = 0; k < 4; k++) this.patch(s.x + 0.4, s.y + 0.7 + k * 0.3, 0.34, 0.3, 0x3a3630, 0.022);
  }

  /** A building site: walls rising by stage, poles and planks round them, timber stacked by; a grey cloth over a stopped one. */
  private site(s: Built["sites"][number], k: number): void {
    const p = this.spot(`site${k}`);
    if (!p) return;
    const heavy = /keep|bell|tower|temple|wall|bridge/.test(s.kind);
    const w = heavy ? 2.6 : 2.4;
    const tall = (heavy ? 2.8 : 1.7) * Math.max(0.18, (s.stage + 1) / 4);
    const wall = heavy ? 0xb8b2a4 : C.rawWood;
    const y = p.y - 0.6;
    this.patch(p.x, y, w + 1.2, w + 0.6, 0x8a7450, 0.018);
    for (const dy of [-1, 1]) this.box(p.x, y + (dy * w) / 2 - dy * 0.1, w, tall, 0.2, wall);
    for (const dx of [-1, 1]) this.box(p.x + (dx * w) / 2 - dx * 0.1, y, 0.2, tall, w, wall);
    this.scaffold(p.x, y, w, w, Math.max(1.1, tall));
    if (s.stopped) this.box(p.x, y, w + 0.1, 0.06, w * 0.6, 0x77726a, tall);
    for (let j = 0; j < 3; j++) this.box(p.x + 1.9, p.y + 1.6, 0.9 - j * 0.12, 0.14, 0.5 - j * 0.14, C.paleWood, j * 0.14);
  }

  private work(t: string, built: Built): void {
    const s = this.spot({ hall: "townhall" }[t] ?? t);
    if (!s) return;
    switch (t) {
      case "cistern":
        this.cyl(s.x, s.y, 1, 0.8, C.stone, 0, 1, 14);
        this.cyl(s.x, s.y, 0.85, 0.03, C.water, 0.72, 0.85, 14);
        break;
      case "bath":
        this.box(s.x, s.y, 3, 1.2, 1.9, 0xd8d0c0);
        this.roof(s.x, s.y, 3.2, 2.3, 0.9, C.roof, 1.2);
        for (const dx of [-0.9, 0, 0.9]) this.cyl(s.x + dx, s.y + 1.05, 0.09, 1.15, C.paleStone);
        this.smoke(s.x + 1, s.y - 0.4, 2, 2.4);
        break;
      case "tower":
        this.cyl(s.x, s.y, 0.95, 3.8, C.stone, 0, 0.8, 10);
        this.cyl(s.x, s.y, 1.05, 0.5, C.darkStone, 3.8, 1.05, 10);
        this.box(s.x, s.y + 0.86, 0.45, 0.9, 0.1, 0x3a2a1c);
        if (built.beacon) {
          const fire = this.cone(s.x, s.y, 0.45, 1.1, 0xff7a1a, 4.3, 7, 0xff5a00);
          const light = new THREE.PointLight(0xff8a30, 2, 18);
          light.position.copy(fire.position);
          light.userData = { ...fire.userData };
          this.group.add(light);
        } else this.cyl(s.x, s.y, 0.35, 0.3, C.darkWood, 4.3);
        break;
      case "butts":
        for (const dx of [-1.2, 0, 1.2]) {
          this.box(s.x + dx, s.y - 2.3, 0.95, 0.95, 0.35, C.hay, 0.15);
          for (const [r, c] of [[0.38, 0xf2e6c8], [0.25, 0xb8322a], [0.1, 0xf0d060]] as const) this.put(new THREE.CylinderGeometry(r, r, 0.02 + (0.4 - r) * 0.08, 14).rotateX(Math.PI / 2), c, s.x + dx, s.y - 2.11, 0.65);
        }
        break;
      case "keep":
        this.cone(s.x, s.y, 4.6, 0.7, 0x6a7a4a, -0.1, 16).scale.set(1, 1, 0.9);
        this.box(s.x, s.y, 3.4, 5, 3.4, C.stone, 0.3);
        for (const [dx, dy] of [[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]] as const) {
          this.cyl(s.x + dx, s.y + dy, 0.7, 5.8, C.stone, 0.2, 0.65, 10);
          this.cone(s.x + dx, s.y + dy, 0.85, 1, C.roof, 6, 10);
        }
        this.box(s.x, s.y + 1.75, 0.9, 1.5, 0.12, 0x3a2a1c, 0.3);
        for (const dx of [-0.8, 0.8]) this.box(s.x + dx, s.y + 1.72, 0.18, 0.6, 0.06, C.black, 3.2);
        this.flag(s.x, s.y, 0xb8202a, 7.2, 1.6);
        break;
      case "manor":
        this.house(s.x - 0.4, s.y, 4, 2.6, 2.3, 0xcfc3a5, C.roof);
        this.house(s.x + 1.6, s.y + 0.8, 1.5, 2.2, 2, 0xcfc3a5, C.roof);
        for (const dx of [-1.7, -1.1, 0.3]) this.box(s.x + dx, s.y + 1.32, 0.35, 0.5, 0.05, 0x5a6a78, 1.2);
        break;
      case "hall":
        for (const dx of [-1.3, 0, 1.3]) for (const dy of [-0.8, 0.8]) this.cyl(s.x + dx, s.y + dy, 0.14, 1.1, C.paleStone);
        this.box(s.x, s.y, 3.4, 1.5, 2.1, 0xe0d4b0, 1.1);
        this.roof(s.x, s.y, 3.7, 2.6, 1.2, C.roof, 2.6);
        for (const dx of [-1, 0, 1]) this.box(s.x + dx, s.y + 1.07, 0.4, 0.6, 0.05, 0x5a6a78, 1.6);
        break;
      case "bell":
        this.box(s.x, s.y, 1.1, 3.6, 1.1, C.stone);
        for (const dx of [-0.42, 0.42]) for (const dy of [-0.42, 0.42]) this.post(s.x + dx, s.y + dy, 4.8, C.stone, 0.12);
        this.cyl(s.x, s.y, 0.3, 0.45, built.bell ? 0xd4a017 : 0x8a7440, 3.95, 0.15);
        this.cone(s.x, s.y, 0.95, 1, C.roof, 4.8, 4).rotation.y = Math.PI / 4;
        break;
    }
  }

  /** Houses lost and thrown up (B3): charred shells, fallen-in homes, shacks outside the gate. */
  private houses(built: Built): void {
    const h = built.houses;
    if (!h) return;
    const ruins = this.spot("ruins");
    if (ruins) for (let k = 0; k < Math.min(3, h.ruins); k++) {
      const x = ruins.x - 2 + k * 2;
      const y = ruins.y - 0.7;
      this.patch(x, y, 1.7, 1.5, 0x241c18, 0.02);
      this.box(x - 0.6, y, 0.2, 0.9, 1.3, 0x3a322c);
      this.box(x, y - 0.6, 1.3, 0.55, 0.2, 0x3a322c);
      this.box(x + 0.2, y + 0.1, 1.2, 0.1, 0.1, C.soot, 0.35, 0.5).rotation.z = 0.4;
    }
    const fallen = this.spot("fallen");
    if (fallen) for (let k = 0; k < Math.min(3, h.fallen); k++) {
      const x = fallen.x - 2 + k * 2;
      const y = fallen.y - 0.3;
      this.box(x, y - 0.5, 1.4, 0.7, 0.2, 0x9a8a70);
      this.roof(x, y + 0.1, 1.5, 1.4, 0.5, 0x8a7440, 0.05).rotation.z = 0.12;
      this.box(x + 0.5, y + 0.5, 0.1, 1, 0.1, C.darkWood).rotation.z = -0.4;
    }
    const shacks = this.spot("shacks");
    if (shacks) for (let k = 0; k < Math.min(10, h.shacks); k++) {
      const x = shacks.x - 3.6 + (k % 5) * 1.75;
      const y = shacks.y - 1 + Math.floor(k / 5) * 1.9;
      this.box(x, y, 1.1, 0.75, 0.95, k % 2 ? 0x7a6548 : 0x6a5a48);
      this.box(x, y, 1.35, 0.08, 1.25, k % 3 ? C.thatch : 0x5a5048, 0.82).rotation.x = 0.16;
      this.box(x, y + 0.49, 0.36, 0.55, 0.03, 0x2e241a);
    }
  }
}
