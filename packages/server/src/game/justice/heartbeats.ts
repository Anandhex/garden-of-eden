import { config } from "../../config.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";

/** Crime and justice's heartbeats (N100) for the N92 board: read from the events it writes; `count()` in state.ts also beats `justice`. */
const on = () => config.society.justice;
registerHeartbeat({ key: "justice-rackets", label: "Rackets, a bought watch, informers (N100 C2, C5, C10)", phase: "N100", events: ["protection", "shop-smashed", "went-to-watch", "watch-bought", "informer", "informer-unmasked"], perYear: [0, 1500], perPeople: true, quietDays: 365, on });
registerHeartbeat({ key: "justice-gaol", label: "Gaols, courts and the punished (N100 C3, C8, G3)", phase: "N100", events: ["gaol-hunger", "pilloried", "assize"], perYear: [0, 800], perPeople: true, quietDays: 365, on });
registerHeartbeat({ key: "justice-goods", label: "Stolen goods, swindlers, black markets (N100 C4, C6, C11)", phase: "N100", events: ["stolen-seen", "swindle", "black-trade"], perYear: [0, 800], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "justice-captives", label: "Kidnap and ransom (N100 C7)", phase: "N100", events: ["captive-taken", "ransom-paid", "captive-rescued", "captive-lost"], perYear: [0, 100], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "justice-feuds", label: "Blood money, strikes and guild fines (N100 C9, E11)", phase: "N100", events: ["blood-money", "strike", "guild-fine"], perYear: [0, 400], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "justice-roads", label: "Outlaws and the roads (N100 G8, R7)", phase: "N100", events: ["outlawed", "outlaw-robbery", "outlaw-pardoned", "road-patrol"], perYear: [0, 600], perPeople: true, quietDays: 730, on });
