import type {
	NoiseStrategy,
	Rng,
	SampleTrace,
	StrategyFactory,
	StrategyResources,
	StrategyInfo,
} from './types.js';
import type { KernelRow, TokenKernel } from './token-kernel.js';
import type { NeighborListSource, NeighborListSourceEntry } from './neighbor-list.js';
import type { WordNetCategory } from '../wordnet/loader.js';
import type { WordNetResource, WordNetTable } from '../wordnet/table.js';

/**
 * Configuration for the WordNet strategy.
 *
 * At each step, a token $x$ stays with probability $1-\beta_t$, or jumps
 * with probability $\beta_t$ to a WordNet relation target. Outbound edges
 * are grouped by relation category (hypernym, hyponym, synonym, meronym,
 * holonym). A configuration may select a subset $C$ of those categories.
 * Each non-empty selected category $c$ receives equal mass $1/m'(x)$,
 * where $m'(x)$ is the number of selected categories with an edge, shared
 * uniformly across that category's edges $E_c(x)$, so a target reached by
 * two synsets of $x$ takes two shares:
 *
 * $$P(y \mid x) = (1-\beta_t)\,\mathbf{1}[y=x]
 *   + \beta_t \sum_{c \in C} \frac{n_c(y \mid x)}{m'(x)\,|E_c(x)|}$$
 *
 * where $n_c(y \mid x)$ counts the edges in $E_c(x)$ that end at $y$.
 * Edges outside $C$ are never sampled; a lemma with no selected outbound
 * edge stays put, with no uniform fallback. All five categories selected,
 * or no `categories` field, is the empty config, so the default walk and
 * its trajectory cache key stay stable.
 */
export interface WordNetConfig {
	categories?: WordNetCategory[];
}

/**
 * Map category names to a mask indexed by the bundle's category order.
 *
 * Unknown names are dropped. An absent or fully unknown selection falls
 * back to every category, matching the empty config.
 */
export function resolveWordNetCategories(
	categoryOrder: readonly string[],
	categories: readonly string[] | undefined,
): Uint8Array {
	const mask = new Uint8Array(categoryOrder.length);
	if (!categories || categories.length === 0) {
		mask.fill(1);
		return mask;
	}
	const requested = new Set(categories);
	let any = false;
	for (let i = 0; i < categoryOrder.length; i++) {
		if (requested.has(categoryOrder[i]!)) {
			mask[i] = 1;
			any = true;
		}
	}
	if (!any) mask.fill(1);
	return mask;
}

/** Metadata shown in the strategy picker and tooltip. */
export const WORDNET_INFO: StrategyInfo = {
	id: 'wordnet',
	label: 'WordNet taxonomy',
	description:
		'Tokens walk selected WordNet relation edges — hypernyms, hyponyms, synonyms, meronyms and holonyms.',
	stationary: 'data-dependent',
	plainName: 'Drift through meanings',
	gloss:
		'Words climb and descend the WordNet taxonomy — a dog becomes a canine, then an animal, then a broader kind of thing.',
	tooltip: {
		text: 'At each step, a token either stays the same or jumps to a WordNet neighbour. Outbound edges are grouped into five relation categories — hypernyms, hyponyms, synonyms, meronyms and holonyms. Switch categories off to ignore their edges; each remaining non-empty category gets equal mass, shared uniformly across its edges, so a target reached from two senses takes a double share. A token with no selected outbound edge stays put. Coverage and the freeze mask still describe the whole table: a known token may not move when its only relations are switched off.',
		math: "P(y \\mid x) = (1-\\beta_t)\\,\\mathbf{1}[y=x] + \\beta_t \\sum_{c \\in C} \\frac{n_c(y \\mid x)}{m'(x)\\,|E_c(x)|}",
	},
};

interface CachedRow extends KernelRow {
	/** Bundle edge index behind each compacted entry, for the trace. */
	edges: Int32Array;
}

const EMPTY_ROW: CachedRow = {
	ids: new Int32Array(0),
	probs: new Float32Array(0),
	edges: new Int32Array(0),
};

/**
 * One sparse transition row per WordNet lemma row.
 *
 * Probabilities are computed from the bundle's CSR arrays: drop edges whose
 * category is outside the selection, count the remaining edges per category,
 * then give every non-empty selected category mass $1/m'$ and every edge
 * inside it $1/(m'\,|T_c|)$. Empty rows sample to the current token, so an
 * uncovered token — or one whose every edge is filtered out — never jumps.
 */
export function createWordNetKernel(resource: WordNetResource): TokenKernel {
	const bundle = resource.table.bundle;
	const rows = resource.rows;
	const selected = resource.categories;
	const cache = new Map<number, CachedRow>();
	const counts = new Uint32Array(bundle.meta.categoryOrder.length);

	function rowFor(token: number): CachedRow {
		const index = rows[token];
		if (index === undefined || index < 0) return EMPTY_ROW;
		const cached = cache.get(index);
		if (cached) return cached;

		const start = bundle.offsets[index]!;
		const end = bundle.offsets[index + 1]!;
		counts.fill(0);
		let nonEmpty = 0;
		let kept = 0;
		for (let e = start; e < end; e++) {
			const category = bundle.categories[e]!;
			if (selected && selected[category] === 0) continue;
			if (counts[category] === 0) nonEmpty++;
			counts[category]!++;
			kept++;
		}
		if (nonEmpty === 0) {
			cache.set(index, EMPTY_ROW);
			return EMPTY_ROW;
		}

		const ids = new Int32Array(kept);
		const probs = new Float32Array(kept);
		const edges = new Int32Array(kept);
		const mass = 1 / nonEmpty;
		let at = 0;
		for (let e = start; e < end; e++) {
			const category = bundle.categories[e]!;
			if (selected && selected[category] === 0) continue;
			ids[at] = bundle.targets[e]!;
			probs[at] = mass / counts[category]!;
			edges[at] = e;
			at++;
		}
		const row = { ids, probs, edges };
		cache.set(index, row);
		return row;
	}

	return {
		getRow: rowFor,
		sampleStep(token: number, rng: Rng, trace?: SampleTrace): number {
			if (trace) trace.edge = -1;
			// Draw unconditionally so the kernel always consumes exactly one
			// value, even when the row is empty.
			const draw = rng();
			const row = rowFor(token);
			if (row.ids.length === 0) return token;

			let picked = row.ids.length - 1;
			let cumulative = 0;
			for (let i = 0; i < row.probs.length; i++) {
				cumulative += row.probs[i]!;
				if (draw < cumulative) {
					picked = i;
					break;
				}
			}
			if (trace) trace.edge = row.edges[picked]!;
			// Float round-off can leave the last boundary just short of 1.
			return row.ids[picked]!;
		},
	};
}

/**
 * List the outbound edges of a token in bundle order, one per target token.
 *
 * Duplicate target ids are collapsed, keeping the first included edge, so
 * the inspector shows one chip per possible jump. Filtering happens before
 * the dedupe: an excluded first edge to a target does not hide an included
 * later edge. The kernel still samples the full included edge list, so a
 * random jump can take another edge to the same token.
 */
export function createWordNetListProvider(
	table: WordNetTable,
	selected?: Uint8Array,
): NeighborListSource {
	const order = table.bundle.meta.categoryOrder;
	return {
		neighborsOf(token: number) {
			const entries: NeighborListSourceEntry[] = [];
			const seen = new Set<number>();
			for (const relation of table.lookup(token)) {
				if (selected && selected[order.indexOf(relation.category)] === 0) continue;
				if (seen.has(relation.target)) continue;
				seen.add(relation.target);
				entries.push({
					id: relation.target,
					category: relation.category,
					synset: table.synset(relation.targetSynset)?.label,
					edge: relation.edge,
				});
			}
			return entries;
		},
	};
}

/**
 * Create the WordNet taxonomy-walk strategy.
 *
 * Draws exactly two values per step to preserve the engine's RNG contract:
 * one for the $\beta_t$ coin and one handed to the kernel for the jump.
 * Without a WordNet resource the strategy stays put rather than falling
 * back to a uniform jump.
 */
export const createWordNet: StrategyFactory<WordNetConfig> = (
	_config: WordNetConfig,
	_vocabSize: number,
	resources: StrategyResources = {},
): NoiseStrategy<WordNetConfig> => {
	const kernel = resources.wordnet ? createWordNetKernel(resources.wordnet) : null;

	return {
		info: WORDNET_INFO,
		config: {},

		sampleStep(token: number, beta: number, rng: Rng, trace?: SampleTrace): number {
			if (trace) trace.edge = -1;
			const coin = rng();
			const draw = rng();
			if (coin >= beta) return token;
			if (!kernel) return token;
			return kernel.sampleStep(token, (): number => draw, trace);
		},
	};
};
