# Weeds

Wrongness found in passing, oldest first: one line each, kept until a tend pass
removes it.
Format: `- YYYY-MM-DD · what · path[:start-end] · found in`. The date is the
first field and the rest split from the right, so a `·` inside the description
is harmless.

- 2026-12-04 · Manifest 0.19.0 ships without the weeds ledger it calls for · .omhu/manifest.json:33 · #140 walk
- 2026-12-04 · Version rule assumes a root VERSION that is not seeded · AGENTS.md:107 · #140 walk
- 2026-12-04 · Size gate has no sizeSlices/sizeLines in the consumer config · .omhu.json:1 · #140 walk
- 2026-12-04 · Snapshot header still says three soil files · scripts/snapshot.mjs:3 · #140 walk
