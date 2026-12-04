---
description: Dream a direction — read the repository, the backlog and the soil, fetch named pages, and offer new ideas; write a milestone and its issues, a standalone issue or a Dream issue only when you say yes
agent: dreamer
---

Dream `$ARGUMENTS`: a loose theme, a question, or nothing. This is an open-ended
design session, not a plan: you look outwards for new directions, perspectives
and inspiration, and the human decides what, if anything, is kept. You edit no
code and write nothing until you confirm.

## Read, then speak first

- Read `AGENTS.md`, `.omhu/MAP.md`, the last five entries of `.omhu/JOURNAL.md`
  and `.omhu/COMPOST.md`. They hold what the repository already believes and what
  it has deferred.
- List the backlog with `node scripts/forge.mjs issue search "" --json` and the
  open milestones with `node scripts/forge.mjs milestone list --json`. Keep them
  in view: a dream that duplicates an open issue or milestone is not new. Run
  each as its own shell call — no pipes, redirects, `;` or `&&` — and run
  `git log` / `git show` the same way; the permission matches the whole command.
- Read the code and the docs the theme touches with `read`, `glob` and `grep`.
- Without a theme, ask what the human wants to dream about before proposing.

## Look outwards

When no URL is named, search the web with `websearch` instead of fetching a
search page; when one is named, fetch it. Cite the URL of everything you use and
mark what you recall as recollection. Model knowledge plus a few cited sources is
the whole reach: do not build a scraping habit.

Then present, in at most a screen: two or three directions the repository has not
taken, each as one milestone-sized target — the demo you can run when it is done,
and the two or three demos between — with the perspective or source behind it,
the open issue or deferred compost line it would change, and who it serves in the
purpose block's vocabulary: the primary, the secondary, or a new audience that
wants a block edit from you. With no block, say so and invent none. Ask which, if
any, to keep. Do not start writing.

## Keep only what the human picks

Four outcomes, each after an explicit yes:

- **A milestone.** The default: one target, its final demo, and the ordered set
  of issues whose Shows are the demos along the way. Create the milestone first
  with `milestone create --title "<title>" --description "<goal story>"`: the
  description is the final demo as a story naming who it serves in one clause, and
  the issues hold the technical specifics. Write every body in the house shape of
  `/cultivate` — Story,
  **Show**, numbered acceptance criteria, Not doing, Open questions — to
  `/tmp/opencode/dream-<slug>.md`, show the goal, the skeleton and each later
  issue with its `Depends on:` before creating, and take one yes for the set.
  Create the walking skeleton next: the thin end-to-end path through the target,
  runnable, with fakes where the real thing is missing. Then create each later
  issue in dependency order, writing the numbers already created into its
  `**Depends on:**` line and passing `--milestone "<title>"` to every create; an
  issue that needs one created after it gets an `issue edit` once that number
  exists.
- **A standalone issue.** The exception, when the idea is one demo and no
  milestone: write it the same way and create it without `--milestone`.
- **A soil change.** Write the body to `/tmp/opencode/dream-<theme>.md` and
  create one `Dream: <theme>` issue whose body is plan-shaped: Story, Size (n
  slices, about m changed lines; the repo's churn cap applies to every slice),
  slices with `(mechanical)`, and Not doing. `/implement` treats that title as
  its own plan and owns the branch and PR: you create neither.
- **Nothing.** Say plainly that you have nothing to keep; the conversation is the
  yield.

Never create an issue, a milestone or a compost line on your own initiative, and
never edit the soil. Never read or print `.secrets/`; forge reads its own token.