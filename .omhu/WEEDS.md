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
- 2026-12-05 · The rank-keyed each and focusId remount erase token identity across selections · src/lib/components/TokenDialog.svelte:121-133 · #132 walk
- 2026-12-05 · Every inspector query blanks the list to null before the async page lands · src/routes/+page.svelte:334-367 · #132 walk
- 2026-12-05 · Distance is hover-only and undefined on WordNet edge pages · src/lib/workers/trajectory.protocol.ts:286-300 · #132 walk
- 2026-12-05 · The radial e2e pins chip band bounds and title distance text · e2e/radial-menu.spec.ts:55-72 · #132 walk
- 2026-12-05 · The RAD constant repeats arc-layout's private rad helper; export one and reuse it · src/lib/components/RadialArc.svelte:49 · #132 review
- 2026-12-05 · The held record, shown, pageKey and pending are four views of one page; one derived page object would remove the mirroring · src/lib/components/TokenDialog.svelte:57-65 · #132 review
- 2026-12-05 · The chip and hub shadows and the pulse keyframe repeat one rgba triple; a fourth palette variable would make it one value · src/lib/components/RadialArc.svelte:363-375 · #132 review
- 2026-12-07 · BetaReadout's prop is named t and documented as the time-slider index; reusing it for diffuse count leaves a misleading contract · src/lib/components/BetaReadout.svelte:5-12 · #121 walk
- 2026-12-07 · SchedulePlot's axis and caption still describe T as time, but the ramp will index diffuse steps · src/lib/components/SchedulePlot.svelte:61-87 · #121 walk
- 2026-12-07 · AboutPanel says undo pops "the last jump" although undo pops any row kind · src/lib/components/AboutPanel.svelte:48 · #121 walk
- 2026-12-07 · Schedule metadata is duplicated: each factory carries its own INFO and registry.ts repeats the same fields · src/lib/schedules/registry.ts:7-43 · #121 walk
