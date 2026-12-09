# Map

A narrative tour of how the parts of this repository fit together.
Format: a `## The parts` list of `- **Module** (\`path\`): what it does`, then
prose under a few headings of your own; mark anything you are unsure of with `(?)`.
Its test: does the next session — you or an agent — become cheaper?

## The parts

- **WordNet export** (`scripts/export_wordnet.py`): builds the pinned v2 OEWN bundle, its synset table and manifest from the 50k vocabulary.
- **WordNet loader** (`src/lib/wordnet/loader.ts`): validates the manifest and caches the typed sections, including per-edge synset indices, in IndexedDB.
- **WordNet table** (`src/lib/wordnet/table.ts`): resolves a token id or word to a row, its outbound edges with their synsets, and coverage.
- **WordNet strategy** (`src/lib/strategies/wordnet.ts`): walks one relation edge per jump over the decoded table, honouring the selected relation categories, and feeds the inspector arc and chain labels.
- **WordNet category checkboxes** (`src/lib/stores/wordnet.svelte.ts`, `src/lib/components/WordNetParams.svelte`): keep a canonical non-empty category subset; `strategyConfigFor` collapses all five to `{}` and the worker resolves the rest into a per-bundle mask.
- **Hand-walk trail** (`src/lib/engine/hand-walk.ts`): growable $(T+1) \times L$ rows behind the display, with a parallel edge buffer naming the WordNet edge behind each sampled cell and a parallel kind buffer whose diffuse-prefix count prices the schedule; jumps replace one cell, flips replace one sampled cell, diffuse appends a full sampled row, branches truncate, undo pops.
- **Step sampler** (`src/lib/engine/step.ts`, `src/lib/engine/freeze.ts`): samples one pinned position or every unfrozen position in $0 \ldots L-1$ order; the worker resolves the strategy and freeze mask from the visible row.
- **Neighbour arc** (`src/lib/strategies/neighbor-list.ts`, `arc-layout.ts`, `RadialArc.svelte`, `ChainStrip.svelte`): the inspector's fixed arc band shows an eight-entry window over the stored list on a 240° arc around the **Random jump** hub; the wheel or the two end controls turn it, fetching the next page one window early. WordNet pages draw the focused token's outbound edges in bundle order and title each entry with its relation and target synset. The chain strip under the arc marks the current step of the visible column, one chip per actual token change, and titles a chip with the relation its jump took. The hub stays available without a stored list, drawing a compact band.

## Front door

The app name lives in `src/routes/+layout.svelte` (header and `<title>`) and
`src/routes/+page.svelte` (`<h1>`, intro and button); the opening story lives in
`src/lib/components/AboutPanel.svelte`, `README.md`, `AGENT_CONTEXT.md` and
`DESIGN.md` §1/§8. First load opens on the lexical strategy over GPT-2 with the
encoded input as one row at $t = 0$; no trajectory is requested. Edit returns
to the text, and the embedding bundle is fetched only when an embedding walk is
chosen. Clicking a prose token opens the named `TokenDialog` inspector (not on
hover); Escape, its × and a pointer-down outside close it, and it is non-modal.

## WordNet

`scripts/export_wordnet.py` turns the pinned OEWN 2025 WN-LMF archive plus
`dist/word-vocab-50k.json` into `dist/wordnet/oewn-2025.bin` and `.meta.json`.
Rows are per resolved lemma group, keyed by the lowest static id; targets are
static ids; every edge carries source and target synset indices into a bundled
synset table; the manifest carries the category order, `vocabSha` and
attribution. `src/lib/wordnet/loader.ts` validates those and caches the typed
sections in the `wordnet` IndexedDB store; `table.ts` turns a token id or word
into a row, its outbound edges with their synsets, and computes coverage. The
worker loads the table for the `wordnet` strategy, builds one K_eff token-id →
row index shared by the kernel, freeze mask and coverage, and refuses any
tokenizer other than `words`. It also resolves the selected relation
categories into a per-bundle mask shared by the kernel and the inspector;
selection does not change coverage or the freeze mask. The loader refuses to
run while `WORDNET_DATASET_REVISION` is the empty placeholder.
