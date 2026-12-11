import { readdirSync, readFileSync } from "node:fs";

/**
 * The starting pack (N92 step 1): the JSON files in `src/data/`, read once. They are no longer what the game reads while it runs; they
 * are what a new world's catalog (the `defs` table, catalog/catalog.ts) is seeded with. Each file is one entry: its folder is the entry's
 * `type` ("creatures", "species/animals", "templates/depth") and its name without `.json` its `id`. This is the only place that reads
 * `src/data/`.
 */
export interface PackEntry {
  type: string;
  id: string;
  /** The file's text, exactly. */
  text: string;
}

const ROOT = new URL("../data/", import.meta.url);
let pack: PackEntry[] | null = null;

function walk(rel: string, out: PackEntry[]): void {
  const dir = new URL(rel, ROOT);
  const names = readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const d of names) {
    if (d.isDirectory()) walk(`${rel}${d.name}/`, out);
    else if (d.name.endsWith(".json")) out.push({ type: rel.replace(/\/$/, ""), id: d.name.slice(0, -5), text: readFileSync(new URL(d.name, dir), "utf8") });
  }
}

/** Every entry of the starting pack, by type then id. */
export function starterPack(): readonly PackEntry[] {
  if (!pack) {
    const out: PackEntry[] = [];
    walk("", out);
    pack = out.filter((e) => e.type !== "");
  }
  return pack;
}
