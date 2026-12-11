import { config } from "../../config.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";

/** A whole life's heartbeats (N93) for the N92 board: read from the events it writes; `count()` in state.ts also beats `lifecourse`. */
const on = () => config.society.lifecourse;
registerHeartbeat({ key: "lifecourse-funerals", label: "Funerals (N93 H5)", phase: "N93", events: ["funeral"], perYear: [5, 90], perPeople: true, quietDays: 30, on });
registerHeartbeat({ key: "lifecourse-namings", label: "Namings and comings of age (N93 H5)", phase: "N93", events: ["naming"], perYear: [8, 120], perPeople: true, quietDays: 30, on });
registerHeartbeat({ key: "lifecourse-weekly", label: "Wounds, bynames, the old and the poor (N93)", phase: "N93", events: ["byname", "lasting-wound", "alms", "retired", "fostered"], perYear: [0.2, 60], perPeople: true, quietDays: 96, on });
registerHeartbeat({ key: "lifecourse-stillbirths", label: "Stillbirths and twins (N93 M2)", phase: "N93", events: ["stillbirth"], perYear: [0.1, 6], perPeople: true, quietDays: 144, on });
