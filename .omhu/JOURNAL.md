# Journal

Your own words, one entry per phase when there is something to say: one
reflection, at a phase end, in your own words.
Format: `## YYYY-MM-DD — phase — question`, then your answer in a line or two.
Tag a line `[workflow]` when the friction was with the workflow itself.

## 2026-11-03 — implement — what broke, and what held?

Noticed: the deletion estimate was ~9,500 and the commit was 9,486, so the
arithmetic held and only the budget broke — 9,486 lines nobody needs to read,
in the same branch as a 100-line diff that does. Also, `scripts/forge.mjs`
carried an uncommitted change in the working tree, so the first slice-check
would have swept it into S1; it was stashed before `/implement`.

## 2026-11-04 — retro — why the install commit arrived unplanned, and what its 1,170-line format debt says

The installer needs to format its files so that debt is not pushed to consumers — it is not that it would produce formatted files but that it should. The install is exempt only as a bootstrap: the workflow cannot plan itself into existence.
[workflow] The dead `':!.ai'` staging guard and the `.claude/` ignore are parked, not proven — they return only if something can write there again.
[workflow] The four-command gate is two commands here: `reflector.md` allows check and test, not lint or prettier — the reviewer's round-2 gap, still open for this agent.
Facts: 0 walks · 3 review rounds · 4 slices · +3434/−11113

## 2026-11-04 — implement — slice count and commit shape

Noticed: the issue estimates one or two commits; this is four slices because the copy, unit evidence, e2e evidence and docs are separate kinds and each stays far under budget. If you prefer the issue's shape, S1 and S2 can merge into one ~225-line behavioral commit, leaving three.

## 2026-11-05 — retro — what let the status double-count through, and what would have caught it before review?

"I don't know, honestly." S1's message claimed `50 000` while the code passed the effective size, and the e2e pinned only `(+n OOV)`, so nothing failed.
Commit-subject accuracy "is not that important" — the worry is overoptimizing. Round 2's tidy notes are "later": many things to tidy, they do no harm.
[workflow] Missing issue numbers in subjects drew a review note; the human would rather not overoptimize commit prose.
Facts: 1 walk · 2 review rounds · 1 slice · +341/−30

## 2026-11-11 — implement — what grew, and what is still untested?

The WordNet path now runs exporter → bundle + manifest → IndexedDB loader → typed table, with four planned slices plus this soil commit. S2 landed at 175 changed lines against its 140 estimate because the synthetic fixture and four loader tests dominate. The Python exporter was exercised against the real OEWN 2025 archive but has no checked-in test, and coverage's denominator (letter-bearing tokens only, OOV included and uncovered) is the easiest thing to get subtly wrong; both are review targets. Nothing consumes the table until #94.

## 2026-11-17 — retro — the gloss still promises a drift the seeds do not show; where does the promise go?

Reword the gloss to what one draw over five categories actually gives, and leave AC1 visibly unmet rather than quietly redefining it. The overshoot was genuine: the merged noun/verb row and the resource-object refactor made the work larger than the plan could see. Hand-checking the user-visible half stands for now; a wordnet e2e spec is parked in COMPOST.
Facts: 1 walk · 1 review round · 4 slices · +525/−67

## 2026-11-17 — retro — the retrospective itself, and why it is being skipped

"I've started skipping retrospectives at an alarming rate," and the one just run was disappointing: three not-very-interesting questions with pre-written answers, not a reflection on the process of the issue or milestone. It has to improve if it is going to be valuable.
[workflow] The fixed three-question shape with option lists turns reflection into a form; these questions did not reach the process of #94.
Facts: 1 walk · 1 review round · 4 slices · +525/−67

## 2026-11-17 — implement — what did the estimates miss?

Noticed: the plan guessed ~6 MB for the bundle and the export landed at 4.05 MB — the label blob is under 1 MB, not the ~3 MB assumed, so richer labels would fit. Churn came in at 487 added / 215 deleted against a ~430 estimate because the shared fixture and the loader tests rewrite around the v2 section order rather than one hand-built bundle.

## 2026-11-21 — implement — the walk's answers overruled its own bullets

Noticed: the walk's "Decided" bullets kept M2–M6 as five slots with click inside M2, but its later "Still open" answers gave click its own milestone and dropped the numbers; the later answers won. AC5's "only through `milestone edit --description`" was narrower than that answer — the renames needed `--title` and the new milestone needed `create` — so the table names every title change.

## 2026-11-27 — implement — the target and the gate pull in opposite directions

Noticed: slice 1 first measured 505 changed lines, over the 500 gate, and was trimmed to 492 by shortening docs; slice 2 then landed at 417, over the 400 target but under the gate, mostly from moving the freeze helpers and growing the seeded differential.

## 2026-11-28 — implement — where did the estimate leak?

Noticed: slice 2 measured 310 changed lines against the plan's ~150 estimate, mostly because the outline rules, the outside-pointerdown exemption list and the dialog chrome each rewrote in place; slices 1 and 3 landed at 121 and 56 against ~140 and ~60.

## 2026-12-02 — implement — did the split hold the churn down?

Noticed: the walk's S1 crosses the cap and merges two deletions; the split above is the response, not a scope change.

## 2026-12-02 — implement — the plan left the soil out of its slice count

Noticed: plan 1 numbered three behavioral slices and no mechanical soil slice, so the soil lands as 4/4; the ~300-line estimate came in at 419 added / 77 deleted.

## 2026-12-02 — implement — the visible skeleton and the selected edges

Noticed: S1's temporary `['hypernym']` makes the WordNet demo hypernym-only until S2 replaces it — that is the skeleton being observable, not a new default; a merged branch never sees it.

AC2: hypernym-only reaches `canine` in seed 5 only (1/5 seeds against 0/5 for the default), and its five runs visit 213 distinct hypernym targets against the default's 89; no hypernym-only jump took an excluded category. The first hop still spreads over the merged noun/verb row's targets, so the climb is shallow.

## 2026-12-04 — implement — what did the update install, and what stayed manual?

The 0.19.0 payload landed in area-sized mechanical slices; the only surprises
were Prettier on the new scripts before `.prettierignore` named them, and S5
landing 36 lines over the 400 target, so it split into S5a and S5b.

## 2026-12-05 — implement — where did the motion land?

Noticed: the plan numbered three behavioral slices and no mechanical soil slice,
so the soil lands as 4/4; the ~455-line estimate came in at 322 added / 43
deleted. ESLint's `no-undef` also rejected bare `setTimeout`/`clearTimeout`, so
the retract timer uses `window.` like the existing animation code.

## 2026-12-09 — implement — did the rate become visible?

Noticed: the same 2% changed 8, 5 and 5 tokens on the 229-token default passage
but 0, 0 and 0 on the e2e's four-token sentence, so a constant rate still looks
inert at small sizes; the e2e also first expected T = 21 after scrubbing back
from 20 jumps, but those jumps had already discarded the three diffuses, so 20
was right and the branch semantics were doing their job.
