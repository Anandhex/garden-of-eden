import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { z } from "zod";
import { WorldStore as WorldStoreCtor, type WorldStore } from "../game/db.js";
import { MIN_SAVE_VERSION, SAVE_VERSION, SaveSchema, saveWorld, type SavedWorld } from "../game/save.js";
import { TABLES, type TableName } from "./schema.js";
import { checksOf, type Check } from "../game/share/snapshots.js";
import { chronicleOf, type ChronicleEntry } from "../game/share/chronicle.js";
import { INPUT_KINDS, journalOf, type InputEntry } from "../game/share/inputs.js";

/**
 * Exporting and importing a world (N18): one gzip of one JSON document, `.mbworld`,
 * holding the save and every database table. The same document is what N23 will share.
 *
 * Export reads through SQLite (never the .db file: its WAL holds changes the file does not),
 * so what is exported is the world as it is now, including people not yet flushed.
 */

export const FORMAT = "mbworld";
/** Version of this container, not of the save inside it. */
export const FORMAT_VERSION = 1;

export interface MbWorld {
  format: typeof FORMAT;
  version: number;
  saveVersion: number;
  exportedDay: number;
  world: SavedWorld;
  tables: Record<TableName, Array<Record<string, unknown>>>;
  /** The world hash at the start of each snapshot day (N23): an importer replaying checks itself against these. */
  checks?: Check[];
  /** The realm's history as recorded text, the truth (N23): the same file on every machine. */
  chronicle?: ChronicleEntry[];
  /**
   * The last session's input journal (N23): the world when it began (a gzipped `.mbworld`, base64) and everything from outside that
   * changed it since, in order. Holds everything the player typed.
   */
  journal?: { startDay: number; start: string; inputs: InputEntry[] };
}

/** The world and its tables as one document. Embedding vectors in `memories` are included (recall must replay the same), and they are large. */
export function exportWorld(world: SavedWorld, store: WorldStore, o: { journal?: boolean } = {}): MbWorld {
  const tables = Object.fromEntries((Object.keys(TABLES) as TableName[]).map((t) => [t, store.dumpTable(t)])) as MbWorld["tables"];
  const checks = checksOf(store);
  const chronicle = world.realm ? chronicleOf(world.realm, store, { view: "truth" }) : [];
  const j = o.journal === false ? null : journalOf(store);
  const journal = j ? { startDay: j.startDay, start: Buffer.from(j.start).toString("base64"), inputs: j.inputs } : null;
  return { format: FORMAT, version: FORMAT_VERSION, saveVersion: SAVE_VERSION, exportedDay: world.day, world, tables, ...(checks.length ? { checks } : {}), ...(chronicle.length ? { chronicle } : {}), ...(journal ? { journal } : {}) };
}

export const encodeMbWorld = (doc: MbWorld): Buffer => gzipSync(JSON.stringify(doc));

const cell = z.union([z.string(), z.number(), z.null()]);
/** A row of a table: exactly its columns, each a string, a number or null. */
const rowSchema = (table: TableName) => z.object(Object.fromEntries(TABLES[table].map((c) => [c, cell]))).strict();

export class ImportError extends Error {}

/** Rows of a world exported by an older build, given the columns added since (v12: townsfolk lives). */
function upgradeRows(table: TableName, from: number, rows: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  if (from < 12 && table === "people") return rows.map((r) => ({ expecting: null, last_birth: null, stepped_day: 0, ...r }));
  return rows;
}

/** Check a document: its format and versions, the world against the save's schema, every row against its table's columns. */
export function parseMbWorld(raw: unknown): MbWorld {
  const head = z.object({ format: z.string(), version: z.number().int(), saveVersion: z.number().int() }).safeParse(raw);
  if (!head.success || head.data.format !== FORMAT) throw new ImportError(`Not a ${FORMAT} file.`);
  if (head.data.version > FORMAT_VERSION) throw new ImportError(`This file is from a newer version of the game (container ${head.data.version}; this build reads up to ${FORMAT_VERSION}).`);
  if (head.data.saveVersion > SAVE_VERSION || head.data.saveVersion < MIN_SAVE_VERSION) throw new ImportError(`This world is save version ${head.data.saveVersion}; this build plays versions ${MIN_SAVE_VERSION} to ${SAVE_VERSION}.`);
  const from = head.data.saveVersion;
  const doc = raw as { world: unknown; tables: Record<string, unknown>; exportedDay: unknown };
  const world = SaveSchema.safeParse(doc.world);
  if (!world.success) throw new ImportError(`The world in the file is not sound: ${world.error.issues[0]?.path.join(".")} ${world.error.issues[0]?.message}`);
  const tables = {} as MbWorld["tables"];
  for (const table of Object.keys(TABLES) as TableName[]) {
    const rows = z.array(rowSchema(table)).safeParse(upgradeRows(table, from, (doc.tables?.[table] ?? []) as Array<Record<string, unknown>>));
    if (!rows.success) throw new ImportError(`Table ${table} is not sound: ${rows.error.issues[0]?.path.join(".")} ${rows.error.issues[0]?.message}`);
    tables[table] = rows.data;
  }
  const extra = raw as { checks?: unknown; chronicle?: unknown; journal?: unknown };
  const checks = z.array(z.object({ day: z.number().int(), hash: z.string() })).safeParse(extra.checks);
  const chronicle = z.array(z.object({ day: z.number().int(), kind: z.string(), text: z.string(), chain: z.array(z.string()).optional() })).safeParse(extra.chronicle);
  const entry = z.object({ seq: z.number().int(), day: z.number().int(), hour: z.number().int(), minute: z.number().int(), kind: z.enum(INPUT_KINDS), payload: z.unknown() });
  const journal = z.object({ startDay: z.number().int(), start: z.string(), inputs: z.array(entry) }).safeParse(extra.journal);
  return {
    format: FORMAT,
    version: head.data.version,
    saveVersion: SAVE_VERSION,
    exportedDay: Number(doc.exportedDay),
    world: doc.world as SavedWorld,
    tables,
    ...(checks.success ? { checks: checks.data } : {}),
    ...(chronicle.success ? { chronicle: chronicle.data as ChronicleEntry[] } : {}),
    ...(journal.success ? { journal: journal.data as MbWorld["journal"] & object } : {}),
  };
}

export function decodeMbWorld(buf: Buffer): MbWorld {
  let json: unknown;
  try {
    json = JSON.parse(gunzipSync(buf).toString("utf8"));
  } catch {
    throw new ImportError(`Not a ${FORMAT} file (it is not gzipped JSON).`);
  }
  return parseMbWorld(json);
}

export function writeMbWorld(file: string, world: SavedWorld, store: WorldStore): number {
  mkdirSync(dirname(file), { recursive: true });
  const buf = encodeMbWorld(exportWorld(world, store));
  writeFileSync(file, buf);
  return buf.length;
}

export function readMbWorld(file: string): MbWorld {
  return decodeMbWorld(readFileSync(file));
}

/**
 * Put an imported world into a save file and a database. The save file must be new unless `force`: an
 * import never writes over the world you are playing by accident. The database should be empty
 * (a fresh `WorldStore`); its tables are replaced and the save is written with the matching tick.
 */
export function importWorld(doc: MbWorld, o: { saveFile: string; store: WorldStore; force?: boolean }): SavedWorld {
  if (!o.force && existsSync(o.saveFile)) throw new ImportError(`${o.saveFile} already exists. Import into a new path (--to), or add --force to replace it.`);
  const world = structuredClone(doc.world);
  o.store.reset();
  o.store.people.transaction(() => {
    for (const table of Object.keys(TABLES) as TableName[]) o.store.replaceTable(table, TABLES[table], doc.tables[table]);
  });
  saveWorld(o.saveFile, world, o.store);
  return world;
}

/**
 * Set up a replay of a world's journal (N23): the world as its last session began goes into `dir` as a save (`world.json`, `world.db`),
 * and the entries into `inputs.json`. Run the game with the returned `env` and it replays them as an observer (REPLAY_INPUTS).
 * `to` stops after the last entry of that game day.
 */
export function prepareReplay(doc: MbWorld, dir: string, o: { to?: number } = {}): { env: Record<string, string>; entries: number; startDay: number } {
  if (!doc.journal) throw new ImportError("This world has no input journal to replay (it was exported before N23's journal, or with JOURNAL=off).");
  mkdirSync(dir, { recursive: true });
  const start = decodeMbWorld(Buffer.from(doc.journal.start, "base64"));
  const saveFile = join(dir, "world.json");
  const dbFile = join(dir, "world.db");
  const store = new WorldStoreCtor(dbFile);
  importWorld(start, { saveFile, store, force: true });
  store.close();
  const inputs = o.to === undefined ? doc.journal.inputs : doc.journal.inputs.filter((e) => e.day <= o.to!);
  const inputsFile = join(dir, "inputs.json");
  writeFileSync(inputsFile, JSON.stringify(inputs));
  return { env: { SAVE_FILE: saveFile, DB_FILE: dbFile, DEATHS_FILE: join(dir, "deaths.json"), REPLAY_INPUTS: inputsFile }, entries: inputs.length, startDay: doc.journal.startDay };
}
