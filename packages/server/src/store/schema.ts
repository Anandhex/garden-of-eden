import type { DatabaseSync } from "node:sqlite";

/**
 * The database's tables (N18), made and brought up to date by `applySchema` using
 * `PRAGMA user_version`. Version 1 is the first, made together with save v11, so it
 * holds the columns later phases need (events: caused_by, site, kingdom, seq; people:
 * family refs, figure, persona, traits, death; the relationship, knowledge, grievance,
 * ambition and job tables, empty until their phases fill them) and none of them costs
 * another migration. From version 2 on, add a migration to MIGRATIONS.
 */

/** Columns of each state table, in order: what export and the world hash read, and what import checks. */
export const TABLES = {
  people: ["id", "site", "n", "name", "gender", "species", "born_day", "cls", "job", "home", "work", "master", "master_id", "faction", "mother", "father", "spouse", "figure", "persona", "traits", "death", "expecting", "last_birth", "stepped_day", "outlook", "away", "skill", "shop", "origin", "captive", "renown", "epithet", "grade", "will", "claimed_father", "faith", "gift", "rev"],
  relationships: ["a", "b", "trust", "affection", "respect", "fear", "since"],
  knowledge: ["who", "ref", "learned_day", "source", "accuracy", "variant"],
  grievances: ["id", "who", "against", "cause_ref", "weight", "since", "settled"],
  ambitions: ["who", "kind", "target", "progress", "since", "step", "strength", "frustration", "route", "urgent"],
  jobs_held: ["who", "job", "site", "from_day", "to_day"],
  events: ["id", "day", "hour", "kind", "actor", "target", "details", "importance", "place", "witnesses", "known_by", "why", "caused_by", "site", "kingdom", "seq"],
  memories: ["id", "npc", "day", "kind", "text", "importance", "embedder", "vector"],
  director_log: ["id", "day", "kind", "ok", "reason", "proposal", "event"],
  site_days: ["site", "day", "data"],
  site_seq: ["site", "next_id", "next_n", "stepped"],
  life_reviews: ["id", "who", "day", "by", "shock", "input_hash", "proposal", "applied", "clipped", "rejected"],
  beasts: ["id", "pack", "species", "sex", "born", "mother", "life", "wounds", "wins", "kills", "figure", "died", "died_how", "died_by"],
  plots: ["id", "site", "holder", "fence"],
  sowings: ["plot", "crop", "day", "year"],
  field_events: ["id", "site", "plot", "day", "kind", "tiles", "by", "amount"],
  plot_years: ["plot", "year", "reaped", "lost"],
  marks: ["id", "site", "kind", "x", "y", "w", "h", "building", "ref", "label", "since", "ends", "data"],
  household_goods: ["site", "building", "slot", "item", "qty", "hidden", "owner", "ref"],
  jobs: ["id", "site", "board", "kind", "giver", "title", "target", "tier", "reward", "posted", "deadline", "holder", "claimed_day", "status", "result", "ref"],
  parties: ["id", "leader", "members", "roles", "shares", "formed", "disbanded", "record"],
  notable_items: ["id", "base", "tier", "name", "named_by", "maker", "made_day", "made_site", "holder", "holder_since", "fame", "history", "lost"],
  records: ["id", "kind", "site", "a", "b", "data", "since", "status", "ended"],
  event_causes: ["ref", "cause"],
  stories: ["id", "sink", "score", "data", "first_day", "last_day", "open"],
  metrics_daily: ["day", "data"],
  drama_log: ["id", "day", "thread", "action", "reason"],
  callbacks: ["id", "choice", "outcome", "data", "found", "told"],
  life_memories: ["id", "who", "day", "kind", "about", "ref", "text", "importance", "valence", "source"],
  tuning: ["key", "value", "day", "by", "why"],
  // N95 step 4: only the kinds this world made or changed (db.ts dumpTable); the starting pack is seeded in every world.
  defs: ["type", "id", "rev", "origin", "status", "parent", "cause", "born_day", "data"],
} as const;
export type TableName = keyof typeof TABLES;

/** Primary key (sort) of each table, for stable dumps. */
export const ORDER_BY: Record<TableName, string> = {
  people: "id",
  relationships: "a, b",
  knowledge: "who, ref",
  grievances: "id",
  ambitions: "who",
  jobs_held: "who, job, from_day",
  events: "id",
  memories: "id",
  director_log: "id",
  site_days: "site, day",
  site_seq: "site",
  life_reviews: "id",
  beasts: "id",
  plots: "id",
  sowings: "plot, year",
  field_events: "id",
  plot_years: "plot, year",
  marks: "id",
  household_goods: "site, building, slot, item",
  jobs: "id",
  parties: "id",
  notable_items: "id",
  records: "id",
  event_causes: "ref, cause",
  stories: "id",
  metrics_daily: "day",
  drama_log: "id",
  callbacks: "id",
  life_memories: "id",
  tuning: "key",
  defs: "type, id",
};

const V1 = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  n INTEGER NOT NULL,
  name TEXT NOT NULL, gender TEXT NOT NULL, species TEXT NOT NULL,
  born_day INTEGER NOT NULL,
  cls TEXT NOT NULL, job TEXT NOT NULL,
  home INTEGER, work TEXT, master TEXT, master_id TEXT, faction TEXT,
  mother TEXT, father TEXT, spouse TEXT,
  figure TEXT, persona TEXT, traits TEXT, death TEXT,
  rev INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS people_site ON people(site, n);
CREATE INDEX IF NOT EXISTS people_name ON people(name);
CREATE INDEX IF NOT EXISTS people_alive_site ON people(site) WHERE death IS NULL;

CREATE TABLE IF NOT EXISTS relationships (a TEXT, b TEXT, trust REAL, affection REAL, respect REAL, fear REAL, since INTEGER, PRIMARY KEY (a, b));
CREATE TABLE IF NOT EXISTS knowledge (who TEXT, ref TEXT, learned_day INTEGER, source TEXT, accuracy REAL, PRIMARY KEY (who, ref));
CREATE INDEX IF NOT EXISTS knowledge_ref ON knowledge(ref);
CREATE TABLE IF NOT EXISTS grievances (id INTEGER PRIMARY KEY, who TEXT, against TEXT, cause_ref TEXT, weight REAL, since INTEGER, settled INTEGER);
CREATE TABLE IF NOT EXISTS ambitions (who TEXT PRIMARY KEY, kind TEXT, target TEXT, progress REAL, since INTEGER);
CREATE TABLE IF NOT EXISTS jobs_held (who TEXT, job TEXT, site TEXT, from_day INTEGER, to_day INTEGER);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, day INTEGER, hour INTEGER, kind TEXT, actor TEXT, target TEXT,
  details TEXT, importance REAL, place TEXT, witnesses TEXT, known_by TEXT, why TEXT,
  caused_by TEXT, site TEXT, kingdom TEXT, seq INTEGER
);
CREATE TABLE IF NOT EXISTS memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT, npc TEXT, day INTEGER, kind TEXT, text TEXT,
  importance REAL, embedder TEXT, vector TEXT
);
CREATE INDEX IF NOT EXISTS memories_npc ON memories(npc);
CREATE TABLE IF NOT EXISTS director_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, day INTEGER, kind TEXT, ok INTEGER, reason TEXT, proposal TEXT, event TEXT
);
`;

/** Columns an events table made before version 1 may lack. */
const EVENT_COLUMNS: Array<[string, string]> = [
  ["why", "TEXT"],
  ["caused_by", "TEXT"],
  ["site", "TEXT"],
  ["kingdom", "TEXT"],
  ["seq", "INTEGER"],
];

/**
 * Later versions: `MIGRATIONS[0]` takes version 1 to 2, and so on.
 * 2 (N19): `model_calls`, the log of every model call (real time and token counts: a measurement,
 * not world state, so it isn't in TABLES and the world hash, export and import leave it out).
 * 3 (N25): townsfolk lives. `people` gains `expecting` (JSON {father, due}), `last_birth` and `stepped_day` (the last
 * day their life step ran, or the day they arrived), `site_days` (each place's conditions on each day, which a day's step
 * and a lazy catch-up both read) and `site_seq` (the next person id and roster order of each place, never reused, and the
 * last day its people were stepped).
 */
const MIGRATIONS: Array<(db: DatabaseSync) => void> = [
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS model_calls (
        id INTEGER PRIMARY KEY AUTOINCREMENT, day INTEGER, kind TEXT, ms REAL,
        prompt_tokens INTEGER, reply_tokens INTEGER, dropped INTEGER, retry INTEGER, failed INTEGER
      );
      CREATE INDEX IF NOT EXISTS model_calls_day ON model_calls(day, kind);
    `);
  },
  (db) => {
    const have = new Set((db.prepare("PRAGMA table_info(people)").all() as Array<{ name: string }>).map((c) => c.name));
    if (!have.has("expecting")) db.exec("ALTER TABLE people ADD COLUMN expecting TEXT");
    if (!have.has("last_birth")) db.exec("ALTER TABLE people ADD COLUMN last_birth INTEGER");
    if (!have.has("stepped_day")) db.exec("ALTER TABLE people ADD COLUMN stepped_day INTEGER NOT NULL DEFAULT 0");
    db.exec(`
      CREATE TABLE IF NOT EXISTS site_days (site TEXT NOT NULL, day INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (site, day));
      CREATE TABLE IF NOT EXISTS site_seq (site TEXT PRIMARY KEY, next_id INTEGER NOT NULL, next_n INTEGER NOT NULL, stepped INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS people_spouse ON people(spouse) WHERE spouse IS NOT NULL;
      CREATE INDEX IF NOT EXISTS people_mother ON people(mother) WHERE mother IS NOT NULL;
      CREATE INDEX IF NOT EXISTS people_father ON people(father) WHERE father IS NOT NULL;
    `);
  },
  // 4 (N25b): lives that change. `people.outlook` (JSON, small: a townsperson's view of the lord, mood, goal and grudge, set by code
  // reviews: people/outlook.ts) and `life_reviews` (each talker's review: what it was given, what was proposed, and what was applied,
  // clipped or rejected, with the reasons).
  (db) => {
    const have = new Set((db.prepare("PRAGMA table_info(people)").all() as Array<{ name: string }>).map((c) => c.name));
    if (!have.has("outlook")) db.exec("ALTER TABLE people ADD COLUMN outlook TEXT");
    db.exec(`
      CREATE TABLE IF NOT EXISTS life_reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT, who TEXT NOT NULL, day INTEGER NOT NULL, by TEXT NOT NULL, shock TEXT, input_hash TEXT,
        proposal TEXT, applied TEXT, clipped TEXT, rejected TEXT
      );
      CREATE INDEX IF NOT EXISTS life_reviews_who ON life_reviews(who, day);
    `);
  },
  // 5 (N26 Part E): `people.away`, JSON { journey, since, purpose, returns } while someone is on a journey (their `site` stays their home,
  // or their old home until a migration arrives).
  (db) => {
    const have = new Set((db.prepare("PRAGMA table_info(people)").all() as Array<{ name: string }>).map((c) => c.name));
    if (!have.has("away")) db.exec("ALTER TABLE people ADD COLUMN away TEXT");
    db.exec("CREATE INDEX IF NOT EXISTS people_away ON people(site) WHERE away IS NOT NULL");
  },
  // 6 (N33): gossip for everyone. `knowledge.variant`: which detail of what they heard was changed in the telling (0 is the truth as it was
  // told to them; game/gossip/describe.ts says what each number means).
  (db) => {
    const have = new Set((db.prepare("PRAGMA table_info(knowledge)").all() as Array<{ name: string }>).map((c) => c.name));
    if (!have.has("variant")) db.exec("ALTER TABLE knowledge ADD COLUMN variant INTEGER NOT NULL DEFAULT 0");
  },
  // 7 (N37): chatter with consequences. Indexes only: `relationships` and `grievances` already have their columns (version 1); N37 starts
  // filling them. `relationships.since` is the day a row was last changed (what its slow decay counts from).
  (db) => {
    db.exec(`
      CREATE INDEX IF NOT EXISTS relationships_b ON relationships(b);
      CREATE INDEX IF NOT EXISTS relationships_since ON relationships(since);
      CREATE INDEX IF NOT EXISTS grievances_who ON grievances(who) WHERE settled IS NULL;
      CREATE INDEX IF NOT EXISTS grievances_against ON grievances(against) WHERE settled IS NULL;
    `);
  },
  // 8 (N40): ambitions and careers. `people.skill` (0..5, untrained to master: null until their first career day sets it from their job and
  // age), `people.shop` (the building of a shop of their own, by index into the place's map), `ambitions.step` (the rung of their ladder
  // reached), and indexes on `jobs_held` (a career's history, and the seats people hold: game/ambition/).
  (db) => {
    const have = new Set((db.prepare("PRAGMA table_info(people)").all() as Array<{ name: string }>).map((c) => c.name));
    if (!have.has("skill")) db.exec("ALTER TABLE people ADD COLUMN skill INTEGER");
    if (!have.has("shop")) db.exec("ALTER TABLE people ADD COLUMN shop INTEGER");
    const amb = new Set((db.prepare("PRAGMA table_info(ambitions)").all() as Array<{ name: string }>).map((c) => c.name));
    if (!amb.has("step")) db.exec("ALTER TABLE ambitions ADD COLUMN step INTEGER NOT NULL DEFAULT 0");
    db.exec(`
      CREATE INDEX IF NOT EXISTS jobs_held_who ON jobs_held(who, from_day);
      CREATE INDEX IF NOT EXISTS jobs_held_open ON jobs_held(site, job) WHERE to_day IS NULL;
    `);
  },
  // 9 (N40 follow-up): ambitions that live. `ambitions.strength` (how much they want it now, 0..1: opportunities raise it, setbacks and age
  // lower it), `frustration` (0..1: being blocked builds it, and at a head it turns into a grudge, a slander, a shortcut, leaving or giving
  // up), `route` (how they are going about it: by custom, taking over a shop, marrying into one, wandering, without the guild's leave...) and
  // `urgent` (JSON, a short-term want that takes over while it lasts: getting by in a famine, grief). Rows from before get the defaults.
  (db) => {
    const amb = new Set((db.prepare("PRAGMA table_info(ambitions)").all() as Array<{ name: string }>).map((c) => c.name));
    if (!amb.has("strength")) db.exec("ALTER TABLE ambitions ADD COLUMN strength REAL NOT NULL DEFAULT 0.6");
    if (!amb.has("frustration")) db.exec("ALTER TABLE ambitions ADD COLUMN frustration REAL NOT NULL DEFAULT 0");
    if (!amb.has("route")) db.exec("ALTER TABLE ambitions ADD COLUMN route TEXT");
    if (!amb.has("urgent")) db.exec("ALTER TABLE ambitions ADD COLUMN urgent TEXT");
  },
  // 10 (N26F decision 14): pack beasts as rows. Every wolf, bear, boar and spider of a realm pack is a `beasts` row (store/beastStore.ts):
  // its life, wounds and scars, wins and kills, the figure it rose to, and how it died. A pack's `count` is the number of its living rows.
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS beasts (
        id TEXT PRIMARY KEY, pack TEXT NOT NULL, species TEXT NOT NULL, sex TEXT NOT NULL, born INTEGER NOT NULL, mother TEXT,
        life TEXT NOT NULL, wounds TEXT NOT NULL, wins INTEGER NOT NULL DEFAULT 0, kills TEXT NOT NULL DEFAULT '[]', figure TEXT,
        died INTEGER, died_how TEXT, died_by TEXT
      );
      CREATE INDEX IF NOT EXISTS beasts_pack ON beasts(pack, died);
    `);
  },
  // 11 (N26G): fields outside the village. A plot's shape comes from the layout (shared farm/layout.ts); `plots` keeps who holds it and
  // its fence, `sowings` what was sown when, `field_events` what happened to it (the tiles it touched), folded into `plot_years` after a year.
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS plots (id TEXT PRIMARY KEY, site TEXT NOT NULL, holder TEXT NOT NULL, fence INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS plots_site ON plots(site);
      CREATE TABLE IF NOT EXISTS sowings (plot TEXT NOT NULL, crop TEXT NOT NULL, day INTEGER NOT NULL, year INTEGER NOT NULL, PRIMARY KEY (plot, year));
      CREATE TABLE IF NOT EXISTS field_events (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, plot TEXT NOT NULL, day INTEGER NOT NULL, kind TEXT NOT NULL, tiles TEXT NOT NULL, by TEXT NOT NULL, amount REAL NOT NULL);
      CREATE INDEX IF NOT EXISTS field_events_site ON field_events(site, day);
      CREATE INDEX IF NOT EXISTS field_events_plot ON field_events(plot, day);
      CREATE TABLE IF NOT EXISTS plot_years (plot TEXT NOT NULL, year INTEGER NOT NULL, reaped REAL NOT NULL, lost TEXT NOT NULL, PRIMARY KEY (plot, year));
    `);
  },
  // 12 (N26I): fallen places. `people.origin` (JSON { site, day, why }: the place someone fled or was freed from, which they may go back to)
  // and `people.captive` (JSON { by, since, worth, use, ransom? } while a gang holds them).
  (db) => {
    const have = new Set((db.prepare("PRAGMA table_info(people)").all() as Array<{ name: string }>).map((c) => c.name));
    if (!have.has("origin")) db.exec("ALTER TABLE people ADD COLUMN origin TEXT");
    if (!have.has("captive")) db.exec("ALTER TABLE people ADD COLUMN captive TEXT");
    db.exec("CREATE INDEX IF NOT EXISTS people_captive ON people(site) WHERE captive IS NOT NULL");
  },
  // 13 (N69): offices and renown. `people.renown` (-100..100, signed: famed above zero, infamous below; null is 0), `people.epithet` (a
  // repute title a townsperson earned in office: the Just, the Generous, the Thief) and an index of the living by faction, so a faction's
  // townsfolk members are counted each day without reading every row.
  (db) => {
    const have = new Set((db.prepare("PRAGMA table_info(people)").all() as Array<{ name: string }>).map((c) => c.name));
    if (!have.has("renown")) db.exec("ALTER TABLE people ADD COLUMN renown INTEGER");
    if (!have.has("epithet")) db.exec("ALTER TABLE people ADD COLUMN epithet TEXT");
    db.exec("CREATE INDEX IF NOT EXISTS people_faction ON people(faction) WHERE death IS NULL AND faction IS NOT NULL");
  },
  // 14 (N31): marks on a place's map. A burned house, a ruin, scaffolding, a grave: where, why (`ref`, the realm ref or person), since
  // when and until when (`ends`, null while it lasts). Banners, guards and empty stalls are worked out from the realm when drawn.
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS marks (id TEXT PRIMARY KEY, site TEXT NOT NULL, kind TEXT NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL,
        building INTEGER, ref TEXT, label TEXT, since INTEGER NOT NULL, ends INTEGER, data TEXT);
      CREATE INDEX IF NOT EXISTS marks_site ON marks(site, ends);
    `);
  },
  // 15 (N32): what a household keeps, by the piece of furniture it's kept in (`slot`), made the first time anyone touches the
  // building (a row with slot "_" marks it rolled). `hidden`: found only by searching; `ref`: a letter's secret.
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS household_goods (site TEXT NOT NULL, building INTEGER NOT NULL, slot TEXT NOT NULL, item TEXT NOT NULL, qty INTEGER NOT NULL,
        hidden INTEGER NOT NULL DEFAULT 0, owner TEXT, ref TEXT, PRIMARY KEY (site, building, slot, item));
    `);
  },
  // 16 (N42): the shared quest market. `jobs` (every job on every board, open to the player and every NPC: who holds it, until when, how
  // it ended), `parties` (adventurers who take jobs together: members, roles, how loot is shared, their record) and `people.grade` (JSON:
  // a townsperson's adventurer grade and record, for the willing townsfolk who take jobs).
  (db) => {
    const have = new Set((db.prepare("PRAGMA table_info(people)").all() as Array<{ name: string }>).map((c) => c.name));
    if (!have.has("grade")) db.exec("ALTER TABLE people ADD COLUMN grade TEXT");
    db.exec(`
      CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, site TEXT NOT NULL, board TEXT NOT NULL, kind TEXT NOT NULL, giver TEXT, title TEXT NOT NULL, target TEXT,
        tier TEXT NOT NULL, reward INTEGER NOT NULL, posted INTEGER NOT NULL, deadline INTEGER NOT NULL, holder TEXT, claimed_day INTEGER, status TEXT NOT NULL, result TEXT, ref TEXT);
      CREATE INDEX IF NOT EXISTS jobs_site ON jobs(site, status);
      CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status);
      CREATE TABLE IF NOT EXISTS parties (id TEXT PRIMARY KEY, leader TEXT NOT NULL, members TEXT NOT NULL, roles TEXT NOT NULL, shares TEXT NOT NULL, formed INTEGER NOT NULL, disbanded INTEGER, record TEXT NOT NULL);
    `);
  },
  // 17 (N43): items with a history. A notable item is a stack of one with an id in its key (`iron sword [B] #i12`); its row says who made
  // it, who holds it (a person, a figure, `site:<id>` where it lies, or null when lost), how famous it is, its name, and what it has been
  // through (`history`, capped), and where and how it was lost.
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS notable_items (id TEXT PRIMARY KEY, base TEXT NOT NULL, tier TEXT NOT NULL, name TEXT, named_by TEXT, maker TEXT, made_day INTEGER NOT NULL,
        made_site TEXT, holder TEXT, holder_since INTEGER NOT NULL, fame REAL NOT NULL DEFAULT 0, history TEXT NOT NULL, lost TEXT);
      CREATE INDEX IF NOT EXISTS notable_holder ON notable_items(holder);
    `);
  },
  // 18 (Stages 4–6, N45–N64): society and a changing world. `people.will` (JSON { heir, day }: whom someone with an estate means it to go
  // to), `people.claimed_father` (the father a child is said to have, where it isn't the true one: a secret), `people.faith` (JSON { faith,
  // devotion }), `people.gift` (JSON { gift, schools, rank, hidden }: magic), and `records` (disputes, feuds, secrets, cases, dens, spies'
  // reports, outbreaks, expeditions: store/recordStore.ts).
  (db) => {
    const have = new Set((db.prepare("PRAGMA table_info(people)").all() as Array<{ name: string }>).map((c) => c.name));
    for (const c of ["will", "claimed_father", "faith", "gift"]) if (!have.has(c)) db.exec(`ALTER TABLE people ADD COLUMN ${c} TEXT`);
    db.exec(`
      CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, site TEXT, a TEXT, b TEXT, data TEXT NOT NULL, since INTEGER NOT NULL, status TEXT NOT NULL, ended INTEGER);
      CREATE INDEX IF NOT EXISTS records_kind ON records(kind, site);
    `);
  },
  // 19: N20 stories, drama and liveness. `event_causes` is each event's causes, a row each, both ways indexed (what caused this, what did
  // this cause); `stories` the best causal chains (game/stories/detect.ts); `metrics_daily` how alive each day was; `drama_log` every nudge; `callbacks` (N21) the player's choices traced to what they led to; `snapshots` (N23)
  // the world at the start of a day, gzipped, with its hash (not a table of the export: it holds exports).
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS event_causes (ref TEXT NOT NULL, cause TEXT NOT NULL, PRIMARY KEY (ref, cause));
      CREATE INDEX IF NOT EXISTS event_causes_cause ON event_causes(cause);
      CREATE TABLE IF NOT EXISTS stories (id TEXT PRIMARY KEY, sink TEXT NOT NULL, score REAL NOT NULL, data TEXT NOT NULL, first_day INTEGER NOT NULL, last_day INTEGER NOT NULL, open INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS stories_sink ON stories(sink);
      CREATE TABLE IF NOT EXISTS metrics_daily (day INTEGER PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS drama_log (id TEXT PRIMARY KEY, day INTEGER NOT NULL, thread TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS callbacks (id TEXT PRIMARY KEY, choice TEXT NOT NULL, outcome TEXT NOT NULL, data TEXT NOT NULL, found INTEGER NOT NULL, told INTEGER);
      CREATE TABLE IF NOT EXISTS snapshots (day INTEGER PRIMARY KEY, hash TEXT NOT NULL, data BLOB NOT NULL);
    `);
    // Causes already recorded, indexed.
    const rows = db.prepare("SELECT id, caused_by FROM events WHERE caused_by IS NOT NULL").all() as Array<{ id: string; caused_by: string }>;
    const put = db.prepare("INSERT OR IGNORE INTO event_causes (ref, cause) VALUES (?, ?)");
    for (const r of rows) for (const c of JSON.parse(r.caused_by) as string[]) if (c !== r.id) put.run(r.id, c);
  },
  // 20: N23's input journal (game/share/inputs.ts). `journal_start` the world when the session began (a gzipped .mbworld, one row);
  // `inputs` everything from outside that changed it since, in order. Neither is a table of the export or the hash: they record a world.
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS journal_start (id INTEGER PRIMARY KEY, day INTEGER NOT NULL, data BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS inputs (seq INTEGER PRIMARY KEY, day INTEGER NOT NULL, hour INTEGER NOT NULL, minute INTEGER NOT NULL, kind TEXT NOT NULL, payload TEXT NOT NULL);
    `);
  },
  // 21: N80's memory book. `life_memories` is what each person remembers of their own life (townsfolk and talkers with a row alike): a row
  // per memory, `ref` the event behind it, `source` how they know it (did, done-to, saw, kin, told, inherited). Capped per person in code.
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS life_memories (id TEXT PRIMARY KEY, who TEXT NOT NULL, day INTEGER NOT NULL, kind TEXT NOT NULL, about TEXT, ref TEXT,
        text TEXT NOT NULL, importance REAL NOT NULL, valence INTEGER NOT NULL, source TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS life_memories_who ON life_memories(who, day);
    `);
  },
  // 22: N95's living catalog (store/defStore.ts, catalog/catalog.ts). `defs` every kind of thing the world knows (a creature, a people, a
  // crop, a road situation...), seeded from the starting pack (src/data) and changed as the world runs; `def_history` every change to one.
  // Neither is a table of the export or the hash yet: every world's catalog is the starting pack until the director can change it (step 4).
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS defs (type TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, origin TEXT NOT NULL, status TEXT NOT NULL,
        parent TEXT, cause TEXT, born_day INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (type, id));
      CREATE TABLE IF NOT EXISTS def_history (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, def_id TEXT NOT NULL, rev INTEGER NOT NULL,
        day INTEGER NOT NULL, by TEXT NOT NULL, why TEXT NOT NULL, before TEXT, after TEXT NOT NULL, status TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS def_history_def ON def_history(type, def_id);
    `);
  },
  // 23: N95 step 2, tuning in the database (store/tuningStore.ts, catalog/tuning.ts). `tuning` the knobs this world has set away from the
  // code's defaults (a table of the export and, once it has a row, of the hash); `tuning_history` every change.
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS tuning (key TEXT PRIMARY KEY, value REAL NOT NULL, day INTEGER NOT NULL, by TEXT NOT NULL, why TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS tuning_history (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL, day INTEGER NOT NULL, by TEXT NOT NULL,
        why TEXT NOT NULL, before REAL, after REAL);
    `);
  },
  // 24: N95 step 6, the realm in the database (store/realmStore.ts): its kingdoms, settlements, figures, factions, dungeons and packs one
  // row each, every other part one row (kind "_"). Storage of what the save holds, not a state table: the world hash and the export read
  // the realm itself, so it is in neither TABLES nor the hash.
  (db) => {
    db.exec(`CREATE TABLE IF NOT EXISTS realm_rows (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind, id));`);
  },
];

/** The version `applySchema` leaves a database at. */
export const SCHEMA_VERSION = 1 + MIGRATIONS.length;

/** Create the tables and bring an existing database up to the current version. `wal`: file databases (not `:memory:`). */
export function applySchema(db: DatabaseSync, wal: boolean): void {
  if (wal) {
    // Readers don't block the writer, and NORMAL is safe with WAL and much faster.
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA synchronous = NORMAL");
  }
  let version = Number((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version);
  if (version === 0) {
    db.exec(V1);
    // A database from before the schema was versioned has an events table without the newer columns.
    const have = new Set((db.prepare("PRAGMA table_info(events)").all() as Array<{ name: string }>).map((c) => c.name));
    for (const [name, type] of EVENT_COLUMNS) if (!have.has(name)) db.exec(`ALTER TABLE events ADD COLUMN ${name} ${type}`);
    db.exec("CREATE INDEX IF NOT EXISTS events_when ON events(day, hour, seq)");
    db.exec("CREATE INDEX IF NOT EXISTS events_actor ON events(actor)");
    db.exec("CREATE INDEX IF NOT EXISTS events_target ON events(target)");
    db.exec("CREATE INDEX IF NOT EXISTS events_site ON events(site, day)");
    db.exec("PRAGMA user_version = 1");
    version = 1;
  }
  if (version > SCHEMA_VERSION) throw new Error(`world.db is from a newer version of the game (schema ${version}, this build knows ${SCHEMA_VERSION}).`);
  for (; version < SCHEMA_VERSION; version++) {
    MIGRATIONS[version - 1]!(db);
    db.exec(`PRAGMA user_version = ${version + 1}`);
  }
  // Speed only (no version step: an index changes no data). A place's dead by day of death, the exact expression `diedAt` reads, so
  // the daily look at the recent dead doesn't parse every death record the place ever had.
  // N80: who was wronged lately (the choice day's look at the memory book), by day.
  db.exec("CREATE INDEX IF NOT EXISTS life_memories_day ON life_memories(day, valence)");
  db.exec(`CREATE INDEX IF NOT EXISTS people_dead_day ON people(site, (${DEATH_DAY})) WHERE death IS NOT NULL`);
}

/** A death record's day, in SQL (-1 if it has none): shared by the index above and `PeopleStore.diedAt`. */
export const DEATH_DAY = "CASE WHEN json_valid(death) THEN COALESCE(json_extract(death, '$.day'), -1) ELSE -1 END";
