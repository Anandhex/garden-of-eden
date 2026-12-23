/**
 * People and beasts in the 2.5D view (G7): upright sprites that face the camera, casting the sun's shadow and a
 * soft one of their own. A person's four layers (body, clothes tinted by `look.tint`, hair by a pick from the id,
 * trim by `look.trim`) are baked once per look into one strip of all twelve walk frames (bake.ts); a beast trots
 * from its sheet. Each walks along the tiles the server gives, round whoever is in the way (walk.ts); which drawing shows
 * follows the camera's turn. Someone in a doorway is drawn just outside the building (massing.ts).
 */
import * as THREE from "three";
import type { Actor as ActorData } from "@garden-of-eden/shared/view";
import { ART_TILE, framesOf, lookOf, PERSON_LAYERS, PERSON_STEPS, warnMissing } from "../art";
import { hexColor, pixelTexture, setUv, sheetMaterial, spriteGeometry, type Atlas } from "./atlas";
import { bakeLayers, lookKey } from "./bake";
import { dirOf, screenFacing, screenSide, type Dir } from "./camera";
import type { IsoCtx } from "./ctx";
import { HEADROOM, outfitKey, outfitOf, paintOutfit, type Outfit } from "./dress";
import { disposeGroup, heldThing, juggle, Train, workTool } from "./gear";
import { nudgeOut, type Box } from "./massing";
import { BODY, LOST, NEAR_AFTER_SKIP, Walker, type Pt } from "./walk";
import { plantArt } from "./plants";
import { hasWildArt, herdSpots, wildArt, type WildArt } from "./wildlife";

/** Tiles each kind covers in a game minute (`paceOf` in shared crowd.ts for townsfolk; seven on the road). */
const TILES_A_MINUTE: Record<ActorData["kind"], number> = { player: 7, npc: 5, companion: 7, creature: 3, folk: 5, traveller: 7, plant: 7 };
/** The player's own step, in milliseconds. */
const PLAYER_STEP = 90;
const HAIR = [0x3b2a20, 0x6a4428, 0x9a6a3a, 0xc8a060, 0x2a2a30, 0x8a3a24, 0xb0aaa0, 0x5a4a3a];
const PLAIN_TRIM = 0x6e5036;
const CYCLE = [1, 0, 2, 0];
const DIRS: Dir[] = ["s", "n", "e", "w"];
const STRIDE = 0.3;

const idHash = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
};

/** Baked people, by look. */
const baked = new Map<string, { tex: THREE.CanvasTexture; w: number; h: number }>();

/** One picture of a person's twelve walk frames: the four layers tinted, their outfit painted over them (dress.ts), room over the head for a hat. */
function bakePerson(atlas: Atlas, tints: number[], outfit: Outfit): { tex: THREE.CanvasTexture; w: number; h: number } | null {
  const key = `${lookKey("people/body", tints)}|${outfitKey(outfit)}`;
  const hit = baked.get(key);
  if (hit) return hit;
  const first = atlas.frame(`people/body/s0.${PERSON_LAYERS[0]}`);
  if (!first) return null;
  const w = first.w;
  const u = w / 16;
  const top = HEADROOM * u;
  const h = first.h + top;
  const canvas = document.createElement("canvas");
  canvas.width = w * DIRS.length * PERSON_STEPS;
  canvas.height = h;
  const c = canvas.getContext("2d")!;
  DIRS.forEach((d, di) => {
    for (let s = 0; s < PERSON_STEPS; s++) {
      const layers = PERSON_LAYERS.map((l, i) => ({ px: atlas.pixels(`people/body/${d}${s}.${l}`), tint: tints[i]! }));
      if (layers.some((l) => !l.px)) continue;
      const px = bakeLayers(layers as Array<{ px: Uint8ClampedArray; tint: number }>, w, first.h);
      const x0 = (di * PERSON_STEPS + s) * w;
      c.putImageData(new ImageData(new Uint8ClampedArray(px), w, first.h), x0, top);
      paintOutfit(outfit, d === "w" ? "e" : d, tints[1]!, tints[2]!, tints[3]!, (x, y, pw, ph, colour) => {
        c.fillStyle = `#${colour.toString(16).padStart(6, "0")}`;
        c.fillRect(x0 + (d === "w" ? 16 - x - pw : x) * u, top + y * u, pw * u, ph * u);
      });
    }
  });
  const out = { tex: pixelTexture(new THREE.CanvasTexture(canvas)), w, h };
  baked.set(key, out);
  return out;
}

let shadowMaterial: THREE.MeshBasicMaterial | null = null;

export class IsoActor {
  readonly mesh: THREE.Mesh;
  private shadow: THREE.Mesh;
  private material: THREE.MeshLambertMaterial;
  private geometry: THREE.PlaneGeometry | null = null;
  private look: string | null = null;
  /** What a life has left on the body (N93), drawn as small shapes on the figure: built when `look.life` changes. */
  private lifeKey = "";
  private life: THREE.Group | null = null;
  /** N95: the mark of a felt feeling over the head (a small coloured gem), rebuilt when the feeling's kind changes. */
  private feelingKey = "";
  private feeling: THREE.Mesh | null = null;
  /** N98: the inner life on the body (a red nose, a holy symbol, a broken oath's mark), rebuilt when `look.mind` or `look.kin` changes. */
  private mindKey = "";
  private mindMarks: THREE.Group | null = null;
  /** N95 step 5: a made creature's features (horns, thorns, eyes, a glow, wings, frost, bones), rebuilt when `look.form` changes. */
  private formKey = "";
  private formMarks: THREE.Group | null = null;
  /** What they hold, and what follows them on the ground (a horse under them, a cart). */
  private frameOf = { broad: 1, tall: 1 };
  private holdKey = "";
  private held: THREE.Group | null = null;
  private trainKey = "";
  private train: Train | null = null;
  private mode: "person" | "beast" | "wild" | "grave" | "plain" = "plain";
  /** An animal painted here rather than from the sheets (N116), and the rest of its herd standing about it. */
  private wild: WildArt | null = null;
  private herd: THREE.Mesh[] = [];
  private strip: { w: number; h: number; foot: [number, number] } | null = null;
  private facing: Dir = "s";
  private shown = "";
  /** Where the walk has got to (scene units, tile middles), before the doorway nudge. */
  readonly walk: Walker;
  /** Fading out here, to come in again where the server has them. */
  private leaping = false;
  /** Seen walking, a little longer than they are, so a slow step isn't a stutter. */
  private afoot = false;
  private lungeAt: { x: number; z: number; t: number } | null = null;
  private flashUntil = 0;
  private fade: { from: number; to: number; t: number; done?: () => void } | null = null;
  private alpha = 1;
  data: ActorData;

  constructor(
    private readonly ctx: IsoCtx,
    a: ActorData,
  ) {
    this.data = a;
    this.walk = new Walker(a.id, a.x - ctx.origin.x + 0.5, a.y - ctx.origin.y + 0.5);
    this.walk.player = a.kind === "player";
    this.material = new THREE.MeshLambertMaterial({ alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0x000000 });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material);
    this.mesh.castShadow = true;
    this.mesh.userData.actor = a.id;
    shadowMaterial ??= new THREE.MeshBasicMaterial({ map: ctx.atlas.texture("fx"), transparent: true, opacity: 0.55, depthWrite: false, color: 0x000000 });
    const sf = ctx.atlas.frame("fx/shadow");
    this.shadow = new THREE.Mesh(sf ? spriteGeometry(ctx.atlas, "fx/shadow").clone().rotateX(-Math.PI / 2).center() : new THREE.CircleGeometry(0.3, 12).rotateX(-Math.PI / 2), sf ? shadowMaterial : new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
    this.shadow.renderOrder = 1;
    ctx.scene.add(this.mesh, this.shadow);
    this.facing = a.facing ?? "s";
    this.set(a);
  }

  /** New facts from the server: how it looks, which way it faces. */
  set(a: ActorData): void {
    this.data = a;
    if (a.facing && !this.walking) this.facing = a.facing;
    const key = `${a.look.sprite}|${a.look.tint ?? ""}|${a.look.trim ?? ""}|${a.look.kin?.hair ?? ""}|${a.look.species ?? ""}|${a.look.sex ?? ""}|${a.look.age ?? ""}|${a.look.cls ?? ""}|${a.look.job ?? ""}|${a.look.herd ?? 1}|${a.kind === "plant" ? a.look.size : ""}`;
    if (key !== this.look) {
      this.look = key;
      this.build(a);
      this.mindKey = "";
    }
    const feelingKey = a.look.feeling ? `${a.look.feeling.kind}|${a.look.feeling.colour}` : "";
    if (feelingKey !== this.feelingKey) {
      this.feelingKey = feelingKey;
      this.markFeeling(a.look.feeling ?? null);
    }
    const formKey = a.look.form ? JSON.stringify(a.look.form) : "";
    if (formKey !== this.formKey) {
      this.formKey = formKey;
      this.dressForm(a.look.form ?? null);
    }
    const lifeKey = (a.look.life ?? []).join(",");
    if (lifeKey !== this.lifeKey) {
      this.lifeKey = lifeKey;
      this.dressLife(a.look.life ?? []);
    }
    const mindKey = JSON.stringify([a.look.mind?.tags ?? [], Math.round((a.look.mind?.strain ?? 0) * 10), a.look.kin ?? null]);
    if (mindKey !== this.mindKey) {
      this.mindKey = mindKey;
      this.dressMind(a.look.mind ?? null, a.look.kin ?? null);
    }
    const holdKey = a.look.hold ? `${a.look.hold}|${a.look.holdColour ?? a.look.trim ?? ""}` : "";
    if (holdKey !== this.holdKey) {
      this.holdKey = holdKey;
      if (this.held) {
        this.mesh.remove(this.held);
        disposeGroup(this.held);
      }
      this.held = a.look.hold ? heldThing(a.look.hold, hexColor(a.look.holdColour ?? a.look.trim ?? "#b03030")) : null;
      if (this.held) this.mesh.add(this.held);
    }
    const trainKey = `${a.look.mount ? 1 : 0}|${a.look.cart ?? ""}`;
    if (trainKey !== this.trainKey) {
      this.trainKey = trainKey;
      this.train?.destroy();
      this.train = a.look.mount || a.look.cart ? new Train(this.ctx, !!a.look.mount, a.look.mount ? null : a.look.cart!, idHash(a.id)) : null;
    }
    this.train?.name(a.look.beasts ?? []);
    // The room they take: a child less, a horse or a cart more; a bird overhead none. The player and those lying down don't give way.
    const lies = !!a.look.lying || a.look.sprite === "fx/grave";
    this.walk.body = this.wild?.up || a.kind === "plant" ? 0 : a.look.mount || a.look.cart ? 0.6 : BODY * Math.min(1.5, Math.max(0.7, (a.look.size ?? 0.88) / 0.88));
    this.walk.firm = a.kind === "player" || lies;
    this.pose(true);
  }

  private build(a: ActorData): void {
    const atlas = this.ctx.atlas;
    const kind = lookOf(a.look.sprite);
    const tint = a.look.tint ? hexColor(a.look.tint) : 0xffffff;
    const frames = framesOf(a.look.sprite);
    const art = frames.length > 0 && frames.every((f) => atlas.frame(f));
    if (!art && a.kind !== "plant") warnMissing(a.look.sprite);
    this.material.color.set(0xffffff);
    this.wild = null;
    this.gather(1, 0, null);
    if (kind === "person" && art) {
      // N98 M1: the family's hair when the server gives a likeness, else a pick from the id.
      const outfit = outfitOf(a.look, idHash(a.id));
      this.frameOf = { broad: outfit.broad, tall: outfit.tall };
      const b = bakePerson(atlas, [outfit.skin, tint, outfit.hair ?? HAIR[(a.look.kin?.hair ?? idHash(a.id)) % HAIR.length]!, a.look.trim ? hexColor(a.look.trim) : PLAIN_TRIM], outfit);
      if (b) {
        this.mode = "person";
        this.material.map = b.tex;
        const f = atlas.frame(`people/body/s0.${PERSON_LAYERS[0]}`)!;
        // The picture is taller than the art by the room over the head; the feet are where they were, from the bottom.
        const foot: [number, number] = [f.foot[0], f.foot[1] + (b.h - f.h)];
        this.strip = { w: b.w, h: b.h, foot };
        this.setPlane(b.w, b.h, foot);
      }
    } else if (a.kind === "plant") {
      this.mode = "wild";
      const { art: w, n } = plantArt(a.look.sprite, a.look.species ?? "", (a.look.size ?? 1) < 1);
      this.wild = w;
      this.material.map = w.map;
      this.strip = null;
      this.setPlane(w.w, w.h, [w.w / 2, w.h]);
      this.gather(n, idHash(a.id), w);
    } else if (a.look.sprite === "creature/beast" && !a.look.form && hasWildArt(a.look.species)) {
      this.mode = "wild";
      const w = (this.wild = wildArt(a.look.species));
      this.material.map = w.map;
      this.strip = null;
      this.setPlane(w.w, w.h, [w.w / 2, w.h]);
      this.gather(a.look.herd ?? 1, idHash(a.id), w);
    } else if ((kind === "beast" || kind === "grave") && art) {
      this.mode = kind;
      const f = atlas.frame(frames[0]!)!;
      this.material.map = sheetMaterial(atlas, f.sheet).map;
      if (a.look.sprite === "creature/beast") this.material.color.set(tint);
      // N95 step 5: a made kind drawn from another's art takes its tint halfway, so a thorn-wolf is a wolf gone green.
      else if (a.look.form?.tint) this.material.color.set(0xffffff).lerp(new THREE.Color(a.look.form.tint), 0.5);
      this.strip = null;
      this.setPlane(f.w, f.h, f.foot);
    } else {
      // No art: a plain upright shape in the actor's colour.
      this.mode = "plain";
      this.material.map = null;
      this.material.color.set(tint);
      this.setPlane(10, kind === "beast" ? 10 : 18, [5, kind === "beast" ? 10 : 18]);
    }
    this.material.needsUpdate = true;
    this.shown = "";
  }

  /**
   * N95: a felt feeling as a small gem over the head in its kind's colour (a kind the world made has its own colour too). Over the
   * name's height, so it reads at a glance across a square: who is grieving, who is seething, who is glad.
   */
  private markFeeling(f: { kind: string; colour: string } | null): void {
    if (this.feeling) {
      this.mesh.remove(this.feeling);
      this.feeling.geometry.dispose();
      (this.feeling.material as THREE.Material).dispose();
      this.feeling = null;
    }
    if (!f) return;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: new THREE.Color(f.colour) }));
    gem.position.set(0, this.mode === "beast" ? 0.95 : 1.5, 0.04);
    gem.userData.feeling = f.kind;
    this.feeling = gem;
    this.mesh.add(gem);
  }

  /**
   * N95 step 5: what makes a made creature its own kind, as small shapes on its figure (children of the plane, so they turn and scale
   * with it): horns on the brow, thorns down the back, eyes that shine in the dark, a glow about it, wings, frost at its feet, bones.
   */
  private dressForm(form: { features: readonly string[]; glow?: string | undefined; tint?: string | undefined } | null): void {
    if (this.formMarks) {
      this.mesh.remove(this.formMarks);
      this.formMarks.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      this.formMarks = null;
    }
    if (!form || form.features.length === 0) return;
    const g = new THREE.Group();
    const glow = new THREE.Color(form.glow ?? "#ffd070");
    const bone = new THREE.MeshLambertMaterial({ color: 0xe8e0c8 });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0.02, rz = 0) => {
      const m = new THREE.Mesh(geo, mat.clone());
      m.position.set(x, y, z);
      m.rotation.z = rz;
      g.add(m);
    };
    for (const f of form.features) {
      if (f === "horns") {
        add(new THREE.ConeGeometry(0.03, 0.14, 6), bone, 0.22, 0.62, 0.02, -0.4);
        add(new THREE.ConeGeometry(0.03, 0.14, 6), bone, 0.3, 0.62, 0.02, -0.4);
      } else if (f === "thorns") {
        const green = new THREE.MeshLambertMaterial({ color: new THREE.Color(form.tint ?? "#4a6a2a").multiplyScalar(0.7) });
        for (let i = 0; i < 5; i++) add(new THREE.ConeGeometry(0.025, 0.1, 5), green, -0.2 + i * 0.09, 0.52 + (i % 2) * 0.02);
      } else if (f === "eyes") {
        const eye = new THREE.MeshBasicMaterial({ color: glow });
        add(new THREE.SphereGeometry(0.02, 6, 6), eye, 0.28, 0.45, 0.05);
        add(new THREE.SphereGeometry(0.02, 6, 6), eye, 0.33, 0.45, 0.05);
      } else if (f === "glow") {
        add(new THREE.CircleGeometry(0.45, 20), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.18, depthWrite: false }), 0.05, 0.3, -0.03);
      } else if (f === "frost") {
        add(new THREE.RingGeometry(0.2, 0.36, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }), 0.05, 0.02);
      } else if (f === "wings") {
        const skin = new THREE.MeshBasicMaterial({ color: new THREE.Color(form.tint ?? "#604050").multiplyScalar(0.8), side: THREE.DoubleSide });
        const wing = () => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.35, 0.3, 0), new THREE.Vector3(-0.1, 0.05, 0)]);
        add(wing(), skin, 0, 0.5, -0.02);
        add(wing(), skin, 0.08, 0.5, 0.03, 0.3);
      } else if (f === "bones") {
        for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 5), bone, -0.1 + i * 0.1, 0.35, 0.05, Math.PI / 2);
      }
    }
    this.formMarks = g;
    this.mesh.add(g);
  }

  /**
   * N93: mourning black (an armband and a veil band at the head), a crutch or a stick, an eye patch, a lost hand (the sleeve's end tied
   * off), a stoop (the figure bent a little), a veteran's worn scarf, ragged edges for a street child. Children of the figure's plane, so
   * they turn and scale with it.
   */
  private dressLife(tags: readonly string[]): void {
    if (this.life) {
      this.mesh.remove(this.life);
      this.life.traverse((c) => {
        const m = c as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      this.life = null;
    }
    this.mesh.rotation.x = 0;
    this.mesh.userData.stoop = tags.includes("stoop") ? 0.12 : tags.includes("tired") ? 0.08 : 0;
    this.mesh.userData.limp = tags.includes("crutch") || tags.includes("stick") || tags.includes("blind");
    if (tags.length === 0) return;
    const g = new THREE.Group();
    const box = (w: number, h: number, d: number, color: number, x: number, y: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
      m.position.set(x, y, 0.03);
      g.add(m);
    };
    if (tags.includes("mourning")) {
      box(0.1, 0.05, 0.02, 0x111114, -0.15, 0.82);
      box(0.3, 0.06, 0.02, 0x111114, 0, 1.22);
    }
    if (tags.includes("crutch")) {
      box(0.04, 0.85, 0.03, 0x8a6a42, 0.2, 0.43);
      box(0.14, 0.04, 0.03, 0x8a6a42, 0.2, 0.86);
    } else if (tags.includes("stick")) box(0.035, 0.7, 0.03, 0x6a5232, 0.2, 0.35);
    if (tags.includes("eye_patch")) box(0.08, 0.06, 0.02, 0x101010, 0.05, 1.12);
    if (tags.includes("one_hand")) box(0.07, 0.07, 0.02, 0xd8cfb8, -0.2, 0.58);
    if (tags.includes("blind")) box(0.22, 0.05, 0.02, 0xd8cfb8, 0, 1.12);
    if (tags.includes("scar")) box(0.02, 0.1, 0.02, 0x9a4a40, -0.04, 1.08);
    if (tags.includes("veteran")) box(0.24, 0.06, 0.02, 0x5a6a4a, 0, 0.98);
    if (tags.includes("with_child")) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8).scale(1, 1.05, 0.7), new THREE.MeshLambertMaterial({ color: 0xc9b79a }));
      m.position.set(0, 0.6, 0.04);
      g.add(m);
    }
    if (tags.includes("ragged")) box(0.26, 0.05, 0.02, 0x6a5a48, 0, 0.3);
    // N97 G4: an official who skims wears a fine new coat (a rich crimson front with a gold trim).
    if (tags.includes("fine_coat")) {
      box(0.28, 0.4, 0.02, 0x8a1a2a, 0, 0.62);
      box(0.28, 0.04, 0.025, 0xd8b040, 0, 0.84);
    }
    // N128: what they want for. Arms folded tight and breath in the air when cold, a hand on an empty belly, dark under the eyes when worn out.
    if (tags.includes("cold")) {
      box(0.34, 0.07, 0.05, 0xd8b8a0, 0, 0.72);
      for (const [x, y, s] of [[0.14, 1.06, 0.05], [0.21, 1.11, 0.035]] as const) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(s, 7, 5), new THREE.MeshLambertMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.6 }));
        m.position.set(x, y, 0.06);
        g.add(m);
      }
    } else if (tags.includes("hungry")) {
      box(0.2, 0.06, 0.04, 0xd8b8a0, 0.04, 0.6);
      box(0.08, 0.08, 0.045, 0xc8a088, -0.04, 0.6);
    }
    if (tags.includes("tired")) for (const x of [-0.05, 0.06]) box(0.05, 0.02, 0.02, 0x6a5068, x, 1.08);
    // N123: blood on the front of them, from a fight or a wound.
    if (tags.includes("bloody")) for (const [w, h, x, y] of [[0.13, 0.12, 0.05, 0.74], [0.07, 0.16, 0.1, 0.62], [0.06, 0.05, -0.09, 0.66], [0.05, 0.06, 0.06, 1.1]] as const) box(w, h, 0.02, 0x8a1010, x, y);
    // N123: wrapped up against the weather: a cloak from the shoulders, and a hood over the head in the wet.
    if (tags.includes("cloak") || tags.includes("hood")) {
      const wool = [0x5a4a36, 0x4a5240, 0x6a4a3a, 0x4a4a58, 0x705c40][idHash(this.data.id) % 5]!;
      const cloth = new THREE.MeshLambertMaterial({ color: wool, side: THREE.DoubleSide });
      const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.27, 0.56, 10, 1, true, 0.55, Math.PI * 2 - 1.1), cloth);
      cape.position.set(0, 0.55, 0);
      g.add(cape);
      if (tags.includes("hood")) {
        const hood = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8, 0.6, Math.PI * 2 - 1.2, 0, Math.PI * 0.62).rotateY(Math.PI / 2), cloth);
        hood.position.set(0, 1.03, 0);
        g.add(hood);
      }
    }
    this.life = g;
    this.mesh.add(g);
  }

  /**
   * N98: strain darkens the face and slumps the walk (the figure bent and a little shorter); a drinker's red nose; a drunk staggers at
   * night and the mad sway (the pose reads `sway`); a holy symbol on a chain, a lapsed one's pale mark where it hung; a family's nose
   * (M1, a small box at the face) and build (the figure a little broader or slighter).
   */
  private dressMind(m: { strain: number; tags: string[] } | null, kin: { hair: number; build: number; nose: number } | null): void {
    if (this.mindMarks) {
      this.mesh.remove(this.mindMarks);
      this.mindMarks.traverse((c) => {
        const x = c as THREE.Mesh;
        x.geometry?.dispose();
        (x.material as THREE.Material | undefined)?.dispose();
      });
      this.mindMarks = null;
    }
    const strain = m?.strain ?? 0;
    const tags = m?.tags ?? [];
    this.mesh.userData.slump = strain >= 0.4 ? 0.06 + 0.12 * (strain - 0.4) : 0;
    this.mesh.userData.sway = tags.includes("drunk") ? 0.18 : tags.includes("raving") || tags.includes("holy_mad") ? 0.1 : 0;
    this.mesh.userData.broad = kin ? 1 + kin.build * 0.06 : 1;
    // A darker face tint under strain (the whole figure, gently).
    const k = 1 - Math.min(0.35, strain * 0.4);
    if (this.mode === "person") this.material.color.setRGB(k, k, k * 0.97);
    const g = new THREE.Group();
    const box = (w: number, h: number, d: number, color: number, x: number, y: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
      b.position.set(x, y, 0.035);
      g.add(b);
    };
    if (kin && this.mode === "person") box(0.04 + kin.nose * 0.015, 0.05 + kin.nose * 0.015, 0.02, 0xc89a7a, 0, 1.08);
    if (tags.includes("red_nose")) box(0.06, 0.05, 0.025, 0xc8302a, 0, 1.08);
    if (tags.includes("holy_symbol")) {
      box(0.02, 0.14, 0.02, 0xd8c070, 0, 0.88);
      box(0.08, 0.02, 0.02, 0xd8c070, 0, 0.9);
    }
    if (tags.includes("lapsed")) box(0.05, 0.05, 0.02, 0xd8cfb8, 0, 0.88);
    if (tags.includes("holy_mad")) box(0.3, 0.5, 0.02, 0xe8e4d8, 0, 0.55);
    if (tags.includes("oathbreaker")) box(0.06, 0.06, 0.02, 0x3a2a2a, 0.12, 0.98);
    if (g.children.length === 0) return;
    this.mindMarks = g;
    this.mesh.add(g);
  }

  /** The horses they ride or drive, for the pointer. */
  get horses(): THREE.Object3D[] {
    return this.train?.pickable ?? [];
  }

  /** The rest of a herd or a flock (N116), sharing the first one's picture. */
  private gather(n: number, seed: number, art: WildArt | null): void {
    for (const m of this.herd) this.mesh.remove(m);
    this.herd = [];
    if (!art || !this.geometry) return;
    for (const at of herdSpots(n, seed, art)) {
      const m = new THREE.Mesh(this.geometry, this.material);
      m.position.set(at.x / art.scale, 0, at.z / art.scale);
      m.castShadow = true;
      m.userData.actor = this.data.id;
      this.herd.push(m);
      this.mesh.add(m);
    }
  }

  private setPlane(w: number, h: number, foot: [number, number]): void {
    this.geometry?.dispose();
    const pw = w / ART_TILE;
    const ph = h / ART_TILE;
    const g = new THREE.PlaneGeometry(pw, ph);
    g.translate(pw / 2 - foot[0] / ART_TILE, ph / 2 - (h - foot[1]) / ART_TILE, 0);
    const n = g.getAttribute("normal") as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.8, 0.6);
    this.geometry = g;
    this.mesh.geometry = g;
  }

  /** Show the drawing for the facing (turned by the camera) and the stride. */
  private pose(force = false): void {
    const step = this.walking ? CYCLE[Math.floor(this.stride / STRIDE) % CYCLE.length]! : 0;
    const atlas = this.ctx.atlas;
    if (this.mode === "person" && this.strip && this.geometry) {
      const d = screenFacing(this.ctx.yaw, this.facing);
      const name = `${d}${step}`;
      if (!force && name === this.shown) return;
      this.shown = name;
      const i = DIRS.indexOf(d) * PERSON_STEPS + step;
      const n = DIRS.length * PERSON_STEPS;
      setUv(this.geometry, { u0: i / n, u1: (i + 1) / n, v0: 0, v1: 1 });
    } else if (this.mode === "beast" && this.geometry) {
      const name = `${this.data.look.sprite}/${screenSide(this.ctx.yaw, this.facing)}${this.walking ? Math.floor(this.stride / 0.35) % 2 : 0}`;
      if (!force && name === this.shown) return;
      this.shown = name;
      const f = atlas.frame(name);
      if (f) setUv(this.geometry, atlas.uv(f));
    } else if (this.mode === "wild" && this.geometry) {
      const side = screenSide(this.ctx.yaw, this.facing);
      if (!force && side === this.shown) return;
      this.shown = side;
      setUv(this.geometry, side === "e" ? { u0: 0, u1: 1, v0: 0, v1: 1 } : { u0: 1, u1: 0, v0: 0, v1: 1 });
    } else if (this.mode === "grave" && this.geometry && (force || this.shown !== "grave")) {
      this.shown = "grave";
      const f = atlas.frame("fx/grave");
      if (f) setUv(this.geometry, atlas.uv(f));
    }
  }

  get x(): number {
    return this.walk.x;
  }

  get z(): number {
    return this.walk.z;
  }

  private get stride(): number {
    return this.walk.gone;
  }

  /**
   * Walk to where the server says, along its route if it gave one, at the pace the clock is going (`minute`: ms a game minute lasts now).
   * Someone too far behind, or gone far while hours went by (`skipped`), fades out and comes in again there: nobody jumps in plain sight.
   */
  goTo(a: ActorData, minute: number, skipped = false): void {
    const o = this.ctx.origin;
    const at = (t: { x: number; y: number }): Pt => ({ x: t.x - o.x + 0.5, z: t.y - o.y + 0.5 });
    const to = at(a);
    const w = this.walk;
    if (this.leaping) {
      w.goal = to;
      return;
    }
    const far = Math.hypot(to.x - w.x, to.z - w.z);
    if (w.player) {
      if (far > 6) return w.place(to);
      w.send(to, [to], minute, 1);
      // The player's own steps keep up with the keys.
      w.speed = Math.max(1000 / Math.min(PLAYER_STEP, this.ctx.core.frame.stepMs), w.left / 0.12);
      return;
    }
    w.send(to, (a.route ?? [a]).map(at), minute, TILES_A_MINUTE[this.data.kind]);
    if (w.left > LOST || (skipped && far > NEAR_AFTER_SKIP)) return this.leap();
    // A limp, a crutch, a stick or blindness slows the walk (N93).
    if (this.mesh.userData.limp) w.speed = Math.max(0.4, w.speed / 1.4);
  }

  private leap(): void {
    this.leaping = true;
    this.walk.path = [];
    this.fadeOut(() => {
      this.leaping = false;
      this.walk.place(this.walk.goal);
      this.fadeIn();
    });
  }

  get walking(): boolean {
    return this.afoot;
  }

  /** The point above the head (scene units), for names and bubbles. */
  head(): { x: number; y: number; z: number } {
    const size = this.data.look.size ?? 1;
    const h = (this.data.look.lying ? 0.5 : this.wild ? this.wild.up + (this.wild.h * this.wild.scale) / ART_TILE : this.mode === "beast" ? 0.85 : 1.35 * this.frameOf.tall) + (this.train?.lift ?? 0) / size;
    return { x: this.mesh.position.x, y: this.ctx.height.scene(this.mesh.position.x, this.mesh.position.z) + h * size + 0.1, z: this.mesh.position.z };
  }

  update(delta: number, now: number, boxes: Box[]): void {
    // The walking itself is done for everyone at once (walk.ts), so they keep out of each other's way.
    const w = this.walk;
    const was = this.afoot;
    this.afoot = w.walking ? w.going > 0.12 : w.going > 0.6;
    if (this.afoot && w.walking) {
      // They turn when they are plainly going another way, not at every side step.
      const hx = Math.abs(w.head.x);
      const hz = Math.abs(w.head.z);
      const across = this.facing === "e" || this.facing === "w";
      if (across ? hx > hz * 0.75 : hz > hx * 0.75) this.facing = across ? (w.head.x > 0 ? "e" : "w") : w.head.z > 0 ? "s" : "n";
      else this.facing = dirOf(w.head.x, w.head.z);
    }
    if (was && !this.afoot && this.data.facing) this.facing = this.data.facing;
    const bob = this.walking ? Math.abs(Math.sin((this.stride / STRIDE) * Math.PI)) * 0.06 : 0;
    const p = nudgeOut(boxes, this.x, this.z);
    let lx = 0;
    let lz = 0;
    // In the line (N110): a jab at whoever is in front, each in their own time.
    if (this.data.look.fight && !this.walking && !this.lungeAt && this.facing) {
      const beat = 900 + ((Math.abs(this.x * 7 + this.z * 13) * 97) % 500);
      const k = ((now + this.x * 311 + this.z * 173) % beat) / 260;
      if (k >= 0 && k < 1) {
        const s = Math.sin(k * Math.PI) * 0.28;
        lx = this.facing === "e" ? s : this.facing === "w" ? -s : 0;
        lz = this.facing === "s" ? s : this.facing === "n" ? -s : 0;
      }
    }
    if (this.lungeAt) {
      const k = (now - this.lungeAt.t) / 140;
      if (k >= 1) this.lungeAt = null;
      else {
        const s = Math.sin(k * Math.PI) * 0.2;
        const dx = this.lungeAt.x - p.x;
        const dz = this.lungeAt.z - p.z;
        const d = Math.hypot(dx, dz) || 1;
        lx = (dx / d) * s;
        lz = (dz / d) * s;
      }
    }
    const size = (this.data.look.size ?? 1) * (this.wild?.scale ?? 1);
    const ground = this.ctx.height.scene(p.x, p.z);
    const lying = !!this.data.look.lying && !this.walking;
    this.mesh.position.set(p.x + lx, ground + bob * (this.train ? 0.4 : 1) + (this.train?.lift ?? 0) + (lying ? 0.22 : 0) + (this.wild?.up ? this.wild.up + Math.sin(now / 900 + this.x) * 0.15 : 0), p.z + lz);
    this.train?.update(p.x + lx, p.z + lz, this.facing, this.stride, this.walking, delta);
    this.mesh.rotation.y = this.ctx.yaw;
    // The old walk stooped (N93): the figure leans forward a little.
    // N98: strain slumps the walk; a drunk staggers and the mad sway, side to side.
    this.mesh.rotation.x = ((this.mesh.userData.stoop as number | undefined) ?? 0) + ((this.mesh.userData.slump as number | undefined) ?? 0);
    const sway = (this.mesh.userData.sway as number | undefined) ?? 0;
    this.mesh.rotation.z = lying ? Math.PI / 2 : sway ? Math.sin(now / 260 + this.x) * sway : 0;
    const broad = ((this.mesh.userData.broad as number | undefined) ?? 1) * this.frameOf.broad;
    this.mesh.scale.set(size * broad, size * this.frameOf.tall, size);
    if (this.held) {
      // In the hand on the side they face, behind them when they turn their back.
      const d = screenFacing(this.ctx.yaw, this.facing);
      this.held.scale.x = d === "w" || d === "n" ? -1 : 1;
      this.held.position.z = d === "n" ? -0.05 : 0.04;
      if (this.held.userData.juggle) juggle(this.held, now);
      // At their work they work: a hoe, a pick, a scythe is swung, and they bend to it.
      const { look, kind } = this.data;
      this.mesh.rotation.x += 0.2 * workTool(this.held, look.hold, !this.walking && !lying && !look.fight && kind !== "player" && kind !== "companion", now, idHash(this.data.id));
    }
    if (this.herd.length > 0 && this.wild) {
      // Each of a herd on its own bit of ground, and with its own beat of the wing.
      const c = Math.cos(this.ctx.yaw);
      const s = Math.sin(this.ctx.yaw);
      this.herd.forEach((m, i) => {
        const x = m.position.x * size;
        const z = m.position.z * size;
        const own = this.wild!.up ? Math.sin(now / 700 + i * 1.7) * 0.2 + ((i * 7) % 4) * 0.2 : this.ctx.height.scene(p.x + x * c + z * s, p.z - x * s + z * c) - ground;
        m.position.y = own / size;
      });
    }
    this.shadow.position.set(p.x + lx, ground + 0.03, p.z + lz);
    this.shadow.scale.setScalar(this.wild ? size * Math.min(1.4, this.wild.w / 14) : size);
    this.pose();
    this.material.emissive.setHex(now < this.flashUntil ? 0xffffff : 0x000000);
    if (this.fade) {
      const k = Math.max(0, Math.min(1, (now - this.fade.t) / 300));
      this.setAlpha(this.fade.from + (this.fade.to - this.fade.from) * k);
      if (k >= 1) {
        const done = this.fade.done;
        this.fade = null;
        done?.();
      }
    }
  }

  private setAlpha(a: number): void {
    this.alpha = a;
    const t = a < 0.999;
    if (this.material.transparent !== t) {
      this.material.transparent = t;
      this.material.needsUpdate = true;
    }
    this.material.opacity = a;
    this.shadow.visible = a > 0.3;
    if (this.train) this.train.visible = a > 0.3;
  }

  get opacity(): number {
    return this.alpha;
  }

  flash(): void {
    this.flashUntil = performance.now() + 90;
  }

  lunge(to: { x: number; z: number }): void {
    this.lungeAt = { ...to, t: performance.now() };
  }

  fadeIn(): void {
    this.setAlpha(0);
    this.fade = { from: 0, to: 1, t: performance.now() };
  }

  /** `wait`: milliseconds before they begin to go (they walk on meanwhile). */
  fadeOut(done: () => void, wait = 0): void {
    this.fade = { from: this.alpha, to: 0, t: performance.now() + wait, done };
  }

  destroy(): void {
    this.dressLife([]);
    this.dressMind(null, null);
    if (this.held) disposeGroup(this.held);
    this.train?.destroy();
    this.dressForm(null);
    this.markFeeling(null);
    this.ctx.scene.remove(this.mesh, this.shadow);
    this.geometry?.dispose();
    this.material.dispose();
    if (this.shadow.material !== shadowMaterial) (this.shadow.material as THREE.Material).dispose();
    this.shadow.geometry.dispose();
  }
}
