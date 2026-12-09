import { policyOf } from "../realm/policy.js";
import { titled } from "../realm/figures.js";
import type { Kingdom, Realm, Rule, RuleForm } from "../realm/types.js";
import { headOf, ruleOf } from "./model.js";

/**
 * N75's words: the form of rule, how a head came to the throne, who may vote, in plain English for the news, the admin and the pages the
 * player reads. `ruleLine` is what anyone in a kingdom knows of how it is ruled (decision 8, plans README section 26): the form and who rules,
 * never the legitimacy or the claims, which are the court's to know.
 */
export const FORM_WORDS: Record<RuleForm, string> = {
  crown: "a hereditary crown: the throne passes by blood, by the kingdom's law of inheritance",
  elective: "an elected crown: the nobles and the heads of its cities choose each new ruler",
  council: "a council: seats are voted each term, the council chooses a speaker to lead it, and laws pass by its vote",
  church: "a church's rule: the faith's head rules, and the clergy choose the next",
  chief: "a chiefdom: the strongest takes the chiefship, and may be challenged for it",
};

/** One or two words for a form: "a crown", "a council". */
export const FORM_NAME: Record<RuleForm, string> = { crown: "a hereditary crown", elective: "an elected crown", council: "a council", church: "a church's rule", chief: "a chiefdom" };

export const HOW_WORDS: Record<string, string> = {
  heir: "heir to the throne by the kingdom's law",
  elected: "elected by the electors",
  council: "chosen speaker by the council",
  church: "chosen by the clergy",
  chief: "took the chiefship by strength",
  regent: "regent for a child who is heir",
  usurper: "took the throne by force",
  conqueror: "took the throne by conquest",
  first: "the first of a new house",
  appointed: "set on the throne",
};

export const franchiseWords = (f: NonNullable<Rule["franchise"]> | undefined): string => (f === "nobles" ? "nobles" : f === "freeholders" ? "free landholders" : f === "all_free" ? "free people" : "guild members and burghers");

/** The law of inheritance in the words a throne uses. */
export function inheritanceWords(realm: Realm, k: Kingdom, day = realm.day): string {
  return { eldest: "to the eldest child", eldest_son: "to the eldest son", split: "to the eldest, with a claim left to the younger", chosen: "to the heir the ruler names" }[policyOf(realm, k.id, "inheritance", day)] ?? "by blood";
}

/** How a kingdom is ruled and by whom, as anyone who lives there knows it. */
export function ruleLine(realm: Realm, k: Kingdom): string {
  const rule = ruleOf(realm, k);
  const head = headOf(realm, k);
  const who = head?.alive ? titled(head) : null;
  switch (rule.form) {
    case "council": {
      const n = rule.seats?.length ?? 0;
      return `ruled by a council${n > 0 ? ` of ${n}` : ""}, voted by ${franchiseWords(rule.franchise)}${who ? `, with ${who} as its speaker` : ""}`;
    }
    case "elective":
      return `an elected crown${who ? `: ${who} rules` : ", with no one on the throne"}`;
    case "church":
      return `ruled by its church${who ? `: ${who} at its head` : ""}`;
    case "chief":
      return `a chiefdom${who ? `: ${who} holds it by strength` : ""}`;
    default:
      return `a hereditary crown${who ? `: ${who}${head?.house ? `, of the house of ${head.house}` : ""} rules${rule.regent ? `, for a child heir` : ""}` : ", with no one on the throne"}`;
  }
}
