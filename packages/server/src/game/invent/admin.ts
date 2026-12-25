import type { AdminCatalog, AdminDef, AdminDefRequest, AdminDefResponse } from "@garden-of-eden/shared";
import { catalog, type Def } from "../../catalog/catalog.js";
import { WEAPON_TYPE } from "../../catalog/weapons.js";
import { INVENT_TYPES, isInventKind, madeCounts, MAX_MADE, PER_KINGDOM_SEASON, PER_SEASON, propose } from "./gate.js";

/**
 * /admin's Catalog tab (N95 step 4): every kind the world knows, the ones it made or changed first, each with where it came from and its
 * history; and the four things the admin can do to a feeling or trait: make a new one, change one, retire a made one, undo a kind's last
 * change. New and changed kinds pass the same gate as the director's (game/invent/gate.ts) but not its budgets. The server runs each through
 * its queue and the input journal, so a replay does it at the same moment.
 */

const TYPES_OF_KINDS: ReadonlySet<string> = new Set([...Object.values(INVENT_TYPES), WEAPON_TYPE]);

function view(d: Def): AdminDef {
  let name = d.id;
  let about = "";
  try {
    const e = JSON.parse(d.text) as { name?: unknown; about?: unknown; description?: unknown };
    if (typeof e.name === "string") name = e.name;
    if (typeof e.about === "string") about = e.about;
    else if (typeof e.description === "string") about = e.description;
  } catch {
    // An entry that isn't an object (a list): its id is its name.
  }
  return { type: d.type, id: d.id, name, rev: d.rev, origin: d.origin, status: d.status, parent: d.parent, cause: d.cause, born: d.born, about: about.slice(0, 200) };
}

export function catalogView(day: number, q: { type?: string | null; id?: string | null }): AdminCatalog {
  const own = catalog.own();
  const types = catalog.types().map((type) => ({ type, count: catalog.all(type).length, own: own.filter((d) => d.type === type).length }));
  const n = madeCounts(day, null);
  const out: AdminCatalog = {
    day,
    types,
    own: own.map(view).sort((a, b) => b.born - a.born || (a.type < b.type ? -1 : a.type > b.type ? 1 : a.id < b.id ? -1 : 1)),
    budget: { season: n.season, perSeason: PER_SEASON(), perKingdom: PER_KINGDOM_SEASON(), alive: n.alive, maxMade: MAX_MADE() },
  };
  if (q.type) out.list = catalog.all(q.type).map(view);
  if (q.type && q.id) {
    const d = catalog.any(q.type, q.id);
    if (d) {
      let data: unknown = d.text;
      try {
        data = JSON.parse(d.text);
      } catch {
        // Shown as text.
      }
      out.def = { def: view(d), data, history: catalog.history(q.type, q.id) };
    }
  }
  return out;
}

/** Make, change, retire or undo a feeling or trait. */
export function adminDef(req: AdminDefRequest, day: number): AdminDefResponse {
  const why = (req.why ?? "").trim() || "set in /admin";
  if (req.action === "new" || req.action === "edit") {
    if (!req.kind || !isInventKind(req.kind)) return { ok: false, message: "Say which kind: emotion or trait." };
    const v = propose({ kind: req.kind, data: req.data, origin: "admin", parent: null, cause: why }, day, "admin", why, { budget: false, editing: req.action === "edit" });
    return v.ok ? { ok: true, message: `${req.action === "new" ? "Made" : "Changed"} ${INVENT_TYPES[req.kind]}/${v.id}.` } : { ok: false, message: `Refused: ${v.why}.` };
  }
  const type = String(req.type ?? "");
  const id = String(req.id ?? "");
  if (!TYPES_OF_KINDS.has(type)) return { ok: false, message: "Only feelings (emotions), traits and weapons can be retired or undone here so far." };
  const d = catalog.any(type, id);
  if (!d) return { ok: false, message: `The world has no ${type}/${id}.` };
  if (req.action === "retire") {
    // The starting kinds are read by the game's own code (grief, temper...): only kinds the world made can go.
    if (d.origin === "base" || d.born === 0) return { ok: false, message: `${type}/${id} came with the world; only kinds the world made can be retired.` };
    return catalog.retire(type, id, day, "admin", why) ? { ok: true, message: type === WEAPON_TYPE ? `Retired ${type}/${id}: nobody makes it from now, and the ones about stay as they are.` : `Retired ${type}/${id}: nobody takes it on from now, and those who carry it let it go.` } : { ok: false, message: `${type}/${id} is retired already.` };
  }
  if (req.action === "undo") {
    const h = catalog.history(type, id);
    const last = h[h.length - 1];
    if (!last) return { ok: false, message: `${type}/${id} has never changed.` };
    // Undoing the making of a starting kind would retire what the code reads.
    if (last.before === null && d.born === 0) return { ok: false, message: `${type}/${id} came with the world: there is nothing to undo.` };
    return catalog.undo(type, id, day, "admin", why) ? { ok: true, message: `Undid the last change to ${type}/${id} (${last.why}).` } : { ok: false, message: "Nothing to undo." };
  }
  return { ok: false, message: "Unknown catalog action." };
}
