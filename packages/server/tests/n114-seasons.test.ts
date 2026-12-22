import { describe, expect, it } from "vitest";
import { grassAt, LEAVES, leavesAt, yearAt } from "../../client/src/adapter/web/iso/season.js";

/** N114: the year on the land in the 2.5D view. */
const a = (season: string, turn: number) => yearAt({ light: 1, timeOfDay: "day", weather: "clear", season, turn });
const wood = Array.from({ length: 100 }, (_, i) => [(i * 0.37) % 1, (i * 0.61) % 1] as const);
const share = (at: number, want: (l: string) => boolean) => wood.filter(([h, g]) => want(leavesAt(at, h, g))).length / wood.length;

describe("N114 seasons on the land", () => {
  it("a wood is bare in winter, green in summer, and turns tree by tree in between", () => {
    expect(share(a("winter", 0.5), (l) => l === "bare")).toBe(1);
    expect(share(a("summer", 0.5), (l) => l === "green")).toBe(1);
    const turning = share(a("autumn", 0.2), (l) => l === "green");
    expect(turning).toBeGreaterThan(0.2);
    expect(turning).toBeLessThan(0.9);
    expect(share(a("autumn", 0.99), (l) => l === "bare")).toBeGreaterThan(0.7);
    expect(share(a("spring", 0.3), (l) => l === "white" || l === "pink")).toBeGreaterThan(0.05);
  });

  it("every crown has a colour, and the grass goes round the year without a jump", () => {
    for (const s of ["spring", "summer", "autumn", "winter"]) for (let t = 0; t < 1; t += 0.1) for (const [h, g] of wood) expect(["bare", ...Object.keys(LEAVES)]).toContain(leavesAt(a(s, t), h, g));
    expect(grassAt(a("summer", 0.2)).k).toBeLessThan(0.1);
    for (let i = 0; i < 48; i++) expect(Math.abs(grassAt(i / 48).k - grassAt(((i + 1) % 48) / 48).k)).toBeLessThan(0.3);
  });
});
