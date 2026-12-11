import type { AdminSteerRequest, AdminSteerResponse, AdminTuneRequest, AdminTuneResponse, AdminDefRequest, AdminDefResponse } from "@garden-of-eden/shared";
import type { WorldStore } from "../game/db.js";
import type { SavedWorld } from "../game/save.js";
import type { Town } from "../game/town.js";

/**
 * What the admin view reads (N17). Functions, not values: the server replaces `world`
 * and `town` on a new game, so nothing here may hold on to one.
 *
 * Everything under `admin/` is read-only (but for `time` and `steer`, which go through the game): it takes this and returns plain data. It must
 * not write to the world, and so must not call helpers that fill in missing fields on
 * read (`familyOf`, `world.events ??= []`): the hash test in tests/n17.test.ts catches that.
 */
export interface AdminContext {
  world(): SavedWorld;
  town(): Town;
  store: WorldStore | null;
  /** Requests waiting in the server's queue, for the health panel. */
  queueLength(): number;
  /** N23: the input journal, or the replay of one (game/share/inputs.ts): where it stands and the world's hash now. */
  journal?: (o?: { hash?: boolean }) => unknown;
  /** The clock: one of the two things the admin view changes. Absent in tests that don't need it. */
  time?: AdminTimeControls;
  /**
   * The other: steering NPCs (game/steer.ts) and running the master now (game/master.ts). The server runs it through its queue and
   * journals it (N23). Absent: steering goes straight to the town (tests).
   */
  steer?: (req: AdminSteerRequest) => Promise<AdminSteerResponse>;
  /** N95 step 2: set a knob (catalog/tuning.ts), through the queue and the journal. Absent: set straight away (tests). */
  tune?: (req: AdminTuneRequest) => Promise<AdminTuneResponse>;
  /** N95 step 4: make, change, retire or undo a kind (game/invent/admin.ts), through the queue and the journal. Absent: straight away. */
  def?: (req: AdminDefRequest) => Promise<AdminDefResponse>;
}

export interface AdminTimeControls {
  paused(): boolean;
  setPaused(paused: boolean): void;
  /** Let `hours` pass exactly as when the player waits (same queue, same code). Returns the log lines. */
  advance(hours: number): Promise<string[]>;
}
