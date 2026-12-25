import { config } from "../../config.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";

/** New weapon types' heartbeat (N130) for the N92 board: read from the events the week writes. */
registerHeartbeat({ key: "arms", label: "Weapon types invented, copied and bought (N130)", phase: "N130", events: ["weapon-invented", "weapon-copied", "weapon-bought"], perYear: [0, 60], quietDays: 192, on: () => config.society.arms, optional: true });
