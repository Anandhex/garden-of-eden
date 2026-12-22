import type { LiveScene } from "./model.js";

/** What a scene is, in words (N108): what they are doing, what is said while they stand there, and what the player sees begin. */
export interface SceneWords {
  /** Minutes they stand together. */
  minutes: number;
  /** A quarrel, a blow, a theft: people stop and look, and the player can part them. */
  hot: boolean;
  /** "having it out with" + the other's name. */
  doing: string;
  /** What the other is doing meanwhile, + the first one's name. */
  other: string;
  /** What the player sees begin. */
  begins: (a: string, b: string) => string;
  /** Said back and forth, in order. */
  talk: ReadonlyArray<readonly [string, string]>;
}

const QUARREL: SceneWords["talk"] = [
  ["You know why I'm here.", "I've nothing to say to you."],
  ["You'll hear it in front of everyone, then.", "Keep your voice down!"],
  ["Did you think I'd forget it?", "That's not how it was."],
  ["I'll have an answer from you.", "Get your hand off me."],
];

export const SCENES: Record<string, SceneWords> = {
  confront: { minutes: 12, hot: true, doing: "having it out with", other: "being shouted at by", begins: (a, b) => `${a} has stopped ${b} and is having it out with them, loud enough for the street`, talk: QUARREL },
  insult: { minutes: 6, hot: true, doing: "speaking sharply to", other: "being spoken to sharply by", begins: (a, b) => `${a} walks up to ${b} with a face like thunder`, talk: [["There you are. I wondered what the smell was.", "What did you say?"], ["You heard me. So did they.", "Say it again, I dare you."]] },
  revenge: { minutes: 12, hot: true, doing: "settling an old score with", other: "backed against the wall by", begins: (a, b) => `${a} has ${b} by the collar. It is an old quarrel, and it has come to a head`, talk: [["I've waited a long time for this.", "Not here. Think!"], ["You didn't think of me, did you?", "It was years ago!"], ["Now you'll feel what I felt.", "Somebody, help me!"]] },
  attack: { minutes: 5, hot: true, doing: "going for", other: "holding off", begins: (a, b) => `${a} goes for ${b} with their fists`, talk: [["Come here!", "Help! Help me!"], ["Stand still, curse you!", "Get off me!"]] },
  steal: { minutes: 3, hot: true, doing: "standing close behind", other: "about their business", begins: (a, b) => `${a} is standing very close behind ${b}, one hand out of sight`, talk: [["*looks the other way*", "Lovely day for it."]] },
  court: { minutes: 20, hot: false, doing: "calling on", other: "talking with", begins: (a, b) => `${a}, hair combed flat, has come to call on ${b}`, talk: [["I was only passing. Well, no. I wasn't.", "You came all this way?"], ["I brought you this. It isn't much.", "It's lovely. Did you make it?"], ["Would you walk with me, one evening?", "I might. Ask me again."]] },
  recruit: { minutes: 15, hot: false, doing: "talking quietly with", other: "listening to", begins: (a, b) => `${a} draws ${b} aside to talk, and looks round first`, talk: [["We look after our own. Do they?", "What would I have to do?"], ["Nothing yet. Come and hear them.", "When?"]] },
  flatter: { minutes: 10, hot: false, doing: "paying their respects to", other: "hearing compliments from", begins: (a, b) => `${a} bows a little lower than they need to and begins to praise ${b}`, talk: [["Everyone says how well you manage it all.", "Do they? Who?"], ["If there were ever anything I could do.", "I'll remember it."]] },
  petition: { minutes: 12, hot: false, doing: "asking a favour of", other: "hearing out", begins: (a, b) => `${a} has their cap in their hands, asking something of ${b}`, talk: [["If you'd only put in a word for me.", "Many ask me that."], ["I've earned it. Ask anyone.", "I'll think on it."]] },
  accuse: { minutes: 10, hot: true, doing: "accusing", other: "being called a thief by", begins: (a, b) => `${a} points at ${b} and shouts for the watch`, talk: [["That's the one! That's who robbed me!", "I never touched a thing of yours!"], ["Turn out your pockets, then!", "I'll do no such thing."]] },
  blackmail: { minutes: 8, hot: true, doing: "speaking low to", other: "gone white, listening to", begins: (a, b) => `${a} leans in and says something in ${b}'s ear. ${b.split(" ")[0]} goes white`, talk: [["It would be a pity if people heard.", "Not so loud!"], ["Then we understand each other.", "How much?"]] },
  expose: { minutes: 8, hot: true, doing: "telling everyone about", other: "shamed in the street by", begins: (a, b) => `${a} raises their voice so the whole street can hear, and points at ${b}`, talk: [["Shall I tell them what you did?", "You swore you wouldn't!"], ["Listen, all of you!", "It's a lie!"]] },
  burn: { minutes: 6, hot: true, doing: "creeping round the house of", other: "about their business", begins: (a, b) => `${a} is crouched by the wall of ${b}'s house with something smoking in their hands`, talk: [["*blows on the tinder*", "Can anyone smell smoke?"]] },
  borrow: { minutes: 12, hot: false, doing: "asking a loan of", other: "listening to", begins: (a, b) => `${a} waits until nobody is near, and asks ${b} for something in a low voice`, talk: [["I wouldn't ask if there was another way.", "How much?"], ["Only until the harvest. You have my word.", "Your word."], ["The little ones haven't eaten since yesterday.", "Sit down a moment."]] },
  give: { minutes: 8, hot: false, doing: "bringing something to", other: "being given bread by", begins: (a, b) => `${a} comes with a covered basket for ${b}`, talk: [["It's only going stale at ours.", "I can't take this."], ["You can, and you will.", "God keep you."]] },
  make_peace: { minutes: 12, hot: false, doing: "making peace with", other: "hearing out", begins: (a, b) => `${a} stands in front of ${b}, turning their cap round and round`, talk: [["I've come to say it was badly done.", "Have you, now."], ["I don't want us to go on like this.", "Nor do I, if I'm honest."], ["Your hand on it, then?", "Go on. Before I change my mind."]] },
  spread_rumour: { minutes: 10, hot: false, doing: "telling a tale to", other: "listening, wide-eyed, to", begins: (a, b) => `${a} has ${b} by the sleeve and is telling them something, low and quick`, talk: [["You didn't hear it from me.", "No! Truly?"], ["Ask anyone. It's no secret.", "Well, I never."]] },
};
/** Anything else done to someone: a talk that comes to something. */
const PLAIN: SceneWords = { minutes: 10, hot: false, doing: "talking with", other: "talking with", begins: (a, b) => `${a} has come to find ${b}`, talk: [["Have you a moment?", "What is it?"], ["It's about that matter.", "Go on, then."]] };

export const wordsOf = (sc: Pick<LiveScene, "action">): SceneWords => SCENES[sc.action ?? ""] ?? PLAIN;
