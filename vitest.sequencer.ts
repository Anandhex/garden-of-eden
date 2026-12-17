import { readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { BaseSequencer, type TestSpecification } from "vitest/node";

/**
 * Shards filled by time, not by count. Vitest's own split deals files out by a hash of their path, so one shard got n26e, n22 and n25 (40
 * minutes) while another finished in 5. This one deals the slowest file first to whichever shard has the least work so far, by each file's
 * measured seconds in test-timings.json (written from CI's reports by `npm run test:timings`). A `heavy` file runs alone, so its seconds
 * count in full; `fast` files share the runner's cores, so theirs count a third. A file the list doesn't know counts as DEFAULT seconds.
 */
const DEFAULT = 20;
const FAST_LANES = 3;

function timings(root: string): Record<string, number> {
  try {
    const file = process.env.LONG === "1" ? "test-timings.long.json" : "test-timings.json";
    return JSON.parse(readFileSync(join(root, file), "utf8")) as Record<string, number>;
  } catch {
    return {};
  }
}

export class TimedSequencer extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { config } = this.ctx;
    const { index, count } = config.shard!;
    const seconds = timings(config.root);
    const keyed = files.map((spec) => {
      const path = relative(config.root, spec.moduleId).split(sep).join("/");
      const t = seconds[path] ?? DEFAULT;
      return { spec, path, cost: spec.project.name === "heavy" ? t : t / FAST_LANES };
    });
    keyed.sort((a, b) => b.cost - a.cost || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    const load = new Array<number>(count).fill(0);
    const mine: TestSpecification[] = [];
    for (const k of keyed) {
      let to = 0;
      for (let i = 1; i < count; i++) if (load[i]! < load[to]!) to = i;
      load[to] = load[to]! + k.cost;
      if (to === index - 1) mine.push(k.spec);
    }
    return mine;
  }
}
