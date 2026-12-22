/**
 * The square of open land a view keeps round the player (N106). The server sends the land in patches of `LAND_PATCH` tiles: at once what the
 * view box shows, then the ring round it a little at a time as the player walks. Patches past `LAND_KEEP` are dropped by both sides with
 * this one rule, so the server knows what the client still has and nothing piles up behind the player.
 */
export const LAND_PATCH = 16;
/** Land is sent this many tiles out from the player, each way. */
export const LAND_LOAD = 40;
/** And kept until it is this far off. */
export const LAND_KEEP = 72;

/** Is a patch (by its first tile) far enough behind the player to drop? */
export const landFar = (x0: number, y0: number, player: { x: number; y: number }): boolean =>
  Math.abs(x0 + LAND_PATCH / 2 - player.x) > LAND_KEEP || Math.abs(y0 + LAND_PATCH / 2 - player.y) > LAND_KEEP;
