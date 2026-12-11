# N95: a living catalog in the database

Asked by Anand on 2026-12-11; plan approved the same day (SQLite, new kinds go live within budgets with undo in /admin, the realm move starts a new world). The full plan, with the reasoning, is the Claude Doc "N95 plan: a living catalog in the database".

**The ask.** No world data in files or fixed constants. Everything (map, places, people, creatures, traits, emotions, catalogs, tuning) lives in the database, so the director can change it while the game runs and can invent kinds that never existed: new emotions, traits, creatures and beings, born from a person or from what happened in the world.

**The one limit.** The director can invent any new *kind* of thing as data, and wires it to behaviour through a library of *effects* the code knows. New game rules still need code.

## Steps

1. **The catalog table and registry** (built). `defs` (one row per kind: `type`, `id`, `rev`, `origin` base/director/admin/derived, `status` active/retired, `parent`, `cause`, `born_day`, `data`) and `def_history` (every change), schema 22, `store/defStore.ts`. `catalog/pack.ts` is the only reader of `src/data/`: the files are now the *starting pack* a new world's `defs` is seeded from (a kind the world never changed follows the pack when the files change; a kind it changed is its own). `catalog/catalog.ts` is the in-process catalog: `catalogEntries`, `catalogText`, `catalogJson`, `memoCatalog` (re-parse when the catalog's version moves), `put`, `retire`, `bindCatalog(store.defs)` (the game server and CLI bind the world's own). Every loader (creatures, peoples, species, crops, situations, incidents, games, templates and depth pools, tenets, crimes, forms of rule, magic, cultures, setbacks, faction kinds, wild kinds) reads through it. Not yet in the export, snapshots or hash: every world's catalog is the pack until step 4 lets it change.
2. **Tuning.** A `tuning` table and `tune(key)`, knobs moved area by area (ecology, breeding, outbreaks, crime, courting, unrest first). Admin Tuning tab.
3. **Open emotions and traits.** `EmotionKind` and `Traits` become open (core ones stay), `person_traits` and `person_feelings`, the effect library for both; shown on people in the view and on the person card.
4. **The director invents.** Actions `new_trait`, `new_emotion`, `new_creature`, `new_being`, `derive`, `edit_def`, `retire_def`, `tune` through one gate: shape, effects only from the library, budgets (by tier and parent, per kingdom per season), a cause, no clones, tracked births, undo. The world's own defs join the export, snapshots and hash. Admin Catalog tab.
5. **New creatures and beings.** Defs with a `look` (body plan from the art we have, tint, size, features) drawn in the three.js view; derivation from a creature, person or event; tracked births.
6. **The realm into tables.** Settlements, kingdoms, factions, figures, roads, map. The save becomes clock, player and seed. A clean save break (a new world).
7. **Live push.** Changes queued and applied at tick boundaries, journaled for replay, sent to the view in the frame data.
8. **The rest of the constants.** The remaining lists and knobs into defs or tuning.
