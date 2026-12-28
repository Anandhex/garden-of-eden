/** The ways into buildings: the tile right outside a door is kept clear of anyone at work, and nobody standing on it can shut the player out. */
const STEPS: ReadonlyArray<readonly [number, number]> = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Is this the tile right outside a door? (`tiles`: a place's own map, where the walls beside a door are "wall".) */
export const outsideDoor = (tiles: ReadonlyArray<ReadonlyArray<string>>, x: number, y: number): boolean => {
  const t = tiles[y]?.[x];
  return t !== undefined && t !== "door" && t !== "wall" && STEPS.some(([dx, dy]) => tiles[y + dy]?.[x + dx] === "door");
};

/** The same, and the tile before it: the straight way up to a door. */
export const onWayIn = (tiles: ReadonlyArray<ReadonlyArray<string>>, x: number, y: number): boolean =>
  outsideDoor(tiles, x, y) || STEPS.some(([dx, dy]) => outsideDoor(tiles, x + dx, y + dy) && tiles[y + dy * 2]?.[x + dx * 2] === "door");
