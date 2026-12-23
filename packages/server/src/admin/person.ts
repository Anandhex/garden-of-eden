import { holderWords } from "../game/boardjobs/model.js";
import { MOOD_KINDS, moodLine } from "../game/mood/model.js";
import { seasonOf, weatherAtSite } from "../game/weather.js";
import { fieldsMissingWhy, plotsOf } from "../game/farm/fields.js";
import { plotTiles } from "../game/farm/day.js";
import { findCreature } from "../game/site.js";
import type { AdminCard, AdminHour, AdminPinned, AdminSection } from "@garden-of-eden/shared";
import { CLASS_WORDS, JOB_INFO } from "@garden-of-eden/shared";
import { knowsEvent } from "../game/events.js";
import { ageOn } from "../game/life.js";
import { formatMoney } from "../game/money.js";
import { chainOf, titled } from "../game/realm/figures.js";
import { rankIn } from "../game/realm/factions.js";
import { lineageOf } from "../game/people/index.js";
import { deathWords, parseDeath } from "../game/people/death.js";
import { describeKnown } from "../game/gossip/describe.js";
import { planWords } from "../game/chatter/revenge.js";
import { outlookOf } from "../game/people/outlook.js";
import { fullTraitsOf, ROW_TRAITS } from "../game/people/drift.js";
import { feelingsOfRow, moreTraitsOf } from "../game/people/kinds.js";
import { emotionDef, traitDef } from "../catalog/kinds.js";
import { memoryWeightOn } from "../store/memoryBookStore.js";
import { socialSections } from "./social.js";
import { ambitionRows } from "../game/ambition/words.js";
import { choiceSections } from "./choices.js";
import { ageFrom } from "../game/people/rules.js";
import { traitsOfRow } from "../game/people/traits.js";
import { parseAway, type PersonRow } from "../store/peopleStore.js";
import { awayAndVisiting, journeyOfPerson } from "./roads.js";
import { parseTownsfolkId } from "../game/realm/townsfolk.js";
import type { Figure, Realm, RealmFaction, Settlement } from "../game/realm/types.js";
import { CHOICE_WORDS, squattersOf } from "../game/realm/abandon.js";
import { realmView } from "../game/realm/view.js";
import { currentPlan, describePlan } from "../game/schedule.js";
import { describeRelation } from "../npc/social.js";
import type { NpcPersona, NpcState } from "../npc/types.js";
import { memberCount, minMembers } from "../game/office/members.js";
import { officeOf, postWords } from "../game/office/posts.js";
import { fame, nameWords } from "../game/office/repute.js";
import { TITLES } from "../game/titles.js";
import { bookRows, figureRepute, officeRows, supportRows } from "../game/office/words.js";
import type { AdminContext } from "./context.js";
import { liveNotes } from "../npc/steerNotes.js";
import { leisureOf } from "../game/leisure/events.js";
import { gradeRecord } from "../game/market/grades.js";
import { historyOf, itemName, legendOf, notableRef } from "../game/items/notable.js";
import { events } from "./events.js";
import { personSocietySections, placeSocietySections, societyCard } from "./society.js";
import { classCounts, crowdDay, folkOf, townsperson } from "./folk.js";
import { placeLifeRows } from "./lives.js";
import { storiesCard } from "./stories.js";
import { alarmsCard, chronicleCard, figureLifeOnOnePage, followedCard, lifeOnOnePage, placeHistory, yearsCard } from "./chronicle.js";
import { playerCard } from "./player.js";
import { careOf, careWords } from "../game/upkeep/model.js";
import { worksPlaceRows } from "./works.js";
import { buildPlaceRows } from "./build.js";
import { nameOfRef, parseRef, refOfId } from "./refs.js";
import { hallCap, holdersAt, rosterOf, roleWords } from "../game/roles/rosters.js";
import { beatNeeds, beatOf, beatsOf, placeDistricts } from "../game/roles/watch.js";
import { hiredAs } from "../game/roles/hire.js";
import { postWords as tradePost, tradesRows } from "../game/roles/trades.js";
import { guildCap, guildHands } from "../game/roles/adventurers.js";

/**
 * Person and place cards (N17). A card is a list of sections (title + rows), not one big
 * typed object, so later phases add sections (grievances N37, choices N38, ambitions N40)
 * without the page changing. A section with nothing to show says why in plain words (`unavailable`): switched off, nothing here, or no database.
 *
 * Everything here reads. It never calls a helper that fills in missing fields on the world.
 */

const pct = (n: number) => `${Math.round(n * 100)}%`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const siteName = (ctx: AdminContext, site: string | null) => (site ? (ctx.world().realm?.settlements[site]?.name ?? site) : null);

/** Rows of the numbers one NPC feels about another. */
const axes = (r: { trust: number; fear: number; respect: number; affection: number }) => `trust ${Math.round(r.trust)}, fear ${Math.round(r.fear)}, respect ${Math.round(r.respect)}, affection ${Math.round(r.affection)}`;

// ---------- the cast (talking NPCs, including people of other places met in play) ----------

function castSections(ctx: AdminContext, id: string, persona: NpcPersona, state: NpcState): AdminSection[] {
  const world = ctx.world();
  const out: AdminSection[] = [];
  const dead = state.outcome === "dead";
  const plan = currentPlan(persona, state, world);

  out.push({
    title: "Right now",
    rows: [
      ["Doing", dead ? `dead${state.deathCause ? ` (${state.deathCause})` : ""}` : describePlan(plan)],
      ["Mood", state.mood],
      ["Health", `${Math.round(state.hp)} hp`],
      ["Purse", formatMoney(state.money)],
      ["Rank", `${state.life.tier}, ${state.life.stage}, age ${ageOn(state.life, world.day)}`],
      ...(state.companion ? [["With the player", "hired as a companion"] as [string, string]] : []),
      ...(state.inCombat ? [["Fighting", "yes"] as [string, string]] : []),
    ],
  });

  out.push({
    title: "Needs and emotions",
    rows: [
      ["Hunger", `${Math.round(state.needs.hunger)} / 100`],
      ["Energy", `${Math.round(state.needs.energy)} / 100`],
      ["Thirst", `${Math.round(state.needs.thirst ?? 0)} / 100`],
      ["Warmth", `${Math.round(state.needs.warm ?? 100)} / 100`],
      ...state.emotions.map((e): [string, string] => [e.kind, `${pct(e.strength)} about ${e.about}${e.aboutPlayer ? " (the player)" : ""}, since day ${e.since}`]),
    ],
  });

  const goalRows: Array<[string, string]> = [
    ...persona.goals.map((g): [string, string] => ["Wants", g]),
    ...(state.lifeGoals ?? []).map((g): [string, string] => [cap(g.kind.replace("_", " ")), `${g.words} (${pct(g.strength)}, since day ${g.since})`]),
    ...state.goals.map((g): [string, string] => [cap(g.kind), `${g.plan} against the player: ${g.reason} (${pct(g.strength)}, since day ${g.day}${g.acted ? `, acted day ${g.acted}` : ""})`]),
  ];
  if (state.grudge) goalRows.push(["Grudge", `${state.grudge.reason} (since day ${state.grudge.day}${state.grudge.blood ? ", blood" : `, until day ${state.grudge.until}`})`]);
  out.push({ title: "Goals and grudges", rows: goalRows });

  // The admin's and the master's standing pushes (game/steer.ts): what they are told each turn while it lasts.
  const notes = liveNotes(state, world.day);
  if (notes.length > 0) out.push({ title: "Steered", rows: notes.map((n): [string, string] => [`${cap(n.kind)} (${n.by})`, `${n.text}${n.why ? ` (why: ${n.why})` : ""}, until day ${n.until}${n.raised ? ", raised" : ""} [${n.id}]`]) });

  // N25b: how they have changed. What they think of their lord and others that isn't a person they talk to, and each review: what it was
  // for, who made it (the model or code's rules), and what was applied, clipped or rejected, with the reasons.
  const views = Object.entries(state.views ?? {});
  const reviews = ctx.store?.reviewsOf(id, 12) ?? [];
  out.push({
    title: "Life reviews",
    rows: [
      ...(state.review ? ([["Last review", `day ${state.review.day}${state.review.shock !== undefined ? `; last shock day ${state.review.shock}` : ""}`]] as Array<[string, string]>) : []),
      ...views.map(([about, r]): [string, string] => [`Sees ${about.replace(/^(lord|faction|site):/, "")}`, axes(r)]),
      ...reviews.flatMap((r): Array<[string, string]> => {
        const applied = (r.applied as Array<{ text: string; why: string }> | null) ?? [];
        const clipped = (r.clipped as Array<{ note: string }> | null) ?? [];
        const rejected = (r.rejected as Array<{ reason: string }> | null) ?? [];
        const head = `Day ${r.day} · ${r.by === "model" ? "the model's review" : "code's rules"}${r.shock ? ` · shock ${r.shock}` : ""}`;
        return [
          [head, applied.length > 0 ? applied.map((a) => `${a.text} (why: ${a.why})`).join("; ") : "nothing changed"],
          ...(clipped.length + rejected.length > 0 ? ([["  not applied", [...clipped.map((c) => c.note), ...rejected.map((x) => `rejected: ${x.reason}`)].join("; ")]] as Array<[string, string]>) : []),
        ];
      }),
    ],
    ...(reviews.length === 0 && views.length === 0 && !state.review ? { rows: [["Reviews", "none yet: everyone who talks is reviewed every few days, and the same day something big hits their life"] as [string, string]] } : {}),
  });

  const others = Object.entries(state.npcRelations)
    .map(([other, r]) => ({ other, r, w: Math.abs(r.trust) + Math.abs(r.fear) + Math.abs(r.respect) + Math.abs(r.affection) }))
    .sort((a, b) => b.w - a.w)
    .slice(0, 10);
  out.push({
    title: "Relationships",
    rows: [
      ["The player", state.metBefore ? `${axes({ trust: state.relationship, fear: state.fear, respect: state.respect, affection: state.affection })}${state.knownName ? `; knows them as ${state.knownName}` : ""}` : "never met", "player"],
      ...others.map(({ other, r }): [string, string, string?] => {
        const ref = refOfId(ctx, other);
        return [ref ? nameOfRef(ctx, ref) : other, describeRelation(r) ?? axes(r), ref ?? undefined];
      }),
    ],
  });

  const rumours = Object.values(state.rumours);
  const known = (world.events ?? []).filter((e) => knowsEvent(e, id)).slice(-8).reverse();
  out.push({
    title: "What they know or believe",
    rows: [
      ...rumours.map((r): [string, string] => [`Rumour about ${r.about === "player" ? "the player" : (nameOfRefId(ctx, r.about))}`, `${r.text} (${r.truth}, ${pct(r.accuracy)} sure${r.heardFrom ? `, from ${r.heardFrom}` : ""}, day ${r.day})`]),
      ...state.beliefs.map((b): [string, string] => ["Believes the player", `${b.claim}${b.foundOut ? " (but found out it was a lie)" : ""}, day ${b.day}`]),
      ...known.map((e): [string, string] => [`Knows of (day ${e.day})`, `${e.kind}: ${e.details}`]),
      ["Lore learned in play", String(Object.keys(state.learned).length)],
    ],
  });

  const family = world.family;
  const spouse = (family?.marriages ?? []).map((m) => (m.a === id ? m.b : m.b === id ? m.a : null)).find((x) => x);
  const children = Object.values(ctx.town().personas).filter((p) => p.parents?.includes(id));
  const kin: Array<[string, string, string?]> = [];
  if (spouse) kin.push(["Spouse", spouse === "player" ? world.player.name : nameOfRefId(ctx, spouse), spouse === "player" ? "player" : (refOfId(ctx, spouse) ?? undefined)]);
  for (const p of persona.parents ?? []) kin.push(["Parent", p === "player" ? world.player.name : nameOfRefId(ctx, p), p === "player" ? "player" : (refOfId(ctx, p) ?? undefined)]);
  for (const c of children) kin.push(["Child", c.name, refOfId(ctx, c.id) ?? undefined]);
  for (const c of family?.courting ?? []) if (c.a === id || c.b === id) kin.push(["Courting", nameOfRefId(ctx, c.a === id ? c.b : c.a), refOfId(ctx, c.a === id ? c.b : c.a) ?? undefined]);
  for (const x of family?.expecting ?? []) if (x.parents.includes(id)) kin.push(["Expecting", `a child due day ${x.dueDay}`]);
  out.push({ title: "Family", rows: kin });

  const timeline = ctx.store?.eventsAbout(id, 200) ?? (world.events ?? []).filter((e) => e.actor === id || e.target === id);
  out.push({
    title: "Timeline",
    rows: timeline.slice(-25).reverse().map((e): [string, string] => [`Day ${e.day}, ${String(e.hour).padStart(2, "0")}:00`, `${e.kind}: ${e.details}${e.why ? ` (why: ${e.why})` : ""}`]),
  });
  out.push(ambitionSection(ctx, id));
  return out;
}

/** What they want from their life (N40): the ambition, its ladder with the rung they are on, progress, rivals, and the career so far. */
function ambitionSection(ctx: AdminContext, id: string): AdminSection {
  const store = ctx.town().store;
  if (!store) return { title: "Ambitions", unavailable: "N40: ambitions live in the database (no store is open)" };
  const rows = ambitionRows(ctx.world().realm ?? null, store, id);
  return { title: "Ambitions", rows: rows.length > 0 ? rows : [["Wants", "nothing worked out yet (a child, or their place's careers have not run)"]] };
}

/** What they remember of their own life (N80 memory book), strongest first, and their temperament with how far life has moved it. */
function memorySection(ctx: AdminContext, id: string): AdminSection {
  const store = ctx.town().store;
  if (!store) return { title: "Memories", unavailable: "N80: memories live in the database (no store is open)" };
  const day = ctx.world().day;
  const row = store.people.get(id);
  const rows: Array<[string, string]> = [];
  if (row) {
    const t = fullTraitsOf(row);
    const words = ROW_TRAITS.map((k) => `${k} ${t[k].toFixed(2)}${t.drift[k] ? ` (${t.drift[k] > 0 ? "+" : ""}${t.drift[k].toFixed(2)})` : ""}`);
    rows.push(["Temperament", words.join(", ")]);
    // N95: traits beyond the core ones and lasting feelings, kinds of the world's catalog.
    const more = Object.entries(moreTraitsOf(row));
    if (more.length > 0) rows.push(["More traits", more.map(([k, v]) => `${traitDef(k)?.name ?? k} ${v.toFixed(2)}`).join(", ")]);
    for (const f of feelingsOfRow(row, day)) rows.push([`Feels ${emotionDef(f.k)?.name ?? f.k}`, `${Math.round(f.now * 100)}% about ${f.about}, since day ${f.since}`]);
  }
  const book = store.book.strongest(id, day, 12);
  for (const m of book) rows.push([`Day ${m.day}, ${m.source}`, `${m.text} (weight ${memoryWeightOn(m, day).toFixed(1)}${m.valence < 0 ? ", bad" : m.valence > 0 ? ", good" : ""})`]);
  if (book.length === 0) rows.push(["Remembers", "nothing yet"]);
  return { title: "Memories", rows };
}

const nameOfRefId = (ctx: AdminContext, raw: string): string => {
  const ref = refOfId(ctx, raw);
  return ref ? nameOfRef(ctx, ref) : raw;
};

function castCard(ctx: AdminContext, id: string): AdminCard | null {
  const persona = ctx.town().personas[id];
  const state = ctx.town().agents[id]?.state ?? ctx.world().npcStates[id];
  if (!persona || !state) return null;
  const world = ctx.world();
  const dead = state.outcome === "dead";
  const figure = ctx.town().figureOf(id);
  const t = parseTownsfolkId(id);
  const site = t ? t.site : (ctx.town().homeSiteOf(id) ?? figure?.home ?? null);
  const sections = [...castSections(ctx, id, persona, state), ...choiceSections(ctx, id, state)];
  if (figure) sections.push({ title: "In the realm", rows: [["Realm figure", titled(figure), `figure:${figure.id}`]] });
  return {
    ref: `cast:${id}`,
    kind: "cast",
    name: persona.name,
    subtitle: `${persona.role}${site ? ` of ${siteName(ctx, site)}` : ""}`,
    alive: !dead,
    site,
    siteName: siteName(ctx, site),
    doing: dead ? "dead" : describePlan(currentPlan(persona, state, world)),
    sections,
    ...(site ? { follow: { site, id: "" } } : {}),
  };
}

// ---------- realm figures ----------

function figureCard(ctx: AdminContext, id: string): AdminCard | null {
  const world = ctx.world();
  const realm = world.realm;
  const f: Figure | undefined = realm?.figures[id];
  if (!realm || !f) return null;
  const fac = f.faction ? realm.factions[f.faction] : undefined;
  const chain = chainOf(realm, f.id);
  const home = f.home ? realm.settlements[f.home] : undefined;
  const sections: AdminSection[] = [
    {
      title: "Right now",
      rows: [
        ["Status", f.alive ? "alive" : `dead on day ${f.deathDay ?? "?"} (${f.deathCause ?? "unknown"})`],
        ["Role", f.role],
        ["Home", home?.name ?? "the wilds", home ? `place:${home.id}` : undefined],
        ["Rank", `${f.life.tier} (potential ${f.life.potential}), ${f.life.stage}, age ${ageOn(f.life, world.day)}`],
        ["Coin", formatMoney(f.wealth)],
      ],
    },
    // Signed renown, support, what they are called and why, their ventures and post (N69).
    { title: "Name and following", rows: [...figureRepute(realm, f), ...supportRows(realm, f, world.day, ctx.store ?? undefined)] },
    {
      title: "Standing",
      rows: [
        ["Faction", fac ? `${fac.name} (${rankIn(realm, fac, f.id)})` : "none"],
        ...chain.map((c, i): [string, string, string] => [i === 0 ? "Answers to" : "then", titled(c), `figure:${c.id}`]),
        ...(f.talks ? ([["Talks", "a talking NPC now", `cast:${f.talks}`]] as Array<[string, string, string]>) : []),
      ],
    },
    {
      title: "Nature",
      rows: [
        ["Ambition", pct(f.ambition)],
        ["Loyalty", pct(f.loyalty)],
        ["Greed", pct(f.greed)],
        ["Bravery", pct(f.bravery)],
      ],
    },
    { title: "Deeds", rows: f.deeds.map((d): [string, string] => ["", d]) },
    // An adventurer's grade and record on the market (N42).
    ...(f.role === "adventurer" || f.role === "hunter" ? [{ title: "Adventurer", rows: adventurerRows(ctx, f) }] : []),
    {
      title: "Family",
      rows: (f.parents ?? []).map((p): [string, string, string?] => ["Parent", realm.figures[p] ? titled(realm.figures[p]!) : p, realm.figures[p] ? `figure:${p}` : undefined]).concat(
        Object.values(realm.figures)
          .filter((c) => c.parents?.includes(f.id))
          .map((c): [string, string, string?] => ["Child", titled(c), `figure:${c.id}`]),
      ),
    },
    {
      title: "Timeline",
      rows: events(ctx, { person: `figure:${f.id}`, limit: 25 }).events.map((e): [string, string] => [`Day ${e.day}`, `${e.text}${e.why ? ` (why: ${e.why})` : ""}`]),
    },
    // N25: a figure who rose from the townsfolk keeps their row (`figure.person`): their roots, their society record and ambitions.
    ...risenSections(ctx, f),
    figureLifeOnOnePage(ctx, f.id),
  ];
  return { ref: `figure:${id}`, kind: f.role === "beast" ? "beast" : "figure", name: f.name, subtitle: `${titled(f)}, ${f.role}${home ? ` of ${home.name}` : ""}`, alive: f.alive, site: f.home, siteName: home?.name ?? null, doing: f.alive ? (f.deeds.at(-1) ?? "going about their life") : "dead", sections };
}

// ---------- townsfolk ----------

function buildingName(map: { buildings: Array<{ name: string; kind?: string }> }, i: number | undefined): string | null {
  const b = i === undefined ? undefined : map.buildings[i];
  return b ? (b.name || b.kind || "a building") : null;
}

/** A townsperson's life as the database has it (N25): when they were born, how they died, who they came from and who came from them. */
function lifeSections(ctx: AdminContext, row: PersonRow): AdminSection[] {
  const world = ctx.world();
  const store = ctx.town().store;
  if (!store) return [];
  const realm = world.realm;
  const rec = parseDeath(row.death);
  const traits = traitsOfRow(row);
  const link = (r: PersonRow | null): [string, string, string?] | null => (r ? [r.death === null ? "alive" : "dead", `${r.name}, ${ageFrom(r.born_day, rec?.day ?? world.day)}`, `town:${r.id}`] : null);
  const kin = lineageOf(store.people, row);
  const rows: Array<[string, string, string?]> = [];
  const add = (label: string, r: PersonRow | null) => {
    const l = link(r);
    if (l) rows.push([label, l[1] + (r!.death !== null ? " (dead)" : ""), l[2]]);
  };
  add("Mother", kin.mother);
  add("Father", kin.father);
  add("Spouse", kin.spouse);
  for (const c of kin.children) add("Child", c);
  for (const sb of kin.siblings) add("Sibling", sb);
  const life: Array<[string, string, string?]> = [
    ["Born", `day ${row.born_day}${row.mother ? " in play" : " (one of the first people)"}, age ${ageFrom(row.born_day, rec?.day ?? world.day)}${rec ? " at death" : ""}`],
    ["Potential", `${traits.potential} (ambition ${traits.ambition}, bravery ${traits.bravery}, greed ${traits.greed}, loyalty ${traits.loyalty})`],
  ];
  if (row.expecting) life.push(["Expecting", `a child, due day ${(JSON.parse(row.expecting) as { due: number }).due}`]);
  // Their name and post (N69): signed renown, an epithet earned in office, the post they hold.
  life.push(["Renown", `${row.renown ?? 0} (${nameWords(row.renown ?? 0)})`]);
  if (row.epithet) life.push(["Called", `${row.name.split(" ")[0]} ${(TITLES as Record<string, { name: string }>)[row.epithet]?.name ?? row.epithet}`]);
  const held = realm ? officeOf(realm, row.id) : undefined;
  if (held && realm) life.push(["Office", postWords(realm, held), held.inst.startsWith("s:") ? `place:${held.inst.slice(2)}` : undefined]);
  if (rec) life.push(["Died", `${deathWords(rec)} on day ${rec.day}${rec.hour !== undefined ? ` at ${rec.hour}:00` : ""}${rec.site && realm?.settlements[rec.site] ? ` in ${realm.settlements[rec.site]!.name}` : ""}${rec.killer ? `, by ${rec.killer}` : ""}`, rec.site ? `place:${rec.site}` : undefined], ["Cause", rec.cause + (rec.event ? ` (${rec.event})` : "")]);
  const out: AdminSection[] = [{ title: "Life", rows: life }];
  out.push(rows.length > 0 ? { title: "Family", rows } : { title: "Family", unavailable: "no kin recorded: one of the first people of their place, unmarried and childless" });
  const fig = row.figure ? realm?.figures[row.figure] : undefined;
  if (fig) out.push({ title: "In the realm", rows: [["Realm figure", titled(fig), `figure:${fig.id}`]] });
  return out;
}

/** What a townsperson knows of the wider world (N33): each thing as they would tell it, how sure they are, who told them and when, and the truth beside it when their version differs. */
function knowsSection(ctx: AdminContext, row: PersonRow): AdminSection {
  const world = ctx.world();
  if (!ctx.store || !world.realm) return { title: "Knows", unavailable: "no database" };
  const life = { realm: world.realm, store: ctx.store };
  const rows = ctx.store.knowledge.rowsOf(row.id);
  if (rows.length === 0) return { title: "Knows", rows: [["Nothing yet", "has heard nothing worth repeating"]] };
  return {
    title: "Knows",
    rows: [...rows]
      .sort((a, b) => b.learned_day - a.learned_day || (a.ref < b.ref ? -1 : 1))
      .map((r): [string, string] => {
        const told = describeKnown(life, r.ref, r.accuracy, r.variant) ?? `${r.ref} (forgotten by the record)`;
        const truth = r.variant !== 0 ? describeKnown(life, r.ref, 1, 0) : null;
        const from = r.source === "saw" ? "saw it" : r.source.startsWith("carrier:") ? "a traveller" : (ctx.store!.people.get(r.source)?.name ?? r.source);
        return [told, `${pct(r.accuracy)} sure, from ${from}, day ${r.learned_day}${truth ? `. The truth: ${truth}` : ""}`];
      }),
  };
}

/** A townsperson's outlook (N25b): how they see whoever rules, their mood, what they want and who they hold a grudge against, as code's reviews left it. */
function outlookSection(ctx: AdminContext, row: PersonRow, head: { name: string } | undefined): AdminSection {
  const o = outlookOf(row);
  if (!row.outlook) return { title: "Outlook", rows: [["Reviews", "none yet: everyone is reviewed every few days, and the same day something big hits their life"]] };
  const rows: Array<[string, string, string?]> = [
    ["Last review", `day ${o.r}`],
    ["Mood", `${o.mood > 0 ? "+" : ""}${o.mood} (of -3 to 3)`],
    [`Sees ${head?.name ?? "whoever rules"}`, `trust ${o.lord.t}, fear ${o.lord.f}, respect ${o.lord.e}, affection ${o.lord.a}`],
  ];
  if (o.goal) {
    // A revenge for a wrong (N37) names a person, the plan and how much they still hold against them.
    const them = o.goal.plan && o.goal.target ? ctx.store?.people.get(o.goal.target) : null;
    rows.push(
      them
        ? ["Wants", `revenge on ${them.name}: ${o.goal.reason ?? "an old wrong"}; means to ${planWords(o.goal.plan!)} (${pct(o.goal.strength ?? 0)} strong, since day ${o.goal.since})`, `town:${them.id}`]
        : ["Wants", o.goal.kind === "move" ? `to leave (since day ${o.goal.since})` : `to see ${o.goal.target ?? "someone"} answer for a death (since day ${o.goal.since})`],
    );
  }
  if (o.grudge) rows.push(["Grudge", `${o.grudge.against}: ${o.grudge.why} (since day ${o.grudge.since})`]);
  return { title: "Outlook", rows };
}

/** What a journey says of someone on it (N26 Part E): where, why, when they arrive, what news they carry, who they travel with. */
function roadSection(ctx: AdminContext, row: PersonRow): AdminSection | null {
  const j = journeyOfPerson(ctx, row);
  const away = parseAway(row.away);
  if (!j || !away) return null;
  const realm = ctx.world().realm!;
  const day = (m: number) => Math.floor(m / 1440) + 1;
  return {
    title: "On the road",
    rows: [
      ["Journey", j.text],
      ["Now", j.where],
      ["Why", away.purpose],
      ["From and to", `${j.from} to ${j.to}${away.returns ? ", and home again" : ", to stay"}`],
      ["Set out", `day ${day(j.depart)}`],
      ["Home again / arriving", `day ${day(j.arrive)}`],
      ["Carrying", j.carries.length > 0 ? `${j.carries.length} piece${j.carries.length === 1 ? "" : "s"} of news` : "no news"],
      ...j.carries.map((c): [string, string] => ["  news", `${c.text} (heard at ${c.from})`]),
      ...j.party.filter((p) => p.ref !== `town:${row.id}`).map((p): [string, string, string] => ["With", `${p.name}, ${p.role}`, p.ref]),
      ...(j.cargo ? ([["Cargo", Object.entries(j.cargo).map(([k, v]) => `${v} ${k}`).join(", ")]] as Array<[string, string]>) : []),
      ["Home", realm.settlements[row.site]?.name ?? row.site, `place:${row.site}`],
    ],
  };
}

/** The card of someone on a journey: they are not in any crowd, so their card is their life and their road. */
function awayCard(ctx: AdminContext, row: PersonRow): AdminCard {
  const place = ctx.world().realm?.settlements[row.site];
  const j = journeyOfPerson(ctx, row);
  return {
    ref: `town:${row.id}`,
    kind: "townsperson",
    name: row.name,
    subtitle: `${CLASS_WORDS[row.cls as keyof typeof CLASS_WORDS] ?? row.cls} ${JOB_INFO[row.job as keyof typeof JOB_INFO]?.words ?? row.job}${place ? ` of ${place.name}` : ""}`,
    alive: true,
    site: row.site,
    siteName: place?.name ?? null,
    doing: j ? `${j.where} (${parseAway(row.away)?.purpose ?? "on a journey"})` : "away",
    sections: [...(roadSection(ctx, row) ? [roadSection(ctx, row)!] : []), ...lifeSections(ctx, row), lifeOnOnePage(ctx, row), knowsSection(ctx, row), ...socialSections(ctx, row), ...choiceSections(ctx, row.id), ...personSocietySections(ctx, row)],
    ...(j ? { road: { journey: j.id, x: j.x, y: j.y, state: j.state } } : {}),
  };
}

function townspersonCard(ctx: AdminContext, id: string): AdminCard | null {
  const t = parseTownsfolkId(id);
  if (!t) return null;
  const row = ctx.town().store?.people.get(id) ?? null;
  const gone = row && row.death !== null ? row : null;
  // Someone who has died is no longer on the map: their card is their life.
  if (gone) {
    const place = ctx.world().realm?.settlements[gone.site];
    return { ref: `town:${id}`, kind: "townsperson", name: gone.name, subtitle: `${gone.cls} ${gone.job}${place ? ` of ${place.name}` : ""} (dead)`, alive: false, site: gone.site, siteName: place?.name ?? null, doing: "dead", sections: [...lifeSections(ctx, gone), lifeOnOnePage(ctx, gone), ambitionSection(ctx, gone.id), memorySection(ctx, gone.id), ...personSocietySections(ctx, gone)], follow: { site: gone.site, id: "" } };
  }
  // On a journey: out of their town's crowd, so the card is their road (unless they are visiting the town whose crowd they are in).
  if (row && row.away !== null && !ctx.town().whereNow(id)?.site) return awayCard(ctx, row);
  const found = townsperson(ctx, ctx.town().homeSiteOf(id) ?? t.site, id);
  if (!found && row && row.away !== null) return awayCard(ctx, row);
  const world = ctx.world();
  const persona = ctx.town().personas[id];
  const state = ctx.town().agents[id]?.state ?? world.npcStates[id];
  if (!found) return persona && state ? { ...castCard(ctx, id)!, kind: "townsperson", ref: `town:${id}` } : null;
  const { folk, person } = found;
  const d = crowdDay(ctx);
  const minute = world.hour * 60 + (world.minute ?? 0);
  const now = folk.sim.at(person, world.day, minute, d);
  const day: AdminHour[] = [];
  for (let h = 0; h < 24; h++) {
    const at = folk.sim.at(person, world.day, h * 60, d);
    day.push({ hour: h, doing: at.doing, x: at.x, y: at.y, visible: at.visible, inside: at.inside !== undefined ? buildingName(folk.map, at.inside) : null });
  }
  const workIndex = /^front:(\d+)$/.exec(person.work)?.[1];
  const siteId = ctx.town().homeSiteOf(id) ?? t.site;
  const place = world.realm!.settlements[siteId]!;
  const sections: AdminSection[] = [
    {
      title: "Right now",
      rows: [
        ["Doing", now.visible ? now.doing : `${now.doing}${now.inside !== undefined ? ` (in ${buildingName(folk.map, now.inside)})` : " (out of sight)"}`],
        ["On the map", `${now.x}, ${now.y}${now.visible ? "" : " (indoors)"}`],
        ["Class", `${CLASS_WORDS[person.cls]}`],
        ["Job", JOB_INFO[person.job]?.words ?? person.job],
        ["Age", String(person.age)],
      ],
    },
    {
      title: "Where they belong",
      rows: [
        ["Settlement", place.name, `place:${place.id}`],
        ["Lives in", buildingName(folk.map, person.home) ?? "the streets"],
        ["Works", workIndex !== undefined ? (buildingName(folk.map, Number(workIndex)) ?? person.work) : person.work.replace(/^zone:|^out:/, "")],
        ["Faction", person.factionName ?? "none"],
        // N73: a member's role in their guild, a guard's beat, a hand's hire.
        ...(row && roleWords(world.realm!, row) ? ([["Role", roleWords(world.realm!, row)!]] as Array<[string, string]>) : []),
        ...(row && row.job === "guard" ? ([["Beat", beatName(world.realm!, row) ?? "none yet (the barracks)"]] as Array<[string, string]>) : []),
        ...(row && ctx.store && tradePost(world.realm!, ctx.store, row) ? ([["Works", tradePost(world.realm!, ctx.store, row)!]] as Array<[string, string]>) : []),
        ...(row && ctx.store && hiredAs(ctx.store, row.id, world.day) ? ([["Hired", hiredAs(ctx.store, row.id, world.day)!]] as Array<[string, string]>) : []),
        ...(person.master ? ([["Belongs to / serves", person.master, person.masterId ? `town:${person.masterId}` : undefined]] as Array<[string, string, string?]>) : []),
      ],
    },
    ...(row && row.away !== null && roadSection(ctx, row) ? [roadSection(ctx, row)!] : []),
    ...(row ? lifeSections(ctx, row) : []),
    ...(row ? [lifeOnOnePage(ctx, row)] : []),
    ...(row ? [knowsSection(ctx, row)] : []),
    ...(row ? socialSections(ctx, row) : []),
    ...(row ? choiceSections(ctx, row.id) : []),
    // Stages 4–5 (N70): feuds, secrets, faith, gift, soldiering, cases.
    ...(row ? personSocietySections(ctx, row) : []),
    ...(row && !(persona && state) ? [ambitionSection(ctx, row.id)] : []),
    ...(row ? [memorySection(ctx, row.id)] : []),
    ...(row && !row.persona ? [outlookSection(ctx, row, world.realm!.settlements[row.site]?.leader ? world.realm!.figures[world.realm!.settlements[row.site]!.leader!] : undefined)] : []),
  ];
  if (persona && state) sections.push(...castSections(ctx, id, persona, state), ...choiceSections(ctx, id, state));
  return {
    ref: `town:${id}`,
    kind: "townsperson",
    name: person.name,
    subtitle: `${CLASS_WORDS[person.cls]} ${JOB_INFO[person.job]?.words ?? person.job} of ${place.name}`,
    alive: state?.outcome !== "dead",
    site: siteId,
    siteName: place.name,
    doing: now.doing,
    sections,
    day,
    rolledOn: world.day,
    follow: { site: siteId, id },
  };
}

// ---------- beasts ----------

function beastCard(ctx: AdminContext, uid: string): AdminCard | null {
  const world = ctx.world();
  const found = findCreature(world, uid);
  const c = found?.creature;
  if (!c) return figureCard(ctx, uid);
  const near = found!.site;
  return {
    ref: `beast:${uid}`,
    kind: "beast",
    name: c.name,
    subtitle: `${c.template} near ${siteName(ctx, near)}`,
    alive: c.outcome === null,
    site: near,
    siteName: siteName(ctx, near),
    doing: c.outcome === "dead" ? `dead (${c.deathCause ?? "unknown"})` : c.outcome === "fled" ? "run off" : "roaming",
    sections: [
      {
        title: "Right now",
        rows: [
          ["Kind", c.template],
          ["Health", `${Math.round(c.hp)} hp`],
          ["Rank", `${c.life.tier}, ${c.life.stage}`],
          ["Where", c.den ?? "its den"],
          ...(c.figure ? ([["Realm figure", "has made a name", `figure:${c.figure}`]] as Array<[string, string, string]>) : []),
          ...(c.packId ? ([["Pack", c.packId]] as Array<[string, string]>) : []),
        ],
      },
    ],
  };
}

// ---------- places ----------

function settlementRows(ctx: AdminContext, s: Settlement): Array<[string, string, string?]> {
  const realm = ctx.world().realm!;
  const view = realmView(realm).settlements.find((x) => x.id === s.id);
  const lead = s.leader ? realm.figures[s.leader] : undefined;
  const liege = s.liege ? realm.settlements[s.liege] : undefined;
  return [
    ["Kind", `${s.abandoned ? "abandoned " : ""}${s.kind}${s.kingdom ? ` of ${realm.kingdoms[s.kingdom]?.name}` : ", free"}`],
    ["People", String(s.population)],
    ["Prosperity", String(Math.round(s.prosperity))],
    ["Food", String(Math.round(s.food))],
    ["Season and stores", seasonLine(realm, s, ctx.world().day)],
    ["Mood", s.mood ? `${MOOD_KINDS.map((k) => `${k} ${Math.round((s.mood as Record<string, number>)[k] ?? 0)}`).join(", ")}${moodLine(s, realm) ? ` · ${moodLine(s, realm)}` : ""}` : "calm"],
    ["Streets", `${Math.round(careOf(s))}: ${careWords(careOf(s))}${s.careLow !== undefined ? ` since day ${s.careLow}` : ""}`],
    ["Coffers", formatMoney(s.treasury)],
    ["Head", lead ? titled(lead) : "no one", lead ? `figure:${lead.id}` : undefined],
    s.abandoned ? lapsedRow(realm, s) : ["Pays taxes to", liege ? `${liege.name} (${Math.round(s.taxRate * 100)}%${s.arrears > 0 ? `, ${s.arrears} days behind` : ""})` : "no one", liege ? `place:${liege.id}` : undefined],
    ...(s.abandoned && !s.fallen && ctx.store && ctx.store.people.count(s.id) > 0 ? ([["Still living there", leftBehind(ctx, s)]] as Array<[string, string]>) : []),
    ["Buildings", Object.entries(s.buildings).filter(([, l]) => (l ?? 0) > 0).map(([b, l]) => `${b} ${l}`).join(", ") || "none"],
    ...worksPlaceRows(ctx, s),
    ...buildPlaceRows(ctx, s),
    ["Now", [view?.atWar ? "at war" : "", view?.raided ? "raided lately" : "", s.project ? `building ${s.project.building}` : ""].filter(Boolean).join(", ") || "quiet"],
  ];
}

/** A place given up pays no one: who it answered to, and what they did with it (realm/abandon.ts). */
function lapsedRow(realm: Realm, s: Settlement): [string, string, string?] {
  const l = s.lapsed;
  const was = l?.liege ? realm.settlements[l.liege] : undefined;
  if (!was) return ["Pays taxes to", "no one: given up"];
  const what = l?.choice ? `${was.name} ${CHOICE_WORDS[l.choice]}${l.choice === "resettle" && l.due !== undefined ? ` (due day ${l.due})` : ""}` : `${was.name} has yet to decide what to do with it`;
  return ["Pays taxes to", `no one: given up on day ${l!.day}; ${what}`, `place:${was.id}`];
}

/** Who is still living in a place given up: squatters who would not leave, and those yet to go. */
function leftBehind(ctx: AdminContext, s: Settlement): string {
  const living = ctx.store!.people.livingCount(s.id);
  const stay = new Set(squattersOf(s));
  const rows = (ctx.store!.people.loadSite(s.id, "full") as Array<{ id: string; death: unknown; mother: string | null; father: string | null }>).filter((r) => r.death === null);
  const squat = rows.filter((r) => stay.has(r.id) || (r.mother && stay.has(r.mother)) || (r.father && stay.has(r.father))).length;
  return `${living} in the wilds: ${squat} squatting (would not leave), ${living - squat} yet to go`;
}

/** The season there, its weather, how the last harvest went and whether the place is going hungry (N30). */
function seasonLine(realm: Realm, s: Settlement, day: number): string {
  const h = s.harvest;
  const harvest = h?.yield ? `${h.yield} harvest${h.share !== undefined ? ` (${Math.round(h.share * 100)}%)` : ""}` : h?.last ? `last harvest ${h.last}` : "no harvest judged yet";
  const hungry = s.hungrySince !== undefined ? `, hungry since day ${s.hungrySince}` : "";
  return `${seasonOf(day)}, ${weatherAtSite(realm, s.id, day)}; ${harvest}${hungry}`;
}

/** An adventurer's grade, record and party (N42). */
function adventurerRows(ctx: AdminContext, f: Figure): Array<[string, string, string?]> {
  const realm = ctx.world().realm!;
  const g = gradeRecord(realm, f.id, { peek: true });
  const store = ctx.store;
  const party = store?.jobs.partyList((p) => p.disbanded === null && JSON.parse(p.members).includes(f.id))[0];
  const held = party ? store!.jobs.list((j) => j.status === "held" && j.holder === party.id)[0] : undefined;
  return [
    ["Grade", `${g.g} since day ${g.since}${g.trial ? `; a ${g.trial}-grade trial set` : ""}`],
    ["Jobs", `${g.total.done} done, ${g.total.failed} failed (${g.done} toward the next grade, ${g.fail} failed in a row)`],
    ...(party ? ([["Party", `${JSON.parse(party.members).map((id: string) => realm.figures[id]?.name ?? id).join(", ")} (${party.shares} shares)`], ["On", held ? held.title : "nothing just now"]] as Array<[string, string]>) : []),
  ];
}

/** A place's jobs for the admin (N42): open and held first, then the last ended. */
function jobRows(ctx: AdminContext, id: string): Array<[string, string, string?]> {
  const store = ctx.store;
  const realm = ctx.world().realm!;
  if (!store) return [];
  // A party, a player's faction, a townsperson who won a champion's job (boardjobs/model.ts).
  const holder = (h: string | null) => (!h ? "open" : h === "player" ? "held by the player" : h === "others" ? "done by others" : `held by ${holderWords(realm, store, h)}`);
  const rows = store.jobs
    .list((j) => j.site === id)
    .sort((a, b) => Number(b.status === "open" || b.status === "held") - Number(a.status === "open" || a.status === "held") || b.posted - a.posted)
    .slice(0, 20)
    .map((j): [string, string, string?] => [`[${j.tier}] ${j.title}`, `${j.status}${j.status === "held" || j.status === "done" ? `, ${holder(j.holder)}` : ""}; ${j.reward}c, until day ${j.deadline}`]);
  return rows.length > 0 ? rows : [["Nothing posted", "no jobs on record"]];
}

/** A place's leisure for the admin (N41): coming events, then the last results, each with entrants and how it went. */
function leisureRows(ctx: AdminContext, id: string): Array<[string, string, string?]> {
  const realm = ctx.world().realm!;
  // Read without creating the state (the admin never writes).
  const l = (realm.leisure as ReturnType<typeof leisureOf> | undefined) ?? { events: [], log: [], done: {} };
  const name = (p: string) => (p === "player" ? "the player" : (ctx.store?.people.get(p)?.name ?? realm.figures[p]?.name ?? p));
  const rows: Array<[string, string, string?]> = [];
  for (const e of l.events.filter((x) => x.site === id)) rows.push([`${e.kind.replace("_", " ")} on day ${e.day}`, `${e.why}; ${e.entrants.length} coming${e.entrants.length > 0 ? ` (${e.entrants.slice(0, 8).map(name).join(", ")})` : ""}`]);
  for (const r of l.log.filter((x) => x.site === id).slice(-8).reverse()) {
    for (const g of r.games) rows.push([`day ${r.day}: ${g.game.replace("_", " ")}`, `${g.order.slice(0, 6).map(name).join(", ")}${g.cheats.some((c) => c.caught) ? `; ${name(g.cheats.find((c) => c.caught)!.who)} caught cheating` : ""}${g.injuries.length ? `; hurt: ${g.injuries.map(name).join(", ")}` : ""}${g.deaths.length ? `; killed: ${g.deaths.map(name).join(", ")}` : ""}`, g.winner && g.winner !== "player" ? `town:${g.winner}` : undefined]);
    if (r.visitors !== undefined) rows.push([`day ${r.day}: the fair`, `${r.visitors} came from round about`]);
    if (r.champion) rows.push([`day ${r.day}: champion`, r.championName ?? r.champion, `town:${r.champion}`]);
  }
  return rows.length > 0 ? rows : [["Nothing lately", "no fairs, contests or tournaments on record"]];
}

/** A figure's roots among the townsfolk (N25 rising): the row they rose from, with its society record and ambitions. */
function risenSections(ctx: AdminContext, f: Figure): AdminSection[] {
  const row = f.person ? ctx.store?.people.get(f.person) : null;
  if (!row) return [];
  const realm = ctx.world().realm;
  return [
    { title: "Rose from the townsfolk (N25)", rows: [["Was", `${row.name}, ${CLASS_WORDS[row.cls as keyof typeof CLASS_WORDS] ?? row.cls} ${JOB_INFO[row.job as keyof typeof JOB_INFO]?.words ?? row.job} of ${realm?.settlements[row.site]?.name ?? row.site}`, `town:${row.id}`]] },
    ...personSocietySections(ctx, row),
    ambitionSection(ctx, row.id),
    memorySection(ctx, row.id),
  ];
}

function placeCard(ctx: AdminContext, id: string): AdminCard | null {
  const world = ctx.world();
  const realm = world.realm;
  const s = realm?.settlements[id];
  if (!realm || !s) return null;
  const classes = classCounts(ctx, id);
  const residents = Object.values(realm.figures)
    .filter((f) => f.alive && f.home === id && f.role !== "beast")
    .sort((a, b) => fame(b) - fame(a))
    .slice(0, 12);
  const factions = Object.values(realm.factions).filter((f) => !f.dissolved && (f.seat === id || f.branches.includes(id)));
  const trips = awayAndVisiting(ctx, id);
  const history = placeHistory(ctx, id);
  return {
    ref: `place:${id}`,
    kind: "place",
    name: s.name,
    subtitle: `${s.kind}${s.kingdom ? ` of ${realm.kingdoms[s.kingdom]?.name}` : ""}`,
    alive: !s.abandoned,
    site: id,
    siteName: s.name,
    doing: s.abandoned ? "abandoned" : "going about its days",
    sections: [
      { title: "The place", rows: settlementRows(ctx, s) },
      { title: "People by class", rows: Object.entries(classes ?? {}).map(([c, n]): [string, string] => [c, String(n)]) },
      // Its people's lives (N25): the roster against the population figure, and the last year's births, deaths, marriages and moves.
      { title: "Lives", rows: placeLifeRows(ctx, id) },
      { title: "Notable people", rows: residents.map((f): [string, string, string] => [titled(f), `${f.role}, rank ${f.life.tier}, renown ${f.renown}`, `figure:${f.id}`]) },
      { title: "Away from here", rows: trips.away.slice(0, 25).map((x): [string, string, string] => [x.row.name, `${x.journey.where}: ${x.journey.text}`, `town:${x.row.id}`]) },
      { title: "Visiting", rows: trips.visiting.slice(0, 25).map((x): [string, string, string] => [`${x.row.name} (of ${realm.settlements[x.row.site]?.name ?? x.row.site})`, x.journey.text, `town:${x.row.id}`]) },
      { title: "Factions here", rows: factions.map((f): [string, string] => [f.name, `${f.kind}${f.seat === id ? ", seated here" : ", a branch"}`]) },
      // Its fairs, contest days and tournaments (N41): what's announced, and what came of the last ones, with who took part.
      { title: "Games and contests", rows: leisureRows(ctx, id) },
      // Its boards (N42): every job here, who holds it, and how the last ones ended.
      { title: "Jobs on the board", rows: jobRows(ctx, id) },
      // Who runs it and where its coin went (N69): its posts, and its books by tax period (the truth: what was stolen is marked).
      { title: "Offices", rows: s.kind === "hamlet" ? [["Elder", "a hamlet has only its head"]] : officeRows(realm, `s:${id}`, ctx.store ?? undefined) },
      { title: "Books", rows: bookRows(realm, `s:${id}`) },
      // Marks on its map (N31): what was burned, built and buried, and when it ended.
      { title: "Marks", rows: [...(ctx.store?.marks.of(id).values() ?? [])].slice(-40).reverse().map((m): [string, string] => [`${m.kind}${m.label ? `: ${m.label}` : ""}`, `day ${m.since}${m.ends !== null ? `, until day ${m.ends}` : ""}${m.ref ? ` (${m.ref})` : ""}`]) },
      ...factions.filter((f) => f.seat === id).map((f) => factionSection(ctx, f)),
      fieldsSection(ctx, s),
      townWatchSection(ctx, s),
      tradesSection(ctx, s),
      watchSection(ctx, s),
      // Stages 4–5 (N70): its culture, faith, den, court and cells, residents of other peoples, levy.
      ...placeSocietySections(ctx, id),
      { title: "Lately", rows: events(ctx, { site: id, limit: 15 }).events.map((e): [string, string] => [`Day ${e.day}`, `${e.text}${e.why ? ` (why: ${e.why})` : ""}`]) },
      // A place's history (N92 A3): founding, heads, its years of note; the charts are drawn under the sections.
      ...history.sections,
    ],
    ...(history.charts.length ? { charts: history.charts } : {}),
  };
}

/** A faction seated in a place (N69): its members (figures and townsfolk), charter, prestige and dues, posts and books. */
function factionSection(ctx: AdminContext, f: RealmFaction): AdminSection {
  const realm = ctx.world().realm!;
  const n = memberCount(realm, f);
  const lead = f.leader ? realm.figures[f.leader] : undefined;
  return {
    title: `Faction: ${f.name}`,
    rows: [
      ["Kind", `${f.kind}${f.trade ? ` (${f.trade})` : ""}, founded day ${f.founded}`],
      ["Leader", lead ? titled(lead) : "none", lead ? `figure:${lead.id}` : undefined],
      ["Members", `${n}: ${f.members.length} named, ${f.rows ?? 0} townsfolk (needs ${minMembers(realm, f)})`],
      ...rosterRows(ctx, f),
      ...(f.trade === "adventurers" ? ([["Adventurers", `${guildHands(realm, f).length} of ${guildCap(realm, f)} the halls hold (the warden takes on more where work waits unclaimed)`]] as Array<[string, string]>) : []),
      ...(f.agenda ? ([["Head's agenda", `day ${f.agenda.day}, ${f.agenda.kind}: ${f.agenda.text} (${f.agenda.parts.filter(([, v]) => v !== 0).map(([k, v]) => `${k} ${v >= 0 ? "+" : ""}${v}`).join(", ")})`, f.agenda.with ? `figure:${f.agenda.with}` : undefined]] as Array<[string, string, string?]>) : []),
      ...(f.drive !== undefined && f.drive >= ctx.world().day ? ([["Recruiting", `the head is out finding members until day ${f.drive}`]] as Array<[string, string]>) : []),
      ...(f.charter ? ([["Charter", `gathering members: ${n} of ${f.charter.need} by day ${f.charter.until}`]] as Array<[string, string]>) : []),
      ...(f.belowMin !== undefined ? ([["Under its minimum", `since day ${f.belowMin}`]] as Array<[string, string]>) : []),
      ["Prestige", `${f.prestige ?? 0}/100${f.glory ? ` (deeds ${f.glory >= 0 ? "+" : ""}${f.glory})` : ""}`],
      ["Dues", `${Math.round((f.dues ?? 0.05) * 100)}%${f.shaken !== undefined && f.shaken > ctx.world().day ? `, shaken by a defeat until day ${f.shaken}` : ""}`],
      ["Coffer", formatMoney(f.wealth)],
      ...officeRows(realm, `f:${f.id}`, ctx.store ?? undefined),
      ...bookRows(realm, `f:${f.id}`),
    ],
  };
}

/** A guild's roster at its seat (N73): each role, who holds it and how many the hall takes. */
function rosterRows(ctx: AdminContext, f: RealmFaction): Array<[string, string, string?]> {
  const realm = ctx.world().realm!;
  const roles = rosterOf(f);
  if (roles.length === 0 || !ctx.store || !f.seat) return [];
  const seat = f.seat;
  const held = holdersAt(f, ctx.store.people.loadSite(seat, "full") as PersonRow[]);
  return roles.map((r): [string, string] => {
    const who = held.get(r.id) ?? [];
    return [`Roster: ${r.title}`, `${who.length} of ${hallCap(realm, seat, r)} (${r.duty})${who.length ? `: ${who.slice(0, 6).map((x) => x.name).join(", ")}${who.length > 6 ? ", ..." : ""}` : ""}`];
  });
}

/** A guard's beat by its district's name. */
function beatName(realm: Realm, row: PersonRow): string | null {
  const b = beatOf(row);
  return b ? (placeDistricts(realm, row.site).find((d) => d.id === b)?.name ?? b) : null;
}

/** The town watch (N73 step 2): each district, how much it needs the watch, and the guards whose beat it is. */
function townWatchSection(ctx: AdminContext, s: Settlement): AdminSection {
  const realm = ctx.world().realm!;
  if (!ctx.store) return { title: "The watch", unavailable: "no database" };
  const day = ctx.world().day;
  const need = new Map(beatNeeds(realm, ctx.store, s.id, day).map((n) => [n.d.id, n.need]));
  const beats = beatsOf(realm, ctx.store, s.id, day);
  const off = (ctx.store.people.loadSite(s.id, "full") as PersonRow[]).filter((r) => r.job === "guard" && r.death === null && !beatOf(r)).length;
  return {
    title: "The watch",
    rows: [
      ...beats.filter((b) => (need.get(b.d.id) ?? 0) > 0 || b.guards.length > 0).map((b): [string, string] => [b.d.name, `need ${need.get(b.d.id) ?? 0}, ${b.guards.length} guard${b.guards.length === 1 ? "" : "s"}${b.guards.length ? `: ${b.guards.slice(0, 5).map((g) => g.name).join(", ")}${b.guards.length > 5 ? ", ..." : ""}` : ""}`]),
      ...(s.muster && s.muster.until >= day ? ([["Mustered", `${s.muster.n} watchmen hired from day ${s.muster.from} to day ${s.muster.until} (${s.muster.why})`]] as Array<[string, string]>) : []),
      ...(off > 0 ? ([["No beat", `${off} (the barracks, away, or too young)`]] as Array<[string, string]>) : []),
    ],
  };
}

/** The other trades at work here (N73 step 6): healers' rounds, thieves' streets, hunters' grounds, apprentices, hired hands and lookouts. */
function tradesSection(ctx: AdminContext, s: Settlement): AdminSection {
  if (!ctx.store) return { title: "Trades at work", unavailable: "no database" };
  const rows = tradesRows(ctx.world().realm!, ctx.store, s.id, ctx.world().day);
  return rows.length ? { title: "Trades at work", rows } : { title: "Trades at work", unavailable: "no healers on rounds, thieves on streets, hunters on grounds, apprentices, harvest hands or lookouts here" };
}

/** A place's fields (N26G): plots by holder and crop, how they stand, and what happened to them lately. */
function fieldsSection(ctx: AdminContext, s: Settlement): AdminSection {
  const realm = ctx.world().realm!;
  const store = ctx.store;
  const why = fieldsMissingWhy(s, store);
  if (!store || why) return { title: "Fields", unavailable: why ?? "no database" };
  const day = ctx.world().day;
  const plots = plotsOf(realm, s, day);
  const rows = store.farm.plotsOf(s.id);
  const holders = new Map<string, number>();
  let healthy = 0;
  let marked = 0;
  let tiles = 0;
  for (const p of plots) {
    const h = rows.get(p.id)?.holder ?? "?";
    holders.set(h, (holders.get(h) ?? 0) + 1);
    for (const t of plotTiles(realm, store, s, p, day)) {
      tiles++;
      if (t >= 10) marked++;
      else if (t >= 1 && t <= 5) healthy++;
    }
  }
  const name = (h: string) => (h.startsWith("hh:") ? `the household at house ${h.split(":")[2]}` : h.startsWith("lord:") ? `the lord (${realm.figures[h.slice(5)]?.name ?? "?"})` : h.startsWith("temple:") ? "the temple" : "the commons");
  const recent = store.farm.eventsOf(s.id).filter((e) => e.kind !== "sow" && e.kind !== "weed").slice(-12).reverse();
  return {
    title: "Fields",
    rows: [
      ["Plots", `${plots.length} (${plots.filter((p) => p.kind === "strip").length} strips, ${plots.filter((p) => p.kind === "close").length} closes, ${plots.filter((p) => p.kind === "paddock").length} paddocks, ${plots.filter((p) => p.kind === "meadow").length} meadow)`],
      ["Standing", `${healthy} tiles growing, ${marked} damaged, of ${tiles}`],
      ...[...holders.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([h, n]): [string, string] => [name(h), `${n} plot${n === 1 ? "" : "s"}`]),
      ...recent.map((e): [string, string] => [`Day ${e.day}`, `${e.kind} on ${e.plot} (${e.tiles.length || "all"} tiles) by ${e.by}${e.kind === "harvest" ? `: ${e.amount} reaped` : ""}`]),
    ],
  };
}

/** A place's mine watch (N26F decision 13). */
function watchSection(ctx: AdminContext, s: Settlement): AdminSection {
  const w = s.watch;
  if (!w) return { title: "Mine watch", unavailable: "No working mine, or not yet checked." };
  const people = ctx.store?.people;
  const realm = ctx.world().realm!;
  return {
    title: "Mine watch",
    rows: [
      ["Level", String(w.level)],
      ...w.guards.map((g): [string, string, string] => [people?.get(g)?.name ?? g, "guard on the watch", `town:${g}`]),
      ...w.hired.map((h): [string, string, string] => [people?.get(h.person)?.name ?? h.person, `hired from ${realm.settlements[h.from]?.name ?? h.from}, ${h.wage} a day until day ${h.until}`, `town:${h.person}`]),
    ],
  };
}

// ---------- entry points ----------

/** The card for any ref, or null if nothing is there any more. */
export function card(ctx: AdminContext, ref: string): AdminCard | null {
  const p = parseRef(ref);
  if (!p) return null;
  switch (p.kind) {
    case "player":
      return playerCard(ctx);
    case "cast":
      return parseTownsfolkId(p.id) ? townspersonCard(ctx, p.id) : castCard(ctx, p.id);
    case "figure":
      return figureCard(ctx, p.id);
    case "townsperson":
      return townspersonCard(ctx, p.id);
    case "beast":
      return beastCard(ctx, p.id);
    case "place":
      return placeCard(ctx, p.id);
    case "item":
      return itemCard(ctx, p.id);
    case "society":
      return societyCard(ctx);
    case "stories":
      return storiesCard(ctx);
    // Reading the world (N92): the chronicle (unfiltered; the route takes filters), the stuck alarms and bounds card, the years in review.
    case "chronicle":
      return chronicleCard(ctx);
    case "alarms":
      return alarmsCard(ctx);
    case "years":
      return yearsCard(ctx);
    case "followed":
      return followedCard(ctx, []);
  }
}

/** An item with a history (N43): everything about it, and every hand it passed through (the truth, not what anyone knows of it). */
function itemCard(ctx: AdminContext, id: string): AdminCard | null {
  const store = ctx.store;
  const realm = ctx.world().realm;
  const it = store?.notables.get(id);
  if (!store || !realm || !it) return null;
  const nameOf = (who: string) => (who === "player" ? "the player" : (store.people.get(who)?.name ?? realm.figures[who]?.name ?? (who.startsWith("site:") ? `lying at ${realm.settlements[who.slice(5)]?.name ?? who}` : who)));
  const refOf = (who: string) => (who === "player" ? "player" : store.people.get(who) ? `town:${who}` : realm.figures[who] ? `figure:${who}` : undefined);
  const knowers = store.knowledge.holders(notableRef(id));
  return {
    ref: `item:${id}`,
    kind: "item",
    name: itemName(it),
    subtitle: `${it.base} [${it.tier}], fame ${Math.round(it.fame)}`,
    alive: it.holder !== null,
    site: it.made_site,
    siteName: it.made_site ? (realm.settlements[it.made_site]?.name ?? null) : null,
    doing: it.holder ? `held by ${nameOf(it.holder)} since day ${it.holder_since}` : "lost",
    sections: [
      { title: "Every hand it passed through", rows: historyOf(it).map((e): [string, string, string?] => [`Day ${e.day}: ${e.kind}`, `${e.name ?? nameOf(e.who)}${e.what ? ` (${e.what})` : ""}${e.site ? ` at ${realm.settlements[e.site]?.name ?? e.site}` : ""}`, refOf(e.who)]) },
      { title: "Legend", rows: [["", legendOf(it, nameOf)]] },
      { title: "Who knows it", rows: knowers.slice(0, 20).map((k): [string, string, string?] => [store.people.get(k.who)?.name ?? k.who, `${Math.round(k.accuracy * 100)}% sure, since day ${k.learned_day}`, `town:${k.who}`]) },
      ...(it.lost ? [{ title: "Lost", rows: [["", it.lost] as [string, string]] }] : []),
    ],
  };
}

/** The settlement map and crowd to draw for a follow view. */
export function crowdOf(ctx: AdminContext, site: string) {
  const folk = folkOf(ctx, site);
  if (!folk) return null;
  const world = ctx.world();
  return { site, name: world.realm!.settlements[site]!.name, map: { id: folk.map.id, w: folk.map.w, h: folk.map.h, tiles: folk.map.tiles, buildings: folk.map.buildings, zones: folk.map.zones }, roster: folk.roster, day: crowdDay(ctx) };
}

/** Cards for a list of pinned refs, and the player's view when the player is pinned. */
export function pinned(ctx: AdminContext, refs: string[]): Omit<AdminPinned, "player"> {
  const cards: AdminCard[] = [];
  const missing: string[] = [];
  for (const ref of refs.slice(0, 20)) {
    const c = card(ctx, ref);
    if (c) cards.push(c);
    else missing.push(ref);
  }
  return { cards, missing };
}
