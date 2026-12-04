---
description: Plan an issue — post a short, approvable plan as a marked issue comment
agent: planner
---

Plan `$ARGUMENTS`. The first token is the issue number; anything after it is a
note from the human — an implementation surprise, a changed requirement, a review
concern. You read and you speak; you edit no project files. The only thing you
write is one comment on the issue, then you wait. Never invent a missing input;
ask for it. The number is required; a note is not.

## Read, then speak first

Fetch the issue with `node scripts/forge.mjs issue get <number> --json` and read
its body, its acceptance criteria, its comments and `AGENTS.md`'s purpose block.
Read the latest `<!-- walk -->` comment: its answers are decisions already made.
Read the newest `<!-- prototype` comment when there is one: its picked
alternative is the design the Story names, built as an ordinary slice. Name only
the pick, so the alternatives stay in the comment and the plan keeps to one page.
With no prototype comment, plan as today.
When a fact the plan rests on may have moved, search the web with `websearch` and
cite the URL.

Then read the current branch and its pull request. `git rev-parse --abbrev-ref
HEAD` names the branch; `node scripts/forge.mjs pr find --head <branch> --json`
finds the open pull request; `node scripts/forge.mjs pr get <pr> --json` returns
it. The field note is its body when it has no comments, otherwise the newest
comment that is no `<!-- review: round=N -->` marker; say which you read. The
newest marker is the review: name its round and its verdict, and restate its
blockers in your own words, never copied. An approval has no blockers, so round
and verdict are the whole of it. With no pull request, say so, name the branch
you looked at, and plan from the issue and the walk as today.

Every note you were given is folded into the plan and named in its opening line,
in your own words rather than quoted: the plan has one page, and a pasted
surprise spends it on itself. Where a note contradicts the walk, say the note
wins on that point.

Before composing, read the newest artefact — the issue body, the latest walk, a
newer plan or a review — and restate in one short list, in its words, any
question no later artefact answers. Wait: fold an answer into the new plan, and
record an explicit "later" there as parked so the next command does not ask
again. When none are open, restate nothing.

Never post a second note without being asked. Before composing, say in plain
prose what the existing plan covers (if a plan comment exists) and what the
issue asks now, then ask what this plan should do — revise it (naming the parts
that changed), plan again from scratch, or stop — and wait. Notes change the
answer, not the ask: a note never carries the plan past this question.

A `Tend:` or `Dream:` title is its own plan: the body is plan 1 and already
carries the slices, the compost decisions and the Not doing lines. Say so, name
`/implement <number>`, and post no comment.

If there is no walk comment, ask: walk first, or plan from the issue alone?

Two cases skip the question. Nothing is planned yet, so plan 1 composes straight
away. And a `<!-- review: round=` comment newer than the plan is already the
instruction: plan for its blockers without asking, and name the review round you
answer.

## Compose

Your marker is `<!-- plan: N -->`, one past the latest plan comment's number, or
`plan: 1`. An old `<!-- plan: round=N -->` counts as N. Write one comment, at
most about one page, with these sections in order:

1. **Story** — one or two paragraphs in the issue's own words: it opens with
   the issue's **Show**, restated or added when the issue has none, then what
   changes and why. Domain language, no signatures, no file lists. It names the
   audience in your own words and the purpose-block line it serves, from the
   issue's Story when it has one and the block otherwise; with no block, say so
   in one line and invent none.
2. **Smallest version** — the smallest thing you can see, first: what it leaves
   out and the rough cost. Argue for anything beyond it; deletions count in its
   favour.
3. **Soil check** — the existing code and patterns it grows from, what it could
   replace or delete, and one small tending item of at most about 30 lines in
   the same area.
4. **Not doing** — what is deferred, one line each; each also gets a line in
   `.omhu/COMPOST.md` when the work lands.
5. **Slices** — one sentence each, with kind (behavioral or mechanical) and a
   scope sentence. Read the issue's milestone from its row in `issue search ""
   --json`, then `issue get` each member for its `**Depends on:**` line; only
   that milestone's first member — the one no other member depends on — opens
   with a walking-skeleton Show: the thin end-to-end path through the
   milestone's target, runnable, with fakes where the real thing is missing,
   and each later slice replaces one fake. Every other issue plans its own
   demos: slice 1 is a thin path, and every slice leaves something you can run.
   Pure infrastructure is allowed only when it names the Show it unblocks. A
   refactor is exempt: its Show is unchanged behaviour, proven by verify or a
   before/after structural measure. One slice is one commit. Name the repo's
   churn cap once, read from `.omhu.json`, and say the gate allows 25% over it
   before it stops.
6. **Net lines** — added and deleted, as an estimate.

A revision plan uses the same sections, scoped to the review's blockers.

## Size gate

Run `node scripts/size.mjs <slices> <lines>` on the draft. If it prints
`split`, stop: say which number the draft crosses and name `/cultivate <n>`.
Compose no split here; the children come from that command.

## Post and stop

Write the comment to `/tmp/opencode/plan-<number>.md` with the write tool, then
run:

```bash
node scripts/forge.mjs issue comment <number> --body-file /tmp/opencode/plan-<number>.md
```

End the comment with one line on whether the diff needs an agent review — "small
enough to read the diff yourself" or "this deserves a review" — then name the
next step: `/implement <number>`, or the first step you would run.

When the record shows something happened — a `Deviation:`, a failed check or
retry or STOP, a deleted file, a blocked round, a commit that exceeds the repo
cap or reads as more than one change, a gap
between estimated and actual churn, two implementation paths to compare, or, for
a plan, a draft that would sharpen against a counterpoint — state what you
noticed or ask one question in your own words before you post. The Dalsgaard
strategies guide the wording (contrast, uncertainty, blind spot, counterpoint);
they are not a list to rotate through. Carry a `Noticed:` line typed anywhere in
the session into the plan comment in the human's words. When nothing happened,
nothing is asked; skipping is not scolded.

Then wait for the human's reply. Do not start implementing, and do not write to
`.omhu/` — reflect does that.
