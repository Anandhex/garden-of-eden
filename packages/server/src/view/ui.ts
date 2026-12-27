/**
 * The UI model (G5): what each panel holds, with every sentence written and every button an intent. The text
 * here was built in the browser before (ui/chat.ts, sheet.ts, roadbar.ts, realm.ts, modals.ts); an adapter now
 * only lays it out. It reads the snapshot and never changes the game.
 */
import { CLASSES, CLASS_WORDS, DEFAULT_VOICE, type NpcView, type RealmView, type Snapshot, type SocietyAction } from "@garden-of-eden/shared";
import type { Chart, Intent, UiAction, UiModel } from "@garden-of-eden/shared/view";
import { formatMoney as coins } from "../game/money.js";
import type { Jump } from "../game/realm/view.js";
import { itemOf } from "./itemLook.js";
import { bearing } from "../game/road/wildPlaces.js";
import type { CrowdClock, Traveller } from "./frame.js";

type Section = UiModel["sheet"]["tabs"][number]["sections"][number];
type Row = Section["rows"][number];
export type FeedLine = UiModel["feed"]["lines"][number];

export const SPEEDS = {
  slow: { hours: 1, everyMs: 3000, label: "1h / 3s" },
  normal: { hours: 1, everyMs: 1000, label: "1h / 1s" },
  fast: { hours: 4, everyMs: 500, label: "4h / 0.5s" },
  days: { hours: 24, everyMs: 500, label: "1 day / 0.5s" },
} as const;
export type Speed = keyof typeof SPEEDS;

/** What the panels need that isn't the game: the session's own state. */
export interface UiState {
  talking: string | null;
  logs: Record<string, Array<{ kind: string; text: string }>>;
  feed: FeedLine[];
  modal: { kind: string; arg?: string } | null;
  realmSelected: string | null;
  timeFlows: boolean;
  simulate: { speed: Speed; running: boolean; note: string | null };
  busy: boolean;
  traveller: Traveller | null;
  crowd: CrowdClock;
  realm: RealmView | null;
  /** Every place, for the Jump page; null when it is off. */
  jumps: Jump[] | null;
  chart: Chart | null;
}

// ---------- helpers ----------

export const act = (action: string, args: Record<string, unknown> = {}): Intent => ({ t: "act", action, args });
const panel = (name: string, arg?: string): Intent => ({ t: "panel", panel: name, ...(arg ? { arg } : {}) });

function button(id: string, label: string, intent: Intent, o: { enabled?: boolean; why?: string; style?: UiAction["style"]; input?: UiAction["input"] } = {}): UiAction {
  return { id, label, enabled: o.enabled ?? true, intent, ...(o.why ? { why: o.why } : {}), ...(o.style ? { style: o.style } : {}), ...(o.input ? { input: o.input } : {}) };
}

/** A society button (N70): the server's `society` op with its arguments. */
const societyButton = (a: SocietyAction, busy: boolean): UiAction =>
  button(a.id, a.label, act("society", { op: a.op, ...(a.args ?? {}) }), { enabled: a.enabled && !busy, ...(a.why ? { why: a.why } : {}), ...(a.danger ? { style: "danger" as const } : {}), ...(a.input ? { input: a.input } : {}) });
/** A society offer waiting for the player's word: confirm or cancel. */
const societyOffer = (text: string, busy: boolean) => ({ text, actions: [button("society:confirm", "Do it", act("society", { op: "confirm" }), { style: "yes", enabled: !busy }), button("society:cancel", "Cancel", act("society", { op: "cancel" }), { enabled: !busy })] });

/** The society panels (N70) as sheet sections: an offer waiting for the player's word, then the player's own state and the place's. */
export function societySections(soc: NonNullable<Snapshot["society"]>, busy: boolean): Section[] {
  const out: Section[] = [];
  if (soc.offer) out.push({ title: "Waiting on your word", rows: [societyOffer(soc.offer.text, busy)] });
  for (const sec of soc.sections) out.push({ title: sec.title, rows: sec.rows.map((r) => ({ text: r.text, ...(r.actions?.length ? { actions: r.actions.map((a) => societyButton(a, busy)) } : {}) })) });
  return out;
}

/** The journal's and the life page's sections (N65–N68), with their society buttons; a line when there's nothing. */
function knownSections(pages: NonNullable<Snapshot["known"]>["journal"] | undefined, empty: string, busy: boolean): Section[] {
  if (!pages || pages.length === 0) return [{ title: "", rows: [{ text: empty }] }];
  return pages.map((sec) => ({ title: sec.title, rows: sec.rows.map((r) => ({ text: r.text, ...(r.actions?.length ? { actions: r.actions.map((a) => societyButton(a, busy)) } : {}) })) }));
}

/** The number a thing with a history carries in its key (N43): not for reading. */
const ID = /\s#i\d+$/;

/** Rows for a section, written as a list. */
class Sheet {
  readonly sections: Section[] = [];
  private cur: Section | null = null;
  private about: Row["item"];
  /** The next row is about this thing. */
  item(i: NonNullable<Row["item"]>): this {
    this.about = i;
    return this;
  }
  h(title: string): this {
    this.cur = { title, rows: [] };
    this.sections.push(this.cur);
    return this;
  }
  p(text: string): this {
    return this.row({ text });
  }
  kv(text: string, value: string, actions?: UiAction[]): this {
    return this.row({ text, value, ...(actions?.length ? { actions } : {}) });
  }
  bar(frac: number): this {
    const last = this.cur?.rows.at(-1);
    if (last) last.bar = Math.max(0, Math.min(1, frac));
    return this;
  }
  row(r: Row): this {
    if (!this.cur) this.h("");
    this.cur!.rows.push(this.about ? { item: this.about, ...r } : r);
    this.about = undefined;
    return this;
  }
}

const npcOf = (s: Snapshot, id: string | null): NpcView | undefined => (id ? s.npcs.find((n) => n.id === id) : undefined);

// ---------- header ----------

function header(s: Snapshot, st: UiState): UiModel["header"] {
  const where = s.road ? `On ${s.road.where}` : s.site.area.id === "village" ? s.site.name : `${s.site.name} · ${s.site.area.name}`;
  const ways = s.site.area.exits.length > 0 ? ` Walk off the map's edge: ${s.site.area.exits.join(", ")}.` : "";
  const busy = st.busy;
  return {
    place: where,
    placeTip: `${s.site.name}, a ${s.site.kind}${s.site.kingdom ? ` of ${s.site.kingdom}` : ""}.${s.site.mood ? ` ${s.site.mood}` : ""} Travel from the Realm tab.${ways}`,
    clock: s.time.text,
    today: `${s.time.weather}, ${s.time.season}${s.time.events.length ? ` · ${s.time.events.join(", ")}` : ""}${s.site.mood && !s.road ? ` · ${s.site.mood.replace(/^.*? is (\w+).*$/, "$1")}` : ""}`,
    todayTip: s.time.today,
    hp: `HP ${s.player.hp}/${s.player.maxHp}${s.player.body?.words ? ` · ${s.player.body.words}` : ""}`,
    mp: `MP ${s.player.mp}/${s.player.maxMp}`,
    coin: coins(s.player.money),
    model: { ready: s.llm.ready, text: s.llm.ready ? (s.queue > 0 ? `model busy (${s.queue} waiting)` : "model ready") : "model offline", banner: s.llm.ready ? "" : s.llm.error },
    busy,
    actions: [
      button("forage", "Forage", act("forage"), { enabled: !busy, why: "Gather herbs and pelts where they grow (by the gate)" }),
      button("craft", "Craft…", panel("craft"), { enabled: !busy, why: "Make something yourself: smithing at the forge, brewing and cooking at the inn" }),
      ...(s.society || s.road ? [button("enchant", "Enchant…", panel("enchant"), { enabled: !busy, why: "What you wear and carry that is enchanted, and who could work more into it" })] : []),
      button("sneak", "Sneak", act("sneak"), { enabled: !busy, why: "Try to move unseen here" }),
      button("wait1", "Wait 1h", act("wait", { hours: 1 }), { enabled: !busy }),
      button("wait4", "Wait 4h", act("wait", { hours: 4 }), { enabled: !busy }),
      // Wake me when… and skips (N35).
      button("waitday", "Skip a day", act("waituntil", { until: "day" }), { enabled: !busy && !s.road, why: "A day passes; you're told what you heard" }),
      button("waitfollow", "Wait for news", act("waituntil", { until: "followed" }), { enabled: !busy && !s.road && !!s.player.follows?.length, why: "Until you hear of someone you follow (a season at most)" }),
      button("waitmorning", "Until morning", act("waituntil", { until: "time", hour: 6 }), { enabled: !busy && !s.road, why: "Until six in the morning; danger wakes you" }),
      button("waitmarket", "Until market day", act("waituntil", { until: "market" }), { enabled: !busy && !s.road, why: "Until the market opens here" }),
      button("waitfestival", "Until the festival", act("waituntil", { until: "festival" }), { enabled: !busy && !s.road, why: "Until the season's festival begins (a season at most)" }),
      button("waitjob", "Until new work", act("waituntil", { until: "job" }), { enabled: !busy && !s.road, why: "Until someone here posts a new job" }),
      button("waitseason", "Skip the season", act("waituntil", { until: "season" }), { enabled: !busy && !s.road, why: "Until the season turns; danger wakes you" }),
      button("newgame", "New game", { t: "newGame" }, { style: "ghost" }),
    ],
    time: { flows: st.timeFlows, shown: s.timeFlowSeconds > 0 },
    simulate: { speed: st.simulate.running ? st.simulate.speed : "off", note: st.simulate.running ? (st.simulate.note ?? `${SPEEDS[st.simulate.speed].hours}h a step`) : null, speeds: (Object.keys(SPEEDS) as Speed[]).map((id) => ({ id, label: SPEEDS[id].label })) },
  };
}

// ---------- the conversation ----------

const MAP_FRIENDS = ["friend", "close friend"];

const MODES = [
  { id: "say", label: "Say", placeholder: "Say something…" },
  { id: "persuade", label: "Persuade", placeholder: "Words to persuade with…" },
  { id: "intimidate", label: "Intimidate", placeholder: "Words to intimidate with…" },
  { id: "haggle", label: "Haggle", placeholder: "Make your case on the price…" },
  { id: "lie", label: "Lie", placeholder: "Words to lie with…" },
];

function chat(s: Snapshot, st: UiState): UiModel["chat"] {
  const npc = npcOf(s, st.talking);
  if (!npc || !st.talking) return { open: false };
  const p = s.player;
  const busy = st.busy;
  const rank = npc.atPeak ? `rank ${npc.rank} (peak)` : npc.readyToBreakThrough ? `rank ${npc.rank} (ready to break through)` : `rank ${npc.rank} (${npc.rankXp}/${npc.rankXpNext} xp, max ${npc.potential})`;
  const bond = [npc.friendship, npc.respect ? `respect ${npc.respect}` : null, npc.fear ? `fear ${npc.fear}` : null, npc.knowsYouAs ? `knows you as ${npc.knowsYouAs}` : "doesn't know your name"].filter(Boolean).join(", ");
  const stats = [
    rank,
    `mood: ${npc.mood}`,
    `trust: ${npc.trust}`,
    bond,
    `HP ${npc.hp}/${npc.maxHp}`,
    npc.doing,
    npc.grudge ? `grudge: ${npc.grudge}` : null,
    npc.feeling ? `feels ${npc.feeling}` : null,
    npc.busy ? `busy ${npc.busy}` : null,
    npc.inCombat ? "⚔ in a fight" : null,
    npc.statuses ? `(${npc.statuses})` : null,
    npc.health.length ? npc.health.join(", ") : null,
    npc.companion ? `with you · loyalty ${npc.companion.loyalty}${npc.companion.unpaidDays ? `, ${npc.companion.unpaidDays} day(s) unpaid` : ""}` : null,
    npc.factionView ? npc.factionView.replace(/^As one of /, "one of ").replace(/\.$/, "") : null,
    npc.revenge ? `wants revenge (${npc.revenge})` : null,
    npc.plan ? `today: ${npc.plan.join("; ")}` : null,
    npc.family,
    // What the player knows of them (N70): secrets, faith, the gift, their people.
    ...(s.society?.people[npc.id]?.lines ?? []),
  ].filter((x): x is string => Boolean(x));

  // Offers waiting for an answer.
  const pend = npc.pending;
  const offers: Array<{ text: string; actions: UiAction[] }> = [];
  const yesNo = (kind: string, text: string) =>
    offers.push({ text, actions: [button(`accept:${kind}`, "Accept", act("accept", { kind, npc: npc.id }), { style: "yes", enabled: !busy }), button(`decline:${kind}`, "Decline", act("decline", { kind, npc: npc.id }), { enabled: !busy })] });
  if (pend.quest) yesNo("quest", `Job [${pend.quest.tier}] "${pend.quest.title}": ${pend.quest.goal} for ${coins(pend.quest.money)}.`);
  if (pend.training) yesNo("training", `Train ${pend.training.skill.replace("_", "-")} for ${pend.training.hours}h, ${coins(pend.training.cost)} (you have ${coins(p.money)}).`);
  if (pend.purchase) yesNo("purchase", `Sell your ${pend.purchase.item} for ${coins(pend.purchase.price)}?`);
  if (pend.offer) yesNo("offer", `Buy ${pend.offer.item} for ${coins(pend.offer.price)}? (you have ${coins(p.money)})`);
  if (pend.favour) yesNo("favour", `Favour: ${pend.favour.kind.replace("_", " ")}${pend.favour.amount ? ` of ${coins(pend.favour.amount)}` : ""}${pend.favour.item ? ` (${pend.favour.item})` : ""}. ${pend.favour.kind === "draw_map" && npc.friendship === "close friend" ? "They want nothing for it." : "You'll owe them one."}`);
  if (pend.amends) yesNo("amends", `Pay ${coins(pend.amends.fine)} to make amends?`);
  if (pend.service) yesNo("service", `${pend.service.kind === "lodging" ? "A room for the night" : "Tend your wounds"} for ${coins(pend.service.price)}?`);
  if (npc.pendingHire) yesNo("hire", `${npc.name} will come with you for ${coins(npc.pendingHire.wage)} a day (first day now).`);
  if (npc.pendingCommission) yesNo("commission", `Have ${npc.name} make you a ${npc.pendingCommission} to order (deposit now)?`);
  if (s.society?.offer) offers.push(societyOffer(s.society.offer.text, busy));
  if (npc.dilemma) offers.push({ text: `${npc.name} asks you to choose: ${npc.dilemma.offer}.`, actions: npc.dilemma.options.map((o) => button(`choose:${o.id}`, o.label, act("choose", { npc: npc.id, option: o.id }), { enabled: !busy })) });

  // Quick lines.
  const lines = ["Hello there.", "What's for sale?", "Any work for me?", "Could you teach me something?", "Tell me about this place."];
  if (npc.services.some((x) => x.kind === "lodging")) lines.push("Could I get a room for the night?");
  if (npc.services.some((x) => x.kind === "heal") && p.hp < p.maxHp) lines.push("Could you tend my wounds?");
  if (npc.grudge) lines.push("I'm sorry. How can I make it right?");
  if (npc.hire && !npc.companion) lines.push("Would you come with me? I can pay.");
  lines.push("Heard any gossip?");
  const quick = lines.map((l, i) => button(`quick:${i}`, l, { t: "say", mode: "say", text: l }, { enabled: !busy }));

  // Tools: what can be done with them now.
  const tools: UiAction[] = [];
  const tool = (id: string, label: string, intent: Intent, style?: UiAction["style"], why?: string) => tools.push(button(id, label, intent, { enabled: !busy, ...(style ? { style } : {}), ...(why ? { why } : {}) }));
  const on = (action: string) => act(action, { npc: npc.id });
  tool("turnin", "Hand in quests", on("turnin"));
  if (npc.teaches.length > 0) tool("train", "Train…", panel("train"));
  if (npc.wares.length > 0) tool("wares", "Wares", panel("wares"));
  if (npc.repairs) tool("repair", "Repair…", panel("repair"));
  tool("look", "Look", on("look"));
  // Following (N34): keep an ear out for news of them, and their letters.
  if (p.follows?.some((f) => f.id === npc.id)) tool("unfollow", "Stop following", on("unfollow"));
  else tool("follow", "Follow", on("follow"), undefined, "Keep track of them: news of them and their letters reach you");
  if (npc.knowsYouAs !== p.name) tool("introduce", "Introduce yourself", on("introduce"));
  tool("give", "Give…", panel("give"));
  tool("favour", "Ask a favour…", panel("favour"));
  if (!npc.minor) tools.push(button("askmap", "Ask for a map", act("ask", { npc: npc.id, favour: "draw_map" }), { enabled: !busy && MAP_FRIENDS.includes(npc.friendship), why: MAP_FRIENDS.includes(npc.friendship) ? "They'll draw you the country they know" : "They'd do it for a friend" }));
  if (npc.makes.length > 0 && npc.commission === null) tool("order", "Order…", panel("order"));
  if (npc.commission?.status === "ready") tool("collect", "Collect order", on("collect"));
  if (npc.loan) tool("repay", "Repay loan", on("repay"));
  if (npc.kept) tool("retrieve", "Take back what they hid", on("retrieve"));
  tool("steal", "Steal…", panel("steal"), "danger");
  if (npc.guard && p.bounty) {
    tool("payfine", "Pay fine", on("payfine"));
    tool("surrender", "Give yourself up", on("surrender"));
  }
  if (npc.companion) tool("dismiss", "Dismiss", on("dismiss"));
  if (npc.canPropose) tool("propose", "Ask to marry", on("propose"));
  // Society (N70): pry, sell what you know, whisper a lie, pay a voice, buy a witness, ask to join the guild.
  for (const a of s.society?.people[npc.id]?.tools ?? []) tools.push(societyButton(a, busy));
  // The N38 menu, done by the player: the same exchange NPCs choose.
  if (!npc.minor) {
    tool("insult", "Insult", on("insult"), "danger", "Say something cutting: they'll remember it");
    tool("confront", "Confront", on("confront"), "danger", "Have it out with them over a wrong");
  }
  tool("flee", "Flee", on("flee"), "danger");
  if (npc.inCombat && p.abilities.length > 0) tool("ability", "Ability…", panel("ability"), "danger");
  // A child is never attacked (design rule 7): the server refuses, so it isn't offered.
  if (!npc.minor) {
    tool("subdue", "Subdue", on("subdue"), "danger", "Fight to knock them out, not to kill");
    tool("attack", "Attack", on("attack"), "danger");
  }

  return {
    open: true,
    npc: npc.id,
    name: npc.titles.length > 0 ? `${npc.name}, ${npc.titles.join(", ")}` : npc.name,
    role: `${npc.role} · ${npc.age}-year-old ${npc.species}${npc.ageStage === "elder" || npc.ageStage === "venerable" ? ` (${npc.ageStage})` : ""}`,
    stats,
    log: (st.logs[npc.id] ?? []).slice(-120),
    offers,
    quick,
    modes: MODES,
    tools,
  };
}

// ---------- the side sheet ----------

function skillsTab(s: Snapshot, busy: boolean): Section[] {
  const p = s.player;
  const t = new Sheet().h(`${p.name}${p.titles.length > 0 ? `, ${p.titles.join(", ")}` : ""}, level ${p.level} (rank ${p.rank})`).p(p.look);
  t.kv("XP", `${p.xp}/${p.xpNext}`).bar(p.xp / Math.max(1, p.xpNext));
  t.kv("MP", `${p.mp}/${p.maxMp}`);
  if (p.statuses) t.kv("Status", p.statuses);
  if (p.health.length) t.kv("Ailing", p.health.join(", "));
  t.h(`Attributes${p.attributePoints ? ` (${p.attributePoints} point${p.attributePoints > 1 ? "s" : ""} to spend)` : ""}`);
  for (const [k, v] of Object.entries(p.attributes)) t.kv(k, String(v), p.attributePoints ? [button(`raise:${k}`, "+1", act("raise", { attribute: k }), { enabled: !busy })] : undefined);
  t.h("Skills");
  if (p.skills.length === 0) t.p("No trained skills yet.");
  for (const sk of p.skills) {
    t.kv(sk.skill.replace("_", "-"), sk.needed ? `${sk.tier} (${sk.progress}/${sk.needed}h)` : sk.tier);
    if (sk.needed) t.bar(sk.progress / sk.needed);
  }
  return t.sections;
}

function invTab(s: Snapshot, busy: boolean): Section[] {
  const p = s.player;
  const t = new Sheet().h("Equipped");
  for (const slot of ["weapon", "armor", "clothes"] as const) {
    const g = p.gear[slot];
    t.item({ ...itemOf(g?.item ?? "", g?.enchant), slot }).kv(slot, g ? `${g.item.replace(ID, "")}${g.broken ? " (broken)" : ""}` : slot === "clothes" ? "what you always wear" : "nothing", g ? [button(`unequip:${slot}`, "Take off", act("unequip", { slot }), { enabled: !busy && p.pack.used < p.pack.slots })] : undefined);
  }
  t.p(`Fighting with ${p.fightingWith}; armour stops ${p.armorValue} a hit. You can use gear up to tier ${p.gearTier}.`);
  t.h(`Pack (${p.pack.used}/${p.pack.slots} slots)`);
  t.item({ name: "coin", kind: "coin" }).kv("Money", coins(p.money));
  if (p.items.length === 0) t.p("Nothing but lint.");
  for (const it of p.items) {
    const name = it.item.replace(/ \[.*$/, "");
    const acts: UiAction[] = [];
    // Food and drink (N26): eaten on the road or anywhere; a mount eats what it can.
    const uses = p.nature?.uses[name] ?? [];
    if (/^(bread loaf|stew|eggs|turnips|ale|wild herbs)\b/.test(it.item) || uses.includes("eat")) acts.push(button(`eat:${it.item}`, "Eat", act("eat", { item: name }), { enabled: !busy }));
    // Gathered herbs (N28): brewed into a tea, or pressed to a wound.
    if (uses.includes("brew")) acts.push(button(`brew:${it.item}`, "Brew", act("brew", { item: name }), { enabled: !busy }));
    if (uses.includes("apply")) acts.push(button(`apply:${it.item}`, "Apply", act("apply", { item: name }), { enabled: !busy }));
    if (s.road?.mount && /^(turnips|bread loaf|wild herbs)\b/.test(it.item)) acts.push(button(`feed:${it.item}`, "Feed", act("mount", { op: "feed", item: name }), { enabled: !busy }));
    if (it.slot) acts.push(button(`equip:${it.item}`, it.slot === "clothes" ? "Put on" : "Equip", act("equip", { item: it.item }), { enabled: !busy && !it.needs, ...(it.needs ? { why: it.needs } : {}) }));
    t.item({ ...itemOf(it.item, it.enchant), qty: it.qty }).kv(it.item.replace(ID, ""), `×${it.qty}`, acts);
  }
  t.p("Gear takes a slot each; other goods stack 20 to a slot. A full pack takes nothing more.");
  return t.sections;
}

function questsTab(s: Snapshot): Section[] {
  const p = s.player;
  const t = new Sheet().h("Active quests");
  if (p.quests.length === 0) t.p("None. Ask around for work.");
  for (const q of p.quests) {
    t.kv(`[${q.tier}] ${q.title}`, `${q.have}/${q.qty} ${q.item}`);
    t.p(`For ${q.giver}. Reward ${coins(q.money)}.`);
  }
  if (p.completed) t.p(`${p.completed} completed.`);
  if (p.failed) t.p(`${p.failed} failed.`);
  t.h("Journal");
  if (p.journal.length === 0) t.p("Nothing yet. Secrets, likes, promises and names you learn go here.");
  for (const g of p.journal) {
    t.h(g.who);
    for (const l of g.lines.slice(-8)) t.p(l);
  }
  return t.sections;
}

function worldTab(s: Snapshot, st: UiState): Section[] {
  const p = s.player;
  const t = new Sheet();
  // The people of this place (N16), highest first.
  const r = st.crowd.sim?.roster;
  if (r) {
    t.h(`The people of ${r.place}`);
    const out = st.crowd.pos.filter((x) => x.visible).length;
    t.p(`${r.people.length.toLocaleString()} townsfolk, ${out.toLocaleString()} out and about now${r.lord ? `, under ${r.lord}` : ""}${r.ruler && r.ruler !== r.lord ? `; the crown is ${r.ruler}'s` : ""}. ${r.laws.slavery ? "Slavery is lawful here." : r.laws.serfdom ? "Serfs are bound to the land here." : "Everyone here is free."}`);
    for (const cls of [...CLASSES].reverse()) {
      const n = r.people.filter((x) => x.cls === cls).length;
      if (n > 0) t.kv(cls === "gentry" ? "gentry" : cls === "artisan" ? "craftsmen" : `${CLASS_WORDS[cls]}s`, n.toLocaleString());
    }
    const facs = new Map<string, number>();
    for (const x of r.people) if (x.factionName) facs.set(x.factionName, (facs.get(x.factionName) ?? 0) + 1);
    if (facs.size > 0) t.p(`Sworn to factions: ${[...facs].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} (${c})`).join(", ")}.`);
  }
  // Society (N70): an offer waiting for the player's word, then the player's own state and the place's.
  if (s.society) t.sections.push(...societySections(s.society, st.busy));
  t.h("How the village sees you").p(p.reputation.words ? `As ${p.reputation.words}.` : "Nobody's made up their mind about you yet.");
  t.kv("trust · fear · respect · liking", `${p.reputation.trust} · ${p.reputation.fear} · ${p.reputation.respect} · ${p.reputation.affection}`);
  if (p.bounty) t.h("Wanted").p(`The guard wants you for ${p.crimes.join(", ")}. Fine: ${coins(p.bounty)}. Pay it or give yourself up to the guard.`);
  t.h("Factions");
  for (const f of p.factions) t.kv(f.name, `${f.rank} (${f.standing})`, f.member ? undefined : [button(`join:${f.id}`, "Join", act("join", { faction: f.id }), { enabled: !st.busy })]);
  t.h("Travelling with you").p(p.party.length ? p.party.join(", ") : "Nobody. Some will come along for a daily wage.");
  t.h("Families");
  if (s.family.length === 0) t.p("No weddings or births yet. Folk who grow fond of each other court, marry and have children.");
  for (const l of s.family) t.p(l);
  t.h("The chronicle");
  if (s.chronicle.lore.length === 0) t.p("Nothing yet. It's written at midnight, from what happened.");
  for (const l of s.chronicle.lore) t.p(l);
  return t.sections;
}

/** "5h walking", "2 days' walk". */
const hoursWords = (h: number) => (h <= 10 ? `${h}h walking` : `${Math.round((h / 10) * 2) / 2} days' walk`);

function realmTab(s: Snapshot, st: UiState): Section[] {
  const t = new Sheet();
  const r = st.realm;
  if (!s.realm || !r) return t.h("The realm").p("This world has no wider realm (the server runs with REALM=off).").sections;
  const busy = st.busy;
  const at = (id: string | null) => r.settlements.find((x) => x.id === id);
  const place = at(st.realmSelected) ?? at(s.site.id) ?? r.settlements.find((x) => x.here);
  if (place?.known === "heard") {
    // Only heard of (N65): a name and a dot, nothing more until the player goes there.
    t.h(`${place.name} (${place.kind})`).p("You've heard of it, but never been. What it's like, you'll find out when you get there.");
  } else if (place) {
    t.h(`${place.name} (${place.abandoned ? "abandoned " : ""}${place.kind})`);
    const liege = at(place.liege);
    t.p(`${place.population} people · prosperity ${place.prosperity} · food ${place.food} · coffers ${coins(place.treasury)}. Head: ${place.leader ?? "no one"}. ${liege ? `Pays ${Math.round(place.taxRate * 100)}% in taxes to ${liege.name}${place.arrears ? ` (${place.arrears} tax days behind)` : ""}.` : "Answers to no one."}`);
    const b = Object.entries(place.buildings).map(([k, v]) => `${k} ${v}`).join(", ");
    t.p(`Buildings: ${b || "none"}${place.project ? `. Building: ${place.project}` : ""}.`);
    const here = r.factions.filter((f) => f.branches.includes(place.name));
    if (here.length) t.p(`Here: ${here.map((f) => f.name).join(", ")}.`);
  }
  // Travel (N14).
  t.h(`Travel (you're in ${s.site.name})`);
  const dest = place ? s.site.destinations.find((d) => d.id === place.id) : undefined;
  if (place && dest) {
    const acts = [button(`travel:${dest.id}`, `Walk to ${dest.name}`, act("travel", { to: dest.id }), { enabled: !busy })];
    if (!s.road && s.site.kind !== "hamlet" && s.site.kind !== "village") acts.push(button(`coach:${dest.id}`, `Coach to ${dest.name}`, act("coachquote", { to: dest.id }), { enabled: !busy }));
    t.row({ text: `To ${dest.name}: about ${hoursWords(dest.hours)} on the road${dest.dangers.length ? `. On the way: ${dest.dangers.join(", ")}` : ", and the road is quiet"}.`, actions: acts });
  } else if (place && place.id === s.site.id) t.p("Click a place on the map to see the road there.");
  const near = s.site.destinations.slice(0, 5);
  if (near.length) t.row({ text: "Nearest:", actions: near.map((d) => button(`travel:${d.id}`, `${d.name} · ${hoursWords(d.hours)}`, act("travel", { to: d.id }), { enabled: !busy, why: d.dangers.length ? `On the way: ${d.dangers.join(", ")}` : "A quiet road" })) });
  // The wilds (N27): what the player knows off the road, and finds to report here.
  const wild = s.player.wilds;
  if (wild && (wild.known > 0 || wild.finds.length > 0)) {
    t.h("The wilds");
    t.p(`You know of ${wild.known} place${wild.known === 1 ? "" : "s"} off the road.${wild.lost ? " You're lost." : ""}`);
    for (const f of wild.finds) t.row({ text: `${f.name} (${f.kind})`, actions: s.road ? [] : [button(`reportfind:${f.id}`, `Report to ${s.site.name}`, act("reportfind", { find: f.id }), { enabled: !busy, why: "Tell whoever runs the place: they pay for finds worth having" })] });
  }
  // Following people (N34): where the player last knew each to be, and what they last heard; letters; write back.
  if (s.player.follows?.length) {
    t.h(`People you follow (${s.player.follows.length})`);
    for (const f of s.player.follows) {
      t.row({ text: `${f.name} (${f.why}): ${f.last}`, actions: s.road ? [] : [button(`write:${f.id}`, "Write", act("write", { to: f.id }), { enabled: !busy, input: { arg: "text", placeholder: "A few lines…" }, why: "Leave a letter for the next traveller going their way" }), button(`waitfor:${f.id}`, "Wait for them", act("waituntil", { until: "arrives", who: f.id }), { enabled: !busy, why: "Wait here until they come to this place (a season at most)" }), button(`unfollow:${f.id}`, "Stop", act("unfollow", { npc: f.id }), { enabled: !busy, style: "ghost" })] });
      for (const n of f.news.slice(-2)) t.p(`· ${n}`);
    }
  }
  // News the player has heard (N24): only what has reached them, here, in this kingdom, and from everywhere.
  const feed = s.realm.feed;
  if (feed) {
    const ago = (d: number) => (d === s.realm!.day ? "today" : `day ${d}`);
    for (const [scope, title] of [["here", `News of ${s.site.name}`], ["kingdom", "News of the kingdom"], ["everywhere", "News from everywhere"]] as const) {
      // A wider scope holds the narrower ones: list only what the narrower lists didn't.
      const shown = new Set(scope === "here" ? [] : [...feed.here, ...(scope === "everywhere" ? feed.kingdom : [])].map((x) => x.text));
      const items = feed[scope].filter((x) => !shown.has(x.text)).slice(0, 6);
      if (items.length === 0) continue;
      t.h(title);
      for (const x of items) t.kv(x.text, x.learned === x.day ? ago(x.day) : `${ago(x.day)}, heard ${ago(x.learned)}`);
    }
  }
  if (s.player.letters?.length) {
    t.h("Letters");
    for (const l of s.player.letters.slice(-5).reverse()) t.p(`From ${l.from}, day ${l.day}: "${l.text}"`);
  }
  // Fauna and flora (N28): the bestiary and herbarium, pets, and the place's stray and herbalist.
  const nat = s.player.nature;
  if (nat) {
    if (!s.road && (nat.stray || nat.herbalist)) {
      t.h("About the place");
      if (nat.stray) t.row({ text: nat.taming ? `The stray: ${nat.taming}` : "A stray dog hangs about. It might be won over with food, a day at a time.", actions: [button("tame", "Feed the stray", act("tame"), { enabled: !busy })] });
      if (nat.herbalist) t.row({ text: `${nat.herbalist} the herbalist will look over what you've gathered.`, actions: [button("identify", "Show your gatherings", act("identify"), { enabled: !busy })] });
    }
    if (nat.pets.length > 0) t.p(`With you: ${nat.pets.join(", ")}.`);
    if (nat.entries.length > 0) {
      t.h(`Bestiary and herbarium (${nat.entries.length})`);
      for (const e of nat.entries) t.kv(`${e.name} [${e.kind}]`, e.text || "seen");
    }
  }
  // Faith (N74): pray, attend the service on a holy day, confess.
  const fv = s.faith;
  if (fv) {
    t.h("Faith");
    t.p(`The temple here keeps ${fv.faith}${fv.priest ? `; ${fv.priest} keeps it` : ""}.${fv.holyToday ? " Today is a holy day." : ""}`);
    t.row({
      text: "Worship",
      actions: [
        button("pray", "Pray", act("pray"), { enabled: !busy && !fv.prayed }),
        button("attend", "Attend the service", act("attend"), { enabled: !busy && fv.holyToday && !fv.attended, why: "On a holy day, in the morning; a copper for the keep" }),
        button("confess", "Confess", act("confess"), { enabled: !busy && !!fv.priest && !fv.confessed, why: "To the priest, once a season" }),
      ],
    });
  }
  // Games and contests (N41).
  const lz = s.leisure;
  if (lz) {
    t.h("Games and contests");
    if (lz.inn) {
      if (!lz.atInn || !lz.evening) t.p("The inn's tables fill up in the evening.");
      else
        for (const g of lz.tables)
          t.row({
            text: `${g.name} (from ${coins(g.stake)} a hand)`,
            actions: [button(`gamble:${g.id}`, "Play", act("gamble", { game: g.id, stake: g.stake }), { enabled: !busy && s.player.money >= g.stake }), ...(g.cheat ? [button(`cheat:${g.id}`, "Cheat", act("gamble", { game: g.id, stake: g.stake, cheat: true }), { enabled: !busy && s.player.money >= g.stake, style: "danger", why: "Sleight of hand against the table's eyes. Caught, and the town will hear of it." })] : [])],
          });
    }
    for (const c of lz.contest)
      t.row({
        text: `Today: ${c.name}${c.held ? " (held)" : ""}${c.favourite && !c.held ? `, ${c.favourite.name} the favourite` : ""}`,
        actions: c.held || !lz.inSquare ? [] : [button(`contest:${c.game}`, "Enter", act("contest", { game: c.game }), { enabled: !busy }), ...(c.favourite ? [button(`bet:${c.game}`, `Bet on ${c.favourite.name}`, act("contest", { game: c.game, enter: false, betOn: c.favourite.id, stake: 10 }), { enabled: !busy && s.player.money >= 10, why: "10 copper on the favourite" }), button(`rig:${c.game}`, "Pay them to lose", act("rig", { game: c.game, who: c.favourite.id }), { enabled: !busy && s.player.money >= 20, style: "danger", why: "20 copper; the judges may see it" })] : [])],
      });
    if (lz.contest.length > 0 && !lz.inSquare) t.p("The contests are in the square, mid-morning to afternoon.");
    for (const r of lz.rivals) t.row({ text: `${r.name} wants a rematch at ${r.game}${r.here ? "" : " (not here)"}`, actions: r.here ? [button(`rematch:${r.id}`, "Rematch", act("rematch", { npc: r.id }), { enabled: !busy })] : [] });
    if (lz.organise !== null) t.row({ text: `Put on a contest day here tomorrow (${coins(lz.organise)} in prizes)`, actions: [button("organise", "Pay for it", act("organise"), { enabled: !busy && s.player.money >= lz.organise })] });
  }
  // Things with a history (N43): what the player knows of each, and who wants one back.
  for (const it of s.items ?? []) {
    t.h(`${it.name} [${it.tier}]`);
    for (const line of it.history.slice(-6)) t.p(line);
    for (const c of it.claims) t.row({ text: `${c.name}: "${c.line}"`, actions: c.wants ? [button(`giveback:${it.id}:${c.who}`, "Give it back", act("giveback", { item: it.id, npc: c.who }), { enabled: !busy })] : [] });
  }
  // The jobs board (N42): every job here and who holds it, the parties about, the player's grade.
  const bd = s.board;
  if (bd) {
    t.h(`The board (your grade: ${bd.grade}${bd.trial ? `, a ${bd.trial}-grade trial set` : ""})`);
    if (bd.jobs.length === 0) t.p("Nothing posted here just now.");
    for (const j of bd.jobs)
      t.row({
        text: `[${j.tier}] ${j.title}, ${coins(j.reward)}: ${j.status === "open" ? (j.byGiver ? "ask whoever posted it" : "open") : `held by ${j.holder}`}`,
        actions: j.claimable ? [button(`claimjob:${j.id}`, "Take it", act("claimjob", { job: j.id }), { enabled: !busy })] : j.mine && !j.byGiver ? [button(`giveupjob:${j.id}`, "Give it up", act("giveupjob", { job: j.id }), { enabled: !busy, style: "ghost" })] : [],
      });
    for (const r of bd.recent) t.p(`Lately: "${r.title}", done by ${r.by}.`);
    for (const pt of bd.parties) t.row({ text: `${pt.leader}'s party [${pt.grade}]: ${pt.members.join(", ")}${pt.job ? `, on "${pt.job}"` : ""} (${pt.record.done} done, ${pt.record.failed} failed)`, actions: pt.here ? [button(`joinparty:${pt.id}`, "Go with them", act("joinparty", { party: pt.id }), { enabled: !busy, why: "Share the danger and the loot, on their terms" })] : [] });
  }
  // Adventuring.
  t.h("Adventuring");
  const adv = s.adventurer;
  if (adv.member) t.p(`You're a guild ${adv.rank ?? "member"} (renown ${adv.renown}).`);
  else t.row({ text: `Members of the adventurers' guild delve the dungeons for treasure. Joining costs ${coins(adv.fee)}.`, actions: [button("joinguild", "Join the guild", act("joinguild"), { enabled: !busy && s.player.money >= adv.fee })] });
  for (const d of adv.dungeons) {
    t.kv(`${d.name} [${d.tier}, ${d.depth} levels]`, d.cleared ? "cleared" : `danger ${d.danger}${d.bounty ? `, bounty ${coins(d.bounty)}` : ""}`, adv.member && !d.cleared && d.here ? [button(`delve:${d.id}`, "Delve", act("delve", { dungeon: d.id }), { enabled: !busy })] : undefined);
    if (adv.member && !d.cleared && !d.here) t.p(`${d.mouth}. Walk there to go down.`);
  }
  t.h("Wars");
  if (r.wars.length === 0) t.p("Peace, for now.");
  for (const w of r.wars.slice().reverse()) t.p(`${w.attackers.join(" & ")} against ${w.defenders.join(" & ")} (${w.cause}), from day ${w.start}: ${w.end !== null ? `over on day ${w.end}, ${w.outcome}` : `${w.battles} battles, score ${w.score}`}.`);
  t.h(`Treaties (${r.treaties.length})`);
  for (const x of r.treaties.slice(0, 12)) t.p(`${x.kind.replace("_", " ")}: ${x.a} and ${x.b} (${x.why}), until day ${x.until}.`);
  t.h(`Factions (${r.factions.length})`);
  for (const f of r.factions) t.p(`${f.name} [${f.kind}]${f.parent ? ` (split from ${f.parent})` : ""}: "${f.creed}". ${f.size} members${f.branches.length ? `, halls in ${f.branches.join(", ")}` : ""}. ${f.members.join(", ")}`);
  t.h("Notable people");
  for (const n of r.notables.slice(0, 16)) t.p(`${n.name}: ${n.role}, rank ${n.rank}, renown ${n.renown}${n.home ? `, of ${n.home}` : ""}${n.superior ? `; answers to ${n.superior}` : ""}${n.talks ? " (you can talk to them)" : ""}${n.rose ? " (rose from the crowd)" : ""}.${n.deeds.length ? ` ${n.deeds.join("; ")}.` : ""}`);
  t.h("Beasts");
  for (const x of r.packs.slice(0, 10)) t.p(`${x.count} ${x.species}s near ${x.near} (the land feeds ${x.cap})${x.alpha ? `, led by ${x.alpha}` : ""}${x.bounty ? `; bounty ${coins(x.bounty)}` : ""}.`);
  t.h("Dungeons");
  for (const d of r.dungeons) t.p(`${d.name} near ${d.near}: rank ${d.tier}, ${d.depth} levels, danger ${d.danger}${d.cleared ? ", cleared for now" : ""}${d.bounty ? `, bounty ${coins(d.bounty)}` : ""}.`);
  t.h("News from the realm");
  for (const n of r.news.slice(0, 20)) t.p(`Day ${n.day}: ${n.text}${n.heard ? "" : " (not heard here yet)"}`);
  t.h("What the director pushed");
  for (const d of r.director) t.p(`Day ${d.day}: ${d.kind.replace(/_/g, " ")} (${d.reason})${d.ok ? "" : ", but it came to nothing"}.`);
  return t.sections;
}

const JUMP_TITLES: Record<string, string> = { capital: "Capitals", city: "Cities", town: "Towns", village: "Villages", hamlet: "Hamlets" };

/** Every place of the realm, to stand in at once: for looking the world over, not part of the player's own story. */
function jumpTab(s: Snapshot, st: UiState): Section[] {
  const t = new Sheet().h("Go anywhere at once").p("You stand at the gate of the place you pick. No time passes and it costs nothing.");
  let kind = "";
  for (const j of st.jumps ?? []) {
    if (j.kind !== kind) t.h(JUMP_TITLES[(kind = j.kind)] ?? j.kind);
    const here = j.id === s.site.id && !s.road;
    t.kv(j.name, j.about, [button(`jump:${j.id}`, here ? "Here" : "Go", act("jump", { to: j.id }), { enabled: !st.busy && !here })]);
  }
  return t.sections;
}

/** The player's own map in words (N126): what lies near them and whether they have been there. The map itself is drawn from `ui.chart`. */
const STANDING = { been: "been there", seen: "seen, not visited", map: "on your map, not visited", told: "heard of, not visited" } as const;

function mapTab(s: Snapshot, st: UiState): Section[] {
  const t = new Sheet().h("Round about you");
  const c = st.chart;
  if (!c) return t.p("You have no map of this country.").sections;
  const far = (p: { x: number; y: number }) => Math.hypot(p.x - c.at.x, p.y - c.at.y);
  const near = [...c.places].sort((a, b) => far(a) - far(b));
  const left = near.filter((p) => p.known !== "been");
  if (left.length === 0) t.p("Nothing marked that you haven't been to. Walk about, or ask someone who likes you to draw you a map.");
  for (const p of left.slice(0, 12)) t.kv(`${p.name} (${bearing(c.at, p)})`, STANDING[p.known]);
  const been = near.filter((p) => p.known === "been");
  if (been.length > 0) t.h(`Places you've been (${been.length} near here)`);
  for (const p of been.slice(0, 10)) t.kv(`${p.name} (${bearing(c.at, p)})`, p.note);
  t.h("Maps you hold");
  const maps = s.player.wilds?.maps ?? [];
  if (maps.length === 0) t.p("None. A friend will draw you one of the country they know, and some inns on the road sell them.");
  for (const m of maps) t.p(m);
  return t.sections;
}

// ---------- the road bar ----------

const JOINABLE = ["caravan", "pilgrims", "adventurers", "patrol", "migrants", "refugees"];

function roadbar(s: Snapshot, st: UiState): UiModel["roadbar"] {
  const bar = barOf(s, st);
  const b = s.player.body;
  // In a place, as on the road (N127): how the player is, always in sight, and what can be had where they stand.
  if (s.road || !b) return bar;
  const needs = [{ text: "food", need: b.food }, { text: "water", need: b.water }, { text: "rest", need: b.rest }, { text: "warmth", need: b.warm }];
  return {
    shown: true,
    items: [...bar.items, ...needs, ...(b.words ? [{ text: `You are ${b.words}` }] : []), ...(b.here ? [{ text: b.here.text, dim: b.here.actions.length === 0 }] : [])],
    actions: [...bar.actions, ...(b.here?.actions ?? []).map((a) => societyButton(a, st.busy))],
  };
}

function barOf(s: Snapshot, st: UiState): UiModel["roadbar"] {
  const r = s.road;
  const busy = st.busy;
  // Inside a building (N32): whose, who's in, what's within reach; search, take, leave.
  const ins = s.inside;
  if (ins) {
    const items: UiModel["roadbar"]["items"] = [{ text: `Inside ${ins.name}${ins.owner ? ` (${ins.owner}'s)` : ""}` }];
    if (ins.trespass) items.push({ text: "You've no business here: trespassing" });
    items.push({ text: ins.people.length ? ins.people.map((q) => `${q.name.split(" ")[0]} (${q.doing})`).join(", ") : "Nobody's in", dim: true });
    const actions: UiAction[] = [button("search", "Search what's beside you", act("search"), { enabled: !busy, why: "Look in the chest, the desk, the shelf next to you; a careful search finds what's hidden" })];
    for (const t of ins.takeable) actions.push(button(`take:${t.slot}:${t.item}`, `Take ${t.words}`, act("take", { slot: t.slot, item: t.item }), { enabled: !busy, ...(ins.owner ? { style: "danger" as const, why: "Not yours: theft, if anyone sees" } : {}) }));
    // Someone in the room speaks to them (N119).
    if (s.live) (items.unshift({ text: s.live.text }), actions.unshift(...s.live.actions.map((a) => societyButton(a, busy))));
    actions.push(button("leave", "Go out", act("leave"), { enabled: !busy }));
    return { shown: true, items, actions };
  }
  // Something going on beside the player (N108): what it is, and stepping in.
  if (!r && s.live) return { shown: true, items: [{ text: s.live.text }], actions: s.live.actions.map((a) => societyButton(a, busy)) };
  // At a locked door (N32): pick the lock, if you dare.
  if (!r && s.door?.locked) return { shown: true, items: [{ text: `The door of ${s.door.name} is locked` }], actions: [button("picklock", "Pick the lock", act("picklock"), { enabled: !busy, style: "danger", why: "Lockpicking; going in uninvited is trespass" })] };
  if (!r) return { shown: false, items: [], actions: [] };
  const items: UiModel["roadbar"]["items"] = [{ text: r.off ? `Off the road (${r.off} tiles) · ${r.where}` : r.where }];
  for (const e of r.ends) items.push({ text: `${e.name}: ${e.walk}`, dim: true });
  const actions: UiAction[] = [];
  if (s.live) (items.unshift({ text: s.live.text }), actions.push(...s.live.actions.map((a) => societyButton(a, busy))));
  if (r.dest) {
    items.push({ text: `→ ${r.dest.name}: ${r.dest.walk}` });
    actions.push(button("walk", "Walk", act("walk"), { enabled: !busy, why: "Walk the road to your destination (any key stops)" }));
    if (r.canFast) actions.push(button("fasttravel", "Fast travel", act("fasttravel"), { enabled: !busy, why: "Along stretches you've walked before; stops for anything worth stopping for" }));
  }
  if (r.inn) items.push({ text: `An inn nearby: ${r.inn.name}`, dim: true });
  if (r.lost) items.push({ text: "You're not sure where you are" });
  for (const c of r.closed ?? []) items.push({ text: `Snowed in: ${c.replace(/ is snowed in$/, "")}`, dim: true });
  if (r.needs) {
    items.push({ text: "food", need: r.needs.food }, { text: "water", need: r.needs.water }, { text: "rest", need: r.needs.rest }, ...(s.player.body ? [{ text: "warmth", need: s.player.body.warm }] : []));
    if (r.needs.words) items.push({ text: r.needs.words, dim: true });
  }
  if (r.mount) items.push({ text: `${r.mount.name} (${r.mount.kind}${r.mount.lame ? ", lame" : ""})` });
  const who = st.traveller;
  if (who) {
    items.push({ text: who.kind === "work" ? `${who.name}, ${who.role}: ${who.purpose}` : `${who.name} (${who.kind})`, dim: true });
    if (JOINABLE.includes(who.kind)) actions.push(button("joinjourney", "Travel with them", act("joinjourney", { journey: who.journey }), { enabled: !busy, why: `Go along with them to ${who.to}: safer, and at their pace` }));
    if (who.kind === "caravan") actions.push(button("rob", "Rob the caravan", act("robask", { journey: who.journey }), { enabled: !busy, style: "danger", why: "A crime. Its guards will fight you." }));
  }
  actions.push(button("camp", "Camp", act("camp"), { enabled: !busy, why: "Make camp off the road: a fire, a watch, rest" }));
  actions.push(button("drink", "Drink", act("drink"), { enabled: !busy, why: "Drink from a river, a well or a trough close by" }));
  for (const n of r.nearby) for (const o of n.offers) actions.push(button(`roadplace:${n.id}:${o.op}`, o.label, act("roadplace", { place: n.id, op: o.op }), { enabled: !busy, why: n.name }));
  return { shown: true, items, actions };
}

// ---------- dialogs ----------

const FAVOURS: Record<string, string> = { lend_gold: "Lend me some gold", vouch: "Put in a good word for me", hide_item: "Hide something for me", warn_me: "Warn me if there's danger", draw_map: "Draw me a map of the country round here" };

/** What is enchanted already, and what can be done about it where the player stands: a witch or a guild mage in a place, their own craft at standing stones. */
function enchantPage(s: Snapshot, t: Sheet, busy: boolean): void {
  const p = s.player;
  t.h("What you wear and wield");
  for (const slot of ["weapon", "armor"] as const) {
    const g = p.gear[slot];
    t.item({ ...itemOf(g?.item ?? "", g?.enchant), slot }).kv(g ? g.item.replace(ID, "") : slot === "weapon" ? "No weapon in your hand" : "No armour or shield on", g ? (g.enchant ?? "nothing worked into it") : "");
  }
  const packed = p.items.filter((i) => i.enchant);
  if (packed.length > 0) t.h("In your pack");
  for (const i of packed) t.item(itemOf(i.item, i.enchant)).kv(i.item.replace(ID, ""), i.enchant!);
  t.h("Here");
  const ways = [
    ...(s.society?.sections ?? []).flatMap((x) => x.rows).flatMap((r) => (r.actions ?? []).filter((a) => a.op === "enchant").map((a) => ({ text: r.text.replace(/: .*$/, "."), action: societyButton(a, busy) }))),
    ...(s.road?.nearby ?? []).flatMap((n) => n.offers.filter((o) => o.op === "enchant").map((o) => ({ text: `${n.name}: the stones lend their strength to your own craft.`, action: button(`roadplace:${n.id}:${o.op}`, o.label, act("roadplace", { place: n.id, op: o.op }), { enabled: !busy }) }))),
  ];
  for (const w of ways) t.row({ text: w.text, actions: [w.action] });
  if (ways.length === 0) t.p("Nobody here can work anything into what you have on. A hedge witch or a guild mage can, for coin, if you wear what their craft suits: a weapon for the elements, armour for wards and blessings. So can you, at standing stones, once you know a school well.");
}

function modal(s: Snapshot, st: UiState): UiModel["modal"] {
  const m = st.modal;
  // A choice on the road (N26) comes first: it stays until it is made.
  if (s.road?.pending) {
    const sit = s.road.pending;
    return { kind: "situation", title: sit.title, body: sit.text, sections: [], actions: sit.choices.map((c) => button(`situation:${c.id}`, c.label, act("situation", { situation: sit.id, choice: c.id }), { enabled: !st.busy, ...(c.hint ? { why: c.hint } : {}) })) };
  }
  // The first hour's opening incident (N39) is a choice like the road's, and stays until it is made.
  if (s.incident) {
    const sit = s.incident;
    return { kind: "situation", title: sit.title, body: sit.text, sections: [], actions: sit.choices.map((c) => button(`incident:${c.id}`, c.label, act("incident", { choice: c.id }), { enabled: !st.busy, ...(c.hint ? { why: c.hint } : {}) })) };
  }
  if (!m) return null;
  const p = s.player;
  const npc = npcOf(s, st.talking);
  const busy = st.busy;
  const t = new Sheet();
  const done = (kind: string, title: string, body = "", actions: UiAction[] = []) => ({ kind, title, body, sections: t.sections, actions });
  if (m.kind === "craft") {
    const making = s.making;
    const takes = (needs: Array<{ item: string; qty: number; have: number }>) => needs.map((n) => `${n.qty} ${n.item}, you have ${n.have}`).join("; ");
    // A base type picked: what each material would make of it, and a name to give it (N130).
    const base = making?.bases.find((b) => b.id === m.arg);
    if (base) {
      t.h("").p("Pick what it is made of and give it a name. How strong it comes out is up to the metal and your hand at the forge.");
      for (const x of base.materials)
        t.kv(`${x.label}: ${x.words}. 1d${x.die}, usually ${x.tier}, ${x.durability} blows`, takes(x.needs), [
          button(`invent:${base.id}:${x.id}`, x.cost > 0 ? `Forge it, ore ${coins(x.cost)}` : "Forge it", act("invent", { base: base.id, material: x.id }), { enabled: !busy && !x.why, input: { arg: "name", placeholder: "its name" }, ...(x.why ? { why: x.why } : {}) }),
        ]);
      return done("craft", `A new kind of ${base.label.toLowerCase()}`, "", [button("craft:back", "Back", panel("craft"))]);
    }
    t.h("").p("Smithing needs the forge; brewing, salves and cooking the inn's kitchen. Better materials make better work.");
    for (const r of making?.rows ?? []) t.item(itemOf(r.item)).kv(`${r.item}${r.by ? ` (${r.by})` : ""}`, `${r.qty > 1 ? `makes ${r.qty}: ` : ""}${takes(r.needs)}`, [button(`craft:${r.item}`, "Make", act("craft", { item: r.item }), { enabled: !busy && !r.why, ...(r.why ? { why: r.why } : {}) })]);
    if (making && making.bases.length > 0) t.h("Invent a weapon").p("A type of your own, from one people know.").row({ text: "Start from", actions: making.bases.map((b) => button(`invent:${b.id}`, b.label, panel("craft", b.id), { enabled: !busy })) });
    return done("craft", "Make something");
  }
  if (m.kind === "enchant") {
    enchantPage(s, t, busy);
    return done("enchant", "Enchantments", "A keen weapon bites deeper; a ward or a blessing on what you wear turns blows.");
  }
  if (!npc) return null;
  const to = (action: string, args: Record<string, unknown> = {}) => act(action, { npc: npc.id, ...args });
  switch (m.kind) {
    case "train":
      for (const x of npc.teaches) {
        t.h(x.skill.replace("_", "-")).p(`up to ${x.upTo}, ${coins(x.feePerHour)}/hour${x.locked ? `, ${x.locked}` : ""}`);
        t.row({ text: "Hours", actions: [2, 4, 8].map((h) => button(`train:${x.skill}:${h}`, `${h}h`, act("trainquote", { npc: npc.id, skill: x.skill, hours: h }), { enabled: !busy && !x.locked })) });
      }
      return done("train", `${npc.name} can teach`);
    case "wares":
      t.h("");
      for (const w of npc.wares) t.item(itemOf(w.item)).kv(`${w.item} ×${w.qty}`, w.price ? coins(w.price) : `not for sale (${w.reason})`);
      t.p(`Stock: ${npc.stock.used}/${npc.stock.slots} slots${npc.stock.storage ? ` (pack and ${npc.stock.storage})` : ""}.`);
      t.p("Ask to buy something and they'll make an offer. Haggle to lower the price.");
      return done("wares", `${npc.name}'s wares`);
    case "repair": {
      const worn = [
        ...["weapon", "armor"].flatMap((sl) => {
          const g = p.gear[sl];
          return g && g.repairCost > 0 ? [{ which: sl, item: g.item, cost: g.repairCost }] : [];
        }),
        ...p.items.filter((i) => i.repairCost > 0).map((i) => ({ which: i.item, item: i.item, cost: i.repairCost })),
      ];
      t.h("");
      if (worn.length === 0) t.p("Nothing of yours needs mending.");
      for (const w of worn) t.kv(`${w.item} — ${coins(w.cost)}`, "", [button(`repair:${w.which}`, "Repair", to("repair", { which: w.which }), { enabled: !busy && w.cost <= p.money })]);
      return done("repair", `${npc.name} can mend your gear`);
    }
    case "give":
      t.h("");
      for (const it of p.items) t.item(itemOf(it.item, it.enchant)).kv(`${it.item} ×${it.qty}`, "", [button(`give:${it.item}`, "Give", to("give", { what: it.item }), { enabled: !busy })]);
      t.row({ text: "Coin", actions: [button("give:coin", "Give coin", to("give"), { enabled: !busy, input: { arg: "what", placeholder: "e.g. 5 silver" } })] });
      t.p("Something they love counts for more than its price.");
      return done("give", `Give ${npc.name} something`);
    case "favour":
      for (const [kind, label] of Object.entries(FAVOURS)) {
        if (kind === "hide_item") {
          t.h(label);
          if (p.items.length === 0) t.p("You carry nothing to hide.");
          for (const it of p.items) t.kv(it.item, "", [button(`favour:hide:${it.item}`, "Ask", to("ask", { favour: kind, item: it.item }), { enabled: !busy })]);
        } else t.h("").kv(label, "", [button(`favour:${kind}`, "Ask", to("ask", { favour: kind }), { enabled: !busy })]);
      }
      t.h("").p("They decide from how well they know and rate you. Every favour leaves you owing one.");
      return done("favour", "Ask a favour");
    case "order":
      t.h("");
      for (const item of npc.makes) t.kv(item, "", [button(`order:${item}`, "Ask the price", to("commission", { item }), { enabled: !busy })]);
      return done("order", `Order from ${npc.name}`);
    case "steal":
      t.h("").p(npc.busy ? `They're busy (${npc.busy}): easier.` : "Face to face: hard. Better while they're busy, asleep, or after you've slipped about unseen (Sneak). Getting caught is a crime.");
      for (const w of npc.wares) t.item(itemOf(w.item)).kv(`${w.item} ×${w.qty}`, "", [button(`steal:${w.item}`, "Steal", to("steal", { item: w.item }), { enabled: !busy, style: "danger" })]);
      return done("steal", `Steal from ${npc.name}`);
    case "ability":
      t.h("");
      for (const a of p.abilities) t.kv(`${a.name}: ${a.describe} (${a.mp} MP)`, "", [button(`ability:${a.id}`, "Use", to("ability", { ability: a.id }), { enabled: !busy && a.mp <= p.mp })]);
      return done("ability", `Abilities (${p.mp}/${p.maxMp} MP)`);
  }
  return null;
}

// ---------- the whole model ----------

/** Who speaks, for the adapter's voice settings. */
function cast(s: Snapshot): UiModel["cast"] {
  return s.npcs.filter((n) => !n.dead).map((n) => ({ id: n.id, name: n.name, sample: `I'm ${n.name.split(" ")[0]}, ${n.role}.`, voice: (n.voice ?? DEFAULT_VOICE) as unknown as Record<string, unknown> }));
}

export function buildUi(s: Snapshot, st: UiState): UiModel {
  return {
    header: header(s, st),
    feed: { lines: st.feed.slice(-200) },
    chat: chat(s, st),
    sheet: {
      tabs: [
        { id: "skills", label: "Character", sections: skillsTab(s, st.busy) },
        { id: "inv", label: "Inventory", sections: invTab(s, st.busy) },
        { id: "quests", label: "Quests", sections: questsTab(s) },
        { id: "world", label: "World", sections: worldTab(s, st) },
        { id: "realm", label: "Realm", sections: realmTab(s, st) },
        { id: "map", label: "Map", sections: mapTab(s, st) },
        ...(st.jumps ? [{ id: "jump", label: "Jump", sections: jumpTab(s, st) }] : []),
        { id: "journal", label: "Journal", sections: knownSections(s.known?.journal, "Nothing yet. What you hear, the people you meet and the places you go are written here.", st.busy) },
        { id: "life", label: "Life", sections: knownSections(s.known?.life, "No home of your own yet. An empty house or a workshop lot can be had in most places.", st.busy) },
      ],
    },
    roadbar: roadbar(s, st),
    realm: st.realm ? ({ ...st.realm, here: s.site.id, selected: st.realmSelected } as unknown as Record<string, unknown>) : null,
    chart: st.chart,
    modal: modal(s, st),
    cast: cast(s),
  };
}

/** The panels that changed since `sent` (the feed goes on its own, as `feed` messages). */
export function diffUi(sent: Map<string, string>, ui: UiModel, whole: boolean): Partial<UiModel> | null {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(ui) as Array<keyof UiModel>) {
    if (key === "feed" && !whole) continue;
    const json = JSON.stringify(ui[key]);
    if (!whole && sent.get(key) === json) continue;
    sent.set(key, json);
    out[key] = ui[key];
  }
  return Object.keys(out).length > 0 ? (out as Partial<UiModel>) : null;
}
