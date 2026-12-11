import { config } from "../../config.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";

/** Land, money and class's heartbeats (N97) for the N92 board: read from the events it writes; `count()` in state.ts also beats `estates`. */
const on = () => config.society.estates;
registerHeartbeat({ key: "estates-debts", label: "Loans, bailiffs and bondage (N97 E5)", phase: "N97", events: ["loan", "goods-seized", "debt-bondage"], perYear: [0.5, 200], perPeople: true, quietDays: 96, on });
registerHeartbeat({ key: "estates-land", label: "Land sold, enclosed, families evicted (N97 E12)", phase: "N97", events: ["enclosure", "evicted"], perYear: [0.01, 20], perPeople: true, quietDays: 365, on });
registerHeartbeat({ key: "estates-dowries", label: "Dowries and bride-prices (N97 F3)", phase: "N97", events: ["dowry", "dowry-unpaid"], perYear: [0.5, 60], perPeople: true, quietDays: 96, on });
registerHeartbeat({ key: "estates-class", label: "Rising and falling in class (N97 P8)", phase: "N97", events: ["bought-freedom", "rose-in-rank", "fell-in-rank"], perYear: [0.01, 20], perPeople: true, quietDays: 365, on, optional: true });
registerHeartbeat({ key: "estates-taxes", label: "Taxes hidden, revolts, poachers (N97 G1, X5)", phase: "N97", events: ["hid-goods", "tax-revolt", "poached"], perYear: [0.2, 120], perPeople: true, quietDays: 144, on });
