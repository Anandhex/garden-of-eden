/** The view protocol (G5), the art ids and the building templates (G6). Engine adapters import only this (and GameEvent). */
export * from "./schema.js";
/** The square of open land kept round the player (N106). */
export * from "./land.js";
export * from "./art.js";
/** The soundscape (N29): what should be heard, from the frame's `sound` facts. */
export * from "./sound.js";
/** Building templates (G6): how a building is dressed, the same everywhere. */
export * from "./templates.js";
/** Regional building styles (G10): a place built the way its people build, with what its land gives. */
export * from "./styles.js";
/** Regional building shapes (G10): roof forms, heights, footings and stilts from a place's culture, land and wealth. */
export * from "./shapes.js";
/** The same answer in plain words (N133), for a client that builds its own models. */
export * from "./houses.js";
export type { GameEvent } from "../events.js";
/** Speech (T14): voices and splitting a reply into sentences to speak, for any adapter that plays `speech`. */
export { SentenceSplitter, findSentenceEnd, speakable } from "../sentences.js";
export { DEFAULT_VOICE, MAX_SPEAK_CHARS, type NpcVoice, type VoiceInfo } from "../voice.js";
/** The realm map's data (`ui.realm`), drawn by the adapter. */
export type { RealmView } from "../protocol.js";
/** What grows on the land (N129): every kind of plant, and how it looks on a day of the year. */
export * from "../nature/floraKinds.js";
export * from "../nature/landLooks.js";
export { floraLook, during, mixHex, type FloraLook } from "../nature/flora.js";
/** The stage: where each scene laid out in a place has its ground. */
export * from "./stage.js";
/** What stands about in yards, lanes and squares (N133), and where. */
export * from "./propKinds.js";
export * from "./dressing.js";
export * from "./city.js";
