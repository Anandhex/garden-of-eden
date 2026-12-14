import { CLASS_RANK, type SocialClass } from "@garden-of-eden/shared";
import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { addGrievance } from "../chatter/grievance.js";
import { adjustRel } from "../chatter/rel.js";
import type { DeathRecord } from "../people/death.js";
import { recordLifeEvent } from "../people/events.js";
import { isGrown } from "../people/rules.js";
import type { LifeCtx, SiteStep } from "../people/step.js";
import { heirsOf, lawAt, willOf } from "../kin/estate.js";
import { ageOf, count, isChild, LIFE, lifePart, lifeUnit, note, placeLife, type MournKind, type Mourning } from "./state.js";

/**
 * A place's own day of a whole life (N93), run from society/day.ts after its families (N45), the same lived or caught up: what today's
 * births, deaths, weddings and comings of age start.
 *
 * - **P2 mourning**: the dead's kin and close friends in the place mourn, 30 to 120 days by closeness; a widow or widower may not wed again
 *   for a year (people/step.ts reads it); one of the family lays a violent death at the killer's door.
 * - **H5 rites**: a funeral with the mourners, and those of the family who stayed away remembered for it; a naming for a newborn; a
 *   wedding feast; a coming of age for the common born (N25 marks the gentry's).
 * - **F2 wills read**: a will that passes over the lawful heir is read out to a family that shouts about it; the passed-over hold it
 *   against the one named (N45's feuds follow by themselves).
 * - **F1 orphans**: a child left with no parent in the place is taken in by kin (grandparents, then grown brothers and sisters, then aunts
 *   and uncles), else by the temple, else as an apprentice by a master; one nobody takes is a street child.
 * - **F5 stepfamilies**: a wedding that brings a parent's children into a new house makes a stepfamily, and a hot-tempered stepchild may
 *   bear the new parent a grudge.
 * - **B11 graves**: the yard's count and its fresh graves (the marks are dug by marks/rules.ts).
 */
export function lifecourseSiteDay(ctx: LifeCtx, step: Pick<SiteStep, "site" | "deaths" | "births" | "marriages" | "grownUp">, day: number): void {
  if (!config.society.lifecourse) return;
  if (step.deaths.length === 0 && step.births.length === 0 && step.marriages.length === 0 && step.grownUp.length === 0) return;
  const { realm, store } = ctx;
  const site = step.site;
  const people = store.people;
  const here = (id: string | null | undefined): PersonRow | null => {
    if (!id) return null;
    const r = people.get(id);
    return r && r.death === null && r.site === site && !r.away ? r : null;
  };
  const pl = placeLife(realm, site);
  const life = lifePart(realm);

  for (const d of step.deaths) {
    if (d.record.cause === "missing") continue;
    const dead = people.get(d.id);
    if (!dead) continue;
    // ---- P2 mourning: kin and close friends here ----
    const mourners: Array<[PersonRow, MournKind]> = [];
    const add = (r: PersonRow | null, kind: MournKind) => {
      if (r && r.id !== dead.id && !mourners.some(([m]) => m.id === r.id)) mourners.push([r, kind]);
    };
    add(here(dead.spouse), "spouse");
    for (const p of [dead.mother, dead.father]) add(here(p), "child");
    const kids = people.childrenOf(dead.id);
    for (const c of kids) add(here(c.id), "parent");
    for (const p of [dead.mother, dead.father]) if (p) for (const s of people.childrenOf(p)) add(here(s.id), "sibling");
    if (config.chatter) for (const rel of store.social.relsAbout(dead.id).filter((x) => x.affection >= LIFE.friendAffection).sort((a, b) => b.affection - a.affection || (a.a < b.a ? -1 : 1)).slice(0, 3)) add(here(rel.a), "friend");
    const blame = blameOf(d.record);
    for (const [m, kind] of mourners) {
      const days = Math.max(1, Math.round((LIFE.mournDays[kind] ?? 30) * (config.daysPerYear / 360)));
      const entry: Mourning = { for: dead.name, forId: dead.id, kind, since: day, until: day + days, ...(kind === "spouse" ? { widowUntil: day + LIFE.widowYears * config.daysPerYear } : {}), ...(blame ? { blame } : {}) };
      const was = life.mourn[m.id];
      // A heavier loss keeps the longer mourning.
      if (!was || was.until <= day || entry.until > was.until) life.mourn[m.id] = { ...entry, ...(was?.widowUntil && !entry.widowUntil ? { widowUntil: was.widowUntil } : {}) };
    }
    // Grief can turn to blame: the nearest mourner holds the one who caused the death to it.
    const nearest = mourners[0]?.[0];
    if (nearest && blame && blame !== nearest.id) addGrievance(store, { who: nearest.id, against: blame, cause: `mourning:${dead.id}`, weight: 0.4, day });
    if (mourners.length > 0) count(realm, "mourners", mourners.length);
    // A wreath on the door of the house they lived in, for the length of the mourning.
    if (dead.home !== null) {
      pl.wreaths = pl.wreaths.filter((w) => w.until > day && w.home !== dead.home);
      pl.wreaths.push({ home: dead.home, until: day + Math.round(60 * (config.daysPerYear / 48)) });
      if (pl.wreaths.length > 12) pl.wreaths.splice(0, pl.wreaths.length - 12);
    }
    // ---- H5 the funeral: who came, and who stayed away ----
    const rank = CLASS_RANK[dead.cls as SocialClass] ?? 2;
    const stayed = kinStayedAway(store, dead, site, day);
    recordLifeEvent(realm, store, {
      kind: "funeral",
      actor: dead.id,
      site,
      day,
      key: `funeral:${dead.id}`,
      details: `${dead.name} was carried to the ${rank >= 5 ? "family tomb" : isChild(dead, day) ? "churchyard, a small coffin" : "churchyard"}${mourners.length ? `, mourned by ${mourners.slice(0, 3).map(([m]) => m.name).join(", ")}${mourners.length > 3 ? " and others" : ""}` : ", with few to mourn"}${stayed.length ? `; ${stayed.map((s) => s.name).join(" and ")} did not come` : ""}`,
      importance: rank >= 5 ? 4 : 2,
      witnesses: mourners.map(([m]) => m.id).slice(0, 6),
    });
    if (nearest) for (const s of stayed) adjustRel(store, nearest.id, s.id, { affection: -8, trust: -4 }, day);
    count(realm, "funerals");
    // ---- B11 the yard's count and fresh graves ----
    if (d.record.site === null || d.record.site === site) {
      const yard = (life.yards[site] ??= { dug: 0, blocks: 1, pits: 0, fresh: [] });
      yard.dug++;
      yard.blocks = Math.min(LIFE.blocks, Math.max(yard.blocks, Math.ceil(yard.dug / LIFE.yardBlock)));
      yard.fresh.push({ id: dead.id, name: dead.name, day });
      if (yard.fresh.length > 8) yard.fresh.splice(0, yard.fresh.length - 8);
    }
    // ---- F2 the will read out ----
    readWill(ctx, dead, site, day);
    // ---- F1 the dead's young children ----
    for (const c of kids) {
      const child = here(c.id);
      if (!child || !isChild(child, day) || life.fostered[child.id]?.day === day || placeLife(realm, site).street.includes(child.id)) continue;
      const other = [child.mother, child.father].filter((p) => p && p !== dead.id).map((p) => here(p));
      if (other.some((p) => p !== null)) continue;
      foster(ctx, child, site, day);
    }
  }

  // ---- H5 namings, and the newborn shown (M2) ----
  for (const id of step.births) {
    const b = people.get(id);
    if (!b) continue;
    const mother = b.mother ? people.get(b.mother) : null;
    recordLifeEvent(realm, store, { kind: "naming", actor: id, target: mother?.id ?? "", site, day, key: `naming:${id}`, details: `${b.name} was named and shown at the temple`, importance: 1 });
    if (b.home !== null) {
      pl.newborn = pl.newborn.filter((n) => n.until > day && n.home !== b.home);
      pl.newborn.push({ home: b.home, until: day + 7 });
      if (pl.newborn.length > 8) pl.newborn.splice(0, pl.newborn.length - 8);
    }
    count(realm, "namings");
  }

  // ---- H5 wedding feasts, F5 stepfamilies ----
  for (const [h, w] of step.marriages) {
    const husband = people.get(h);
    const wife = people.get(w);
    if (!husband || !wife) continue;
    const rank = Math.max(CLASS_RANK[husband.cls as SocialClass] ?? 2, CLASS_RANK[wife.cls as SocialClass] ?? 2);
    recordLifeEvent(realm, store, { kind: "wedding-feast", actor: h, target: w, site, day, key: `feast:${h}+${w}`, details: `${husband.name} and ${wife.name} held their wedding feast${rank >= 5 ? ", with the whole street fed" : ""}`, importance: rank >= 5 ? 3 : 1 });
    count(realm, "weddings");
    for (const [parent, step] of [[husband, wife], [wife, husband]] as const) {
      const kids = people.childrenOf(parent.id).filter((c) => c.death === null && c.site === site && isChild(c, day) && c.mother !== step.id && c.father !== step.id);
      if (kids.length === 0) continue;
      recordLifeEvent(realm, store, { kind: "stepfamily", actor: step.id, target: kids[0]!.id, site, day, key: `step:${step.id}:${parent.id}`, details: `${step.name} became stepparent to ${kids.map((k) => k.name).join(" and ")}`, importance: 2 });
      count(realm, "stepfamilies");
      for (const k of kids) {
        if (ageOf(k, day) < 8) continue;
        if (lifeUnit(realm, "stepgrudge", k.id, step.id) < 0.25) {
          addGrievance(store, { who: k.id, against: step.id, cause: `stepparent:${step.id}`, weight: 0.2, day });
          adjustRel(store, k.id, step.id, { affection: -10 }, day);
        }
      }
    }
  }

  // ---- H5 coming of age for the common born ----
  for (const id of step.grownUp) {
    const r = people.get(id);
    if (!r || (CLASS_RANK[r.cls as SocialClass] ?? 2) >= 5) continue;
    recordLifeEvent(realm, store, { kind: "naming", actor: id, site, day, key: `of-age:${id}`, details: `${r.name} came of age and took up the work of a ${r.job}`, importance: 1 });
  }
}

/** Who to blame for a death: the killer, when it was a person (not a band, a beast or the plague). */
function blameOf(rec: DeathRecord): string | undefined {
  if (!rec.killer) return undefined;
  if (rec.cause === "old-age" || rec.cause === "illness" || rec.cause === "famine" || rec.cause === "childbirth") return undefined;
  return rec.killer;
}

/** Grown kin in the place who did not love the dead (affection below zero): they stay away from the funeral. */
function kinStayedAway(store: LifeCtx["store"], dead: PersonRow, site: string, day: number): PersonRow[] {
  if (!config.chatter) return [];
  const kin = [...store.people.childrenOf(dead.id)];
  for (const p of [dead.mother, dead.father]) if (p) for (const s of store.people.childrenOf(p)) if (s.id !== dead.id) kin.push(s);
  return kin.filter((k) => k.death === null && k.site === site && isGrown(k.species, ageOf(k, day)) && (store.social.rel(k.id, dead.id)?.affection ?? 0) < -10).slice(0, 2);
}

/** F2: a will that names someone other than the law's heir is read out, and the passed-over take it badly. */
function readWill(ctx: LifeCtx, dead: PersonRow, site: string, day: number): void {
  const w = willOf(dead);
  if (!w) return;
  const { realm, store } = ctx;
  const law = lawAt(realm, site, day);
  const lawful = heirsOf(store, { ...dead, will: null } as PersonRow, law === "chosen" ? "eldest" : law, day).heir;
  const named = store.people.get(w.heir);
  if (!named || !lawful || lawful.id === named.id) {
    if (named) recordLifeEvent(realm, store, { kind: "will-read", actor: dead.id, target: named.id, site, day, key: `will:${dead.id}`, details: `${dead.name}'s will was read: all to ${named.name}, as custom has it`, importance: 1 });
    return;
  }
  const breaks = law !== "chosen";
  recordLifeEvent(realm, store, {
    kind: "will-read",
    actor: dead.id,
    target: named.id,
    site,
    day,
    key: `will:${dead.id}`,
    details: `${dead.name}'s will was read before the family: ${named.name} is named over ${lawful.name}${breaks ? `, against the custom of the land` : ""}, and there was shouting`,
    importance: breaks ? 4 : 3,
    witnesses: [lawful.id, named.id],
  });
  addGrievance(store, { who: lawful.id, against: named.id, cause: `will:${dead.id}`, weight: breaks ? 0.5 : 0.35, day });
  adjustRel(store, lawful.id, named.id, { affection: -15, trust: -10 }, day);
  count(realm, breaks ? "wills-against-custom" : "wills-disputed");
  note(realm, day, site, `${dead.name}'s will passed over ${lawful.name} for ${named.name}`);
}

/** F1: take an orphan in. */
function foster(ctx: LifeCtx, child: PersonRow, site: string, day: number): void {
  const { realm, store } = ctx;
  const people = store.people;
  const ok = (r: PersonRow | null | undefined): r is PersonRow => !!r && r.death === null && r.site === site && !r.away && isGrown(r.species, ageOf(r, day)) && r.id !== child.id;
  const parents = [child.mother, child.father].map((p) => (p ? people.get(p) : null)).filter((p): p is PersonRow => !!p);
  const grand = parents.flatMap((p) => [p.mother, p.father]).map((g) => (g ? people.get(g) : null)).filter(ok);
  const sibs = parents.flatMap((p) => people.childrenOf(p.id)).filter(ok);
  const aunts = parents.flatMap((p) => [p.mother, p.father].filter((g): g is string => !!g).flatMap((g) => people.childrenOf(g))).filter((x) => !parents.some((p) => p.id === x.id)).filter(ok);
  const byAge = (a: PersonRow, b: PersonRow) => a.born_day - b.born_day || (a.id < b.id ? -1 : 1);
  let by: PersonRow | undefined;
  let how = "";
  const kinFirst = [...grand.filter((g) => ageOf(g, day) < 75).sort(byAge), ...sibs.sort(byAge), ...aunts.sort(byAge)];
  // Kin take them in, unless they are slaves themselves.
  by = kinFirst.find((k) => k.cls !== "slave");
  if (by) how = grand.includes(by) ? "grandparent" : sibs.includes(by) ? "brother or sister" : "aunt or uncle";
  const rows = !by ? (people.loadSite(site, "full") as PersonRow[]).filter(ok) : [];
  if (!by) {
    by = rows.filter((r) => r.job === "priest").sort(byAge)[0];
    if (by) how = "temple";
  }
  if (!by && ageOf(child, day) >= 9) {
    by = rows.filter((r) => (r.skill ?? 0) >= 3 && r.shop !== null && r.shop !== undefined).sort((a, b) => (b.skill ?? 0) - (a.skill ?? 0) || byAge(a, b))[0];
    if (by) how = "master";
  }
  const life = lifePart(realm);
  const pl = placeLife(realm, site);
  if (!by) {
    pl.street = [...pl.street.filter((id) => id !== child.id), child.id].slice(-12);
    recordLifeEvent(realm, store, { kind: "orphaned", actor: child.id, site, day, key: `orphan:${child.id}`, details: `${child.name} was left an orphan with nobody to take them in, and sleeps rough by the market`, importance: 3 });
    count(realm, "street-children");
    return;
  }
  people.update(child.id, { home: by.home, ...(how === "master" ? { master_id: by.id, master: by.name } : {}) });
  life.fostered[child.id] = { by: by.id, byName: by.name, how, day };
  recordLifeEvent(realm, store, { kind: "fostered", actor: by.id, target: child.id, site, day, key: `foster:${child.id}`, details: `${by.name} took in ${child.name}, orphaned${how === "temple" ? ", to be raised at the temple" : how === "master" ? ", as an apprentice" : ""}`, importance: 3 });
  adjustRel(store, child.id, by.id, { affection: 20, trust: 15 }, day);
  count(realm, `fostered-${how === "grandparent" || how === "brother or sister" || how === "aunt or uncle" ? "kin" : how}`);
}
