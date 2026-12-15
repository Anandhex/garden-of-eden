import { config } from "../../config.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";

/** Knowledge and the wider world's heartbeats (N103) for the N92 board: read from the events it writes; `count()` in state.ts also beats `learning`. */
const on = () => config.society.learning;
registerHeartbeat({ key: "learning-schools", label: "Schools (N103 K1)", phase: "N103", events: ["left-school"], perYear: [0, 600], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "learning-books", label: "Books copied, sold and burned (N103 K2)", phase: "N103", events: ["book-copied", "book-bought", "books-burned"], perYear: [0, 400], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "learning-ways", label: "Know-how found, taken up and scorned (N103 K3)", phase: "N103", events: ["new-way", "way-taken-up", "way-scorned"], perYear: [0, 300], perPeople: true, quietDays: 2920, on });
registerHeartbeat({ key: "learning-secrets", label: "Guild secrets caught and carried off (N103 K4)", phase: "N103", events: ["secret-caught", "secret-stolen"], perYear: [0, 100], perPeople: true, quietDays: 4380, on });
registerHeartbeat({ key: "learning-customs", label: "Neighbours mocked (N103 K5)", phase: "N103", events: ["ways-mocked"], perYear: [0, 400], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "learning-remembrance", label: "Days of remembrance (N103 K6)", phase: "N103", events: ["remembrance"], perYear: [0, 800], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "learning-patrons", label: "Patrons and their art (N103 K7)", phase: "N103", events: ["patron-work"], perYear: [0, 200], perPeople: true, quietDays: 2920, on });
registerHeartbeat({ key: "learning-healers", label: "Healers sought, quacks (N103 K8)", phase: "N103", events: ["healer-sought", "quack-harm"], perYear: [0, 300], perPeople: true, quietDays: 2920, on });
registerHeartbeat({ key: "learning-crazes", label: "Crazes born and carried (N103 K9)", phase: "N103", events: ["craze"], perYear: [0, 400], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "learning-omens", label: "Journeys put off for the black day (N103 K10)", phase: "N103", stats: ["omen_stayed"], perYear: [0, 2000], perPeople: true, quietDays: 365, on });
registerHeartbeat({ key: "learning-tongues", label: "Tongues learned (N103 K11)", phase: "N103", events: ["tongue-learned"], perYear: [0, 300], perPeople: true, quietDays: 2920, on });
registerHeartbeat({ key: "learning-childhood", label: "Childhood friends and enemies (N103 F8)", phase: "N103", events: ["childhood-friends", "childhood-enemies"], perYear: [0, 800], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "learning-apprentices", label: "Journeymen and masterpieces (N103 E8)", phase: "N103", events: ["journeyman", "masterpiece", "masterpiece-failed", "apprentice-beaten"], perYear: [0, 600], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "learning-letters", label: "Letters written, opened and read aloud (N103 R6)", phase: "N103", events: ["letter-written", "letter-opened", "letter-read-aloud"], perYear: [0, 800], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "learning-maps", label: "Mapmakers set up (N103 R8)", phase: "N103", events: ["map-drawn"], perYear: [0, 100], perPeople: true, quietDays: 7300, on });
registerHeartbeat({ key: "learning-notices", label: "Notices cried and read out (N103 R9)", phase: "N103", events: ["notice-cried", "notice-read"], perYear: [0, 1500], perPeople: true, quietDays: 365, on });
registerHeartbeat({ key: "learning-boats", label: "Boats sunk and robbed (N103 R5)", phase: "N103", events: ["boat-sunk", "boat-robbed"], perYear: [0, 200], perPeople: true, quietDays: 2920, on });
