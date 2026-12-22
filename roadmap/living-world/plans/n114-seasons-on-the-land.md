# N114: seasons on the land (2026-12-22)

Gap 14 of the realism review: the calendar turned, and the trees and the grass did not.

- **Where:** `client/src/adapter/web/iso/season.ts` (`grassAt`, `leavesAt`, and `greenTinted`, which recolours only the green in the art), used by `ground.ts`, `billboards.ts` and the scenes' own trees in `scenery.ts`. The server sends how far through the season it is (`ambience.turn`).
- **Grass:** fresh in spring, green in summer, dry by its end, ochre in autumn, brown in winter. It moves a little every day.
- **Broadleaf trees:** one in six blossoms in spring, each turns yellow, orange or russet at its own time in autumn, drops its leaves at its own time, and stands bare (three models) until spring. The tile decides which tree is which, so it is the same tree year after year.
- **Conifers** stay green.

The 2.5D view only: the flat view and the canvas view are as before.
