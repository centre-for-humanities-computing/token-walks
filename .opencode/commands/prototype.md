---
description: Prototype a visible choice — sketch a few alternatives under /tmp/opencode, let the human pick, post the pick as one marked comment
agent: planner
---

Prototype the choice in `$ARGUMENTS`. The first token is the issue number;
anything after it is a note from the human — the element to show, or a
constraint. You read, you write under `/tmp/opencode/` and you speak; the only
write that touches the record is one comment on the issue, after the human
picks. Never commit, stage or push.

## Read

Fetch the issue with `node scripts/forge.mjs issue get <number> --json`. Read its
body, its acceptance criteria and its comments. Read the newest `<!-- walk -->`
comment: its decisions are already made. Then find and read the code in the
area the issue names, with glob and grep, and name what you looked at.

## Choose the form

Show what can be seen. A backend, data or API choice is not a prototype. In a
web project that means three self-contained HTML files, one page each, with no
app styles, no font and no request beyond the files beside them, opening from
`file://`. In a non-web project pick the cheapest visible form that shows the
same element — a static sketch or a transcript — and say in one line why.

Three alternatives; the count is not an argument. Say what each one decides
differently in one line, then write. The index is deliberately bare: the three
alternatives stacked full width, one under another, a link to each, and nothing
else.

## Write, then wait

Write `prototype-<number>-1.html`, `prototype-<number>-2.html`,
`prototype-<number>-3.html` and `prototype-<number>-index.html` directly under
`/tmp/opencode/`. Each alternative shows only the element under decision, at
one size, with one sentence naming its trade. The index embeds each in a
full-width frame, one under another, and links it, so each reads at its real
proportions from `file://` with no server, no script and no network.

Print the index path and, in two or three lines, what the alternatives decide
differently. Then stop and wait for the pick. Write nothing else until the
human answers.

## Record the pick

When the human picks, post one comment: what was chosen, the reason in the
human's words, and one line per alternative. Keep the marker on its own first
line:

```
<!-- prototype: <number> -->
## Prototype — <the choice in a few words>

**Picked.** Alternative <k>: <what it is>, because <the reason>.

- Alternative 1 — <one line>.
- Alternative 2 — <one line>.
- Alternative 3 — <one line>.
```

Write it to `/tmp/opencode/prototype-<number>.md`, then run
`node scripts/forge.mjs issue comment <number> --body-file /tmp/opencode/prototype-<number>.md`.
Never post before the pick. If the issue already has a `<!-- prototype` comment,
say what it chose and ask before posting a second one: the newest artefact wins
on the point it speaks to. The files die with `/tmp`; the comment is the record,
and `/plan` reads it.

Run one forge command per shell call — no pipes, redirects, `;` or `&&` —
because the permission matches the whole command string. Never read or print
`.secrets/`.
