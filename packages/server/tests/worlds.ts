/**
 * Fixed worlds for tests: a world of a set seed at a set day, made once and copied for every test that wants it.
 *
 * Rolling a realm and living every place in it costs a few seconds a day, so a test that needs a lived-in world (journeys on the road,
 * news on the move, factions formed) used to spend a minute or more just getting there. `worldAt(seed, day)` hands back a fresh copy of
 * that world instead (about a second): the realm and every table, as the game's own snapshots save them (game/share/snapshots.ts), so the
 * copy goes on exactly as the original would have. A test then plants what it wants to see (a death, a revolt, an emptied inn), lives only
 * the places involved for a few days, and checks how the world reacts.
 *
 * The worlds are made from the current code, never committed, so they can't go stale: the cache is keyed by a hash of the game's source.
 * CI makes them once per run (`npm run test:worlds`, the `worlds` job) and every shard reads them; elsewhere the first test to ask makes
 * the one it needs.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { WorldStore } from "../src/game/db.js";
import { liveSites } from "../src/game/people/live.js";
import { advanceWorld } from "../src/game/people/world.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { pickStartSite } from "../src/game/realm/start.js";
import type { Realm } from "../src/game/realm/types.js";
import { hashOf, restore, type Snapshot } from "../src/game/share/snapshots.js";
import { TABLES, type TableName } from "../src/store/schema.js";
import { materialisePeople } from "../src/store/materialise.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");

/** The fixed worlds CI makes up front. Ask for these where you can; any other seed and day is made on first use. */
export const FIXED_WORLDS: ReadonlyArray<{ seed: number; day: number }> = [
  { seed: 1, day: 1 },
  { seed: 2, day: 1 },
  { seed: 1, day: 10 },
  { seed: 2, day: 10 },
];

/** Every source file the worlds depend on, hashed: change the game and the worlds are made again. */
function sourceKey(): string {
  const h = createHash("sha1");
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|json)$/.test(name)) h.update(path.slice(root.length)).update(readFileSync(path));
    }
  };
  walk(join(root, "packages/server/src"));
  walk(join(root, "packages/shared/src"));
  h.update(readFileSync(fileURLToPath(import.meta.url)));
  return h.digest("hex").slice(0, 16);
}

let key: string | undefined;
/** Where the worlds are kept: `TEST_WORLDS_DIR`, or node_modules/.cache/test-worlds, under the source hash. */
export function worldsDir(): string {
  key ??= sourceKey();
  return join(process.env.TEST_WORLDS_DIR ?? join(root, "node_modules/.cache/test-worlds"), key);
}

const fileOf = (seed: number, day: number) => join(worldsDir(), `seed${seed}-day${day}.json.gz`);

/**
 * Make the world of `seed` as it stands once `day` is lived, as the game would have it: rolled and peopled on day 1, then lived day by day
 * with every place live (what a test gets from `generateRealm(seed, 1)`, `materialisePeople` and `advanceWorld(realm, store, day)`).
 */
export function makeWorld(seed: number, day: number): Snapshot {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  // (The beasts' rows are synced by the first day lived, as in the game; day 1 is the world as rolled and peopled, nothing more.)
  if (day > 1) advanceWorld(realm, store, day);
  const tables = Object.fromEntries((Object.keys(TABLES) as TableName[]).map((t) => [t, store.dumpTable(t)])) as Snapshot["tables"];
  const snap: Snapshot = { day, hash: hashOf(realm, store), realm, tables };
  store.close();
  return snap;
}

/** Make and keep the world of `seed` at `day` unless it is kept already. Written to a temporary name and moved, so a reader never sees half. */
export function ensureWorld(seed: number, day: number): string {
  const file = fileOf(seed, day);
  if (existsSync(file)) return file;
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, gzipSync(JSON.stringify(makeWorld(seed, day)), { level: 1 }));
  renameSync(tmp, file);
  return file;
}

const loaded = new Map<string, Snapshot>();

/**
 * A fresh copy of the world of `seed` once `day` is lived (`realm.day` is `day`; day 1 is the world as rolled): its realm, an in-memory store with every table, and the places living (all of
 * them, as the game does; pass a smaller set to `advanceWorld` to live only the places a test looks at). Every call is a new copy: change
 * it freely.
 */
export function worldAt(seed: number, day: number): { realm: Realm; store: WorldStore; start: string; live: Set<string> } {
  const file = ensureWorld(seed, day);
  let snap = loaded.get(file);
  if (!snap) {
    snap = JSON.parse(gunzipSync(readFileSync(file)).toString("utf8")) as Snapshot;
    loaded.set(file, snap);
  }
  const { realm, store } = restore(snap);
  const start = pickStartSite(realm, realm.seed);
  return { realm, store, start, live: liveSites(realm, start, "all") };
}

/**
 * The places a test looks at, and those `hops` roads (or ties of fealty) away: the set to live when only they matter, instead of every place
 * in the realm. An inn on the road (which has no roads of its own) comes with the place it answers to.
 */
export function around(realm: Pick<Realm, "settlements">, sites: Iterable<string>, hops = 1): Set<string> {
  const out = new Set([...sites].filter((id) => realm.settlements[id]));
  const all = Object.values(realm.settlements);
  for (let h = 0; h < hops; h++) {
    const ring = [...out];
    for (const id of ring) {
      const s = realm.settlements[id]!;
      for (const r of s.roads) if (realm.settlements[r]) out.add(r);
      if (s.liege && realm.settlements[s.liege]) out.add(s.liege);
    }
    for (const s of all) if (!out.has(s.id) && (s.roads.some((r) => ring.includes(r)) || (s.liege && ring.includes(s.liege)))) out.add(s.id);
  }
  return out;
}

/**
 * A copy of a world a test has lived itself (the realm and every table), so several tests can each start from one costly run: live it once,
 * then `copyWorld` it for each test that changes it.
 */
export function copyWorld(realm: Realm, store: WorldStore): { realm: Realm; store: WorldStore } {
  const tables = Object.fromEntries((Object.keys(TABLES) as TableName[]).map((t) => [t, store.dumpTable(t)])) as Snapshot["tables"];
  return restore({ day: realm.day, hash: "", realm, tables });
}
